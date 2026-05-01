#include "esp_log.h"
#include "esp_err.h"
#include "server.h"
#include "dvp.h"
#include "packetizer.h"
#include "control.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
static const char *TAG = "MAIN";


void app_main(void)
{
    ESP_LOGI(TAG, "Main started");
    ESP_LOGI(TAG, "Core: %d", xPortGetCoreID());
  //  init_dvp();
  //  init_server();
  //  init_packetizer();
    init_control();
    while(true)//we can remove this after we start the other tasks
    {
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}