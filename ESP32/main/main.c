#include "esp_log.h"
#include "esp_err.h"
#include "server.h"
#include "dvp.h"
#include "packetizer.h"
#include "control.h"
#include "wifi_manager.h"
#include "wifi_provisioner.h"
#include "user_cmd_manager.h"
#include "probe_manager.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "nvs_flash.h"
#include <nvs.h>
#include "driver/gpio.h"

static const char *TAG = "MAIN";
#define WIFI_BUTTON_GPIO GPIO_NUM_48
#define LED_STATUS_RED GPIO_NUM_47
#define LED_STATUS_GREEN GPIO_NUM_21

static void init_nvs(void)
{
    esp_err_t ret = nvs_flash_init();
    if (ret == ESP_ERR_NVS_NO_FREE_PAGES || ret == ESP_ERR_NVS_NEW_VERSION_FOUND)
    {
        ESP_ERROR_CHECK(nvs_flash_erase());
        ret = nvs_flash_init();
    }
    ESP_ERROR_CHECK(ret);
}
static void setStatusLeds(bool red, bool green)
{
    gpio_set_level(LED_STATUS_GREEN, green ? 1 : 0);
    gpio_set_level(LED_STATUS_RED, red ? 1 : 0);
}
static void on_wifi_connected(void *ctx)
{
    ESP_LOGI(TAG, "Wi-Fi connected callback");
    setStatusLeds(false, true);
    server_start();
}

static void on_wifi_disconnected(void *ctx)
{
    ESP_LOGW(TAG, "Wi-Fi disconnected callback");

    server_stop();
}
static void initStatusLeds(void)
{
    gpio_config_t led_conf = {
        .pin_bit_mask =
            (1ULL << LED_STATUS_GREEN) |
            (1ULL << LED_STATUS_RED),
        .mode = GPIO_MODE_OUTPUT,
        .pull_up_en = GPIO_PULLUP_DISABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type = GPIO_INTR_DISABLE,
    };

    ESP_ERROR_CHECK(gpio_config(&led_conf));
    setStatusLeds(false, false);
}

static bool checkWifiButton(void)
{
    gpio_config_t io_conf = {
        .pin_bit_mask = 1ULL << WIFI_BUTTON_GPIO,
        .mode = GPIO_MODE_INPUT,
        .pull_up_en = GPIO_PULLUP_ENABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type = GPIO_INTR_DISABLE,
    };

    ESP_ERROR_CHECK(gpio_config(&io_conf));

    // Initial state: all off
    vTaskDelay(pdMS_TO_TICKS(20));

    if (gpio_get_level(WIFI_BUTTON_GPIO) != 0)
    {
        return false;
    }

    vTaskDelay(pdMS_TO_TICKS(50));

    if (gpio_get_level(WIFI_BUTTON_GPIO) == 0)
    {
        setStatusLeds(true, false);
        return true;
    }
    return false;
}
static void onDataRecivedFromClient(uint8_t *packet, int size)
{
    ucmd_issue_command(packet, size);
}
void app_main(void)
{
    bool provisioned = false;

    ESP_LOGI(TAG, "Main started");
    ESP_LOGI(TAG, "Core: %d", xPortGetCoreID());

    initStatusLeds();
    init_user_cmd_manager();
    bool force_provisioning = checkWifiButton();

    init_nvs();
    init_dvp();

    wifi_callbacks_t wifi_callbacks = {
        .on_connected = on_wifi_connected,
        .on_disconnected = on_wifi_disconnected,
        .ctx = NULL,
    };
    init_wifi_manager(&wifi_callbacks);
    init_wifi_provisioner();

    init_server();
    server_set_data_receive(&onDataRecivedFromClient);
    init_packetizer();
    init_control();
    // force_provisioning = gpio_get_level(WIFI_BUTTON_GPIO);
    if (force_provisioning)
    {
        ESP_LOGW(TAG, "Provisioning button pressed");

        ESP_ERROR_CHECK(wifi_provisioner_reset_credentials());
        provisioned = false;
    }
    else
    {
        ESP_ERROR_CHECK(wifi_provisioner_is_provisioned(&provisioned));
    }

    if (!provisioned)
    {
        ESP_LOGI(TAG, "Device is not provisioned, starting BLE provisioning");
        ESP_ERROR_CHECK(wifi_provisioner_start_ble());
    }
    else
    {
        ESP_LOGI(TAG, "Device is already provisioned");
        ESP_ERROR_CHECK(deinit_wifi_provisioner());
        ESP_ERROR_CHECK(wifi_manager_start_station_from_saved_credentials());
    }
    init_probe_manager();
    probe_transmit();
    while (true) // we can remove this after we start the other tasks
    {
        // ESP_LOGI(TAG, " Value: %d", gpio_get_level(WIFI_BUTTON_GPIO));
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}