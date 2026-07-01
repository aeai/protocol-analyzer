#include <esp_err.h>
#include "esp_event.h"
#include "esp_log.h"
#include "esp_mac.h"
#include "esp_wifi.h"
#include <network_provisioning/manager.h>
#include "network_provisioning/scheme_ble.h"
static const char *TAG = "wifi_prov";
static bool s_initialized = false;

static void get_service_name(char *service_name, size_t max_len)
{
    uint8_t mac[6] = {0};

    ESP_ERROR_CHECK(esp_wifi_get_mac(WIFI_IF_STA, mac));

    snprintf(service_name,
             max_len,
             "ANALYZER_%02X%02X%02X",
             mac[3],
             mac[4],
             mac[5]);
}

static void provisioner_event_handler(void *arg,
                                      esp_event_base_t event_base,
                                      int32_t event_id,
                                      void *event_data)
{
    if (event_base != NETWORK_PROV_EVENT)
    {
        return;
    }

    switch (event_id)
    {
    case NETWORK_PROV_START:
        ESP_LOGI(TAG, "Provisioning started");
        break;

    case NETWORK_PROV_WIFI_CRED_RECV:
    {
        wifi_sta_config_t *wifi_sta_cfg = (wifi_sta_config_t *)event_data;

        ESP_LOGI(TAG, "Received Wi-Fi credentials");
        ESP_LOGI(TAG, "SSID: %s", (const char *)wifi_sta_cfg->ssid);

        break;
    }

    case NETWORK_PROV_WIFI_CRED_FAIL:
    {
        network_prov_wifi_sta_fail_reason_t *reason =
            (network_prov_wifi_sta_fail_reason_t *)event_data;

        if (*reason == NETWORK_PROV_WIFI_STA_AUTH_ERROR)
        {
            ESP_LOGW(TAG, "Provisioning failed: Wi-Fi authentication error");
        }
        else
        {
            ESP_LOGW(TAG, "Provisioning failed: Wi-Fi AP not found");
        }

        break;
    }

    case NETWORK_PROV_WIFI_CRED_SUCCESS:
        ESP_LOGI(TAG, "Provisioning successful");
        break;

    case NETWORK_PROV_END:
        ESP_LOGI(TAG, "Provisioning ended");

        esp_err_t err = network_prov_mgr_deinit();
        if (err != ESP_OK)
        {
            ESP_LOGE(TAG, "network_prov_mgr_deinit failed: %s", esp_err_to_name(err));
        }
        else
        {
            s_initialized = false;
        }

        break;

    default:
        break;
    }
}

esp_err_t init_wifi_provisioner(void)
{
    network_prov_mgr_config_t prov_config = {
        .scheme = network_prov_scheme_ble,
        .scheme_event_handler = NETWORK_PROV_SCHEME_BLE_EVENT_HANDLER_FREE_BTDM,
        .app_event_handler = NETWORK_PROV_EVENT_HANDLER_NONE,
        .network_prov_wifi_conn_cfg = {
            .wifi_conn_attempts = 5,
        },
    };

    ESP_ERROR_CHECK(network_prov_mgr_init(prov_config));

    ESP_ERROR_CHECK(
        esp_event_handler_register(
            NETWORK_PROV_EVENT,
            ESP_EVENT_ANY_ID,
            &provisioner_event_handler,
            NULL));

    s_initialized = true;
    return ESP_OK;
}

esp_err_t deinit_wifi_provisioner(void)
{
    if (!s_initialized)
    {
        return ESP_OK;
    }

    ESP_ERROR_CHECK_WITHOUT_ABORT(
        esp_event_handler_unregister(
            NETWORK_PROV_EVENT,
            ESP_EVENT_ANY_ID,
            &provisioner_event_handler));

    esp_err_t err = network_prov_mgr_deinit();

    if (err == ESP_OK)
    {
        s_initialized = false;
    }

    return err;
}

esp_err_t wifi_provisioner_is_provisioned(bool *provisioned)
{
    if (!provisioned)
    {
        return ESP_ERR_INVALID_ARG;
    }

    if (!s_initialized)
    {
        ESP_LOGE(TAG, "Wifi provisioner not initialized!");
        abort();
    }

    return network_prov_mgr_is_wifi_provisioned(provisioned);
}

esp_err_t wifi_provisioner_reset_credentials(void)
{
    if (!s_initialized)
    {
        ESP_LOGE(TAG, "Wifi provisioner not initialized!");
        abort();
    }

    ESP_LOGW(TAG, "Resetting stored Wi-Fi provisioning credentials");

    return network_prov_mgr_reset_wifi_provisioning();
}

esp_err_t wifi_provisioner_start_ble(void)
{
    if (!s_initialized)
    {
        ESP_LOGE(TAG, "Wifi provisioner not initialized!");
        abort();
    }

    char service_name[32];
    get_service_name(service_name, sizeof(service_name));

    // X25519 + AES-CTR + Proof of Possession. TODO: don't hardcode this
    const char *pop = "qS2CL8kk12";

    network_prov_security_t security = NETWORK_PROV_SECURITY_1;

    // Security 1
    network_prov_security1_params_t *sec_params =
        (network_prov_security1_params_t *)pop;

    ESP_LOGI(TAG, "Starting BLE provisioning");
    ESP_LOGI(TAG, "BLE service name: %s", service_name);
    ESP_LOGI(TAG, "Proof of Possession: %s", pop);

    // for QR code
    ESP_LOGI(TAG,
             "QR payload: "
             "{\"ver\":\"v1\",\"name\":\"%s\",\"pop\":\"%s\",\"transport\":\"ble\",\"network\":\"wifi\"}",
             service_name,
             pop);

    return network_prov_mgr_start_provisioning(
        security,
        (const void *)sec_params,
        service_name,
        NULL);
}