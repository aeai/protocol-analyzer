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
#include "hal/cam_ll.h"
#include "esp_cache.h"
#include "soc/interrupts.h"
#include "soc/gdma_struct.h"
#include "soc/gdma_reg.h"
// ----------- EDIT THESE TO MATCH YOUR BOARD -----------
#define PIN_D0 4
#define PIN_D1 5
#define PIN_D2 6
#define PIN_D3 7
#define PIN_D4 8
#define PIN_D5 9
#define PIN_D6 10
#define PIN_D7 11
#define PIN_VSYNC 12
#define PIN_HREF 13 // aka DE/HREF
#define PIN_PCLK 14
// ------------------------------------------------------

#define TEST_W 16         // 128        // 159
#define TEST_H 16         // 128        // 121
#define BYTES_PER_PIXEL 1 // we treat it as 8-bit raw
#define FRAME_SIZE TEST_W * TEST_H * BYTES_PER_PIXEL
#define DATA_BUFFER_SIZE 512

static const char *TAG = "DVP_RAW_S3";
static int startedCounter = 0;
static int finishedCounter = 0;

uint8_t dataBuffer[DATA_BUFFER_SIZE];
uint8_t errorBuffer[FRAME_SIZE + 32];
int errorCounterFrame[5000];
int errorCounter[5000];
int max_error_frameNum;
int max_error_count;
size_t current_data_idx;
size_t current_error_idx;
static inline uint8_t reverse_bits(uint8_t x)
{
    uint8_t r = 0;
    for (int i = 0; i < 8; i++)
    {
        r = (r << 1) | (x & 1);
        x >>= 1;
    }
    return r;
}

static void hexdump_head(const uint8_t *buf, size_t start, size_t len)
{
    printf("\n");
    size_t n = start + len;
    for (size_t i = start; i < n; i += 16)
    {
        printf("%04u: ", (unsigned)i);
        for (size_t j = 0; j < 16 && (i + j) < n; ++j)
        {
            printf("%02X ", buf[i + j]);
        }
        printf("\n");
    }
}

static void dump_data()
{
    // if (current_data_idx < 13)
    // {
    //     printf("No data \n");
    //     return;
    // }
    printf("DataIdx: %d %d \n", current_data_idx, current_error_idx);
    for (size_t i = 0; i < current_data_idx; i++)
    {
        printf("%c", reverse_bits(dataBuffer[i]));
        // printf("%02X ", dataBuffer[i]);
    }
#ifdef ERROR_TRACE
    if (current_error_idx > 0)
    {
        printf("\n-------------\n");
        printf("Max Error at: %d : %d \n", max_error_frameNum, max_error_count);
        for (size_t i = 0; i < current_error_idx; i++)
        {
            // printf("%c", dataBuffer[i]);
            printf("%d: %d\n", errorCounterFrame[i], errorCounter[i]);
        }
        printf("---------------\n");
        hexdump_head(errorBuffer, 0, FRAME_SIZE);
    }
#endif
    current_data_idx = 0;
    current_error_idx = 0;
    max_error_frameNum = -1;
    max_error_count = -1;
}

