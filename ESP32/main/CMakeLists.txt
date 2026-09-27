idf_component_register(SRCS "probe_manager.c" "user_cmd_manager.c" "wifi_manager.c" "wifi_provisioner.c" "control.c" "dvp.c" "main.c" "packetizer.c" "server.c" "keep_alive.c" "wifi_manager.c" "wifi_provisioner.c" "user_cmd_manager.c"
                    REQUIRES esp_driver_cam esp_http_server esp_netif esp_wifi nvs_flash spiffs esp_driver_spi esp_driver_gpio esp_timer esp_driver_i2c
                    INCLUDE_DIRS ".")
spiffs_create_partition_image(spiffs ../../web/protocol-analyzer-ui/dist FLASH_IN_PROJECT)