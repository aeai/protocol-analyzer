`default_nettype none
module reset_sync 
(
    input wire logic clk,
    input wire logic rst_n,
    output logic rst_sync_n
);

 (* ASYNC_REG="TRUE", SHREG_EXTRACT="NO" *) logic rst_sync_q1,rst_sync_q2;


always_ff @(posedge clk or negedge rst_n) begin
  if (!rst_n) begin
    rst_sync_q1 <= 1'b0;
    rst_sync_q2 <= 1'b0;
  end else begin
    rst_sync_q1 <= rst_n;
    rst_sync_q2 <= rst_sync_q1;
  end
end

assign rst_sync_n = rst_sync_q2;

endmodule

`default_nettype wire