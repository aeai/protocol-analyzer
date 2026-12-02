#ifndef PROBE_MANAGER_H_
#define PROBE_MANAGER_H_ 1
#include <stdint.h>
#define PR_DATA_CHANNELS_PER_PROBE 10
#define PR_MAX_DECODER_INPUTS PR_DATA_CHANNELS_PER_PROBE
#define PR_MAX_ORCHESTRATOR_CHANNELS PR_DATA_CHANNELS_PER_PROBE
#define PR_DECODER_INVALID_PORT 0xFFFF
#define PR_DECODER_INVALID_ORCHESTRATOR_CHANNEL 0xFF
#define PR_DECODER_UNASSIGNED_SLOT 0xFF
#define PR_DECODER_ROUTE_OFF 0xFF
#define PR_PROBE_SLOTS 4
#define PR_NUM_OF_UART_DECODERS 8
#define PR_NUM_OF_I2C_DECODERS 8
typedef struct
{
    uint8_t bytes[16];
} uuid_t;

typedef struct analyzer_probe analyzer_probe;
typedef void (*probe_interrupt_cb_t)(uint8_t slot, analyzer_probe *ctx);
typedef enum
{
    PS_EMPTY,
    PS_ATTACHED,
    PS_DETACHED,
    PS_ERROR,
    PS_NUM
} probe_state_t;

struct analyzer_probe
{
    probe_state_t state;
    uuid_t type_id;
    uuid_t unique_id;
    uint8_t revision;
    void *probe_data;
    probe_interrupt_cb_t probe_interrupt_cb;
};

typedef enum
{
    DT_UART,
    DT_I2C,
    DT_NUM
} decoder_type_t;
typedef struct
{
    decoder_type_t decoder_type;
    uint8_t assigned_slot;
    uint8_t orchestrator_channels[PR_MAX_ORCHESTRATOR_CHANNELS];
    uint16_t input_ports[PR_MAX_DECODER_INPUTS];
} analyzer_decoder_t;

void init_probe_manager(void);
const analyzer_decoder_t *probe_get_decoders(uint8_t slot, int *startIndex);
const analyzer_probe *probe_get_probe(uint8_t slot);
#endif