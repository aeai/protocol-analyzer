#include <stdio.h>
#include <inttypes.h>
#include "esp_log.h"
#include "esp_err.h"
#include "esp_heap_caps.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
// #include "freertos/queue.h"
#include "freertos/message_buffer.h"
#include "driver/spi_master.h"
#include "server.h"

#define PIN_CS 10
#define PIN_MISO 13
#define PIN_MOSI 11
#define PIN_SCLK 21
#define CLK_FREQ (1 * 1000 * 1000) // 1Mhz
#define TRANSACTION_QUEUE_LEN 8
#define GR_CONTROL_ADDR 0x0001
#define GR_CONTROL_SET_ADDR 0x0002
#define GR_CONTROL_CLEAR_ADDR 0x0003
#define GR_CONTROL_LED_ADDR 0x0005
#define GR_ACTIVE_CHANNEL_1_SET_ADDR 0x0007
#define GR_ACTIVE_CHANNEL_1_CLEAR_ADDR 0x0008

#define ROUTING_REGISTER_BANK_ADDR 0x0100
#define GC_ANALYZER_COUNT 32
#define ROUTING_DECODER_IO_COUNT 32
#define ROUTING_REGISTER_COUNT ((ROUTING_DECODER_IO_COUNT + 3) / 4)

#define CHANNEL_ADDRESS_OFFSET 2
#define FPGA_FREQ 100000000
#define READ_TIMEOUT_MS 100
typedef enum
{
    CC_NONE = 0,
    CC_WRITE = 0x82,
    CC_READ = 0x41,
    CC_NUM
} control_command_t;
typedef struct
{
    spi_transaction_t transaction;
    QueueHandle_t responseHandle;
} transit_message_t;
static const char *TAG = "Control";

static spi_device_handle_t handle;
static QueueHandle_t transmit_queue;
static uint32_t routing_register[ROUTING_REGISTER_COUNT];

static void SendCommandArray(uint16_t address, uint8_t data[4])
{
    transit_message_t trans = {
        .transaction = {
            .flags = SPI_TRANS_USE_TXDATA,
            .cmd = CC_WRITE,
            .addr = address,
            .length = 32,
            .rxlength = 0,
            .tx_buffer = NULL,
            .rx_buffer = NULL,
            .tx_data[0] = data[0],
            .tx_data[1] = data[1],
            .tx_data[2] = data[2],
            .tx_data[3] = data[3],
        },
        .responseHandle = NULL,
    };
    if (xQueueSend(transmit_queue, &trans, portMAX_DELAY) != pdTRUE)
    {
        ESP_LOGW(TAG, "transmit queue full");
    }
}
static void SendCommandInt(uint16_t address, uint32_t data)
{
    transit_message_t trans = {
        .transaction = {
            .flags = SPI_TRANS_USE_TXDATA,
            .cmd = CC_WRITE,
            .addr = address,
            .length = 32,
            .rxlength = 0,
            .tx_buffer = NULL,
            .rx_buffer = NULL,
            .tx_data[0] = (uint8_t)(data >> 24),
            .tx_data[1] = (uint8_t)(data >> 16),
            .tx_data[2] = (uint8_t)(data >> 8),
            .tx_data[3] = (uint8_t)(data >> 0),
        },
        .responseHandle = NULL,
    };
    if (xQueueSend(transmit_queue, &trans, portMAX_DELAY) != pdTRUE)
    {
        ESP_LOGW(TAG, "transmit queue full");
    }
}
static bool ReadDataArray(uint16_t address, QueueHandle_t responseHandle, uint8_t data[4])
{
    transit_message_t trans = {
        .transaction = {
            .flags = SPI_TRANS_USE_RXDATA,
            .cmd = CC_READ,
            .addr = address,
            .length = 0,
            .rxlength = 32,
            .tx_buffer = NULL,
            .rx_buffer = NULL},
        .responseHandle = responseHandle,
    };
    xQueueReset(responseHandle);
    if (xQueueSend(transmit_queue, &trans, portMAX_DELAY) != pdTRUE)
    {
        ESP_LOGW(TAG, "transmit queue full");
        return false;
    }
    if (xQueueReceive(responseHandle, data, pdMS_TO_TICKS(READ_TIMEOUT_MS)) != pdTRUE)
    {
        ESP_LOGW(TAG, "Read data failed");
        return false;
    }
    return true;
}

