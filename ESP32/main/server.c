#include <string.h>
#include <stdint.h>
#include <sys/stat.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/event_groups.h"
#include "freertos/queue.h"
#include "esp_event.h"
#include "esp_log.h"
#include "esp_netif.h"
#include "esp_wifi.h"
#include "esp_http_server.h"
#include "server.h"
#include "esp_spiffs.h"
#include "keep_alive.h"
#include "lwip/sockets.h"

static const char *TAG = "net";
#define FILE_PATH_MAX 256
#define SCRATCH_BUFSIZE 1024

#define RECEIVE_BUFFER_SIZE 256
#define EVENT_PING 0xA0
#define CLIENT_PONG 0xF0

static httpd_handle_t s_server = NULL;
static receive_callback_t s_data_receive_callback = NULL;
static uint8_t receiveBuffer[RECEIVE_BUFFER_SIZE];
SemaphoreHandle_t client_mutex = NULL;
static int clients[SERVER_MAX_CLIENT_COUNT];
static volatile uint32_t s_version = 0;

static wss_keep_alive_t s_keep_alive = NULL;

typedef struct
{
    int clients[SERVER_MAX_CLIENT_COUNT];
    uint32_t version;
} server_task_context_t;

#define SEND_ITEM_MAX 640 // >= max bundle (packetizer boundle is 577)
#define SEND_QUEUE_DEPTH 12
typedef struct
{
    int len;
    uint8_t data[SEND_ITEM_MAX];
} send_item_t;
static QueueHandle_t s_send_queue = NULL;
static uint32_t s_dropped = 0;

static void server_update_context(server_task_context_t *ctx)
{
    if (ctx->version == s_version)
    {
        return;
    }

    if (xSemaphoreTake(client_mutex, portMAX_DELAY) == pdTRUE)
    {
        memcpy(ctx->clients, clients, sizeof(clients));
        ctx->version = s_version;
        xSemaphoreGive(client_mutex);
    }
}
static void server_remove_client(int slot, int socket)
{
    if (xSemaphoreTake(client_mutex, portMAX_DELAY) == pdTRUE)
    {
        if (slot != -1)
        {
            ESP_LOGW(TAG, "Client %d removed from slot %d", clients[slot], slot);
            clients[slot] = -1;
        }
        else
        {
            for (size_t i = 0; i < SERVER_MAX_CLIENT_COUNT; i++)
            {
                if (clients[i] == socket)
                {
                    ESP_LOGW(TAG, "Client %d removed from slot %d", clients[i], i);
                    clients[i] = -1;
                    break;
                }
            }
        }
        s_version++;
        xSemaphoreGive(client_mutex);
    }
}
static int getFreeClientSlot(int new_fd)
{
    int res = -1;
    for (size_t i = 0; i < SERVER_MAX_CLIENT_COUNT; i++)
    {
        if (clients[i] == new_fd)
        {
            return i;
        }
        else if (clients[i] == -1)
        {
            res = i;
        }
    }
    return res;
}

static int hasAnyClient(server_task_context_t *ctx)
{
    for (size_t i = 0; i < SERVER_MAX_CLIENT_COUNT; i++)
    {
        if (ctx->clients[i] != -1)
        {
            return true;
        }
    }
    return false;
}

typedef struct
{
    char base_path[64];
    char scratch[SCRATCH_BUFSIZE];
} file_server_data_t;

static esp_err_t mount_spiffs(const char *base_path)
{
    esp_vfs_spiffs_conf_t conf = {
        .base_path = base_path,
        .partition_label = "spiffs",
        .max_files = 8,
        .format_if_mount_failed = false,
    };

    esp_err_t ret = esp_vfs_spiffs_register(&conf);
    if (ret != ESP_OK)
    {
        ESP_LOGE(TAG, "Failed to mount SPIFFS (%s)", esp_err_to_name(ret));
        return ret;
    }

    size_t total = 0, used = 0;
    ret = esp_spiffs_info("spiffs", &total, &used);
    if (ret == ESP_OK)
    {
        ESP_LOGI(TAG, "SPIFFS mounted: total=%u, used=%u",
                 (unsigned)total, (unsigned)used);
    }
    else
    {
        ESP_LOGW(TAG, "esp_spiffs_info failed: %s", esp_err_to_name(ret));
    }

    return ESP_OK;
}

