#include <stdio.h>
#include <inttypes.h>
#include "esp_log.h"
#include "esp_err.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "packetizer.h"
#include "dvp.h"
#include "server.h"

#define TASK_STACK_SIZE (4096)
static const char *TAG = "PCKT";
TaskHandle_t packetizerTask;
void packetize(uint8_t* dataBuffer, int size)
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


static size_t process_line(const uint8_t *buf, uint8_t *output, size_t startIdx, size_t outSize, bool* error, bool* end)
{
    size_t dataIdx = startIdx;
    for (int j = 0; j < DVP_FRAME_SIZE; j += DVP_FRAME_W)
    {
            for (int i = 1; i < DVP_FRAME_W - 2; i++)
            {
                uint8_t c = buf[i + j];

                if (c != 0 && c != 0x0E - i)
                {
                 //   *end = true;
                    if ((c < 0x20 || c > 0x7F) && c != 0x0A)
                    {
                            *error = true;
                    }
                    output[dataIdx] = c;
                    dataIdx++;
                    if (dataIdx == outSize)
                        dataIdx = 0;
                    if(c == '\n')
                    {
                        *end = true;
                    }
                }
            }
    }

    return dataIdx;
}

static void packetizer_task( void *pvParameters )
{

    uint8_t buffer[DVP_FRAME_SIZE];
    uint8_t output[512];
    uint8_t boundle[512];
    int boundle_idx = 0;
    int current_data_idx = 0;
    ESP_LOGI(TAG, "Core: %d", xPortGetCoreID());
    while(true)
    {
       
        memset(&buffer,0, DVP_FRAME_SIZE);
        dvp_receive_frame(buffer);
        bool end = false;
        bool error = false;
        current_data_idx = process_line(buffer, output, current_data_idx, 512, &error, &end);
        if(error){
            ESP_LOGI(TAG, "Packetizer error");
            hexdump_head(buffer,0,DVP_FRAME_SIZE);
        }
        if(end)
        {
             ESP_LOGI(TAG, "Packetizer %u %d",dvp_get_current_frame_idx(), current_data_idx);
            size_t i = 0;
            for (; i < current_data_idx; i++)
            {
                printf("%c", output[i]);
                boundle[boundle_idx] = output[i];
                boundle_idx++;
                if(output[i] == '\n')
                {
                    break;
                }
            }
          //   if(boundle_idx > 400)
             {
                srv_send_packet(boundle, boundle_idx);
                boundle_idx = 0;
             }
            current_data_idx = 0;
        }
     
       //   ESP_LOGI(TAG, "Packetizer %u",dvp_get_current_frame_idx());
        //hexdump_head(buffer,0,DVP_FRAME_SIZE);
        //vTaskDelay(2000 / portTICK_PERIOD_MS);
    }
}




void init_packetizer()
{
    if (xTaskCreatePinnedToCore(packetizer_task, "packetizer", TASK_STACK_SIZE, NULL, 10, &packetizerTask, 1) != pdPASS)
    {
        ESP_LOGE(TAG, "Failed to start kvm_control_task");
    }
}

