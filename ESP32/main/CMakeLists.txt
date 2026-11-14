idf_component_register(SRCS "i2c_controller.c" "fpga_configurator.c" "probe_manager.c" "user_cmd_manager.c" "wifi_manager.c" "wifi_provisioner.c" "control.c" "dvp.c" "main.c" "packetizer.c" "server.c" "keep_alive.c" 
                    REQUIRES esp_driver_cam esp_http_server esp_netif esp_wifi nvs_flash spiffs esp_driver_spi esp_driver_gpio esp_timer esp_driver_i2c esp_partition
                    INCLUDE_DIRS ".")
spiffs_create_partition_image(spiffs ../../web/protocol-analyzer-ui/dist FLASH_IN_PROJECT)
esptool_py_flash_to_partition(flash "fpga" "${CMAKE_CURRENT_SOURCE_DIR}/../../FPGA/build/protocol_analyzer.runs/impl_1/protocol_analyzer.bin")