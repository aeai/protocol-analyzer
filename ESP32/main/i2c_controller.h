#ifndef I2C_CONTROLLER_H_
#define I2C_CONTROLLER_H_ 1
#include <stdint.h>
#include <stdbool.h>
#include "esp_err.h"

void init_i2c_controller(void);
esp_err_t i2c_mux_select(uint8_t channel);
esp_err_t i2c_mux_deselect_all(void);
esp_err_t i2c_read_mux_control_register(uint8_t *control_register);
esp_err_t i2c_set_status_leds(bool green, bool blue);
#endif