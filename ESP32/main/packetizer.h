#ifndef PACKETIZER_H_
#define PACKETIZER_H_ 1
void init_packetizer();

#define AE_SIZE 12
#define AE_TIMESTAMP_SIZE    6
#define AE_MAX_PAYLOAD_SIZE  4

typedef enum {
    AEPS_NA,
    AEPS_COMPLETE,
    AEPS_ERROR,
    AEPS_PARTIAL,
    AEPS_NUM
} analyzer_event_parse_status_t;


typedef struct {
    uint8_t header;
    uint8_t channel;
    uint8_t timestamp[AE_TIMESTAMP_SIZE];
    uint8_t payload[AE_MAX_PAYLOAD_SIZE];
} analyzer_event_fields_t;

typedef struct {
    analyzer_event_parse_status_t status;
    uint8_t byteCounter;
    union {
        analyzer_event_fields_t fields;
        uint8_t data[sizeof(analyzer_event_fields_t)];
    };
} analyzer_event_t;

#endif