#include "i2c_controller.h"
#include "driver/i2c_master.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"
#include "freertos/task.h"
#include <stdbool.h>

#define I2C_SDA_PIN 1
#define I2C_SCL_PIN 2

static const char *TAG = "I2C";
static i2c_master_bus_handle_t bus_handle;
static i2c_master_dev_handle_t mux_handle;
static i2c_master_dev_handle_t extender_handle;
static uint8_t expander_output_register[4];
static SemaphoreHandle_t expander_lock;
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
    if (expander_lock == NULL)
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
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus_handle, &mux_cfg, &mux_handle));
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus_handle, &extender_cfg, &extender_handle));
    ESP_LOGI(TAG, "I2C controller initialized!");

    i2c_extender_init();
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

esp_err_t i2c_mux_deselect_all(void)
{
    uint8_t control_register = 0; // deselect all channels
    esp_err_t ret = i2c_master_transmit(mux_handle, &control_register, 1, 20);
    if (ret == ESP_OK)
    {
        ESP_LOGI(TAG, "Mux channel deselected");
    }
    return ret;
}

esp_err_t i2c_mux_select(uint8_t channel)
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