static bool ReadDataInt(uint16_t address, QueueHandle_t responseHandle, uint32_t *out)
{
    transit_message_t trans = {
        .transaction = {
            .flags = SPI_TRANS_USE_RXDATA,
            .cmd = CC_READ,
            .addr = address,
            .length = 0,
            .rxlength = 32,
            .tx_buffer = NULL,
            .rx_buffer = NULL},
        .responseHandle = responseHandle,
    };
    xQueueReset(responseHandle);
    if (xQueueSend(transmit_queue, &trans, portMAX_DELAY) != pdTRUE)
    {
        ESP_LOGW(TAG, "transmit queue full");
        return false;
    }
    uint8_t res[4] = {0};
    if (xQueueReceive(responseHandle, res, pdMS_TO_TICKS(READ_TIMEOUT_MS)) != pdTRUE)
    {
        ESP_LOGW(TAG, "Read data failed");
        return false;
    }

    *out = ((uint32_t)res[0] << 24) |
           ((uint32_t)res[1] << 16) |
           ((uint32_t)res[2] << 8) |
           ((uint32_t)res[3] << 0);
    return true;
}

static void blinky(void *pvParameters)
{
    uint8_t led = 0x01;
    bool dir_right = true;
    while (true)
    {
        vTaskDelay(300 / portTICK_PERIOD_MS);
        uint8_t out = led & 0x0F;

        if (dir_right)
        {
            if (led == 0x08)
            { // reached bit 3: 0000_1000
                dir_right = false;
                led >>= 1;
            }
            else
            {
                led <<= 1;
            }
        }
        else
        {
            if (led == 0x01)
            { // reached bit 0: 0000_0001
                dir_right = true;
                led <<= 1;
            }
            else
            {
                led >>= 1;
            }
        }
        SendCommandInt(GR_CONTROL_LED_ADDR, out);
    }
}

static void transmit_task(void *pvParameters)
{
    transit_message_t msg;

    while (true)
    {
        if (xQueueReceive(transmit_queue, &msg.transaction, portMAX_DELAY) == pdTRUE)
        {
            ESP_ERROR_CHECK(spi_device_transmit(handle, &msg.transaction));
            if (msg.transaction.flags == SPI_TRANS_USE_RXDATA && msg.responseHandle != NULL)
            {
                ESP_LOGD(TAG, "Received: %02X %02X %02X %02X", msg.transaction.rx_data[0], msg.transaction.rx_data[1], msg.transaction.rx_data[2], msg.transaction.rx_data[3]);
                if (xQueueSend(msg.responseHandle, &msg.transaction.rx_data, 0) != pdTRUE)
                {
                    ESP_LOGW(TAG, "response queue full");
                }
            }
        }
    }
}

void control_enable_capture(bool enabled)
{
    if (enabled)
    {
        SendCommandInt(GR_CONTROL_SET_ADDR, 0x00000001);
    }
    else
    {
        SendCommandInt(GR_CONTROL_CLEAR_ADDR, 0x00000001);
    }
}

void control_assign_probe_input(uint16_t decoder_input, uint8_t physical_input)
{
    if (decoder_input >= ROUTING_DECODER_IO_COUNT)
    {
        ESP_LOGE(TAG, "Crossbar assignment error, unknown channel: %d", decoder_input);
        abort();
    }
    uint8_t register_addr = decoder_input / 4;
    uint32_t shift = 8u * (decoder_input % 4u);
    uint32_t data = routing_register[register_addr] & ~(0xFFu << shift);
    data = data | ((uint32_t)physical_input << shift);
    SendCommandInt(ROUTING_REGISTER_BANK_ADDR | register_addr, data);
    routing_register[register_addr] = data;
}

