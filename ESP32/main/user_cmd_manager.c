#include <stdio.h>
#include <inttypes.h>
#include "esp_log.h"
#include "esp_err.h"
#include "esp_heap_caps.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "user_cmd_manager.h"
#include "control.h"
#include "server.h"
#include "packetizer.h"
#include "probe_manager.h"
#include <stddef.h>
#define COMMAND_QUEUE_LEN 8
#define RECEIVE_QUEUE_LEN 4
#define COMMAND_RESPONSE_MARKER 0xCF

#define FPGA_FREQ 100000000
#define BAUD_POLL_PERIOD_MS 5000
#define COMMAND_WAIT_MS 1000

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
    UCMDR_UART_STATUS = 3,
    UCMDR_NUM,
} command_response_t;
typedef struct
{
    bool active;
    bool auto_baud;
    uint8_t rx_channel;
    uint32_t last_baud;
} uart_bank_status_t;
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

typedef struct
{
    uint8_t response_marker;
    uint8_t response_type;
    uint8_t slot;
    uuid_t type;
    uuid_t id;
    uint8_t data_length;
    uint8_t data[256];
} probe_attached_response_fields_t;

typedef union
{
    probe_attached_response_fields_t fields;
    uint8_t raw[sizeof(probe_attached_response_fields_t)];
} probe_attached_response_t;
static QueueHandle_t command_queue;
static QueueHandle_t receive_queue;
static uart_bank_status_t uart_banks[PR_NUM_OF_UART_DECODERS];
static const char *TAG = "USER";

static void send_control_register(void)
{
    uint8_t reg[6];
    reg[0] = COMMAND_RESPONSE_MARKER;
    reg[1] = UCMDR_CONTROL_REGISTER;
    if (!control_get_control_register(receive_queue, &reg[2]))
    {
        return;
    }

    server_send_packet(reg, 6);
}

static void send_uart_status(uint8_t channel, uint32_t baud)
{
    uint8_t reg[7];
    reg[0] = COMMAND_RESPONSE_MARKER;
    reg[1] = UCMDR_UART_STATUS;
    reg[2] = channel;
    reg[3] = (uint8_t)(baud >> 24);
    reg[4] = (uint8_t)(baud >> 16);
    reg[5] = (uint8_t)(baud >> 8);
    reg[6] = (uint8_t)(baud >> 0);

    server_send_packet(reg, 7);
}

static void reset_uart_baud_estimates(void)
{
    for (int i = 0; i < PR_NUM_OF_UART_DECODERS; i++)
    {
        uart_bank_status_t *bank = &uart_banks[i];
        if (!bank->active)
        {
            continue;
        }

        control_reset_uart_auto_baud((uint8_t)i);
        bank->last_baud = 0;
        send_uart_status(bank->rx_channel, 0);
    }
}

static void poll_uart_baud(void)
{
    for (int i = 0; i < PR_NUM_OF_UART_DECODERS; i++)
    {
        uart_bank_status_t *bank = &uart_banks[i];
        if (!bank->active || !bank->auto_baud)
        {
            continue;
        }

        uint32_t ticks = 0;
        if (!control_get_uart_auto_baud((uint8_t)i, receive_queue, &ticks))
        {
            continue;
        }

        uint32_t baud = ticks != 0 ? FPGA_FREQ / ticks : 0;
        if (baud == bank->last_baud)
        {
            continue;
        }

        bank->last_baud = baud;
        send_uart_status(bank->rx_channel, baud);
    }
}

static void send_probe_attached(uint8_t slot, const analyzer_probe *probe)
{
    ESP_LOGI(TAG, "Attach probe at slot %d", slot);
    probe_attached_response_t response;
    response.fields.response_marker = COMMAND_RESPONSE_MARKER;
    response.fields.response_type = UCMDR_PROBE_ATTACHED;
    response.fields.slot = slot;
    response.fields.type = probe->type_id;
    response.fields.id = probe->unique_id;
    const analyzer_decoder_t *decoder = NULL;
    int idx = 0;
    int data_head = 0;
    do
    {
        decoder = probe_get_decoders(slot, &idx);
        if (decoder != NULL)
        {
            response.fields.data[data_head++] = decoder->decoder_type;
            for (int i = 0; i < PR_MAX_ORCHESTRATOR_CHANNELS; i++)
            {
                if (decoder->orchestrator_channels[i] != PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL)
                {
                    response.fields.data[data_head++] = decoder->orchestrator_channels[i];
                }
            }
        }
    } while (decoder != NULL);
    response.fields.data_length = data_head;
    server_send_packet(response.raw, offsetof(probe_attached_response_fields_t, data) + data_head);
}