static void set_content_type_from_file(httpd_req_t *req, const char *filepath)
{
    if (strstr(filepath, ".html"))
    {
        httpd_resp_set_type(req, "text/html; charset=utf-8");
    }
    else if (strstr(filepath, ".css"))
    {
        httpd_resp_set_type(req, "text/css; charset=utf-8");
    }
    else if (strstr(filepath, ".js"))
    {
        httpd_resp_set_type(req, "application/javascript; charset=utf-8");
    }
    else if (strstr(filepath, ".json"))
    {
        httpd_resp_set_type(req, "application/json; charset=utf-8");
    }
    else if (strstr(filepath, ".svg"))
    {
        httpd_resp_set_type(req, "image/svg+xml");
    }
    else if (strstr(filepath, ".png"))
    {
        httpd_resp_set_type(req, "image/png");
    }
    else if (strstr(filepath, ".jpg") || strstr(filepath, ".jpeg"))
    {
        httpd_resp_set_type(req, "image/jpeg");
    }
    else if (strstr(filepath, ".ico"))
    {
        httpd_resp_set_type(req, "image/x-icon");
    }
    else
    {
        httpd_resp_set_type(req, "text/plain; charset=utf-8");
    }
}

static bool file_exists(const char *path)
{
    struct stat st;
    return stat(path, &st) == 0;
}

static esp_err_t send_file(httpd_req_t *req, const char *filepath)
{
    FILE *fd = fopen(filepath, "rb");
    if (!fd)
    {
        ESP_LOGW(TAG, "File not found: %s", filepath);
        httpd_resp_send_err(req, HTTPD_404_NOT_FOUND, "File not found");
        return ESP_FAIL;
    }

    set_content_type_from_file(req, filepath);

    // Helpful for frontend updates during development
    httpd_resp_set_hdr(req, "Cache-Control", "no-cache");

    char chunk[SCRATCH_BUFSIZE];
    size_t read_bytes;

    do
    {
        read_bytes = fread(chunk, 1, sizeof(chunk), fd);
        if (read_bytes > 0)
        {
            esp_err_t ret = httpd_resp_send_chunk(req, chunk, read_bytes);
            if (ret != ESP_OK)
            {
                fclose(fd);
                httpd_resp_sendstr_chunk(req, NULL);
                return ret;
            }
        }
    } while (read_bytes > 0);

    fclose(fd);
    return httpd_resp_send_chunk(req, NULL, 0);
}

static esp_err_t root_get_handler(httpd_req_t *req)
{
    ESP_LOGI(TAG, "HTTP server REQ: %s", req->uri);
    file_server_data_t *server_data = (file_server_data_t *)req->user_ctx;
    char filepath[FILE_PATH_MAX];

    const char *uri = req->uri;

    // Strip query string if present
    char clean_uri[128];
    size_t i = 0;
    while (uri[i] && uri[i] != '?' && i < sizeof(clean_uri) - 1)
    {
        clean_uri[i] = uri[i];
        i++;
    }
    clean_uri[i] = '\0';

    if (strcmp(clean_uri, "/") == 0)
    {
        snprintf(filepath, sizeof(filepath), "%s/index.html", server_data->base_path);
        return send_file(req, filepath);
    }

    snprintf(filepath, sizeof(filepath), "%s%s", server_data->base_path, clean_uri);

    if (file_exists(filepath))
    {
        return send_file(req, filepath);
    }

    // SPA fallback: for non-asset routes, return index.html
    if (strncmp(clean_uri, "/assets/", 8) != 0 && strchr(clean_uri, '.') == NULL)
    {
        snprintf(filepath, sizeof(filepath), "%s/index.html", server_data->base_path);
        return send_file(req, filepath);
    }

    httpd_resp_send_err(req, HTTPD_404_NOT_FOUND, "File not found");
    return ESP_FAIL;
}

static void broadcast_packet(server_task_context_t *ctx, uint8_t *packet, int size)
{
    server_update_context(ctx);
    if (!hasAnyClient(ctx))
    {
        return;
    }
    httpd_ws_frame_t frame = {
        .type = HTTPD_WS_TYPE_BINARY,
        .payload = packet,
        .len = size};
    for (size_t i = 0; i < SERVER_MAX_CLIENT_COUNT; i++)
    {
        if (ctx->clients[i] == -1)
        {
            continue;
        }
        esp_err_t ret = httpd_ws_send_data(
            s_server,
            ctx->clients[i],
            &frame);

        if (ret != ESP_OK)
        {

            ESP_LOGE(TAG, "WS send failed: %s", esp_err_to_name(ret));
            httpd_sess_trigger_close(s_server, ctx->clients[i]);
            ctx->clients[i] = -1;
            server_remove_client(i, -1);
        }
    }
}

