`default_nettype none
module counter 
#( 
        parameter int unsigned WIDTH = 48,
        parameter int unsigned DROPPED_BITS = 0,
        localparam int unsigned OUT_WIDTH   = WIDTH - DROPPED_BITS
    )
    (
    input wire logic clk,
    input wire logic rst_n,
    input wire logic enabled,
    output logic[OUT_WIDTH-1:0] out
    );

logic[WIDTH-1:0] counter_internal;
always_ff @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin
        counter_internal <= 'b0;
    end else if(!enabled) begin
        counter_internal <= 'b0;
    end else begin
        counter_internal <= counter_internal + 1'b1;
    end    
end


assign out = counter_internal[WIDTH-1: DROPPED_BITS];
endmodule
`default_nettype wire