`default_nettype none

module reset_sanitizer #(int unsigned CLK_HZ = 100_000_000, int unsigned DEBOUNCE_MS = 20)
(
    input wire logic clk,
    input wire logic rst_n,
    output logic rst_clean_n);

localparam int unsigned DEB_CYCLES = (CLK_HZ / 1000) * DEBOUNCE_MS;
localparam int unsigned W = (DEB_CYCLES > 0) ? $clog2(DEB_CYCLES) : 1;

logic[W-1:0] debounce_counter;

always_ff @(posedge clk, negedge rst_n) begin
    if(!rst_n) begin
        rst_clean_n <= 1'b0;
        debounce_counter <= 'b0;
    end else begin
        if(DEB_CYCLES == 0)
            rst_clean_n <= 1'b1; 
        else if(debounce_counter != DEB_CYCLES-1) begin
            debounce_counter <= debounce_counter +1'b1;
            rst_clean_n <= 1'b0; 
        end else
           rst_clean_n <= 1'b1; 
    end
end


endmodule

`default_nettype wire