#ifndef WIFI_MANAGER_H_
#define WIFI_MANAGER_H_ 1

typedef void (*wifi_connected_cb_t)(void *ctx);
typedef void (*wifi_disconnected_cb_t)(void *ctx);
typedef struct
{
    wifi_connected_cb_t on_connected;
    wifi_disconnected_cb_t on_disconnected;
    void *ctx;
} wifi_callbacks_t;

void init_wifi_manager(const wifi_callbacks_t *callbacks);
esp_err_t wifi_manager_start_station_from_saved_credentials(void);
#endif
