#ifndef CONTROL_H_
#define CONTROL_H_ 1
#include "freertos/FreeRTOS.h"
#include "freertos/queue.h"

void init_control();
void control_get_control_register();
void control_enable_capture(bool enabled);
void control_set_uart_baud(uint8_t channel, uint32_t baud);
void control_get_uart_baud(uint8_t channel, QueueHandle_t recieveQueue, uint32_t *baud);
void control_set_uart_config(uint8_t channel, uint8_t data_bits, bool parity_enabled, bool two_stop_bits, bool manual_baud_control);
void control_enable_channel(uint16_t channel, bool enabled);
#endif