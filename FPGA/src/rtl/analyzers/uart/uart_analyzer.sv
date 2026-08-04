`default_nettype none
import analyzer_pkg::*;
module uart_analyzer 
    #( 
        parameter int unsigned OS = 16,
        parameter int unsigned CLOCK_FREQUENCY_HZ = 100_000_000
    )
    (
    input wire logic rx,
    input wire logic[$clog2(CLOCK_FREQUENCY_HZ+1)-1:0] tick_per_bit,
    input wire logic[3:0] data_bits,
    input wire logic parity_bit,
    input wire logic stop_bits,
    analyzer_if.analyzer_ports orc_bus);
typedef enum logic [2:0] {IDLE, START, DATA, PARITY, STOP} state_type;
localparam int unsigned MID_POINT = OS/2;
localparam int UART_FLAG_9TH_BIT  = 0;
localparam int UART_FLAG_PARITY_BIT  = 1;
localparam int UART_FLAG_STOP_BIT  = 2;
localparam int MAX_DATA_BITS = 8; //count from 0 so 8 means 9
localparam int unsigned TICK_WIDTH = $clog2(CLOCK_FREQUENCY_HZ+1);

initial assert ((OS % 2) == 0 && OS >= 8) else $error("OS must be even and >=8");
state_type state, state_next;
analyzer_event_t out_nxt;
logic [MAX_DATA_BITS:0] data, data_nxt;
logic[6:0] meta, meta_nxt;
logic valid_nxt;
logic[3:0] data_bits_local,data_bits_local_nxt;
logic parity_bit_local,parity_bit_local_nxt;
logic stop_bits_local,stop_bits_local_nxt;
logic [$clog2(OS)-1:0] sample_counter;
logic [3:0] data_counter, data_counter_nxt;
logic [1:0] stop_bit_value, stop_bit_value_nxt;
logic current_bit;
logic sample_left;
logic sample_mid;
logic clock_enable;
logic enabled;
assign enabled = orc_bus.enabled && orc_bus.capture_enabled;

analyzer_timestamp_t field_start_timestamp, field_start_timestamp_nxt;
//2FF syncronizer + fall detector
 (* ASYNC_REG="TRUE", SHREG_EXTRACT="NO" *) logic rx_d1, rx_sync;
 logic rx_sync_q;
always_ff @(posedge orc_bus.clk or negedge orc_bus.rst_n) begin
    if (!orc_bus.rst_n) begin
        rx_d1             <= 1'b1;
        rx_sync           <= 1'b1; 
        rx_sync_q         <= 1'b1;
    end else begin
        rx_d1              <= rx;
        rx_sync           <= rx_d1;
        rx_sync_q         <= rx_sync;
    end
end

wire rx_fall = (rx_sync_q == 1'b1) && (rx_sync == 1'b0);

logic refresh_tick_per_bit,refresh_tick_per_bit_nxt;
fractional_clock_enable_dyn  #(.WIDTH(TICK_WIDTH)) u_os (
  .clk(orc_bus.clk), .rst_n(orc_bus.rst_n), .enable(clock_enable), .counter_limit(tick_per_bit), .step_size(OS) , .refresh_limit(refresh_tick_per_bit)
);

logic at_mid_m1,at_mid,at_mid_p1,at_bit_end;

//////////////////////////////////////////////////////////////////////////////////////////oversampling
assign at_mid_m1 = clock_enable & (sample_counter == MID_POINT-1);
assign at_mid    = clock_enable & (sample_counter == MID_POINT  );
assign at_mid_p1 = clock_enable & (sample_counter == MID_POINT+1);
assign at_bit_end= clock_enable & (sample_counter == OS-1);

always_ff @(posedge orc_bus.clk or negedge orc_bus.rst_n) begin
    if (!orc_bus.rst_n) begin
        sample_counter <= '0;
        sample_left <= 1'b1;
        sample_mid <= 1'b1;
        current_bit <= 1'b1;
    end else if(clock_enable) begin
        if(state == IDLE || at_bit_end)
            sample_counter <= 0;
        else
            sample_counter <= sample_counter +1;
        if (at_mid_m1) sample_left <= rx_sync;
        if (at_mid) sample_mid <= rx_sync;
        if (at_mid_p1) begin
            current_bit <= (rx_sync & sample_left) | (rx_sync & sample_mid) | (sample_left & sample_mid); //majority vote
        end
    end
end

/////////////////////////////////////////////////////////////////////////////////////////FSM
//fixing DRC violation, valid drives a fifo can't async reset
always_ff @(posedge orc_bus.clk) begin
 if(!orc_bus.rst_n) begin
        orc_bus.valid <= '0;
    end else begin
        orc_bus.valid <= valid_nxt;
    end   
end

always_ff @(posedge orc_bus.clk or negedge orc_bus.rst_n) begin
    if(!orc_bus.rst_n) begin
        state <= IDLE;
        data <= '0;
        data_counter <= '0;
        orc_bus.data.payload <= '0;
        orc_bus.data.analyzer <= UART;
        orc_bus.data.timestamp <= '0;
        orc_bus.data.payload_length <= 'd2;
        field_start_timestamp <= '0;
        refresh_tick_per_bit <= 1'b1;
        data_bits_local <= '0;
        parity_bit_local <= '0;
        stop_bits_local <= '0;
        meta <= '0;
        stop_bit_value <= '1;
    end else if(!enabled) begin
        state <= IDLE;
        data <= '0;
        data_counter <= '0;
        orc_bus.data.payload <= '0;
        orc_bus.data.analyzer <= UART;
        orc_bus.data.timestamp <= '0;
        orc_bus.data.payload_length <= 'd1;
        field_start_timestamp <= '0;   
        refresh_tick_per_bit <= 1'b1;    
        data_bits_local <= '0;
        parity_bit_local <= '0;
        stop_bits_local <= '0; 
        meta <= '0;
        stop_bit_value <= '1;
    end else begin
        state <= state_next;
        data <= data_nxt;
        data_counter <= data_counter_nxt;
        orc_bus.data <= out_nxt;
        field_start_timestamp <= field_start_timestamp_nxt;
        refresh_tick_per_bit <= refresh_tick_per_bit_nxt;
        data_bits_local <= data_bits_local_nxt;
        parity_bit_local <= parity_bit_local_nxt;
        stop_bits_local <= stop_bits_local_nxt;
        meta <= meta_nxt;
         stop_bit_value <=  stop_bit_value_nxt;
    end
end

always_comb begin
    state_next = state;
    data_nxt = data;
    data_counter_nxt = data_counter;
    out_nxt = orc_bus.data;
    field_start_timestamp_nxt = field_start_timestamp;
    valid_nxt = 1'b0;
    refresh_tick_per_bit_nxt = 1'b0;
    data_bits_local_nxt = data_bits_local;
    parity_bit_local_nxt = parity_bit_local;
    stop_bits_local_nxt = stop_bits_local;
    meta_nxt = meta;
    stop_bit_value_nxt = stop_bit_value;
    case(state)
        IDLE: begin
                meta_nxt = '0;
                stop_bit_value_nxt = '1;
                refresh_tick_per_bit_nxt = 1'b1;
                data_bits_local_nxt = data_bits;
                parity_bit_local_nxt = parity_bit;
                stop_bits_local_nxt = stop_bits;
                if(rx_fall && tick_per_bit != 0) begin
                    state_next = START;
                    refresh_tick_per_bit_nxt = 1'b0;
                end
            end
            START: begin
                data_counter_nxt = 0;
                data_nxt = 0;
                field_start_timestamp_nxt = orc_bus.timestamp;
                if(at_bit_end) begin
                    if(current_bit)
                        state_next = IDLE;
                    else
                        state_next = DATA;
                end
            end
            DATA: begin
                if(at_bit_end) begin
                    data_counter_nxt = data_counter + 4'b1;
                    data_nxt = {current_bit, data[MAX_DATA_BITS:1]};
                    if(data_counter == data_bits_local) begin
                        if(parity_bit_local == 1'b0) begin
                            data_counter_nxt = '0;
                            state_next = STOP;
                        end else begin
                            state_next = PARITY;
                        end

                    end
                   
                end
            end
            PARITY: begin
                if(at_bit_end) begin
                    meta_nxt[UART_FLAG_PARITY_BIT] = current_bit;
                    data_counter_nxt = '0;
                    state_next = STOP;
                end
            end
            STOP: begin
                if(at_bit_end) begin
                    data_counter_nxt = data_counter + 4'b1;
                    stop_bit_value_nxt = {current_bit,  stop_bit_value[1]};
                    if(data_counter == stop_bits_local) begin
                        out_nxt.payload = '0;
                        out_nxt.payload[8:0] = data >> (MAX_DATA_BITS - data_bits_local);
                        out_nxt.payload[16:9] = meta;
                        out_nxt.payload[9 + UART_FLAG_STOP_BIT] = &stop_bit_value_nxt;
                        out_nxt.timestamp = field_start_timestamp;
                        valid_nxt = 1'b1;
                        
                        if (&stop_bit_value_nxt) begin
                            // stop bit good
                            if (rx_sync == 1'b0) begin
                                // line already low -> next start bit is here
                                state_next = START;
                            end else begin
                                // line still high -> idle gap
                                state_next = IDLE;
                            end
                        end else begin
                            // framing error: stop bit was not high
                            state_next = IDLE; // or ERROR state
                        end
                    end
                   
                end
            end
        default: state_next = IDLE;
    endcase
end

endmodule

`default_nettype wire