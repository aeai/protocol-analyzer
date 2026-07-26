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
typedef enum
{
    UCMD_CAPTURE_SET = 1,
    UCMD_GET_CONTROL_REGISTER,
    UCMD_UART_CONFIG_SET,
    UCMD_I2C_CONFIG_SET,
    UCMD_NUM,
} command_t;
typedef enum
{
    UCMDR_CONTROL_REGISTER = 1,
    UCMDR_NUM,
} command_response_t;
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
                control_set_uart_config(0, 8, false, false, true);
                control_set_uart_baud(0, 115200);
                control_enable_channel(0, cmd.capture_set.enabled);
                control_enable_channel(2, cmd.capture_set.enabled);
                control_enable_capture(cmd.capture_set.enabled);
                send_control_register();
                ESP_LOGI(TAG, "Set capture to %d", cmd.capture_set.enabled ? 1 : 0);
                break;
            case UCMD_GET_CONTROL_REGISTER:
                send_control_register();
                ESP_LOGI(TAG, "Send control register");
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