static size_t process_line(const uint8_t *buf, uint8_t *output, size_t startIdx, size_t outSize, int currentFrame)
{
    size_t dataIdx = startIdx;
    errorCounterFrame[current_error_idx] = finishedCounter;
    errorCounter[current_error_idx] = 0;
    for (int j = 0; j < FRAME_SIZE; j += TEST_W)
    {
        // unsigned short padding = buf[TEST_W - 2];
        //   if (padding != 0)
        // if (buf[j * TEST_H] != 0xFF || buf[j * TEST_H] != 0x55)
        // {
        //     output[dataIdx] = 0xEE;
        //     dataIdx++;
        //     if (dataIdx == outSize)
        //         dataIdx = 0;
        //     continue;
        // }
        {
            for (int i = 1; i < TEST_W - 2; i++)
            {
                uint8_t c = buf[i + j];

                if (c != 0)
                {
                    output[dataIdx] = c;
#ifdef ERROR_TRACE
                    errorCounter[current_error_idx] += 1;
                    if (max_error_count < errorCounter[current_error_idx])
                    {
                        max_error_count = errorCounter[current_error_idx];
                        if (max_error_frameNum != errorCounterFrame[current_error_idx])
                        {
                            max_error_frameNum = errorCounterFrame[current_error_idx];
                            memcpy(errorBuffer, buf, sizeof(errorBuffer));
                        }
                    }
#endif
                    dataIdx++;
                    if (dataIdx == outSize)
                        dataIdx = 0;
                    //     printf("L>");
                }
                // else if (buf[i + j * TEST_H] != 0xFF)
                // {
                //     printf("%c", buf[i + j * TEST_H]);
                // }
                //  printf(" %hhu", buf[i + j * TEST_H]);
            }

            // printf("[%hu]\n", padding);
        }
    }

    if (dataIdx != startIdx)
    {
        current_error_idx++;
    }
    return dataIdx;
}
typedef struct buffer_chain
{
    esp_cam_ctlr_trans_t *current;
    esp_cam_ctlr_trans_t *prev;
} buffer_chain_t;
#define BUFF_COUNT 3
esp_cam_ctlr_trans_t buffers[BUFF_COUNT];
int buffersSize[BUFF_COUNT];
bool trixy = true;
int buffCircle = 0;
static IRAM_ATTR bool s_camera_get_new_vb(esp_cam_ctlr_handle_t handle, esp_cam_ctlr_trans_t *trans, void *user_data)
{
    // buffer_chain_t *chain = (buffer_chain_t *)user_data;

    // trans->buffer = chain->current->buffer;
    // trans->buflen = chain->current->buflen;
    trans->buffer = buffers[buffCircle].buffer;
    trans->buflen = buffers[buffCircle].buflen;
    buffCircle++;
    if (buffCircle == BUFF_COUNT)
    {
        buffCircle = 0;
    }
    //  buffersSize[startedCounter] = trans->received_size;
    startedCounter++;
    // // if (startedCounter == 2)
    // {
    //     // buffer_chain_t *chain = (buffer_chain_t *)user_data;
    //     esp_cam_ctlr_trans_t *c = chain->current;
    //     chain->current = chain->prev;
    //     chain->prev = c;
    // }
    //  ESP_LOGI(TAG, "Waiting for a frame (VSYNC/HREF from FPGA)...");
    return false;
}
// size_t recSize = 0;
bool markError = false;
int errorSize = 0;
static IRAM_ATTR bool s_camera_get_finished_trans(esp_cam_ctlr_handle_t handle, esp_cam_ctlr_trans_t *trans, void *user_data)
{
    // this called 27000 times between printouts lets grab the first frame only and see if its aligned
    buffersSize[buffCircle] = trans->received_size;
    current_data_idx = process_line(trans->buffer, dataBuffer, current_data_idx, DATA_BUFFER_SIZE, finishedCounter);
    finishedCounter++;
    if (finishedCounter > 1)
    {
        uint8_t *data = (uint8_t *)trans->buffer;
        bool error = data[0] != 0xFF;
        if (!error)
        {
            for (int i = 16; i < FRAME_SIZE; i += 16)
            {

                error = data[i] != 0x55;
                if (error)
                {

                    break;
                }
            }
        }
        error = error || trans->received_size != 256;
        if (error)
        {
            errorSize = trans->received_size;
            memcpy(errorBuffer, data, errorSize);
            markError = true;
            //  ESP_ERROR_CHECK(esp_cam_ctlr_stop(handle));
            //   ESP_ERROR_CHECK(esp_cam_ctlr_start(handle));
        }
    }

    return false;
}
// int ccc = 0;
// static void IRAM_ATTR lcd_cam_isr(void *arg)
// {
//     // uint32_t status = LCD_CAM.int_st.val;
//     ccc++;
//     // if (status & LCD_CAM_CAM_HS_INT_ST) {
//     // Clear the interrupt
//     LCD_CAM.lc_dma_int_clr.cam_hs_int_clr = 0;

//     // --- Your code here: handle line event ---
//     // e.g. toggle a GPIO, increment a counter, etc.
//     //  }

//     // clear any other pending bits you care about
// }
#include "led_strip.h"
#include "esp_log.h"

#define LED_PIN 48  // RGB LED pin on ESP32-S3 DevKitC-1
#define LED_COUNT 1 // Only one pixel on the board

