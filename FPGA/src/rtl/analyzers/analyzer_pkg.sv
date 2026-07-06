`default_nettype none
package analyzer_pkg;
 localparam int unsigned TIMESTAMP_WIDTH = 48;
 localparam int unsigned ANALYZER_TYPE_FIELD_WIDTH = 3;
 localparam int unsigned ANALYZER_PAYLOAD_LENGTH_FIELD_WIDTH = 5;
 localparam int unsigned ANALYZER_MAX_PAYLOAD = 4;
 localparam int unsigned ANALYZER_CHANNEL_LENGTH = 8;
 localparam int unsigned ANALYZER_INDEX_LENGTH = 32;
typedef logic[TIMESTAMP_WIDTH-1:0] analyzer_timestamp_t;
typedef logic[ANALYZER_INDEX_LENGTH-1:0] analyzer_package_idx_t;
typedef logic[8*ANALYZER_MAX_PAYLOAD-1:0] analyzer_payload_t;
typedef logic[ANALYZER_PAYLOAD_LENGTH_FIELD_WIDTH-1:0] analyzer_payload_length_t;
typedef logic[ANALYZER_CHANNEL_LENGTH-1:0] analyzer_channel_length_t;

typedef enum logic [ANALYZER_TYPE_FIELD_WIDTH-1:0] {
    UNKNOWN = 3'd0,
    UART= 3'd1,
    I2C= 3'd2,
    CAN= 3'd3
} analyzer_type_enum;


//MSB     3                5         8         32        48         32     LSB
//+----------+----------------+---------+---------+-----------+-----------+
//| analyzer | payload_length | channel |  index  | timestamp |  payload  |
//+----------+----------------+---------+---------+-----------+-----------+
// 128 bits / 16 bytes total. Keep in sync with ESP32 packetizer.h + WEB webSocketParser.ts.

typedef struct packed{
    analyzer_type_enum analyzer;
    analyzer_payload_length_t payload_length;
    analyzer_channel_length_t channel;
    analyzer_package_idx_t index;
    analyzer_timestamp_t timestamp;
    analyzer_payload_t payload;
} analyzer_event_t;

 localparam int unsigned ANALYZER_EVENT_SIZE = $bits(analyzer_event_t);
 localparam int unsigned ANALYZER_EVENT_PAYLOAD_SIZE = $bits(analyzer_payload_t);
 localparam int unsigned ANALYZER_EVENT_PAYLOAD_LOCATION = $bits(analyzer_payload_t);
endpackage
`default_nettype wire