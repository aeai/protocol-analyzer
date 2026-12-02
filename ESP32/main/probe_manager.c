#include "probe_manager.h"
#include "esp_log.h"
#include "esp_err.h"
#include "i2c_controller.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/gpio.h"
#include "esp_crc.h"
#include "esp_random.h"
#include "control.h"
#include <string.h>
#include <stddef.h>
#include <stdio.h>

static const char *TAG = "probe";
#define PROBE_INTERRUPT_PIN 9
#define PROBE_DATA_MAGIC_NUMBER 58005
#define PROBE_PROVISION_BLANK 0
#define UUID_STRING_SIZE 37

typedef struct
{
    uint32_t magic_number;
    uuid_t type_id;
    uuid_t unique_id;
    uint8_t revision;
    uint8_t probe_data[217];
    uint16_t crc;
} analyzer_probe_data_fields_t;

typedef union
{
    analyzer_probe_data_fields_t fields;
    uint8_t raw[sizeof(analyzer_probe_data_fields_t)];
} analyzer_probe_data_t;

const uuid_t STANDARD_PROBE_TYPE_ID = {
    // d911ff1e-8989-4d13-93ad-11ad04972db8
    .bytes = {
        0xd9, 0x11, 0xff, 0x1e,
        0x89, 0x89,
        0x4d, 0x13,
        0x93, 0xad,
        0x11, 0xad, 0x04, 0x97, 0x2d, 0xb8}};

static analyzer_probe probes[PR_PROBE_SLOTS];
_Static_assert(sizeof(analyzer_probe_data_fields_t) == 256, "descriptor must be 256 bytes");

#define UART_ASSIGNMENT(n)                                                                                                                                                                                                                                                                                                                                                                                    \
    {                                                                                                                                                                                                                                                                                                                                                                                                         \
        .decoder_type = DT_UART,                                                                                                                                                                                                                                                                                                                                                                              \
        .assigned_slot = PR_DECODER_UNASSIGNED_SLOT,                                                                                                                                                                                                                                                                                                                                                          \
        .input_ports = {                                                                                                                                                                                                                                                                                                                                                                                      \
            (n),                                                                                                                                                                                                                                                                                                                                                                                              \
            (n) + PR_NUM_OF_UART_DECODERS,                                                                                                                                                                                                                                                                                                                                                                    \
            PR_DECODER_INVALID_PORT, PR_DECODER_INVALID_PORT,                                                                                                                                                                                                                                                                                                                                                 \
            PR_DECODER_INVALID_PORT, PR_DECODER_INVALID_PORT,                                                                                                                                                                                                                                                                                                                                                 \
            PR_DECODER_INVALID_PORT, PR_DECODER_INVALID_PORT,                                                                                                                                                                                                                                                                                                                                                 \
            PR_DECODER_INVALID_PORT, PR_DECODER_INVALID_PORT},                                                                                                                                                                                                                                                                                                                                                \
        .orchestrator_channels = {(n), (n) + PR_NUM_OF_UART_DECODERS, PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL, PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL, PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL, PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL, PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL, PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL, PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL, PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL} \
    }
#define I2C_ASSIGNMENT(n)                                                                                                                                                                                                                                                                                                                                                                                                                             \
    {                                                                                                                                                                                                                                                                                                                                                                                                                                                 \
        .decoder_type = DT_I2C,                                                                                                                                                                                                                                                                                                                                                                                                                       \
        .assigned_slot = PR_DECODER_UNASSIGNED_SLOT,                                                                                                                                                                                                                                                                                                                                                                                                  \
        .input_ports = {                                                                                                                                                                                                                                                                                                                                                                                                                              \
            (n) + PR_NUM_OF_UART_DECODERS * 2,                                                                                                                                                                                                                                                                                                                                                                                                        \
            (n) + PR_NUM_OF_UART_DECODERS * 2 + PR_NUM_OF_I2C_DECODERS,                                                                                                                                                                                                                                                                                                                                                                               \
            PR_DECODER_INVALID_PORT, PR_DECODER_INVALID_PORT,                                                                                                                                                                                                                                                                                                                                                                                         \
            PR_DECODER_INVALID_PORT, PR_DECODER_INVALID_PORT,                                                                                                                                                                                                                                                                                                                                                                                         \
            PR_DECODER_INVALID_PORT, PR_DECODER_INVALID_PORT,                                                                                                                                                                                                                                                                                                                                                                                         \
            PR_DECODER_INVALID_PORT, PR_DECODER_INVALID_PORT},                                                                                                                                                                                                                                                                                                                                                                                        \
        .orchestrator_channels = {(n) + PR_NUM_OF_UART_DECODERS * 2, PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL, PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL, PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL, PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL, PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL, PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL, PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL, PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL, PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL} \
    }