static void dump_cam_regs(const char *reason)
{
    // Use same TAG you already use in this file
    ESP_LOGW(TAG, "================ CAM DEBUG DUMP (%s) ================", reason);

    // -------- LCD_CAM: camera core --------
    ESP_LOGW(TAG, "CAM_CTRL    = 0x%08" PRIx32, LCD_CAM.cam_ctrl.val);
    ESP_LOGW(TAG, "CAM_CTRL1   = 0x%08" PRIx32, LCD_CAM.cam_ctrl1.val);

    // -------- LCD_CAM: DMA side (internal camera DMA) --------
    ESP_LOGW(TAG, "LC_DMA_INT_RAW          = 0x%08" PRIx32, LCD_CAM.lc_dma_int_raw.val);
    ESP_LOGW(TAG, "LC_DMA_INT_ST           = 0x%08" PRIx32, LCD_CAM.lc_dma_int_st.val);
    ESP_LOGW(TAG, "LC_DMA_INT_ENA          = 0x%08" PRIx32, LCD_CAM.lc_dma_int_ena.val);
    ESP_LOGW(TAG, "LC_DMA_INT_CLR          = 0x%08" PRIx32, LCD_CAM.lc_dma_int_clr.val);

    // -------- GDMA RX channel used by camera --------
    int ch = 0;

    ESP_LOGW(TAG, "GDMA RX CH%d INT_RAW    = 0x%08" PRIx32,
             ch, GDMA.channel[ch].in.int_raw.val);
    ESP_LOGW(TAG, "GDMA RX CH%d INT_ST     = 0x%08" PRIx32,
             ch, GDMA.channel[ch].in.int_st.val);
    ESP_LOGW(TAG, "GDMA RX CH%d INT_ENA    = 0x%08" PRIx32,
             ch, GDMA.channel[ch].in.int_ena.val);
    ESP_LOGW(TAG, "GDMA RX CH%d INT_CLR    = 0x%08" PRIx32,
             ch, GDMA.channel[ch].in.int_clr.val);
    ESP_LOGW(TAG, "GDMA RX CH%d INFIFO_ST  = 0x%08" PRIx32,
             ch, GDMA.channel[ch].in.infifo_status.val);
    ESP_LOGW(TAG, "GDMA RX CH%d IN_STATE   = 0x%08" PRIx32,
             ch, GDMA.channel[ch].in.state.val);
    ESP_LOGW(TAG, "GDMA RX CH%d IN_LINK    = 0x%08" PRIx32,
             ch, GDMA.channel[ch].in.link.val);

    ESP_LOGW(TAG, "=====================================================");
}

