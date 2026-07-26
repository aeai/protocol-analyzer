`default_nettype none
import analyzer_pkg::*;
module i2c_analyzer 
    (
    input wire logic scl,
    input wire logic sda,
    output logic [1:0] debug_state,
    analyzer_if.analyzer_ports orc_bus
    );
localparam logic [2:0] I2C_SAMPLE_DELAY_CYCLES = 3'd3;
localparam int I2C_FLAG_ACK_BIT  = 0;
localparam int I2C_FLAG_TRANSACTION_END_BIT  = 1;
localparam int I2C_FLAG_INTERRUPT_START_CONDITION_BIT  = 2;
localparam int I2C_FLAG_INTERRUPT_STOP_CONDITION_BIT  = 3;
localparam int I2C_FLAG_REPEAT_START_CONDITION_BIT  = 4;
localparam int I2C_FLAG_AFTER_START_BIT = 5;
localparam int I2C_FLAG_START_MARGINAL_BIT = 6;
localparam int I2C_FLAG_STOP_MARGINAL_BIT = 7;
typedef enum logic [1:0] {IDLE, READ, ACK, WAIT_NEXT} state_t;

logic [2:0] scl_sync;
logic [3:0] sda_sync;
logic [2:0] sample_counter, sample_counter_nxt;
typedef enum logic [1:0] {WAIT_RISE, SAMPLE} sampler_state_t;
sampler_state_t sampler_state, sampler_state_nxt;
logic sample_available, sample_available_nxt;
logic current_sample, current_sample_nxt;
analyzer_timestamp_t field_start_timestamp, field_start_timestamp_nxt;
wire scl_now = scl_sync[1];
wire scl_prev = scl_sync[2];
wire sda_now = sda_sync[1];
wire sda_prev = sda_sync[2];
wire scl_rise =  scl_now & ~scl_prev;
wire scl_fall =  ~scl_now & scl_prev;
wire scl_high_stable = scl_now & scl_prev;
wire sda_fall =  sda_prev & ~sda_now;
wire sda_rise = ~sda_prev &  sda_now;
wire start_condition = scl_now & sda_fall;
wire stop_condition = scl_now & sda_rise;
wire start_condition_stable = scl_high_stable & sda_fall;
wire stop_condition_stable  = scl_high_stable & sda_rise;

wire start_marginal = start_condition & ~start_condition_stable;
wire stop_marginal  = stop_condition  & ~stop_condition_stable;
state_t state, state_nxt;
assign debug_state = state;
logic[7:0] data, data_nxt;
logic[3:0] counter, counter_nxt;
logic[7:0] meta, meta_nxt;
analyzer_event_t out_nxt;
logic valid_nxt;
wire sda_sample =
    (sda_sync[1] & sda_sync[2]) |
    (sda_sync[1] & sda_sync[3]) |
    (sda_sync[2] & sda_sync[3]);
logic possible_next_bit, possible_next_bit_nxt;
logic possible_next_bit_valid, possible_next_bit_valid_nxt;
logic enabled;
assign enabled = orc_bus.enabled && orc_bus.capture_enabled;
always_ff @(posedge orc_bus.clk or negedge orc_bus.rst_n) begin
     if (!orc_bus.rst_n) begin
        sample_counter <= I2C_SAMPLE_DELAY_CYCLES;
        sampler_state <= WAIT_RISE;
        sample_available <= 1'b0;
        current_sample <= 1'b1;
    end else begin
        sample_counter <= sample_counter_nxt;
        sampler_state <= sampler_state_nxt;
        sample_available <= sample_available_nxt;
        current_sample <= current_sample_nxt;
    end
end

always_comb begin
    sample_counter_nxt = sample_counter;
    sampler_state_nxt = sampler_state;
    sample_available_nxt = 1'b0;
    current_sample_nxt = current_sample;
    if (start_condition || stop_condition) begin
        sampler_state_nxt    = WAIT_RISE;
        sample_counter_nxt   = I2C_SAMPLE_DELAY_CYCLES;
        sample_available_nxt = 1'b0;
    end else begin
        case(sampler_state)
            WAIT_RISE: begin
                if(scl_rise) begin
                    sampler_state_nxt = SAMPLE;
                    sample_counter_nxt = I2C_SAMPLE_DELAY_CYCLES;
                end
            end
            SAMPLE: begin
                sample_counter_nxt = sample_counter - 1'b1;
                if(sample_counter_nxt == 3'd0) begin
                    sample_available_nxt = 1'b1;
                    current_sample_nxt = sda_sample;
                    sampler_state_nxt = WAIT_RISE;
                end
            end
            default: begin
                sampler_state_nxt = WAIT_RISE;
                sample_counter_nxt   = I2C_SAMPLE_DELAY_CYCLES;
                sample_available_nxt = 1'b0;
                current_sample_nxt   = 1'b1;
            end

        endcase
    end
end

always_ff @(posedge orc_bus.clk or negedge orc_bus.rst_n) begin
     if (!orc_bus.rst_n) begin
        scl_sync <= 3'b111;
        sda_sync <= '1;
    end else begin
        scl_sync <= {scl_sync[1:0], scl};
        sda_sync <= {sda_sync[3:0], sda};
    end
end

always_ff @(posedge orc_bus.clk or negedge orc_bus.rst_n) begin
    if (!orc_bus.rst_n) begin
        state <= IDLE;
        data <= '0;
        meta <= '0;
        counter <= 4'b1000;
        orc_bus.data.payload <= '0;
        orc_bus.data.analyzer <= I2C;
        orc_bus.data.timestamp <= '0;
        orc_bus.data.payload_length <= 'd2;
        orc_bus.valid <= '0;
        field_start_timestamp <= '0;
        possible_next_bit <= 1'b1;
        possible_next_bit_valid <= 1'b0;
    end else if(!enabled) begin
        state <= IDLE;
        data <= '0;
        meta <= '0;
        counter <= 4'b1000;
        orc_bus.data.payload <= '0;
        orc_bus.data.analyzer <= I2C;
        orc_bus.data.timestamp <= '0;
        orc_bus.data.payload_length <= 'd2;
        orc_bus.valid <= '0;
        field_start_timestamp <= '0;
        possible_next_bit <= 1'b1;
        possible_next_bit_valid <= 1'b0;
    end else begin
        state <= state_nxt;
        data <= data_nxt;
        meta <= meta_nxt;
        counter <= counter_nxt;
        orc_bus.data <= out_nxt;
        orc_bus.valid <= valid_nxt;
        possible_next_bit <= possible_next_bit_nxt;
        possible_next_bit_valid <= possible_next_bit_valid_nxt;
        field_start_timestamp <= field_start_timestamp_nxt;
    end
end

always_comb begin
    state_nxt = state;
    counter_nxt = counter;
    meta_nxt = meta;
    data_nxt = data;
    out_nxt = orc_bus.data;
    field_start_timestamp_nxt = field_start_timestamp;
    valid_nxt = 1'b0;
    possible_next_bit_nxt = possible_next_bit;
    possible_next_bit_valid_nxt = possible_next_bit_valid;
    if(start_condition) begin
        state_nxt = READ;
        counter_nxt = 4'b1000;
        meta_nxt = '0;
        meta_nxt[I2C_FLAG_AFTER_START_BIT] = 1'b1;
        meta_nxt[I2C_FLAG_START_MARGINAL_BIT] = start_marginal;
        data_nxt = '0;
        field_start_timestamp_nxt = orc_bus.timestamp;
        possible_next_bit_valid_nxt = 1'b0;
        if(state == READ || state == ACK) begin
            out_nxt.payload = '0;
            out_nxt.payload[7:0] = data;
            out_nxt.payload[15:8] = meta;
            out_nxt.payload[8+I2C_FLAG_INTERRUPT_START_CONDITION_BIT] = 1'b1;
            out_nxt.timestamp = field_start_timestamp;
            valid_nxt = 1'b1;
        end else if(state == WAIT_NEXT) begin
            out_nxt.payload = '0;
            out_nxt.payload[7:0] = data;
            out_nxt.payload[15:8] = meta;
            out_nxt.payload[8+I2C_FLAG_REPEAT_START_CONDITION_BIT] = 1'b1;
            out_nxt.timestamp = field_start_timestamp;
            valid_nxt = 1'b1;
        end
    end else if(stop_condition) begin
        state_nxt = IDLE;
        counter_nxt = 4'b1000;
        meta_nxt = '0;
        data_nxt = '0;
        possible_next_bit_valid_nxt = 1'b0;
        if(state != IDLE) begin
            out_nxt.payload = '0;
            out_nxt.payload[7:0] = data;
            out_nxt.payload[15:8] = meta;
            out_nxt.payload[8+I2C_FLAG_STOP_MARGINAL_BIT] = stop_marginal;
            out_nxt.timestamp = field_start_timestamp;
            valid_nxt = 1'b1;
            if(state == WAIT_NEXT) begin
                out_nxt.payload[8+I2C_FLAG_TRANSACTION_END_BIT] = 1'b1;
            end else begin
                out_nxt.payload[8+I2C_FLAG_INTERRUPT_STOP_CONDITION_BIT] = 1'b1;
            end    
        end  
    end else if(state == WAIT_NEXT && scl_fall && (possible_next_bit_valid || sample_available)) begin
                    out_nxt.payload = '0;
                    out_nxt.payload[7:0] = data;
                    out_nxt.payload[15:8] = meta;
                    possible_next_bit_valid_nxt = 1'b0;
                    valid_nxt = 1'b1;
                    counter_nxt = 4'd7;
                    meta_nxt = '0;
                    if(sample_available) begin //make sure we handle the case where sample get available at fall time
                         out_nxt.timestamp = field_start_timestamp;
                         data_nxt = {7'b0, current_sample};
                         field_start_timestamp_nxt =orc_bus.timestamp;
                    end else begin
                         data_nxt = {7'b0, possible_next_bit}; ///start from an empty shift register
                    end
                    state_nxt = READ;       
    end else if(sample_available) begin
            case(state)
                IDLE: begin
                    //do nothing
                end
                READ: begin
                    counter_nxt = counter - 4'b0001;
                    data_nxt = {data[6:0], current_sample};
                    if(counter == 4'b1000) begin
                        field_start_timestamp_nxt = orc_bus.timestamp;
                    end
                    if(counter_nxt == 4'b0) begin
                        counter_nxt = 4'b1000;
                        state_nxt = ACK;
                    end
                end
                ACK: begin
                    meta_nxt[I2C_FLAG_ACK_BIT] =  ~current_sample;
                    state_nxt = WAIT_NEXT;
                    possible_next_bit_valid_nxt = 1'b0;
                end

                WAIT_NEXT: begin
                    possible_next_bit_nxt = current_sample;
                    possible_next_bit_valid_nxt = 1'b1;
                    out_nxt.timestamp = field_start_timestamp;
                    field_start_timestamp_nxt = orc_bus.timestamp;
                end
                default: begin
                    state_nxt = IDLE;
                    counter_nxt = 4'd8;
                    data_nxt    = '0;
                    meta_nxt    = '0;
                end
            endcase
    end
end

endmodule
`default_nettype wire