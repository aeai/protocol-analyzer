#include "probe_manager.h"
#include "driver/i2c_master.h"
#include "esp_log.h"
#include "esp_err.h"

#define I2C_SDA_PIN 1
#define PROBE_SCL_PIN 2

static const char *TAG = "probe";
static i2c_master_bus_handle_t bus_handle;
static i2c_master_dev_handle_t mux_handle;
static i2c_master_dev_handle_t flash_handle;
void init_probe_manager(void)
{
    i2c_master_bus_config_t i2c_mst_config = {
        .clk_source = I2C_CLK_SRC_DEFAULT,
        .i2c_port = -1,
        .scl_io_num = PROBE_SCL_PIN,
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
    i2c_device_config_t flash_cfg = {
        .dev_addr_length = I2C_ADDR_BIT_LEN_7,
        .device_address = 0x57,
        .scl_speed_hz = 100000,
    };
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus_handle, &mux_cfg, &mux_handle));
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus_handle, &flash_cfg, &flash_handle));
    ESP_LOGI(TAG, "Probe Manager initialized!");
}

void probe_transmit(void)
{
    uint8_t control_register = 0x64;
    uint8_t msg = 0xCE;
    ESP_ERROR_CHECK(i2c_master_transmit(mux_handle, &control_register, 1, -1));
    ESP_LOGI(TAG, "Probe Targeted");
    i2c_master_transmit(flash_handle, &msg, 1, -1);
}