// static const char *TAG = "rgb_off";
void app_main(void)
{

    // led_strip_handle_t led_strip;
    // led_strip_config_t strip_config = {
    //     .strip_gpio_num = LED_PIN,
    //     .max_leds = LED_COUNT,
    //     .led_model = LED_MODEL_WS2812};

    // led_strip_rmt_config_t rmt_config = {
    //     .resolution_hz = 10 * 1000 * 1000, // 10 MHz
    // };

    // ESP_ERROR_CHECK(led_strip_new_rmt_device(&strip_config, &rmt_config, &led_strip));
    // ESP_LOGI(TAG, "RGB LED driver initialized");

    // // Turn LED OFF
    // ESP_ERROR_CHECK(led_strip_set_pixel(led_strip, 0, 0, 0, 0)); // index 0, R=G=B=0
    // ESP_ERROR_CHECK(led_strip_refresh(led_strip));

    // ESP_LOGI(TAG, "RGB LED turned OFF");

    // ... in your setup code ...

    esp_log_level_set("*", ESP_LOG_DEBUG);
    esp_cam_ctlr_handle_t cam = NULL;

    // Pin map for the DVP (LCD_CAM) port
    esp_cam_ctlr_dvp_pin_config_t pin_cfg = {
        .data_width = CAM_CTLR_DATA_WIDTH_8,
        .data_io = {PIN_D0, PIN_D1, PIN_D2, PIN_D3, PIN_D4, PIN_D5, PIN_D6, PIN_D7,
                    -1, -1, -1, -1, -1, -1, -1, -1}, // only 8-bit used
        .vsync_io = PIN_VSYNC,
        .de_io = PIN_HREF, // DE/HREF line
        .pclk_io = PIN_PCLK,
        .xclk_io = GPIO_NUM_NC, // -1 means no XCLK output
    };

    // Controller config for raw 8-bit capture via LCD_CAM
    esp_cam_ctlr_dvp_config_t cfg = {
        .ctlr_id = 0,
        .clk_src = CAM_CLK_SRC_DEFAULT,
        .h_res = TEST_W,
        .v_res = TEST_H + 2,
        .input_data_color_type = CAM_CTLR_COLOR_RAW8, // 8-bit raw
        .dma_burst_size = 64,                         // safe default
        .pin = &pin_cfg,
        .bk_buffer_dis = 1, // no backup buffer
        .xclk_freq = 0,     // 0 => don’t drive XCLK
        .external_xtal = 1,
        .pic_format_jpeg = 0};

    esp_cam_ctlr_evt_cbs_t callbacks = {
        .on_get_new_trans = s_camera_get_new_vb,
        .on_trans_finished = s_camera_get_finished_trans,
    };

    ESP_ERROR_CHECK(esp_cam_new_dvp_ctlr(&cfg, &cam)); // alloc + init
                                                       //  esp_cam_ctlr_dvp_cam_t *ctlr = (esp_cam_ctlr_dvp_cam_t *)cam;

    // Allocate a single frame buffer (line-aligned is handled by API)
    size_t frame_bytes = TEST_W * TEST_H * BYTES_PER_PIXEL;
    // void *frame_buf = esp_cam_ctlr_alloc_buffer(cam, frame_bytes, MALLOC_CAP_DMA);
    // esp_cam_ctlr_trans_t trans1 = {
    //     .buffer = esp_cam_ctlr_alloc_buffer(cam, frame_bytes, MALLOC_CAP_INTERNAL | MALLOC_CAP_DMA),
    //     .buflen = frame_bytes};
    // esp_cam_ctlr_trans_t trans2 = {
    //     .buffer = esp_cam_ctlr_alloc_buffer(cam, frame_bytes, MALLOC_CAP_INTERNAL | MALLOC_CAP_DMA),
    //     .buflen = frame_bytes};
    buffer_chain_t chain;
    // chain.current = &trans1;
    // chain.prev = &trans2;
    for (int i = 0; i < BUFF_COUNT; i++)
    {
        buffers[i].buffer = esp_cam_ctlr_alloc_buffer(cam, frame_bytes + 32, MALLOC_CAP_INTERNAL | MALLOC_CAP_DMA);
        buffers[i].buflen = frame_bytes + 32;
        memset(buffers[i].buffer, i, frame_bytes + 32);
    }

    // memset(trans1.buffer, 0, frame_bytes);
    // memset(trans2.buffer, 0, frame_bytes);
    //  ESP_LOGI(TAG, "Allocated frame buffer %p (%u bytes)", frame_buf, (unsigned)frame_bytes);

    ESP_ERROR_CHECK(esp_cam_ctlr_register_event_callbacks(cam, &callbacks, &chain));
    int counters[3];
    counters[0] = 0;
    counters[1] = 0;
    counters[2] = 0;
    // erik_custom_init(cam, (void *)counters);
    //   LCD_CAM.cam_ctrl1.cam_vsync_filter_en = 1;

    // Threshold is in PCLK cycles (pick something smaller than your shortest real pulse)
    //  LCD_CAM.cam_ctrl.cam_vsync_filter_thres = 2; // ignore VSYNC pulses ≤2 PCLK
    ESP_ERROR_CHECK(esp_cam_ctlr_enable(cam)); // enable
    ESP_ERROR_CHECK(esp_cam_ctlr_start(cam));  // start capture engine
                                               // Prepare one transaction that receives exactly one frame
                                               //  cam_ll_set_recv_data_bytelen(&LCD_CAM, 16);
    // Blocking receive (timeout: portMAX_DELAY). You can also poll or use callbacks.
    // ESP_LOGI(TAG, "Waiting for a frame (VSYNC/HREF from FPGA)...");

    // Return the buffer to the driver or free it if you won’t reuse
    // ESP_ERROR_CHECK(esp_cam_ctlr_free_buffer(cam, frame_buf));
    // cam_clock_source_t tt;
    //  cam_ll_get_clk_src(&LCD_CAM, &tt);
    //  ESP_LOGI(TAG, "CLOCK %d", tt);
    bool en;
    // cam_ll_get_vh_de_mode(&LCD_CAM, &en);
    // ESP_LOGI(TAG, "VH_DE  %d", en ? true : false);
    // esp_cam_ctlr_dvp_cam_get_frame_size();
    // LCD_CAM.cam_ctrl.cam_clk_sel = 0;
    // LCD_CAM.lc_dma_int_ena.val = 0;
    // LCD_CAM.lc_dma_int_clr.val = 0xFFFFFFFF;

    // Clear any pending interrupts
    // LCD_CAM.cam_ctrl1.cam_line_int_num = 3;

    // Enable the HSYNC interrupt
    // LCD_CAM.lc_dma_int_ena.cam_hs_int_ena = 1;

    // intr_handle_t lcd_cam_isr_handle;
    // Allocate and attach the ISR to the LCD_CAM peripheral
    // ESP_ERROR_CHECK(esp_intr_alloc(ETS_LCD_CAM_INTR_SOURCE,
    //                                ESP_INTR_FLAG_IRAM | ESP_INTR_FLAG_LEVEL1,
    //                                lcd_cam_isr,
    //                                NULL,
    //                                &lcd_cam_isr_handle));

    // LCD_CAM.cam_ctrl1.cam_rec_data_bytelen = 8;
    // LCD_CAM.lc_dma_int_ena.cam_hs_int_ena = 1;
    // LCD_CAM.cam_ctrl.cam_update = 1;
    uint8_t buff[frame_bytes + 32];
    // int i = 5;
    int lastCounter = -1;
    dump_cam_regs("normal");
    while (true)
    {
        if (lastCounter >= finishedCounter)
        {
            dump_cam_regs("error");
            ESP_LOGW(TAG, "Error recovered 2");
            ESP_ERROR_CHECK(esp_cam_ctlr_stop(cam));
            ESP_ERROR_CHECK(esp_cam_ctlr_disable(cam));
            ESP_ERROR_CHECK(esp_cam_ctlr_enable(cam));
            ESP_ERROR_CHECK(esp_cam_ctlr_start(cam));
        }
        lastCounter = finishedCounter;
        if (markError)
        {
            markError = false;
            // markError = false;
            ESP_LOGE(TAG, "Size Error %d", errorSize);
            hexdump_head(errorBuffer, 0, frame_bytes);
            vTaskDelay(pdMS_TO_TICKS(1000));

            continue;
        }
        // i--;
        int t = buffCircle; // == 0 ? BUFF_COUNT - 1 : buffCircle - 1;
        memcpy(buff, (const uint8_t *)buffers[t].buffer, sizeof(buff));
        ESP_LOGI(TAG, "thinking %d %d %d %d", startedCounter, finishedCounter, buffersSize[t], t);
        //   ESP_LOGI(TAG, "Got frame: %ux%u, %u bytes", TEST_W, TEST_H, (unsigned)trans.received_size);
        //  if (finishedCounter == BUFF_COUNT)
        {

            //  vTaskDelay(pdMS_TO_TICKS(1000));
            // esp_cache_msync(chain.prev->buffer, frame_bytes, ESP_CACHE_MSYNC_FLAG_DIR_M2C | ESP_CACHE_MSYNC_FLAG_TYPE_DATA | ESP_CACHE_MSYNC_FLAG_INVALIDATE);
            //    hexdump_head((const uint8_t *)chain.prev->buffer, 128 * 128, 128 * 128);
            // for (int i = 0; i < BUFF_COUNT; i++)
            // int i = 0;
            {

                // printf("---------------------------[%d]-----[%d]----[%p]\n", i, buffersSize[i], buffers[i].buffer);
                dump_data();
                //    hexdump_head(errorBuffer, 0, frame_bytes);

                hexdump_head(buff, 0, frame_bytes + 32);
                //  dump_line((const uint8_t *)buffers[i].buffer);

                // hexdump_head((const uint8_t *)buffers[i].buffer, frame_bytes - TEST_W, TEST_W);

                ///!!!!!!!!!!!!!!add error interupt log let see if that do anything
            }
            // break;
        }
        // printf("%u \n", recSize);
        // dump_line((const uint8_t *)chain.prev->buffer);
        //  ESP_LOGI(TAG, "Lines: %d Frames: %d Partial: %d", counters[2], counters[1] - 1, counters[0]);
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
    // Stop if you only needed a smoke test
    ESP_ERROR_CHECK(esp_cam_ctlr_stop(cam));
    ESP_ERROR_CHECK(esp_cam_ctlr_disable(cam));
    ESP_ERROR_CHECK(esp_cam_ctlr_del(cam));
    ESP_LOGI(TAG, "Done.");
}
