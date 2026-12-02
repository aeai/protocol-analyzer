#include <stdio.h>
#include <inttypes.h>
#include "esp_log.h"
#include "esp_err.h"
#include "esp_heap_caps.h"
#include "esp_cam_ctlr.h" // from esp_driver_cam
#include "esp_cam_ctlr_types.h"
#include "esp_cam_ctlr_dvp.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/message_buffer.h"
#include "hal/cam_ll.h"
#include "esp_cache.h"
#include "soc/interrupts.h"
#include "soc/gdma_struct.h"
#include "soc/gdma_reg.h"
#include "soc/lcd_cam_struct.h"
#include "dvp.h"

//--------------------------DVP PINS
#define PIN_D0 18
#define PIN_D1 15
#define PIN_D2 6
#define PIN_D3 4
#define PIN_D4 8
#define PIN_D5 19
#define PIN_D6 16
#define PIN_D7 7
#define PIN_VSYNC 17
#define PIN_HREF 5 // aka DE/HREF
#define PIN_PCLK 20
// ----------------------------------
#define DVP_BUFFER_COUNT 6

static const char *TAG = "DVP";
static MessageBufferHandle_t messageBuffer;
static esp_cam_ctlr_trans_t dvp_buffers[DVP_BUFFER_COUNT];
static int current_dvp_buffer_idx = 0;
static esp_cam_ctlr_handle_t dvp_handle = NULL;
static uint32_t current_frame_idx = 0;
uint32_t dvp_get_current_frame_idx(void)
{
    return current_frame_idx;
}
static IRAM_ATTR bool dvp_on_new_transaction(esp_cam_ctlr_handle_t handle, esp_cam_ctlr_trans_t *trans, void *user_data)
{
    trans->buffer = dvp_buffers[current_dvp_buffer_idx].buffer;
    trans->buflen = dvp_buffers[current_dvp_buffer_idx].buflen;
    current_dvp_buffer_idx++;
    if (current_dvp_buffer_idx == DVP_BUFFER_COUNT)
    {
        current_dvp_buffer_idx = 0;
    }
    return false;
}

static IRAM_ATTR bool dvp_on_transaction_finished(esp_cam_ctlr_handle_t handle, esp_cam_ctlr_trans_t *trans, void *user_data)
{
    // this called 27000 times between printouts lets grab the first frame only and see if its aligned
    current_frame_idx++;
    xMessageBufferSendFromISR(messageBuffer, trans->buffer, DVP_FRAME_SIZE, NULL);

    return false;
}

void init_dvp(void)
{
    ESP_LOGI(TAG, "Init dvp...");
    // Pin map for the DVP port
    esp_cam_ctlr_dvp_pin_config_t pin_cfg = {
        .data_width = CAM_CTLR_DATA_WIDTH_8,
        .data_io = {PIN_D0, PIN_D1, PIN_D2, PIN_D3, PIN_D4, PIN_D5, PIN_D6, PIN_D7,
                    -1, -1, -1, -1, -1, -1, -1, -1}, // only 8-bit used
        .vsync_io = PIN_VSYNC,                       // vsync signal
        .de_io = PIN_HREF,                           // DE/HREF line
        .pclk_io = PIN_PCLK,                         // external clock
        .xclk_io = GPIO_NUM_NC,                      // -1 means no XCLK output
    };

    esp_cam_ctlr_dvp_config_t cfg = {
        .ctlr_id = 0,
        .clk_src = CAM_CLK_SRC_DEFAULT,
        .h_res = DVP_FRAME_W,
        .v_res = DVP_FRAME_H + 2,
        .input_data_color_type = CAM_CTLR_COLOR_RAW8, // 8-bit raw
        .dma_burst_size = 64,
        .pin = &pin_cfg,
        .bk_buffer_dis = 1, // no backup buffer
        .xclk_freq = 0,     // don’t drive XCLK
        .external_xtal = 1,
        .pic_format_jpeg = 0};

    esp_cam_ctlr_evt_cbs_t callbacks = {
        .on_get_new_trans = dvp_on_new_transaction,
        .on_trans_finished = dvp_on_transaction_finished,
    };

    ESP_ERROR_CHECK(esp_cam_new_dvp_ctlr(&cfg, &dvp_handle)); // alloc + init
    cam_ll_enable_rgb_yuv_convert(&LCD_CAM, false);
    cam_ll_enable_invert_pclk(&LCD_CAM, true);

    size_t fb_len = 0;
    ESP_ERROR_CHECK(esp_cam_ctlr_get_frame_buffer_len(dvp_handle, &fb_len));

    for (int i = 0; i < DVP_BUFFER_COUNT; i++)
    {
        dvp_buffers[i].buffer = esp_cam_ctlr_alloc_buffer(dvp_handle, fb_len, MALLOC_CAP_INTERNAL | MALLOC_CAP_DMA);
        dvp_buffers[i].buflen = fb_len;
        memset(dvp_buffers[i].buffer, i, fb_len);
    }

    messageBuffer = xMessageBufferCreate(DVP_MSG_BUFFER_SIZE);
    if (!messageBuffer)
    {
        ESP_LOGE(TAG, "DVP message buffer creation failed");
        abort();
    }
    ESP_ERROR_CHECK(esp_cam_ctlr_register_event_callbacks(dvp_handle, &callbacks, NULL));
    ESP_ERROR_CHECK(esp_cam_ctlr_enable(dvp_handle)); // enable
    ESP_ERROR_CHECK(esp_cam_ctlr_start(dvp_handle));  // start capture engine
}

void dvp_receive_frame(uint8_t *buffer)
{
    if (xMessageBufferIsFull(messageBuffer) == pdTRUE)
    {
        ESP_LOGE(TAG, "Buffer full");
    }
    xMessageBufferReceive(messageBuffer, buffer, DVP_FRAME_SIZE, portMAX_DELAY);
}

void dvp_cleanup(void)
{
    ESP_ERROR_CHECK(esp_cam_ctlr_stop(dvp_handle));
    ESP_ERROR_CHECK(esp_cam_ctlr_disable(dvp_handle));
    ESP_ERROR_CHECK(esp_cam_ctlr_del(dvp_handle));
}
