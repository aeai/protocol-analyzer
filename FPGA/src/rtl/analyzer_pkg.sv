`default_nettype none
package analyzer_pkg;
 localparam int unsigned TIMESTAMP_WIDTH = 48;
 localparam int unsigned ANALYZER_MAX_PAYLOAD = 4;

typedef logic[TIMESTAMP_WIDTH-1:0] analyzer_timestamp_t;
typedef logic[8*ANALYZER_MAX_PAYLOAD-1:0] analyzer_payload_t;
typedef logic[$clog2(ANALYZER_MAX_PAYLOAD)-1:0] analyzer_payload_length_t;

typedef enum logic [1:0] {
    UART,
    I2C,
    CAN
} analyzer_type_enum;

typedef struct packed{
    analyzer_type_enum analyzer;
    analyzer_timestamp_t timestamp;
    analyzer_payload_length_t payload_length;
    analyzer_payload_t payload;
} analyzer_event_t;

 localparam int unsigned ANALYZER_EVENT_SIZE = $bits(analyzer_event_t);


endpackage
`default_nettype wire