#include <string.h>
#include <sys/stat.h>
#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"

#include "esp_event.h"
#include "esp_log.h"
#include "esp_netif.h"
#include "esp_wifi.h"
#include "nvs_flash.h"
#include "esp_http_server.h"
#include "server.h"
#include "esp_spiffs.h"

static const char *TAG = "net";
#define WIFI_CONNECTED_BIT BIT0
#define WIFI_FAIL_BIT      BIT1
#define MAX_RETRY_COUNT    10
#define FILE_PATH_MAX 256
#define SCRATCH_BUFSIZE 1024

static EventGroupHandle_t s_wifi_event_group;
static int s_retry_count = 0;
static httpd_handle_t s_server = NULL;
static int ws_client_fd = -1;

typedef struct {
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
    if (ret != ESP_OK) {
        ESP_LOGE(TAG, "Failed to mount SPIFFS (%s)", esp_err_to_name(ret));
        return ret;
    }

    size_t total = 0, used = 0;
    ret = esp_spiffs_info("spiffs", &total, &used);
    if (ret == ESP_OK) {
        ESP_LOGI(TAG, "SPIFFS mounted: total=%u, used=%u",
                 (unsigned)total, (unsigned)used);
    } else {
        ESP_LOGW(TAG, "esp_spiffs_info failed: %s", esp_err_to_name(ret));
    }

    return ESP_OK;
}

