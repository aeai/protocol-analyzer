`default_nettype none

module reset_sanitizer #(int unsigned CLK_HZ = 100_000_000, int unsigned DEBOUNCE_MS = 20)
(
    input wire logic clk,
    input wire logic rst_n,
    output logic rst_sync_n);

localparam int unsigned DEB_CYCLES = (CLK_HZ / 1000) * DEBOUNCE_MS;
localparam int unsigned W = (DEB_CYCLES > 0) ? $clog2(DEB_CYCLES) : 1;

logic rst_debounced_n;
logic[W-1:0] debounce_counter;
 (* ASYNC_REG="TRUE", SHREG_EXTRACT="NO" *) logic rst_sync_q1,rst_sync_q2;

always_ff @(posedge clk, negedge rst_n) begin
    if(!rst_n) begin
        rst_debounced_n <= '0;
        debounce_counter <= '0;
    end else begin
        if(DEB_CYCLES == 0)
            rst_debounced_n <= '1; 
        else if(debounce_counter != DEB_CYCLES-1) begin
            debounce_counter <= debounce_counter +1;
            rst_debounced_n <= '1; 
        end else
           rst_debounced_n <= '1; 
    end
end

always_ff @(posedge clk or negedge rst_n) begin
  if (!rst_n) begin
    rst_sync_q1 <= 1'b0;
    rst_sync_q2 <= 1'b0;
  end else begin
    rst_sync_q1 <= rst_debounced_n;
    rst_sync_q2 <= rst_sync_q1;
  end
end

assign rst_sync_n = rst_sync_q2;


endmodule

`default_nettype wire