#include "driver/gpio.h"
#include "esp_partition.h"
#include "esp_check.h"
#include "esp_rom_sys.h"
#include "esp_timer.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/spi_master.h"

#define PIN_CCLK 38
#define PIN_PROGRAM_B 39
#define PIN_INIT_B 40
#define PIN_DONE 41
#define PIN_DIN 42
#define FPGA_PARTITION_SUBTYPE 0x40
#define CHUNK_SIZE 4096

static const char *TAG = "fpga_cfg";

static void fpga_gpio_init(void)
{

    gpio_set_level(PIN_PROGRAM_B, 1);
    gpio_config_t prog = {
        .pin_bit_mask = 1ULL << PIN_PROGRAM_B,
        .mode = GPIO_MODE_OUTPUT_OD,
    };
    gpio_config(&prog);

    gpio_config_t in = {
        .pin_bit_mask = (1ULL << PIN_INIT_B) | (1ULL << PIN_DONE),
        .mode = GPIO_MODE_INPUT,
        .pull_up_en = GPIO_PULLUP_ENABLE,
    };
    gpio_config(&in);
}

static bool wait_level(int pin, int level, int timeout_ms)
{
    int64_t end = esp_timer_get_time() + timeout_ms * 1000LL;
    while (gpio_get_level(pin) != level)
    {
        if (esp_timer_get_time() > end)
            return false;
        vTaskDelay(1);
    }
    return true;
}

esp_err_t fpga_configure(void)
{
    const esp_partition_t *part = esp_partition_find_first(ESP_PARTITION_TYPE_DATA, FPGA_PARTITION_SUBTYPE, "fpga");
    ESP_RETURN_ON_FALSE(part, ESP_ERR_NOT_FOUND, TAG, "no fpga partition");

    fpga_gpio_init();

    if (gpio_get_level(PIN_DONE))
    {
        ESP_LOGI(TAG, "FPGA already configured, skipping");
        return ESP_OK;
    }

    spi_bus_config_t buscfg = {
        .sclk_io_num = PIN_CCLK,
        .mosi_io_num = PIN_DIN,
        .miso_io_num = -1,
        .quadwp_io_num = -1,
        .quadhd_io_num = -1,
        .max_transfer_sz = CHUNK_SIZE};
    ESP_ERROR_CHECK(spi_bus_initialize(SPI3_HOST, &buscfg, SPI_DMA_CH_AUTO));

    spi_device_interface_config_t devcfg = {
        .command_bits = 0,
        .address_bits = 0,
        .clock_speed_hz = 20 * 1000 * 1000,
        .mode = 0, // SPI mode 0
        .spics_io_num = -1,
        .queue_size = 1,
        .flags = SPI_DEVICE_HALFDUPLEX,
        .input_delay_ns = 0};
    spi_device_handle_t handle;
    ESP_ERROR_CHECK(spi_bus_add_device(SPI3_HOST, &devcfg, &handle));

    gpio_set_level(PIN_PROGRAM_B, 0);
    esp_rom_delay_us(10);
    ESP_RETURN_ON_FALSE(wait_level(PIN_INIT_B, 0, 10), ESP_ERR_TIMEOUT, TAG, "INIT_B did not go low");
    gpio_set_level(PIN_PROGRAM_B, 1);
    ESP_RETURN_ON_FALSE(wait_level(PIN_INIT_B, 1, 100), ESP_ERR_TIMEOUT, TAG, "INIT_B did not go high");

    WORD_ALIGNED_ATTR static uint8_t buf[CHUNK_SIZE];
    int64_t start = esp_timer_get_time();
    for (size_t offset = 0; offset < part->size; offset += CHUNK_SIZE)
    {
        ESP_RETURN_ON_ERROR(esp_partition_read(part, offset, buf, CHUNK_SIZE), TAG, "flash read failed");
        spi_transaction_t trans = {
            .length = CHUNK_SIZE * 8,
            .rxlength = 0,
            .tx_buffer = buf,
            .rx_buffer = NULL};
        ESP_ERROR_CHECK(spi_device_transmit(handle, &trans));

        if (gpio_get_level(PIN_DONE))
            break;
        ESP_RETURN_ON_FALSE(gpio_get_level(PIN_INIT_B), ESP_FAIL, TAG, "INIT_B low: CRC error at 0x%x", (unsigned)offset);
    }

    ESP_RETURN_ON_FALSE(gpio_get_level(PIN_DONE), ESP_FAIL, TAG, "DONE never went high");
    spi_transaction_t trans = {
        .length = 64,
        .rxlength = 0,
        .tx_buffer = buf,
        .rx_buffer = NULL};
    memset(buf, 0xFF, 8);
    ESP_ERROR_CHECK(spi_device_transmit(handle, &trans));
    ESP_ERROR_CHECK(spi_bus_remove_device(handle));
    ESP_ERROR_CHECK(spi_bus_free(SPI3_HOST));
    ESP_LOGI(TAG, "FPGA configured in %lld ms", (esp_timer_get_time() - start) / 1000);
    return ESP_OK;
}