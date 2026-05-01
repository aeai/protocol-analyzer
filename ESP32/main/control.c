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

 spi_device_handle_t handle;
static void blinky( void *pvParameters )
{
    uint8_t led = 0x01;
    bool dir_right = true; 
    while(true)
    {
    vTaskDelay(300 / portTICK_PERIOD_MS);
    uint8_t out = led & 0x0F;

    spi_transaction_t trans3 = {
            .flags = SPI_TRANS_USE_TXDATA,
            .cmd = 0x82,
            .addr = 0x05,
            .length = 32,
            .rxlength = 0,
            .tx_buffer = NULL,
            .rx_buffer = NULL,
            .tx_data[0] = 0,
            .tx_data[1] = 0,
            .tx_data[2] = 0,
            .tx_data[3] = out,
    };

     if (dir_right) {
        if (led == 0x08) {      // reached bit 3: 0000_1000
            dir_right = false;
            led >>= 1;
        } else {
            led <<= 1;
        }
    } else {
        if (led == 0x01) {      // reached bit 0: 0000_0001
            dir_right = true;
            led <<= 1;
        } else {
            led >>= 1;
        }
    }

    ESP_ERROR_CHECK(spi_device_transmit(handle, &trans3));
    }
}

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
        .dummy_bits = 12,
        .input_delay_ns = 0
    };

   
    ESP_ERROR_CHECK(spi_bus_add_device(SPI2_HOST, &devcfg, &handle));
    uint32_t val = 123;
    spi_transaction_t trans = {
            .flags = SPI_TRANS_USE_TXDATA,
            .cmd = 0x82,
            .addr = 0x0C,
            .length = 32,
            .rxlength = 0,
            .tx_buffer = NULL,
            .rx_buffer = NULL,
            .tx_data[0] = 0x01,
            .tx_data[1] = 0x23,
            .tx_data[2] = 0x45,
            .tx_data[3] = 0x67,
    };
    ESP_ERROR_CHECK(spi_device_transmit(handle, &trans));

        spi_transaction_t trans2 = {
            .flags= SPI_TRANS_USE_RXDATA,
            .cmd = 0x41,
            .addr = 0x0C,
            .length = 0,
            .rxlength = 32,
            .tx_buffer = NULL,
            .rx_buffer = NULL
    };
    ESP_ERROR_CHECK(spi_device_transmit(handle, &trans2));


   // printf("%02X ", dataBuffer[i]);
    ESP_LOGI(TAG, "Received: %c %02X %02X %02X %02X" , trans2.rx_data,trans2.rx_data[0],trans2.rx_data[1],trans2.rx_data[2],trans2.rx_data[3]);

    if (xTaskCreate(blinky, "blinky", 4096, NULL, 10, NULL) != pdPASS)
    {
        ESP_LOGE(TAG, "Failed to start blinky");
    }


}