static void query_probes()
{
    for (int i = 0; i < PR_PROBE_SLOTS; i++)
    {
        const analyzer_probe *probe = probe_get_probe(i);
        if (probe != NULL)
        {
            send_probe_attached(i, probe);
        }
    }
}

static void set_channel_state(uint8_t channel, bool enabled)
{
    if (channel >= CHANNEL_MAX)
    {
        return;
    }
    control_enable_channel(channel, enabled);
}

static void apply_uart_pair(const uart_pair_config_t *cfg)
{
    bool manual_baud = (cfg->flags & UART_FLAG_MANUAL_BAUD) != 0;
    bool rx_enabled = (cfg->flags & UART_FLAG_RX_ENABLED) != 0;
    bool tx_enabled = (cfg->flags & UART_FLAG_TX_ENABLED) != 0;
    uint8_t bank = 0xFF;
    if (cfg->rx_channel < PR_NUM_OF_UART_DECODERS)
        bank = cfg->rx_channel;
    else if (cfg->tx_channel >= PR_NUM_OF_UART_DECODERS && cfg->tx_channel < 2 * PR_NUM_OF_UART_DECODERS)
        bank = cfg->tx_channel - PR_NUM_OF_UART_DECODERS;
    else
    {
        ESP_LOGW(TAG, "Try to apply UART config to decoder without working uart channels: Rx: %u Tx %u", cfg->rx_channel, cfg->tx_channel);
        return;
    }
    control_set_uart_config(bank,
                            cfg->data_bits,
                            (cfg->flags & UART_FLAG_PARITY_ENABLED) != 0,
                            (cfg->flags & UART_FLAG_TWO_STOP_BITS) != 0,
                            manual_baud);

    if (manual_baud && cfg->baud != 0)
    {
        control_set_uart_baud(bank, cfg->baud);
    }

    set_channel_state(cfg->rx_channel, rx_enabled);
    set_channel_state(cfg->tx_channel, tx_enabled);

    control_reset_uart_auto_baud(bank);

    uart_banks[bank].active = (rx_enabled || tx_enabled) && cfg->rx_channel < CHANNEL_MAX;
    uart_banks[bank].auto_baud = !manual_baud;
    uart_banks[bank].rx_channel = cfg->rx_channel;
    uart_banks[bank].last_baud = 0;

    if (cfg->rx_channel < CHANNEL_MAX)
    {
        send_uart_status(cfg->rx_channel, 0);
    }
}

static void apply_standard_probe(const analyzer_command_t *cmd)
{
    for (int i = 0; i < STANDARD_PROBE_UART_PAIRS; i++)
    {
        apply_uart_pair(&cmd->standard_probe_set.uart[i]);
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
    TickType_t next_poll = xTaskGetTickCount() + pdMS_TO_TICKS(BAUD_POLL_PERIOD_MS);
    while (true)
    {
        if (xQueueReceive(command_queue, &cmd, pdMS_TO_TICKS(COMMAND_WAIT_MS)) == pdTRUE)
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
                if (cmd.capture_set.enabled)
                {
                    reset_uart_baud_estimates();
                    next_poll = xTaskGetTickCount() + pdMS_TO_TICKS(BAUD_POLL_PERIOD_MS);
                }
                send_control_register();
                ESP_LOGI(TAG, "Set capture to %d", cmd.capture_set.enabled ? 1 : 0);
                break;
            case UCMD_GET_CONTROL_REGISTER:
                send_control_register();
                ESP_LOGI(TAG, "Send control register");
                break;
            case UCMD_QUERY_PROBES:
                query_probes();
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

        if ((int32_t)(xTaskGetTickCount() - next_poll) >= 0)
        {
            next_poll = xTaskGetTickCount() + pdMS_TO_TICKS(BAUD_POLL_PERIOD_MS);
            poll_uart_baud();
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
void init_user_cmd_manager(void)
{
    command_queue = xQueueCreate(COMMAND_QUEUE_LEN, sizeof(analyzer_command_t));
    receive_queue = xQueueCreate(RECEIVE_QUEUE_LEN, 4);
    if (xTaskCreate(user_cmd_task, "user_cmd_task", 4096, NULL, 10, NULL) != pdPASS)
    {
        ESP_LOGE(TAG, "Failed to start user cmd manager");
    }
}