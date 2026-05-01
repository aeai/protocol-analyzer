#include <stdio.h>
#include <inttypes.h>
#include "esp_log.h"
#include "esp_err.h"
#include "esp_heap_caps.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/message_buffer.h"
#include "driver/spi_master.h"

#define PIN_CS 10
#define PIN_MISO 13
#define PIN_MOSI 11
#define PIN_SCLK 12
#define CLK_FREQ         (1*1000*1000) //1Mhz

static const char *TAG = "Control";
void init_control()
{
    spi_bus_config_t buscfg = {
        .sclk_io_num = PIN_SCLK,
        .mosi_io_num = PIN_MOSI,
        .miso_io_num = PIN_MISO,
        .quadwp_io_num = -1,
        .quadhd_io_num = -1,
        .max_transfer_sz = 32 //maximum transfer size TODO:TBD
    };
    ESP_ERROR_CHECK(spi_bus_initialize(SPI2_HOST, &buscfg, SPI_DMA_CH_AUTO));


    spi_device_interface_config_t devcfg = {
        .command_bits = 8,
        .address_bits = 8,
        .clock_speed_hz = CLK_FREQ,
        .mode = 0,          //SPI mode 0
        .spics_io_num = PIN_CS,
        .queue_size = 1,
        .flags = SPI_DEVICE_HALFDUPLEX,
        .dummy_bits = 3,
       // .pre_cb = cs_high,
       // .post_cb = cs_low,
        .input_delay_ns = 0
    };

    spi_device_handle_t handle;
    ESP_ERROR_CHECK(spi_bus_add_device(SPI2_HOST, &devcfg, &handle));
    uint32_t val = 123;
    spi_transaction_t trans = {
           // .flags = SPI_TRANS_USE_TXDATA,
           .flags= SPI_TRANS_USE_RXDATA,
            .cmd = 45,
            .addr = 12,
            .length = 0,
            .rxlength = 8,
            .tx_buffer = NULL
           // .tx_data[0] = 31
    };
    ESP_ERROR_CHECK(spi_device_transmit(handle, &trans));
   // printf("%02X ", dataBuffer[i]);
    ESP_LOGI(TAG, "Received: %c %02X %02X %02X %02X" , trans.rx_data,trans.rx_data[0],trans.rx_data[1],trans.rx_data[2],trans.rx_data[3]);
}