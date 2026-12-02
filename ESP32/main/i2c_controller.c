#include "i2c_controller.h"
#include "driver/i2c_master.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"
#include "freertos/task.h"
#include <string.h>
#define I2C_SDA_PIN 1
#define I2C_SCL_PIN 2
#define PROBE_INFO_MEMORY_SIZE 256
#define PROBE_INFO_PAGE_SIZE 8
#define PROBE_INFO_PAGE_COUNT (PROBE_INFO_MEMORY_SIZE / PROBE_INFO_PAGE_SIZE)
#define PROBE_INFO_TIMEOUT 100

static const char *TAG = "I2C";
static i2c_master_bus_handle_t bus_handle;
static i2c_master_dev_handle_t mux_handle;
static i2c_master_dev_handle_t extender_handle;
static i2c_master_dev_handle_t probe_info_handle;
static i2c_master_dev_handle_t probe_extender_handle;
static uint8_t expander_output_register[4];
static SemaphoreHandle_t expander_lock;
static SemaphoreHandle_t mux_lock;

static esp_err_t i2c_extender_init(void)
{

    // reset outputs
    expander_output_register[0] = 0x84; // cmd byte for Output Port 0 with auto increment
    expander_output_register[1] = 0xEE;
    expander_output_register[2] = 0xFF;
    expander_output_register[3] = 0x77;
    esp_err_t ret = i2c_master_transmit(extender_handle, expander_output_register, 4, 20);
    if (ret != ESP_OK)
    {
        ESP_LOGE(TAG, "Failed to reset the expander");
        return ret;
    }
    uint8_t data[4];
    // config ports
    data[0] = 0x8C; // cmd byte for Configuration Port 0 with auto increment
    data[1] = 0x00;
    data[2] = 0xFC;
    data[3] = 0x00;
    ret = i2c_master_transmit(extender_handle, data, 4, 20);

    if (ret == ESP_OK)
    {
        ESP_LOGI(TAG, "Extender configured");
    }
    else
    {
        ESP_LOGE(TAG, "Failed to config the expander");
    }
    return ret;
}

esp_err_t i2c_enable_probe_power(uint8_t slot, bool enabled)
{
    if (slot > 3)
    {
        return ESP_ERR_INVALID_ARG;
    }
    if (xSemaphoreTake(expander_lock, pdMS_TO_TICKS(100)) != pdTRUE)
    {
        return ESP_ERR_TIMEOUT;
    }
    uint8_t data[2];
    static const uint8_t pwr_port[4] = {0, 0, 2, 2};
    static const uint8_t pwr_bit[4] = {0, 4, 7, 3};
    uint8_t port = pwr_port[slot];
    uint8_t value = expander_output_register[port + 1];
    value = enabled ? value | (1 << pwr_bit[slot]) : value & ~(1 << pwr_bit[slot]);
    data[0] = 0x04 + port;
    data[1] = value;
    esp_err_t ret = ESP_OK;
    if (expander_output_register[port + 1] != data[1])
    {
        ret = i2c_master_transmit(extender_handle, data, 2, 20);
        if (ret != ESP_OK)
        {
            ESP_LOGE(TAG, "Failed to power probe slot %d error: %s", slot, esp_err_to_name(ret));
        }
        else
        {
            expander_output_register[port + 1] = data[1];
        }
    }
    xSemaphoreGive(expander_lock);
    return ret;
}
esp_err_t i2c_probe_set_status_leds(uint8_t slot, bool red, bool green, bool blue)
{
    if (slot > 3)
    {
        return ESP_ERR_INVALID_ARG;
    }
    if (xSemaphoreTake(expander_lock, pdMS_TO_TICKS(100)) != pdTRUE)
    {
        return ESP_ERR_TIMEOUT;
    }
    uint8_t data[2];
    static const uint8_t led_port[4] = {0, 0, 2, 2};
    static const uint8_t red_bit[4] = {1, 5, 6, 2};
    static const uint8_t green_bit[4] = {2, 6, 5, 1};
    static const uint8_t blue_bit[4] = {3, 7, 4, 0};

    uint8_t port = led_port[slot];
    uint8_t value = expander_output_register[port + 1];
    value = red ? value & ~(1 << red_bit[slot]) : value | (1 << red_bit[slot]);
    value = green ? value & ~(1 << green_bit[slot]) : value | (1 << green_bit[slot]);
    value = blue ? value & ~(1 << blue_bit[slot]) : value | (1 << blue_bit[slot]);
    data[0] = 0x04 + port;
    data[1] = value;
    esp_err_t ret = ESP_OK;
    if (expander_output_register[port + 1] != data[1])
    {
        ret = i2c_master_transmit(extender_handle, data, 2, 20);
        if (ret != ESP_OK)
        {
            ESP_LOGE(TAG, "Failed to change probe %d status led to 0x%02X error: %s", slot, data[1], esp_err_to_name(ret));
        }
        else
        {
            expander_output_register[port + 1] = data[1];
        }
    }
    xSemaphoreGive(expander_lock);
    return ret;
}
esp_err_t i2c_set_status_leds(bool green, bool blue)
{
    if (xSemaphoreTake(expander_lock, pdMS_TO_TICKS(100)) != pdTRUE)
    {
        return ESP_ERR_TIMEOUT;
    }
    uint8_t data[2];
    data[0] = 0x05;
    data[1] = expander_output_register[2];
    data[1] = green ? data[1] & ~0x1 : data[1] | 0x1;
    data[1] = blue ? data[1] & ~0x2 : data[1] | 0x2;
    esp_err_t ret = ESP_OK;
    if (expander_output_register[2] != data[1])
    {
        ret = i2c_master_transmit(extender_handle, data, 2, 20);
        if (ret != ESP_OK)
        {
            ESP_LOGE(TAG, "Failed to set status led to 0x%02X: %s", data[1], esp_err_to_name(ret));
        }
        else
        {
            expander_output_register[2] = data[1];
        }
    }
    xSemaphoreGive(expander_lock);
    return ret;
}

