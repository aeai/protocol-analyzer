#include <stdio.h>
#include <inttypes.h>
#include "esp_log.h"
#include "esp_err.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "packetizer.h"
#include "dvp.h"
#include "server.h"

#define TASK_STACK_SIZE (4096 * 4)
#define EVENT_BOUNDLE_MARKER 0xAB
#define PACKETIZER_DEBUG_CORRUPTION 0
static const char *TAG = "PCKT";
TaskHandle_t packetizerTask;

static volatile bool s_capture_active = true;
void packetizer_set_capture_active(bool active)
{
    s_capture_active = active;
}
void packetize(uint8_t *dataBuffer, int size)
{
}

static void hexdump_head(const uint8_t *buf, size_t start, size_t len)
{
    printf("\n");
    size_t n = start + len;
    for (size_t i = start; i < n; i += DVP_FRAME_W)
    {
        printf("%04u: ", (unsigned)i);
        for (size_t j = 0; j < DVP_FRAME_W && (i + j) < n; ++j)
        {
            printf("%02X ", buf[i + j]);
        }
        printf("\n");
    }
}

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

static inline uint8_t analyzer_event_get_analyzer(const analyzer_event_t *event)
{
    return (event->fields.header >> 5) & 0x07;
}

static inline uint8_t analyzer_event_get_payload_length(const analyzer_event_t *event)
{
    return event->fields.header & 0x1F;
}

static size_t process_analyzer_event(const uint8_t *buf, size_t startIdx, analyzer_event_t *evt)
{
    size_t currentIdx = startIdx;
    bool messageStarted = evt->status == AEPS_PARTIAL;
    for (; currentIdx < DVP_FRAME_SIZE; currentIdx++)
    {
        uint8_t c = buf[currentIdx];

        if (!messageStarted && c == 0x55)
        {
            messageStarted = true;
            evt->byteCounter = 0;
            evt->status = AEPS_PARTIAL;
            //  hexdump_head(buf,0,DVP_FRAME_SIZE);
        }
        else if (messageStarted)
        {
            if (evt->byteCounter < AE_SIZE)
            {
                evt->data[evt->byteCounter] = c;
            }
            else
            {
                messageStarted = false;
                if (c == 0xFA)
                {
                    evt->status = AEPS_COMPLETE;
                    return currentIdx + 1;
                }
                else
                {
#if PACKETIZER_DEBUG_CORRUPTION
                    printf("WrongEnd %02X \n", c);
                    size_t dumpStart = currentIdx >= 16 ? currentIdx - 16 : 0;
                    size_t dumpLen = DVP_FRAME_SIZE - dumpStart;
                    if (dumpLen > 32)
                    {
                        dumpLen = 32;
                    }
                    hexdump_head(buf, dumpStart, dumpLen);
#endif
                    evt->status = AEPS_ERROR;
                    return currentIdx + 1;
                }
            }
            evt->byteCounter++;
        }
    }

    return currentIdx;
}

static void packetizer_task(void *pvParameters)
{

    uint8_t buffer[DVP_FRAME_SIZE];
    uint8_t boundle[577];
    boundle[0] = EVENT_BOUNDLE_MARKER;
    int boundle_idx = 1;
    int current_data_idx = 0;
    ESP_LOGI(TAG, "Core: %d", xPortGetCoreID());
    analyzer_event_t current_event;
    memset(&current_event, 0, sizeof(current_event));
    current_event.status = AEPS_NA;
    int frameCounter = 0;
    while (true)
    {

        memset(&buffer, 0, DVP_FRAME_SIZE);
        dvp_receive_frame(buffer);
        frameCounter++;
        current_data_idx = 0;
        while (current_data_idx < DVP_FRAME_SIZE)
        {
            current_data_idx = process_analyzer_event(buffer, current_data_idx, &current_event);
            //   hexdump_head(buffer,0,DVP_FRAME_SIZE);
            if (current_event.status == AEPS_COMPLETE)
            {
                memcpy(&boundle[boundle_idx], current_event.data, AE_SIZE);
                boundle_idx += AE_SIZE;
                memset(&current_event, 0, sizeof(current_event));

                current_event.status = AEPS_NA;
            }
            else if (current_event.status == AEPS_ERROR)
            {
#if PACKETIZER_DEBUG_CORRUPTION
                printf("ERROR: ");
                for (int i = 0; i < AE_SIZE; i++)
                {
                    printf("%02X ", current_event.data[i]);
                }
                printf("\n");
#endif
                memset(&current_event, 0, sizeof(current_event));
                current_event.status = AEPS_NA;
            }
            else if (current_event.status == AEPS_PARTIAL)
            {
                // DO nothing
            }

            if (boundle_idx >= 577 - AE_SIZE)
            {
                printf("Sending inside frame: %d", boundle_idx);
                server_send_packet(boundle, boundle_idx);
                boundle_idx = 1;
                boundle[0] = EVENT_BOUNDLE_MARKER;
            }
        }
        // make sure we flush everything if capture is disabled otherwise we are batching
        int flush_threshold = s_capture_active ? 128 : 2;
        if (boundle_idx >= flush_threshold)
        {
            frameCounter = 0;
            if (boundle_idx > 1)
            {
                server_send_packet(boundle, boundle_idx);
                boundle_idx = 1;
                boundle[0] = EVENT_BOUNDLE_MARKER;
            }
        }
    }
}

void init_packetizer(void)
{
    if (xTaskCreatePinnedToCore(packetizer_task, "packetizer", TASK_STACK_SIZE, NULL, 10, &packetizerTask, 1) != pdPASS)
    {
        ESP_LOGE(TAG, "Failed to start kvm_control_task");
    }
}
