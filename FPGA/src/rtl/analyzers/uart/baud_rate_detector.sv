`default_nettype none
import analyzer_pkg::*;
module baud_rate_detector 
    (
    input wire logic clk,
    input wire logic rst_n,
    input wire logic clear,
    input wire logic enabled,
    input wire logic data,
    input wire analyzer_timestamp_t timestamp,
    output logic[31:0] baud_out
    );
typedef enum logic [1:0] {WAIT_FALL, WAIT_RAISE, CALCULATE_BAUD} state_type;

state_type state, state_nxt;
logic [31:0] diff, last_fall,last_raise, last_fall_nxt, last_raise_nxt, baud, baud_nxt;
logic baud_change, baud_change_nxt;
logic rx_sync_q;
(* ASYNC_REG="TRUE", SHREG_EXTRACT="NO" *) logic rx_d1, rx_sync;
always_ff @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin
        rx_d1             <= 1'b1;
        rx_sync           <= 1'b1; 
        rx_sync_q         <= 1'b1;
    end else begin
        rx_d1              <= data;
        rx_sync           <= rx_d1;
        rx_sync_q         <= rx_sync;
    end
end
wire rx_fall = (rx_sync_q == 1'b1) && (rx_sync == 1'b0);
wire rx_raise = (rx_sync_q == 1'b0) && (rx_sync == 1'b1);
assign baud_out = baud;
assign diff = last_raise - last_fall;
always_ff @(posedge clk or negedge rst_n) begin
      if (!rst_n) begin
        last_fall                <= 'b0;
        last_raise               <= 'b0;
        state                    <= WAIT_FALL;
        baud      <= 'hFF_FF_FF_FF;
        baud_change              <= 1'b0;
    end else if (clear) begin
        last_fall                <= 'b0;
        last_raise               <= 'b0;
        state                    <= WAIT_FALL;
        baud                     <= 'hFF_FF_FF_FF;
        baud_change              <= 1'b0;
    end else if (!enabled) begin
        last_fall                <= 'b0;
        last_raise               <= 'b0;
        state                    <= WAIT_FALL;
        baud_change              <= 1'b0;
    end else begin
        last_fall                <= last_fall_nxt;
        last_raise               <= last_raise_nxt;
        state                    <= state_nxt;
        baud                     <= baud_nxt;
        baud_change              <= baud_change_nxt;
    end
end

always_comb begin
        last_fall_nxt = last_fall;
        last_raise_nxt = last_raise;
        baud_nxt = baud;
        baud_change_nxt = 1'b0;
        state_nxt = state;
 case(state)
    WAIT_FALL: begin
        if(rx_fall) begin
            last_fall_nxt = timestamp;
            state_nxt = WAIT_RAISE;
        end
    end
    WAIT_RAISE: begin
        if(rx_raise) begin
            last_raise_nxt = timestamp;
            state_nxt = CALCULATE_BAUD;
        end
    end
    CALCULATE_BAUD: begin
        if(diff > 'd100 && baud > diff) begin
            baud_nxt = diff;
            baud_change_nxt = 1'b1;
        end
        state_nxt = WAIT_FALL;
    end

 endcase
end

endmodule
`default_nettype wire