void init_i2c_controller(void)
{
    expander_lock = xSemaphoreCreateMutex();
    mux_lock = xSemaphoreCreateMutex();
    if (expander_lock == NULL)
    {
        abort();
    }
    if (mux_lock == NULL)
    {
        abort();
    }
    i2c_master_bus_config_t i2c_mst_config = {
        .clk_source = I2C_CLK_SRC_DEFAULT,
        .i2c_port = -1,
        .scl_io_num = I2C_SCL_PIN,
        .sda_io_num = I2C_SDA_PIN,
        .glitch_ignore_cnt = 7,
        .flags.enable_internal_pullup = false,
    };

    ESP_ERROR_CHECK(i2c_new_master_bus(&i2c_mst_config, &bus_handle));
    i2c_device_config_t mux_cfg = {
        .dev_addr_length = I2C_ADDR_BIT_LEN_7,
        .device_address = 0x70,
        .scl_speed_hz = 100000,
    };
    i2c_device_config_t extender_cfg = {
        .dev_addr_length = I2C_ADDR_BIT_LEN_7,
        .device_address = 0x22,
        .scl_speed_hz = 100000,
    };
    i2c_device_config_t probe_info_cfg = {
        .dev_addr_length = I2C_ADDR_BIT_LEN_7,
        .device_address = 0x50,
        .scl_speed_hz = 100000,
    };
    i2c_device_config_t probe_presence_extender_cfg = {
        .dev_addr_length = I2C_ADDR_BIT_LEN_7,
        .device_address = 0x41,
        .scl_speed_hz = 100000,
    };
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus_handle, &mux_cfg, &mux_handle));
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus_handle, &extender_cfg, &extender_handle));
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus_handle, &probe_info_cfg, &probe_info_handle));
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus_handle, &probe_presence_extender_cfg, &probe_extender_handle));
    ESP_LOGI(TAG, "I2C controller initialized!");

    i2c_extender_init();
}

static esp_err_t i2c_read_probe_info(uint8_t address, uint8_t *data, size_t length)
{
    if (length == 0)
    {
        return ESP_OK;
    }
    if (data == NULL)
    {
        return ESP_ERR_INVALID_ARG;
    }
    if (length > PROBE_INFO_MEMORY_SIZE - address)
    {
        return ESP_ERR_INVALID_ARG;
    }
    esp_err_t ret = i2c_master_transmit_receive(
        probe_info_handle,
        &address,
        1,
        data,
        length,
        PROBE_INFO_TIMEOUT);
    return ret;
}

static esp_err_t i2c_write_probe_info_page(uint8_t page, const uint8_t *data, size_t length)
{
    if (data == NULL)
    {
        return ESP_ERR_INVALID_ARG;
    }
    if (page >= PROBE_INFO_MEMORY_SIZE / PROBE_INFO_PAGE_SIZE)
    {
        return ESP_ERR_INVALID_ARG;
    }
    if (length != PROBE_INFO_PAGE_SIZE)
    {
        return ESP_ERR_INVALID_ARG;
    }
    uint8_t buffer[PROBE_INFO_PAGE_SIZE + 1];
    buffer[0] = page * PROBE_INFO_PAGE_SIZE;
    memcpy(&buffer[1], data, PROBE_INFO_PAGE_SIZE);
    esp_err_t ret = i2c_master_transmit(
        probe_info_handle,
        buffer,
        PROBE_INFO_PAGE_SIZE + 1,
        PROBE_INFO_TIMEOUT);

    vTaskDelay(pdMS_TO_TICKS(20));
    return ret;
}
esp_err_t i2c_read_mux_control_register(uint8_t *control_register)
{
    *control_register = 0;
    esp_err_t ret = i2c_master_receive(mux_handle, control_register, 1, 20);
    if (ret != ESP_OK)
    {
        ESP_LOGE(TAG, "Failed to fetch the mux control register");
    }

    return ret;
}