static analyzer_decoder_t decoders[] = {
    UART_ASSIGNMENT(0),
    UART_ASSIGNMENT(1),
    UART_ASSIGNMENT(2),
    UART_ASSIGNMENT(3),
    UART_ASSIGNMENT(4),
    UART_ASSIGNMENT(5),
    UART_ASSIGNMENT(6),
    UART_ASSIGNMENT(7),
    I2C_ASSIGNMENT(0),
    I2C_ASSIGNMENT(1),
    I2C_ASSIGNMENT(2),
    I2C_ASSIGNMENT(3),
    I2C_ASSIGNMENT(4),
    I2C_ASSIGNMENT(5),
    I2C_ASSIGNMENT(6),
    I2C_ASSIGNMENT(7)};

static uuid_t uuid_generate(void)
{
    uuid_t uuid;

    esp_fill_random(uuid.bytes, sizeof(uuid.bytes));

    // Set version to 4 (random UUID)
    uuid.bytes[6] = (uuid.bytes[6] & 0x0F) | 0x40;

    // Set variant to RFC 9562 (binary 10xxxxxx)
    uuid.bytes[8] = (uuid.bytes[8] & 0x3F) | 0x80;

    return uuid;
}

static inline bool uuid_equal(const uuid_t *a, const uuid_t *b)
{
    return memcmp(a->bytes, b->bytes, sizeof(a->bytes)) == 0;
}

static void uuid_to_string(const uuid_t *uuid, char output[UUID_STRING_SIZE])
{
    const uint8_t *b = uuid->bytes;

    snprintf(output, UUID_STRING_SIZE,
             "%02x%02x%02x%02x-"
             "%02x%02x-"
             "%02x%02x-"
             "%02x%02x-"
             "%02x%02x%02x%02x%02x%02x",
             b[0], b[1], b[2], b[3],
             b[4], b[5],
             b[6], b[7],
             b[8], b[9],
             b[10], b[11], b[12], b[13], b[14], b[15]);
}
static esp_err_t probe_init_standard_probe(uint8_t slot)
{
    analyzer_probe_data_t data;
    data.fields.magic_number = PROBE_DATA_MAGIC_NUMBER;
    data.fields.revision = 1;
    data.fields.unique_id = uuid_generate();
    data.fields.type_id = STANDARD_PROBE_TYPE_ID;
    memset(data.fields.probe_data, 0, sizeof(data.fields.probe_data));
    data.fields.crc = (uint16_t)~esp_crc16_be(0, data.raw, offsetof(analyzer_probe_data_fields_t, crc));

    esp_err_t ret = i2c_rewrite_probe_data(slot, data.raw);
    if (ret != ESP_OK)
    {
        ESP_LOGE(TAG, "Failed to initialize raw probe at slot  %d, Error: %s", slot, esp_err_to_name(ret));
    }
    return ret;
}

