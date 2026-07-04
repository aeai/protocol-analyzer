#include <string.h>
#include <sys/stat.h>
#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"
#include "freertos/queue.h"
#include "esp_event.h"
#include "esp_log.h"
#include "esp_netif.h"
#include "esp_wifi.h"
#include "esp_http_server.h"
#include "server.h"
#include "esp_spiffs.h"

static const char *TAG = "net";
#define FILE_PATH_MAX 256
#define SCRATCH_BUFSIZE 1024

#define RECEIVE_BUFFER_SIZE 256
static httpd_handle_t s_server = NULL;
static receive_callback_t s_data_receive_callback = NULL;
static TaskHandle_t pingTask = NULL;
static uint8_t receiveBuffer[RECEIVE_BUFFER_SIZE];
SemaphoreHandle_t client_mutex = NULL;
static int clients[SERVER_MAX_CLIENT_COUNT];
static volatile uint32_t s_version = 0;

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

void server_send_packet(server_task_context_t *ctx, uint8_t *packet, int size)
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
        //   httpd_ws_send_data_async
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

static void server_ping_cb(esp_err_t err, int socket, void *arg)
{
    if (err != ESP_OK)
    {
        ESP_LOGW(TAG, "WS async send failed fd=%d: %s", socket, esp_err_to_name(err));
        httpd_sess_trigger_close(s_server, socket);
        server_remove_client(-1, socket);
    }
}

static void server_ping(server_task_context_t *ctx)
{
    if (s_server == NULL)
    {
        return;
    }
    server_update_context(ctx);
    if (!hasAnyClient(ctx))
    {
        return;
    }
    httpd_ws_frame_t frame = {
        .final = true,
        .fragmented = false,
        .type = HTTPD_WS_TYPE_PING,
        .payload = NULL,
        .len = 0,
    };
    for (size_t i = 0; i < SERVER_MAX_CLIENT_COUNT; i++)
    {
        if (ctx->clients[i] == -1)
        {
            continue;
        }
        httpd_ws_send_data_async(
            s_server,
            ctx->clients[i],
            &frame,
            server_ping_cb,
            ctx);
    }
}

esp_err_t receiveCommand(httpd_req_t *req)
{
    httpd_ws_frame_t ws_pkt;
    memset(&ws_pkt, 0, sizeof(httpd_ws_frame_t));

    // frame length
    esp_err_t ret = httpd_ws_recv_frame(req, &ws_pkt, 0);
    if (ret != ESP_OK)
    {
        ESP_LOGE(TAG, "Failed to get WS frame length: %s", esp_err_to_name(ret));
        return ret;
    }

    if (ws_pkt.len == 0)
    {
        ESP_LOGW(TAG, "Empty WS frame");
        return ESP_OK;
    }

    if (ws_pkt.len >= RECEIVE_BUFFER_SIZE)
    {
        ESP_LOGW(TAG, "WS command too large: %d bytes", ws_pkt.len);
        return ESP_ERR_INVALID_SIZE;
    }

    ws_pkt.payload = receiveBuffer;

    // Second call: actually read payload
    ret = httpd_ws_recv_frame(req, &ws_pkt, ws_pkt.len);
    if (ret != ESP_OK)
    {
        ESP_LOGE(TAG, "Failed to receive WS frame: %s", esp_err_to_name(ret));
        return ret;
    }

    if (ws_pkt.type == HTTPD_WS_TYPE_BINARY)
    {
        ESP_LOGI(TAG, "Received binary frame, len=%d", ws_pkt.len);
        if (s_data_receive_callback != NULL)
        {
            s_data_receive_callback(receiveBuffer, ws_pkt.len);
        }
    }
    return ESP_OK;
}
void server_set_data_receive(receive_callback_t callback)
{
    s_data_receive_callback = callback;
}
static esp_err_t ws_handler(httpd_req_t *req)
{
    ESP_LOGI(TAG, "WS handler called, method=%d", req->method);
    if (req->method == HTTP_GET)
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
        return ESP_OK;
    }

    return receiveCommand(req);
}

void client_ping()
{
    server_task_context_t ctx;
    ctx.version = -1;
    while (true)
    {
        server_ping(&ctx);
        vTaskDelay(pdMS_TO_TICKS(5000));
    }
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

    httpd_config_t config = HTTPD_DEFAULT_CONFIG();
    config.uri_match_fn = httpd_uri_match_wildcard;

    if (httpd_start(&s_server, &config) == ESP_OK)
    {
        httpd_uri_t ws_uri = {
            .uri = "/ws",
            .method = HTTP_GET,
            .handler = ws_handler,
            .user_ctx = NULL,
            .is_websocket = true};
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
    if (xTaskCreate(client_ping, "client_ping", 4096, NULL, 10, &pingTask) != pdPASS)
    {
        ESP_LOGE(TAG, "Failed to start ping task");
        abort();
    }
}