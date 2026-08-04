#include <stdio.h>
#include <inttypes.h>
#include "esp_log.h"
#include "esp_err.h"
#include "esp_heap_caps.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "freertos/message_buffer.h"
#include "user_cmd_manager.h"
#include "control.h"
#include "server.h"
#include "packetizer.h"

#define COMMAND_QUEUE_LEN 8
#define RECEIVE_QUEUE_LEN 4
#define COMMAND_RESPONSE_MARKER 0xCF

#define CHANNEL_MAX 32
#define STANDARD_PROBE_UART_PAIRS 2
#define STANDARD_PROBE_I2C_CHANNELS 2
#define STANDARD_PROBE_UART_RECORD_SIZE 8
#define STANDARD_PROBE_I2C_RECORD_SIZE 2
#define STANDARD_PROBE_UART_OFFSET 2
#define STANDARD_PROBE_I2C_OFFSET \
    (STANDARD_PROBE_UART_OFFSET + STANDARD_PROBE_UART_PAIRS * STANDARD_PROBE_UART_RECORD_SIZE)
#define STANDARD_PROBE_CMD_SIZE \
    (STANDARD_PROBE_I2C_OFFSET + STANDARD_PROBE_I2C_CHANNELS * STANDARD_PROBE_I2C_RECORD_SIZE)

#define UART_FLAG_RX_ENABLED 0x01
#define UART_FLAG_TX_ENABLED 0x02
#define UART_FLAG_TWO_STOP_BITS 0x04
#define UART_FLAG_PARITY_ENABLED 0x08
#define UART_FLAG_MANUAL_BAUD 0x10
#define I2C_FLAG_ENABLED 0x01

typedef enum
{
    UCMD_CAPTURE_SET = 1,
    UCMD_GET_CONTROL_REGISTER,
    UCMD_QUERY_PROBES,
    UCMD_SET_STANDARD_PROBE,
    UCMD_NUM,
} command_t;
typedef enum
{
    UCMDR_CONTROL_REGISTER = 1,
    UCMDR_PROBE_ATTACHED = 2,
    UCMDR_NUM,
} command_response_t;
typedef struct
{
    uint8_t rx_channel;
    uint8_t tx_channel;
    uint8_t flags;
    uint8_t data_bits;
    uint32_t baud;
} uart_pair_config_t;

typedef struct
{
    uint8_t channel;
    uint8_t flags;
} i2c_channel_config_t;

typedef struct
{
    command_t type;

    union
    {
        struct
        {
            bool enabled;
        } capture_set;
        struct
        {
            uint32_t baud;
            uint8_t data_bits;
            uint8_t stop_bits;
            uint8_t parity;
        } uart_config_set;
        struct
        {
            uint8_t slot;
            uart_pair_config_t uart[STANDARD_PROBE_UART_PAIRS];
            i2c_channel_config_t i2c[STANDARD_PROBE_I2C_CHANNELS];
        } standard_probe_set;
    };
} analyzer_command_t;

static QueueHandle_t command_queue;
static QueueHandle_t receive_queue;
static const char *TAG = "USER";

static void send_control_register(void)
{
    uint8_t reg[6];
    reg[0] = COMMAND_RESPONSE_MARKER;
    reg[1] = UCMDR_CONTROL_REGISTER;
    control_get_control_register(receive_queue, &reg[2]);

    server_send_packet(reg, 6);
}

static void send_probe_privisional(void)
{
    uint8_t reg[26];
    reg[0] = COMMAND_RESPONSE_MARKER;
    reg[1] = UCMDR_PROBE_ATTACHED;
    reg[2] = 2; // slot
    reg[3] = 1; // probe type
    // uuid
    reg[4] = 0xc2;
    reg[5] = 0xff;
    reg[6] = 0xbc;
    reg[7] = 0x3a;
    reg[8] = 0xbc;
    reg[9] = 0x80;
    reg[10] = 0x4d;
    reg[11] = 0x83;
    reg[12] = 0xa3;
    reg[13] = 0x07;
    reg[14] = 0x34;
    reg[15] = 0xc9;
    reg[16] = 0x21;
    reg[17] = 0xe5;
    reg[18] = 0x4e;
    reg[19] = 0x63;
    // channels
    reg[20] = 0;
    reg[21] = 0xFF;
    reg[22] = 0xFF;
    reg[23] = 0xFF;
    reg[24] = 2;
    reg[25] = 0xFF;
    server_send_packet(reg, 26);
}
static void set_channel_state(uint8_t channel, bool enabled)
{
    if (channel >= CHANNEL_MAX)
    {
        return;
    }
    control_enable_channel(channel, enabled);
}

static void apply_uart_pair(uint8_t bank, const uart_pair_config_t *cfg)
{
    bool manual_baud = (cfg->flags & UART_FLAG_MANUAL_BAUD) != 0;

    control_set_uart_config(bank,
                            cfg->data_bits,
                            (cfg->flags & UART_FLAG_PARITY_ENABLED) != 0,
                            (cfg->flags & UART_FLAG_TWO_STOP_BITS) != 0,
                            manual_baud);

    if (manual_baud && cfg->baud != 0)
    {
        control_set_uart_baud(bank, cfg->baud);
    }

    set_channel_state(cfg->rx_channel, (cfg->flags & UART_FLAG_RX_ENABLED) != 0);
    set_channel_state(cfg->tx_channel, (cfg->flags & UART_FLAG_TX_ENABLED) != 0);
}