static int find_unassigned_decoder(decoder_type_t type)
{
    int decoderCount = sizeof(decoders) / sizeof(analyzer_decoder_t);
    for (int i = 0; i < decoderCount; i++)
    {
        if (decoders[i].decoder_type == type && decoders[i].assigned_slot == PR_DECODER_UNASSIGNED_SLOT)
        {
            return i;
        }
    }
    return -1;
}
static void release_assigned_decoders(uint8_t slot)
{
    int decoderCount = sizeof(decoders) / sizeof(analyzer_decoder_t);

    for (int i = 0; i < decoderCount; i++)
    {
        if (decoders[i].assigned_slot == slot)
        {
            for (int j = 0; j < PR_MAX_DECODER_INPUTS; j++)
            {
                if (decoders[i].input_ports[j] != PR_DECODER_INVALID_PORT)
                {
                    control_assign_probe_input(decoders[i].input_ports[j], PR_DECODER_ROUTE_OFF);
                }
            }
            decoders[i].assigned_slot = PR_DECODER_UNASSIGNED_SLOT;
        }
    }
}
static bool assign_standard_probe_input(uint8_t slot)
{

    uint8_t offset = slot * PR_DATA_CHANNELS_PER_PROBE;
    for (int i = 0; i < 2; i++)
    {
        int res = find_unassigned_decoder(DT_UART);
        if (res == -1)
        {
            return false;
        }
        decoders[res].assigned_slot = slot;
        control_assign_probe_input(decoders[res].input_ports[0], offset + i * 2);
        control_assign_probe_input(decoders[res].input_ports[1], offset + i * 2 + 1);
    }
    for (int i = 2; i < 4; i++)
    {
        int res = find_unassigned_decoder(DT_I2C);
        if (res == -1)
        {
            return false;
        }
        decoders[res].assigned_slot = slot;
        control_assign_probe_input(decoders[res].input_ports[0], offset + i * 2);
        control_assign_probe_input(decoders[res].input_ports[1], offset + i * 2 + 1);
    }
    return true;
}

static esp_err_t probe_attach(uint8_t slot)
{
    analyzer_probe_data_t data;
    esp_err_t ret = i2c_enable_probe_power(slot, true);
    if (ret != ESP_OK)
    {
        ESP_LOGE(TAG, "Failed to attach probe at slot %d, turing up power failed, Error: %s", slot, esp_err_to_name(ret));
        probes[slot].state = PS_ERROR;
        i2c_probe_set_status_leds(slot, true, false, false);
        return ret;
    }
    vTaskDelay(pdMS_TO_TICKS(20));
    ret = i2c_read_probe(slot, 0, data.raw, sizeof(analyzer_probe_data_fields_t));
    if (ret != ESP_OK)
    {
        ESP_LOGE(TAG, "Failed to attach probe at slot  %d, reading data failed, Error: %s", slot, esp_err_to_name(ret));
        probes[slot].state = PS_ERROR;
        i2c_probe_set_status_leds(slot, true, false, false);
        return ret;
    }

    if (data.fields.magic_number != PROBE_DATA_MAGIC_NUMBER)
    {
        ESP_LOGE(TAG, "Failed to attach probe at slot  %d, invalid magic 0x%08lX", slot, data.fields.magic_number);
        bool error = true;
        ret = ESP_ERR_NOT_FOUND;
#if PROBE_PROVISION_BLANK
        if (data.fields.magic_number == 0xFFFFFFFF && probe_init_standard_probe(slot) == ESP_OK)
        {
            ESP_LOGI(TAG, "Probe at slot  %d, initialized with new data", slot);
            ret = i2c_read_probe(slot, 0, data.raw, sizeof(analyzer_probe_data_fields_t));
            error = ret != ESP_OK;
            if (error)
            {
                ESP_LOGE(TAG, "Failed to attach probe at slot   %d,re-reading after provisioning failed, Error: %s", slot, esp_err_to_name(ret));
            }
        }
#endif
        if (error)
        {
            probes[slot].state = PS_ERROR;
            i2c_probe_set_status_leds(slot, true, false, false);
            return ret;
        }
    }
    uint16_t crc_calculated = (uint16_t)~esp_crc16_be(0, data.raw, offsetof(analyzer_probe_data_fields_t, crc));
    if (crc_calculated != data.fields.crc)
    {
        ESP_LOGE(TAG, "Failed to attach probe at slot  %d, crc error, Error: 0x%04X vs 0x%04X", slot, crc_calculated, data.fields.crc);
        probes[slot].state = PS_ERROR;
        i2c_probe_set_status_leds(slot, true, false, false);
        return ESP_ERR_INVALID_CRC;
    }
    ret = i2c_probe_ack_presence(slot);
    if (ret != ESP_OK)
    {
        ESP_LOGE(TAG, "Failed to attach probe at slot  %d, acking failed, Error: %s", slot, esp_err_to_name(ret));
        probes[slot].state = PS_ERROR;
        i2c_probe_set_status_leds(slot, true, false, false);
        return ret;
    }

    probes[slot].type_id = data.fields.type_id;
    probes[slot].unique_id = data.fields.unique_id;
    probes[slot].revision = data.fields.revision;
    if (uuid_equal(&probes[slot].type_id, &STANDARD_PROBE_TYPE_ID))
    {
        if (assign_standard_probe_input(slot) == false)
        {
            ESP_LOGE(TAG, "Failed to assign probe inputs at slot  %d", slot);
            probes[slot].state = PS_ERROR;
            release_assigned_decoders(slot);

            i2c_probe_set_status_leds(slot, true, false, false);
            return ESP_ERR_INVALID_STATE;
        }
    }
    probes[slot].state = PS_ATTACHED;
    i2c_probe_set_status_leds(slot, false, true, false);
    char id[UUID_STRING_SIZE];
    uuid_to_string(&probes[slot].unique_id, id);
    ESP_LOGI(TAG, "Probe at slot  %d, attached id: %s", slot, id);
    return ret;
}

