#include <stdio.h>
#include <inttypes.h>
#include "esp_log.h"
#include "esp_err.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "packetizer.h"
#include "dvp.h"
#include "server.h"

#define TASK_STACK_SIZE (4096*4)
#define AE_HEADER_SIZE = 8;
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

                if (!messageStarted && c == 0x55 )
                {
                    messageStarted = true;
                    evt->byteCounter = 0;
                    evt->status = AEPS_PARTIAL;
                   //  hexdump_head(buf,0,DVP_FRAME_SIZE);
                }else if(messageStarted){
                    if(evt->byteCounter < AE_SIZE)
                    {
                    evt->data[evt->byteCounter] = c;
                    }
                    else
                    {
                        messageStarted = false;
                        if(c == 0xFA)
                        {
                            evt->status = AEPS_COMPLETE;
                            return currentIdx+1;
                        }
                        else
                        {
                            printf("WrongEnd %02X \n", c);
                            hexdump_head(buf,0,DVP_FRAME_SIZE);
                            evt->status = AEPS_ERROR;
                            return currentIdx+1;
                        }
                    }
                    evt->byteCounter++;
                }
    }

    return currentIdx;    
}

// static size_t process_line(const uint8_t *buf, uint8_t *output, size_t startIdx, size_t outSize, bool* error, bool* end)
// {
//     size_t dataIdx = startIdx;
//     bool messageStarted = false;
//     bool end = false;
//     int byteCounter = 0;
//     for (int j = 0; j < DVP_FRAME_SIZE; j += DVP_FRAME_W)
//     {
//             for (int i = 0; i < DVP_FRAME_W - 1; i++)
//             {
//                 uint8_t c = buf[i + j];

//                 if (!messageStarted && c == 0x55 )
//                 {
//                     messageStarted = true;
//                     byteCounter = 0;
//                 }else if(messageStarted){
    
//                     if(byteCounter == 0)
//                     {
//                         uint8_t type = (c >> 5) & 0b00000111;
//                         uint8_t payloadLenght = c & 0b11100000;

//                     }
//                 }
//                  //   *end = true;
//                     // if ((c < 0x20 || c > 0x7F) && c != 0x0A)
//                     // {
//                     //         *error = true;
//                     // }
//                     *error = true;
//                     output[dataIdx] = c;
//                     dataIdx++;
//                     if (dataIdx == outSize)
//                         dataIdx = 0;
//                     if(c == '\n' || dataIdx > 64)
//                     {
//                         *end = true;
//                     }
//                 }
//             }
//     }

//     return dataIdx;
// }

static void packetizer_task( void *pvParameters )
{

    uint8_t buffer[DVP_FRAME_SIZE];
    uint8_t boundle[576];
    int boundle_idx = 0;
    int current_data_idx = 0;
    ESP_LOGI(TAG, "Core: %d", xPortGetCoreID());
    analyzer_event_t current_event;
    memset(&current_event, 0, sizeof(current_event));
    current_event.status = AEPS_NA;
    int frameCounter = 0;
    while(true)
    {
       
        memset(&buffer,0, DVP_FRAME_SIZE);
        dvp_receive_frame(buffer);
        frameCounter++;
        current_data_idx = 0;
        while(current_data_idx < DVP_FRAME_SIZE)
        {
            current_data_idx = process_analyzer_event(buffer, current_data_idx, &current_event);
                //   hexdump_head(buffer,0,DVP_FRAME_SIZE);
            if(current_event.status == AEPS_COMPLETE)
            {
                memcpy(&boundle[boundle_idx], current_event.data, AE_SIZE);
                boundle_idx += AE_SIZE;
                memset(&current_event, 0, sizeof(current_event));
                
                current_event.status = AEPS_NA;
            }
            else if (current_event.status == AEPS_ERROR)
            {
                printf("ERROR: ");
                for(int i = 0 ; i < AE_SIZE;i++)
                {
                    printf("%02X ", current_event.data[i]);
                }
                 printf("\n");
                
                memcpy(&boundle[boundle_idx], current_event.data, AE_SIZE);
                boundle_idx += AE_SIZE;
                memset(&current_event, 0, sizeof(current_event));
                current_event.status = AEPS_NA;
            }
             else if (current_event.status == AEPS_PARTIAL)
            {
                    //DO nothing
            }

            if(boundle_idx >= 576-AE_SIZE)
            {
                printf("Sending inside frame: %d", boundle_idx);
                srv_send_packet(boundle, boundle_idx);
                boundle_idx = 0;
            }
        }


        if(boundle_idx >= 128)
        {
            frameCounter = 0;
            if(boundle_idx > 0)
            {
                printf("Sending after frame: %d \n", boundle_idx);
                srv_send_packet(boundle, boundle_idx);
                printf("OK: ");

                // for(int i = 0 ; i < boundle_idx;i++)
                // {
                //     printf("%02X ", boundle[i]);
                // }
                // printf("\n String: ");
                // for(int i = 8 ; i < boundle_idx;i+=12)
                // {
                //     for (int j = 0 ; j < 4;j++)
                //     {
                //         if((boundle[i+j] >= 0x20 && boundle[i+j] <= 0x7F))
                //         {
                //             printf("%c(%d)", boundle[i+j],i+j);
                //         }
                //     }
                // }
                // printf("\n");
                boundle_idx = 0;
            }
        }
    }
}




void init_packetizer()
{
    if (xTaskCreatePinnedToCore(packetizer_task, "packetizer", TASK_STACK_SIZE, NULL, 10, &packetizerTask, 1) != pdPASS)
    {
        ESP_LOGE(TAG, "Failed to start kvm_control_task");
    }
}