static void sender_task(void *arg)
{
    server_task_context_t ctx;
    ctx.version = -1;
    send_item_t item;
    while (true)
    {
        if (xQueueReceive(s_send_queue, &item, portMAX_DELAY) == pdTRUE)
        {
            broadcast_packet(&ctx, item.data, item.len);
        }
    }
}

void server_send_packet(uint8_t *packet, int size)
{
    if (s_send_queue == NULL || size <= 0 || size > SEND_ITEM_MAX)
    {
        return;
    }
    send_item_t item;
    item.len = size;
    memcpy(item.data, packet, size);

    if (xQueueSend(s_send_queue, &item, 0) != pdTRUE)
    {
        s_dropped++;
        ESP_LOGW(TAG, "Dropped package, current drop count %d", s_dropped);
    }
}

static bool check_client_alive_cb(wss_keep_alive_t h, int fd)
{
    static const uint8_t ping_payload[1] = {EVENT_PING};
    httpd_ws_frame_t frame = {
        .type = HTTPD_WS_TYPE_BINARY,
        .payload = (uint8_t *)ping_payload,
        .len = sizeof(ping_payload),
    };
    return httpd_ws_send_data_async(s_server, fd, &frame, NULL, NULL) == ESP_OK;
}

static bool client_not_alive_cb(wss_keep_alive_t h, int fd)
{
    ESP_LOGW(TAG, "Client fd=%d not alive, closing", fd);
    httpd_sess_trigger_close(s_server, fd);
    return true;
}

static void ws_close_fn(httpd_handle_t hd, int fd)
{
    ESP_LOGI(TAG, "Socket fd=%d closed", fd);
    if (s_keep_alive != NULL)
    {
        wss_keep_alive_remove_client(s_keep_alive, fd);
    }
    server_remove_client(-1, fd);
    close(fd);
}

esp_err_t receiveCommand(httpd_req_t *req)
{
    httpd_ws_frame_t ws_pkt;
    memset(&ws_pkt, 0, sizeof(httpd_ws_frame_t));

    // First call: parse the header (type + length). Payload not read yet.
    esp_err_t ret = httpd_ws_recv_frame(req, &ws_pkt, 0);
    if (ret != ESP_OK)
    {
        ESP_LOGE(TAG, "Failed to get WS frame length: %s", esp_err_to_name(ret));
        return ret;
    }

    if (ws_pkt.len >= RECEIVE_BUFFER_SIZE)
    {
        ESP_LOGW(TAG, "WS frame too large (%d bytes), closing", ws_pkt.len);
        httpd_sess_trigger_close(req->handle, httpd_req_to_sockfd(req));
        return ESP_OK;
    }

    if (ws_pkt.len > 0)
    {
        ws_pkt.payload = receiveBuffer;
        ret = httpd_ws_recv_frame(req, &ws_pkt, ws_pkt.len);
        if (ret != ESP_OK)
        {
            ESP_LOGE(TAG, "Failed to receive WS frame: %s", esp_err_to_name(ret));
            return ret;
        }
    }

    int fd = httpd_req_to_sockfd(req);
    switch (ws_pkt.type)
    {
    case HTTPD_WS_TYPE_PING:
        ws_pkt.type = HTTPD_WS_TYPE_PONG;
        httpd_ws_send_frame(req, &ws_pkt);
        break;
    case HTTPD_WS_TYPE_CLOSE:
        ws_pkt.len = 0;
        ws_pkt.payload = NULL;
        httpd_ws_send_frame(req, &ws_pkt);
        break;
    case HTTPD_WS_TYPE_BINARY:
        if (ws_pkt.len >= 1 && receiveBuffer[0] == CLIENT_PONG)
        {
            if (s_keep_alive != NULL)
            {
                wss_keep_alive_client_is_active(s_keep_alive, fd);
            }
            break;
        }
        if (s_data_receive_callback != NULL)
        {
            s_data_receive_callback(receiveBuffer, ws_pkt.len);
        }
        break;
    default:
        break;
    }
    return ESP_OK;
}
void server_set_data_receive(receive_callback_t callback)
{
    s_data_receive_callback = callback;
}
static esp_err_t ws_on_handshake(httpd_req_t *req)
{
    ESP_LOGI(TAG, "WebSocket handshake done");
    int new_fd = httpd_req_to_sockfd(req);

    if (xSemaphoreTake(client_mutex, portMAX_DELAY) == pdTRUE)
    {
        int slot = getFreeClientSlot(new_fd);
        if (slot > -1)
        {
            clients[slot] = new_fd;
            ESP_LOGI(TAG, "Client %d set to slot %d", new_fd, slot);
        }
        else
        {
            if (s_server != NULL)
            {
                ESP_LOGI(TAG, "Closing previous WS client fd=%d", clients[SERVER_MAX_CLIENT_COUNT - 1]);
                httpd_sess_trigger_close(s_server, clients[SERVER_MAX_CLIENT_COUNT - 1]);
            }
            clients[SERVER_MAX_CLIENT_COUNT - 1] = new_fd;
        }
        s_version++;
        xSemaphoreGive(client_mutex);
    }
    if (s_keep_alive != NULL && wss_keep_alive_add_client(s_keep_alive, new_fd) != ESP_OK)
    {
        ESP_LOGW(TAG, "Failed to register client fd=%d for keep-alive", new_fd);
    }
    return ESP_OK;
}