static void probe_handle_interrupt(uint8_t slot)
{
    if (probes[slot].state == PS_ERROR)
    {
        return;
    }

    if (probes[slot].state == PS_ATTACHED) // probe already detected passing interrupt along
    {
        if (probes[slot].probe_interrupt_cb != NULL)
        {
            probes[slot].probe_interrupt_cb(slot, &probes[slot]);
        }
    }
    else
    {
        probe_attach(slot);
    }
}
static void probe_task(void *pvParameters)
{
    while (true)
    {
        if (gpio_get_level(PROBE_INTERRUPT_PIN) == 0)
        {
            uint8_t reg;
            esp_err_t ret = i2c_read_mux_control_register(&reg);
            if (ret == ESP_OK)
            {
                for (int i = 0; i < PR_PROBE_SLOTS; i++)
                {
                    if ((reg & (1 << (4 + i))) != 0)
                    {
                        probe_handle_interrupt(i);
                    }
                }
            }
            else
            {
                ESP_LOGW(TAG, "Failed to check probe status, Error %s", esp_err_to_name(ret));
            }
        }
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}

void init_probe_manager(void)
{
    memset(&probes, 0, sizeof(probes));
    for (int i = 0; i < PR_PROBE_SLOTS; i++)
    {
        probes[i].state = PS_EMPTY;
    }

    gpio_config_t probe_int_conf = {
        .pin_bit_mask = 1ULL << PROBE_INTERRUPT_PIN,
        .mode = GPIO_MODE_INPUT,
        .pull_up_en = GPIO_PULLUP_DISABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type = GPIO_INTR_DISABLE,
    };
    ESP_ERROR_CHECK(gpio_config(&probe_int_conf));
    if (xTaskCreate(probe_task, "probe_task", 4096, NULL, 5, NULL) != pdPASS)
    {
        ESP_LOGE(TAG, "Failed to start probe_task");
    }
    ESP_LOGI(TAG, "Probe Manager initialized!");
}

const analyzer_decoder_t *probe_get_decoders(uint8_t slot, int *startIndex)
{
    int decoderCount = sizeof(decoders) / sizeof(analyzer_decoder_t);

    for (int i = *startIndex; i < decoderCount; i++)
    {
        if (decoders[i].assigned_slot == slot)
        {
            *startIndex = i + 1;
            return &decoders[i];
        }
    }
    return NULL;
}
const analyzer_probe *probe_get_probe(uint8_t slot)
{
    if (slot > 3 || probes[slot].state != PS_ATTACHED)
    {
        return NULL;
    }

    return &probes[slot];
}