static void apply_standard_probe(const analyzer_command_t *cmd)
{
    for (int i = 0; i < STANDARD_PROBE_UART_PAIRS; i++)
    {
        apply_uart_pair((uint8_t)i, &cmd->standard_probe_set.uart[i]);
    }
    for (int i = 0; i < STANDARD_PROBE_I2C_CHANNELS; i++)
    {
        const i2c_channel_config_t *cfg = &cmd->standard_probe_set.i2c[i];
        set_channel_state(cfg->channel, (cfg->flags & I2C_FLAG_ENABLED) != 0);
    }
}

static void user_cmd_task(void *arg)
{
    analyzer_command_t cmd;
    while (true)
    {
        if (xQueueReceive(command_queue, &cmd, portMAX_DELAY) == pdTRUE)
        {
            switch (cmd.type)
            {
            case UCMD_CAPTURE_SET:
                packetizer_set_capture_active(cmd.capture_set.enabled);
                // control_set_uart_config(0, 8, false, false, true);
                // control_set_uart_baud(0, 115200);
                // control_enable_channel(0, cmd.capture_set.enabled);
                // control_enable_channel(2, cmd.capture_set.enabled);
                control_enable_capture(cmd.capture_set.enabled);
                send_control_register();
                ESP_LOGI(TAG, "Set capture to %d", cmd.capture_set.enabled ? 1 : 0);
                break;
            case UCMD_GET_CONTROL_REGISTER:
                send_control_register();
                ESP_LOGI(TAG, "Send control register");
                break;
            case UCMD_QUERY_PROBES:
                send_probe_privisional();
                ESP_LOGI(TAG, "Query probes");
                break;
            case UCMD_SET_STANDARD_PROBE:
                apply_standard_probe(&cmd);
                ESP_LOGI(TAG, "Applied standard probe in slot %d", cmd.standard_probe_set.slot);
                break;
            default:
                break;
            }
        }
    }
}
void ucmd_issue_command(uint8_t *buffer, int length)
{
    analyzer_command_t cmd;
    uint8_t type = buffer[0];
    if (type != 0 && type < UCMD_NUM)
    {
        cmd.type = type;
    }
    else
    {
        ESP_LOGE(TAG, "Unknown command: %d", type);
        return;
    }
    switch (cmd.type)
    {
    case UCMD_CAPTURE_SET:
        cmd.capture_set.enabled = buffer[1] != 0;
        ESP_LOGI(TAG, "QUEUE Set capture to %d", cmd.capture_set.enabled ? 1 : 0);
        break;
    case UCMD_GET_CONTROL_REGISTER:
        ESP_LOGI(TAG, "QUEUE get control register");
        break;
    case UCMD_QUERY_PROBES:
        ESP_LOGI(TAG, "QUEUE query probes");
        break;
    case UCMD_SET_STANDARD_PROBE:
        if (length < STANDARD_PROBE_CMD_SIZE)
        {
            ESP_LOGE(TAG, "Standard probe command too short: %d", length);
            return;
        }
        cmd.standard_probe_set.slot = buffer[1];
        for (int i = 0; i < STANDARD_PROBE_UART_PAIRS; i++)
        {
            const uint8_t *rec = &buffer[STANDARD_PROBE_UART_OFFSET + i * STANDARD_PROBE_UART_RECORD_SIZE];
            cmd.standard_probe_set.uart[i].rx_channel = rec[0];
            cmd.standard_probe_set.uart[i].tx_channel = rec[1];
            cmd.standard_probe_set.uart[i].flags = rec[2];
            cmd.standard_probe_set.uart[i].data_bits = rec[3];
            cmd.standard_probe_set.uart[i].baud = ((uint32_t)rec[4] << 24) |
                                                  ((uint32_t)rec[5] << 16) |
                                                  ((uint32_t)rec[6] << 8) |
                                                  ((uint32_t)rec[7] << 0);
        }
        for (int i = 0; i < STANDARD_PROBE_I2C_CHANNELS; i++)
        {
            const uint8_t *rec = &buffer[STANDARD_PROBE_I2C_OFFSET + i * STANDARD_PROBE_I2C_RECORD_SIZE];
            cmd.standard_probe_set.i2c[i].channel = rec[0];
            cmd.standard_probe_set.i2c[i].flags = rec[1];
        }
        ESP_LOGI(TAG, "QUEUE set standard probe in slot %d", cmd.standard_probe_set.slot);
        break;
    default:
        ESP_LOGE(TAG, "Failed to parse command");
        return;
    }
    if (xQueueSend(command_queue, &cmd, 0) != pdTRUE)
    {
        ESP_LOGW(TAG, "Command queue full");
    }
}
void init_user_cmd_manager()
{
    command_queue = xQueueCreate(COMMAND_QUEUE_LEN, sizeof(analyzer_command_t));
    receive_queue = xQueueCreate(RECEIVE_QUEUE_LEN, 4);
    if (xTaskCreate(user_cmd_task, "user_cmd_task", 4096, NULL, 10, NULL) != pdPASS)
    {
        ESP_LOGE(TAG, "Failed to start user cmd manager");
    }
}