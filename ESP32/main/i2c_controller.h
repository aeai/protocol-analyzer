#ifndef I2C_CONTROLLER_H_
#define I2C_CONTROLLER_H_ 1
#include <stdint.h>
#include <stdbool.h>
#include "esp_err.h"
#include "driver/i2c_master.h"

void init_i2c_controller(void);
esp_err_t i2c_read_mux_control_register(uint8_t *control_register);
esp_err_t i2c_set_status_leds(bool green, bool blue);
esp_err_t i2c_write_probe(uint8_t channel, uint8_t page, const uint8_t *data, size_t length);
esp_err_t i2c_read_probe(uint8_t channel, uint8_t address, uint8_t *data, size_t length);
esp_err_t i2c_enable_probe_power(uint8_t slot, bool enabled);
esp_err_t i2c_probe_ack_presence(uint8_t channel);
esp_err_t i2c_probe_set_status_leds(uint8_t slot, bool red, bool green, bool blue);
esp_err_t i2c_rewrite_probe_data(uint8_t channel, const uint8_t *data);
#endif