static esp_err_t i2c_mux_deselect_all(void)
{
    uint8_t control_register = 0; // deselect all channels
    esp_err_t ret = i2c_master_transmit(mux_handle, &control_register, 1, 20);
    if (ret == ESP_OK)
    {
        ESP_LOGI(TAG, "Mux channel deselected");
    }
    else
    {
        ESP_LOGE(TAG, "Deselecting mux channels failed");
    }
    return ret;
}

static esp_err_t i2c_mux_select(uint8_t channel)
{
    if (channel > 3)
    {
        ESP_LOGE(TAG, "The selected mux channel %d is out of bounds!", channel);
        return ESP_ERR_INVALID_ARG;
    }
    uint8_t control_register = channel | 0x4;
    esp_err_t ret = i2c_master_transmit(mux_handle, &control_register, 1, 20);

    if (ret == ESP_OK)
    {
        ESP_LOGI(TAG, "Mux channel %d selected", channel);
    }
    return ret;
}

esp_err_t i2c_probe_ack_presence(uint8_t slot)
{
    if (xSemaphoreTake(mux_lock, pdMS_TO_TICKS(100)) != pdTRUE)
    {
        return ESP_ERR_TIMEOUT;
    }
    esp_err_t ret = i2c_mux_select(slot);
    if (ret != ESP_OK)
    {
        xSemaphoreGive(mux_lock);
        return ret;
    }

    uint8_t data[2];
    data[0] = 0x01;
    data[1] = 0xFD;
    ret = i2c_master_transmit(probe_extender_handle, data, 2, 20);
    if (ret != ESP_OK)
    {
        ESP_LOGE(TAG, "Failed to config probe at slot %d Error: %s", slot, esp_err_to_name(ret));
        i2c_mux_deselect_all();
        xSemaphoreGive(mux_lock);
        return ret;
    }
    data[0] = 0x03;
    data[1] = 0xFC;
    ret = i2c_master_transmit(probe_extender_handle, data, 2, 20);
    if (ret != ESP_OK)
    {
        ESP_LOGE(TAG, "Failed to ack probe at slot %d Error: %s", slot, esp_err_to_name(ret));
    }

    i2c_mux_deselect_all();
    xSemaphoreGive(mux_lock);
    return ret;
}

esp_err_t i2c_read_probe(uint8_t channel, uint8_t address, uint8_t *data, size_t length)
{
    if (xSemaphoreTake(mux_lock, pdMS_TO_TICKS(100)) != pdTRUE)
    {
        return ESP_ERR_TIMEOUT;
    }
    esp_err_t ret = i2c_mux_select(channel);
    if (ret != ESP_OK)
    {
        xSemaphoreGive(mux_lock);
        return ret;
    }
    ret = i2c_read_probe_info(address, data, length);
    i2c_mux_deselect_all();
    xSemaphoreGive(mux_lock);
    return ret;
}

esp_err_t i2c_write_probe(uint8_t channel, uint8_t page, const uint8_t *data, size_t length)
{
    if (xSemaphoreTake(mux_lock, pdMS_TO_TICKS(100)) != pdTRUE)
    {
        return ESP_ERR_TIMEOUT;
    }
    esp_err_t ret = i2c_mux_select(channel);
    if (ret != ESP_OK)
    {
        xSemaphoreGive(mux_lock);
        return ret;
    }
    ret = i2c_write_probe_info_page(page, data, length);
    i2c_mux_deselect_all();
    xSemaphoreGive(mux_lock);
    return ret;
}

esp_err_t i2c_rewrite_probe_data(uint8_t channel, const uint8_t *data)
{
    if (xSemaphoreTake(mux_lock, pdMS_TO_TICKS(100)) != pdTRUE)
    {
        return ESP_ERR_TIMEOUT;
    }
    esp_err_t ret = i2c_mux_select(channel);
    if (ret != ESP_OK)
    {
        xSemaphoreGive(mux_lock);
        return ret;
    }
    for (int i = 0; i < PROBE_INFO_PAGE_COUNT; i++)
    {
        ret = i2c_write_probe_info_page(i, &data[i * PROBE_INFO_PAGE_SIZE], PROBE_INFO_PAGE_SIZE);
        if (ret != ESP_OK)
        {
            ESP_LOGE(TAG, "Failed to write probe %d page %d Error: %s", channel, i, esp_err_to_name(ret));
            i2c_mux_deselect_all();
            xSemaphoreGive(mux_lock);
            return ret;
        }
    }
    i2c_mux_deselect_all();
    xSemaphoreGive(mux_lock);
    return ret;
}