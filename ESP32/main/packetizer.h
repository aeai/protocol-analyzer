#ifndef PACKETIZER_H_
#define PACKETIZER_H_ 1
#include <stdbool.h>
void init_packetizer(void);

void packetizer_set_capture_active(bool active);

#define AE_TIMESTAMP_SIZE 6
#define AE_INDEX_SIZE 4
#define AE_MAX_PAYLOAD_SIZE 4
#define AE_SIZE (AE_TIMESTAMP_SIZE + AE_INDEX_SIZE + AE_MAX_PAYLOAD_SIZE + 2)

typedef enum
{
    AEPS_NA,
    AEPS_COMPLETE,
    AEPS_ERROR,
    AEPS_PARTIAL,
    AEPS_NUM
} analyzer_event_parse_status_t;

typedef struct
{
    uint8_t header;
    uint8_t channel;
    uint8_t index[AE_INDEX_SIZE];
    uint8_t timestamp[AE_TIMESTAMP_SIZE];
    uint8_t payload[AE_MAX_PAYLOAD_SIZE];
} analyzer_event_fields_t;

typedef struct
{
    analyzer_event_parse_status_t status;
    uint8_t byteCounter;
    union
    {
        analyzer_event_fields_t fields;
        uint8_t data[sizeof(analyzer_event_fields_t)];
    };
} analyzer_event_t;

#endif