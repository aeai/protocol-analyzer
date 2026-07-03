`default_nettype none
import analyzer_pkg::*;
module uart_analyzer 
    #( 
        parameter int unsigned OS = 16,
        parameter int unsigned BAUD_RATE = 115_200,
        parameter int unsigned CLOCK_FREQUENCY_HZ = 100_000_000
    )
    (
    input wire logic rx,
    output logic sample_enable,
    output logic [1:0] stateOut,
    output logic [2:0] data_counter_out,
    analyzer_if.analyzer_ports orc_bus);

typedef enum logic [1:0] {IDLE, START, DATA, STOP} state_type;
localparam int unsigned MID_POINT = OS/2;
initial assert ((OS % 2) == 0 && OS >= 8) else $error("OS must be even and >=8");
state_type state, state_next;
logic [7:0] data_nxt;
analyzer_event_t out_nxt;
logic [2:0] data_counter_nxt;
logic [7:0] data;
logic valid_nxt;

logic [$clog2(OS)-1:0] sample_counter;
logic [2:0] data_counter;
logic current_bit;
logic sample_left;
logic sample_mid;
logic clock_enable;
analyzer_timestamp_t field_start_timestamp, field_start_timestamp_nxt;
assign sample_enable = clock_enable;
assign stateOut = state;
assign data_counter_out = data_counter;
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

wire rx_fall = (rx_sync_q == 1'b1) && (rx_sync == 1'b0); //implicit continous assignment, will be 1 if we detect a falling edge

fractional_clock_enable #(
  .STEP_SIZE_HZ(BAUD_RATE * OS),
  .CLOCK_FREQUENCY_HZ(CLOCK_FREQUENCY_HZ)
) u_os (
  .clk(orc_bus.clk), .rst_n(orc_bus.rst_n), .enable(clock_enable)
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
        orc_bus.data.payload_length <= 'd1;
        field_start_timestamp <= '0;
    end else if(!orc_bus.enabled) begin
        state <= IDLE;
        data <= '0;
        data_counter <= '0;
        orc_bus.data.payload <= '0;
        orc_bus.data.analyzer <= UART;
        orc_bus.data.timestamp <= '0;
        orc_bus.data.payload_length <= 'd1;
        field_start_timestamp <= '0;        
    end else begin
        state <= state_next;
        data <= data_nxt;
        data_counter <= data_counter_nxt;
        orc_bus.data <= out_nxt;
        field_start_timestamp <= field_start_timestamp_nxt;
    end
end

always_comb begin
    state_next = state;
    data_nxt = data;
    data_counter_nxt = data_counter;
    out_nxt = orc_bus.data;
    field_start_timestamp_nxt = field_start_timestamp;
    valid_nxt = 1'b0;
    case(state)
        IDLE: begin
                if(rx_fall)
                    state_next = START;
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
                    data_nxt = {current_bit, data[7:1]};
                    if(data_counter == 3'd7) state_next = STOP;
                    data_counter_nxt = data_counter + 3'b1;
                end
            end
            STOP: begin
                if(at_bit_end) begin
                   // state_next = IDLE;
                    out_nxt.payload = '0;
                    out_nxt.payload[7:0] = data;
                    out_nxt.timestamp = field_start_timestamp;
                    valid_nxt = 1'b1; //todo framing error if current_bit == 0
                    if (current_bit == 1'b1) begin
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
        default: state_next = IDLE;
    endcase
end

endmodule

`default_nettype wire