static void set_content_type_from_file(httpd_req_t *req, const char *filepath)
{
    if (strstr(filepath, ".html")) {
        httpd_resp_set_type(req, "text/html; charset=utf-8");
    } else if (strstr(filepath, ".css")) {
        httpd_resp_set_type(req, "text/css; charset=utf-8");
    } else if (strstr(filepath, ".js")) {
        httpd_resp_set_type(req, "application/javascript; charset=utf-8");
    } else if (strstr(filepath, ".json")) {
        httpd_resp_set_type(req, "application/json; charset=utf-8");
    } else if (strstr(filepath, ".svg")) {
        httpd_resp_set_type(req, "image/svg+xml");
    } else if (strstr(filepath, ".png")) {
        httpd_resp_set_type(req, "image/png");
    } else if (strstr(filepath, ".jpg") || strstr(filepath, ".jpeg")) {
        httpd_resp_set_type(req, "image/jpeg");
    } else if (strstr(filepath, ".ico")) {
        httpd_resp_set_type(req, "image/x-icon");
    } else {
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
    if (!fd) {
        ESP_LOGW(TAG, "File not found: %s", filepath);
        httpd_resp_send_err(req, HTTPD_404_NOT_FOUND, "File not found");
        return ESP_FAIL;
    }

    set_content_type_from_file(req, filepath);

    // Helpful for frontend updates during development
    httpd_resp_set_hdr(req, "Cache-Control", "no-cache");

    char chunk[SCRATCH_BUFSIZE];
    size_t read_bytes;

    do {
        read_bytes = fread(chunk, 1, sizeof(chunk), fd);
        if (read_bytes > 0) {
            esp_err_t ret = httpd_resp_send_chunk(req, chunk, read_bytes);
            if (ret != ESP_OK) {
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
    while (uri[i] && uri[i] != '?' && i < sizeof(clean_uri) - 1) {
        clean_uri[i] = uri[i];
        i++;
    }
    clean_uri[i] = '\0';

    if (strcmp(clean_uri, "/") == 0) {
        snprintf(filepath, sizeof(filepath), "%s/index.html", server_data->base_path);
        return send_file(req, filepath);
    }

    snprintf(filepath, sizeof(filepath), "%s%s", server_data->base_path, clean_uri);

    if (file_exists(filepath)) {
        return send_file(req, filepath);
    }

    // SPA fallback: for non-asset routes, return index.html
    if (strncmp(clean_uri, "/assets/", 8) != 0 && strchr(clean_uri, '.') == NULL) {
        snprintf(filepath, sizeof(filepath), "%s/index.html", server_data->base_path);
        return send_file(req, filepath);
    }

    httpd_resp_send_err(req, HTTPD_404_NOT_FOUND, "File not found");
    return ESP_FAIL;
}

void srv_send_packet(uint8_t * packet, int size)
{
    if (ws_client_fd < 0) return;

    httpd_ws_frame_t frame = {
        .type = HTTPD_WS_TYPE_TEXT,
        .payload = (uint8_t *)packet,
        .len = size
    };

    esp_err_t ret = httpd_ws_send_frame_async(
        s_server,
        ws_client_fd,
        &frame
    );

    if (ret != ESP_OK) {
        ESP_LOGE(TAG, "WS send failed: %s", esp_err_to_name(ret));
        httpd_sess_trigger_close(s_server, ws_client_fd);
        ws_client_fd = -1;
    }
}
static esp_err_t ws_handler(httpd_req_t *req)
{
    ESP_LOGI(TAG, "WS handler called, method=%d", req->method);
    if (req->method == HTTP_GET) {
        ESP_LOGI(TAG, "WebSocket handshake done");
        int new_fd = httpd_req_to_sockfd(req);
        if (ws_client_fd >= 0 && ws_client_fd != new_fd && s_server != NULL) {
            ESP_LOGI(TAG, "Closing previous WS client fd=%d", ws_client_fd);
            httpd_sess_trigger_close(s_server, ws_client_fd);
        }
        ws_client_fd = new_fd;
        return ESP_OK;
    }

    // httpd_ws_frame_t ws_pkt;
    // memset(&ws_pkt, 0, sizeof(ws_pkt));

    // ws_pkt.type = HTTPD_WS_TYPE_TEXT;

    // // First get frame length
    // esp_err_t ret = httpd_ws_recv_frame(req, &ws_pkt, 0);
    // if (ret != ESP_OK) {
    //     ESP_LOGE(TAG, "ws recv failed");
    //     return ret;
    // }

    // if (ws_pkt.len) {
    //     ws_pkt.payload = malloc(ws_pkt.len + 1);
    //     if (!ws_pkt.payload) {
    //         ESP_LOGE(TAG, "malloc failed");
    //         return ESP_ERR_NO_MEM;
    //     }

    //     ret = httpd_ws_recv_frame(req, &ws_pkt, ws_pkt.len);
    //     if (ret != ESP_OK) {
    //         free(ws_pkt.payload);
    //         return ret;
    //     }

    //     ((char*)ws_pkt.payload)[ws_pkt.len] = 0;

    //     ESP_LOGI(TAG, "WS Received: %s", (char*)ws_pkt.payload);

    //     // Echo message back
    //     httpd_ws_send_frame(req, &ws_pkt);

    //     free(ws_pkt.payload);
    // }

    return ESP_OK;
}

static httpd_handle_t start_webserver(void)
{
    static file_server_data_t server_data;
    memset(&server_data, 0, sizeof(server_data));
    strlcpy(server_data.base_path, "/spiffs", sizeof(server_data.base_path));

    httpd_config_t config = HTTPD_DEFAULT_CONFIG();
    config.uri_match_fn = httpd_uri_match_wildcard;
    httpd_handle_t server = NULL;

    if (httpd_start(&server, &config) == ESP_OK) {
        httpd_uri_t ws_uri = {
            .uri       = "/ws",
            .method    = HTTP_GET,
            .handler   = ws_handler,
            .user_ctx  = NULL,
            .is_websocket = true
        };
        httpd_register_uri_handler(server, &ws_uri);
        httpd_uri_t root = {
            .uri = "/*",
            .method = HTTP_GET,
            .handler = root_get_handler,
            .user_ctx = &server_data
        };
        httpd_register_uri_handler(server, &root);
        ESP_LOGI(TAG, "HTTP server started");
        return server;
    }

    ESP_LOGE(TAG, "Failed to start HTTP server");
    return NULL;
}

static void stop_webserver(void)
{
    if (s_server) {
        httpd_stop(s_server);
        s_server = NULL;
        ESP_LOGI(TAG, "HTTP server stopped");
    }
}



static void wifi_event_handler(void *arg,
                               esp_event_base_t event_base,
                               int32_t event_id,
                               void *event_data)
{
    if (event_base == WIFI_EVENT && event_id == WIFI_EVENT_STA_START) {
        ESP_LOGI(TAG, "Wi-Fi started, connecting...");
        esp_wifi_connect();
    }
    else if (event_base == WIFI_EVENT && event_id == WIFI_EVENT_STA_DISCONNECTED) {
        ESP_LOGW(TAG, "Wi-Fi disconnected");

        stop_webserver();

        if (s_retry_count < MAX_RETRY_COUNT) {
            esp_wifi_connect();
            s_retry_count++;
            ESP_LOGI(TAG, "Retrying connection (%d/%d)", s_retry_count, MAX_RETRY_COUNT);
        } else {
            xEventGroupSetBits(s_wifi_event_group, WIFI_FAIL_BIT);
            ESP_LOGE(TAG, "Max reconnect attempts reached");
        }
    }
    else if (event_base == IP_EVENT && event_id == IP_EVENT_STA_GOT_IP) {
        ip_event_got_ip_t *event = (ip_event_got_ip_t *)event_data;

        ESP_LOGI(TAG, "Got IP: " IPSTR, IP2STR(&event->ip_info.ip));
        s_retry_count = 0;
        xEventGroupSetBits(s_wifi_event_group, WIFI_CONNECTED_BIT);

        if (!s_server) {
           s_server = start_webserver();
        }
    }
}

static void wifi_init_station(void)
{
    s_wifi_event_group = xEventGroupCreate();

    ESP_ERROR_CHECK(esp_netif_init());
    ESP_ERROR_CHECK(esp_event_loop_create_default());
    esp_netif_create_default_wifi_sta();

    wifi_init_config_t cfg = WIFI_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_wifi_init(&cfg));

    ESP_ERROR_CHECK(esp_event_handler_register(
        WIFI_EVENT, ESP_EVENT_ANY_ID, &wifi_event_handler, NULL));
    ESP_ERROR_CHECK(esp_event_handler_register(
        IP_EVENT, IP_EVENT_STA_GOT_IP, &wifi_event_handler, NULL));

    wifi_config_t wifi_config = {
        .sta = {
            .ssid = CONFIG_WIFI_SSID,
            .password = CONFIG_WIFI_PASSWORD,
            .threshold.authmode = WIFI_AUTH_WPA2_PSK,
        },
    };

    ESP_ERROR_CHECK(esp_wifi_set_mode(WIFI_MODE_STA));
    ESP_ERROR_CHECK(esp_wifi_set_config(WIFI_IF_STA, &wifi_config));
    ESP_ERROR_CHECK(esp_wifi_start());

    ESP_LOGI(TAG, "wifi_init_sta finished");
}

void init_server(void)
{
    esp_err_t ret = nvs_flash_init();
    if (ret == ESP_ERR_NVS_NO_FREE_PAGES || ret == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        ESP_ERROR_CHECK(nvs_flash_erase());
        ret = nvs_flash_init();
    }
    ESP_ERROR_CHECK(ret);
    ESP_ERROR_CHECK(mount_spiffs("/spiffs"));
    wifi_init_station();

    EventBits_t bits = xEventGroupWaitBits(
        s_wifi_event_group,
        WIFI_CONNECTED_BIT | WIFI_FAIL_BIT,
        pdFALSE,
        pdFALSE,
        portMAX_DELAY
    );

    if (bits & WIFI_CONNECTED_BIT) {
        ESP_LOGI(TAG, "Connected to Wi-Fi");
    } else if (bits & WIFI_FAIL_BIT) {
        ESP_LOGE(TAG, "Failed to connect to Wi-Fi");
    } else {
        ESP_LOGW(TAG, "Unexpected event");
    }
}