static esp_err_t ws_handler(httpd_req_t *req)
{
    return receiveCommand(req);
}

void server_start(void)
{
    ESP_LOGI(TAG, "Server start attempt...");
    if (s_server)
    {
        return;
    }
    ESP_LOGI(TAG, "Server start");
    static file_server_data_t server_data;
    memset(&server_data, 0, sizeof(server_data));
    strlcpy(server_data.base_path, "/spiffs", sizeof(server_data.base_path));

    // Start the keep-alive engine before the server so its handle is ready by
    // the time the first client connects.
    wss_keep_alive_config_t ka = KEEP_ALIVE_CONFIG_DEFAULT();
    ka.max_clients = SERVER_MAX_CLIENT_COUNT;
    ka.keep_alive_period_ms = 5000;
    ka.not_alive_after_ms = 10000;
    ka.task_stack_size = 4096;
    ka.check_client_alive_cb = check_client_alive_cb;
    ka.client_not_alive_cb = client_not_alive_cb;
    s_keep_alive = wss_keep_alive_start(&ka);
    if (s_keep_alive == NULL)
    {
        ESP_LOGE(TAG, "Failed to start keep-alive engine");
    }

    httpd_config_t config = HTTPD_DEFAULT_CONFIG();
    config.uri_match_fn = httpd_uri_match_wildcard;
    config.close_fn = ws_close_fn;
    config.lru_purge_enable = true;
    if (httpd_start(&s_server, &config) == ESP_OK)
    {
        httpd_uri_t ws_uri = {
            .uri = "/ws",
            .method = HTTP_GET,
            .handler = ws_handler,
            .user_ctx = NULL,
            .is_websocket = true,
            .handle_ws_control_frames = true,
            .ws_post_handshake_cb = ws_on_handshake};
        httpd_register_uri_handler(s_server, &ws_uri);
        httpd_uri_t root = {
            .uri = "/*",
            .method = HTTP_GET,
            .handler = root_get_handler,
            .user_ctx = &server_data};
        httpd_register_uri_handler(s_server, &root);
        ESP_LOGI(TAG, "HTTP server started");
        return;
    }

    ESP_LOGE(TAG, "Failed to start HTTP server");
    s_server = NULL;
}

void server_stop(void)
{
    if (s_server)
    {
        httpd_stop(s_server);
        s_server = NULL;
        ESP_LOGI(TAG, "HTTP server stopped");
    }
}

void init_server(void)
{
    ESP_ERROR_CHECK(mount_spiffs("/spiffs"));
    ESP_LOGI(TAG, "Number of max clients: %d", SERVER_MAX_CLIENT_COUNT);
    memset(receiveBuffer, 0, sizeof(receiveBuffer));
    client_mutex = xSemaphoreCreateMutex();
    for (size_t i = 0; i < SERVER_MAX_CLIENT_COUNT; i++)
    {
        clients[i] = -1;
    }

    s_send_queue = xQueueCreate(SEND_QUEUE_DEPTH, sizeof(send_item_t));
    if (s_send_queue == NULL)
    {
        ESP_LOGE(TAG, "Failed to create send queue");
        abort();
    }
    if (xTaskCreatePinnedToCore(sender_task, "ws_sender", 4096, NULL, 5, NULL, 0) != pdPASS)
    {
        ESP_LOGE(TAG, "Failed to start sender task");
        abort();
    }
}