void control_enable_channel(uint16_t channel, bool enabled)
{
    if (channel >= GC_ANALYZER_COUNT)
    {
        ESP_LOGE(TAG, "Active channel register overflow! Channel: %d", channel);
        abort();
    }
    uint32_t flag = 1U << channel;
    if (enabled)
    {
        SendCommandInt(GR_ACTIVE_CHANNEL_1_SET_ADDR, flag);
    }
    else
    {
        SendCommandInt(GR_ACTIVE_CHANNEL_1_CLEAR_ADDR, flag);
    }
}
void control_set_uart_baud(uint8_t channel, uint32_t baud)
{
    uint16_t addr = (CHANNEL_ADDRESS_OFFSET + channel) << 8;

    SendCommandInt(addr + 0x05, (FPGA_FREQ / baud));
}
bool control_get_uart_baud(uint8_t channel, QueueHandle_t recieveQueue, uint32_t *baud)
{
    uint16_t addr = (CHANNEL_ADDRESS_OFFSET + channel) << 8;

    return ReadDataInt(addr + 0x05, recieveQueue, baud);
}
bool control_get_uart_auto_baud(uint8_t channel, QueueHandle_t recieveQueue, uint32_t *baud)
{
    uint16_t addr = (CHANNEL_ADDRESS_OFFSET + channel) << 8;

    return ReadDataInt(addr + 0x04, recieveQueue, baud);
}
void control_reset_uart_auto_baud(uint8_t channel)
{
    uint16_t addr = (CHANNEL_ADDRESS_OFFSET + channel) << 8;

    SendCommandInt(addr + 0x04, 0);
}

void control_set_uart_config(uint8_t channel,
                             uint8_t data_bits,
                             bool parity_enabled,
                             bool two_stop_bits,
                             bool manual_baud_control)
{
    uint16_t addr = (CHANNEL_ADDRESS_OFFSET + channel) << 8;
    uint32_t settings = 0;
    settings |= ((uint32_t)two_stop_bits & 0x01u) << 0;
    settings |= ((uint32_t)parity_enabled & 0x01u) << 1;
    settings |= ((uint32_t)(data_bits - 1) & 0x0Fu) << 2; // FPGA quirk it cheaper to do do the -1 here
    settings |= ((uint32_t)manual_baud_control & 0x01u) << 6;
    SendCommandInt(addr + 0x01, settings);
}

bool control_get_control_register(QueueHandle_t recieveQueue, uint8_t reg[4])
{
    // reg[0] = 0xCF;
    return ReadDataArray(GR_CONTROL_ADDR, recieveQueue, reg);
}
void init_control(void)
{
    memset(routing_register, 0xff, sizeof(routing_register));
    spi_bus_config_t buscfg = {
        .sclk_io_num = PIN_SCLK,
        .mosi_io_num = PIN_MOSI,
        .miso_io_num = PIN_MISO,
        .quadwp_io_num = -1,
        .quadhd_io_num = -1,
        .max_transfer_sz = 32 // maximum transfer size TODO:TBD
    };
    ESP_ERROR_CHECK(spi_bus_initialize(SPI2_HOST, &buscfg, SPI_DMA_CH_AUTO));

    spi_device_interface_config_t devcfg = {
        .command_bits = 8,
        .address_bits = 16,
        .clock_speed_hz = CLK_FREQ,
        .mode = 0, // SPI mode 0
        .spics_io_num = PIN_CS,
        .queue_size = 1,
        .flags = SPI_DEVICE_HALFDUPLEX,
        .dummy_bits = 12,
        .input_delay_ns = 0};

    ESP_ERROR_CHECK(spi_bus_add_device(SPI2_HOST, &devcfg, &handle));
    transmit_queue = xQueueCreate(TRANSACTION_QUEUE_LEN, sizeof(transit_message_t));
    if (xTaskCreate(transmit_task, "transmit_task", 4096, NULL, 10, NULL) != pdPASS)
    {
        ESP_LOGE(TAG, "Failed to start transmit_task");
    }
    if (xTaskCreate(blinky, "blinky", 4096, NULL, 10, NULL) != pdPASS)
    {
        ESP_LOGE(TAG, "Failed to start blinky");
    }
}
