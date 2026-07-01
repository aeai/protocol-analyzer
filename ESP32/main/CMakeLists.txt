idf_component_register(SRCS "wifi_manager.c" "wifi_provisioner.c" "control.c" "dvp.c" "main.c" "packetizer.c" "server.c" "wifi_manager.c" "wifi_provisioner.c"
                    REQUIRES esp_driver_cam esp_http_server esp_netif esp_wifi nvs_flash spiffs esp_driver_spi esp_driver_gpio
                    INCLUDE_DIRS ".")
spiffs_create_partition_image(spiffs ../../web/protocol-analyzer-ui/dist FLASH_IN_PROJECT)