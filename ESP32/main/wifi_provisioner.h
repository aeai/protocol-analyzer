#ifndef WIFI_PROVISIONER_H_
#define WIFI_PROVISIONER_H_ 1

void init_wifi_provisioner(void);
esp_err_t deinit_wifi_provisioner(void);
esp_err_t wifi_provisioner_start_ble(void);
esp_err_t wifi_provisioner_is_provisioned(bool *provisioned);
esp_err_t wifi_provisioner_reset_credentials(void);
#endif
