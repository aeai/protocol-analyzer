`default_nettype none
module protocol_analyzer(
  input wire logic CLK100MHZ,
  input wire logic rst_n,
  input wire logic rx,
  output logic CLK20MHZ,
  output logic [7:0] dvp_out,
  output logic hSync,
  output logic vSync
   );

logic rst_sync_n;
reset_sanitizer reset_sanitizer(.clk(CLK100MHZ), .rst_n(rst_n), .rst_sync_n(rst_sync_n));
localparam int unsigned BAUD_RATE = 600;
(* mark_debug = "true" *) logic[7:0] uart_out;
(* mark_debug = "true" *) logic uart_valid;
uart_analyzer  #(.BAUD_RATE(BAUD_RATE)) uart (.clk(CLK100MHZ), .rst_n(rst_sync_n), .rx(rx), .out(uart_out), .valid(uart_valid));


logic clock_enable;
logic dvp_locked;
logic dvp_clk_int;
fractional_clock_enable #(
  .STEP_SIZE_HZ(BAUD_RATE * 16),
  .CLOCK_FREQUENCY_HZ(100_000_000)
) u_os (
  .clk(CLK100MHZ), .rst_n(rst_sync_n), .enable(clock_enable)
);

dvp_clock_gen dvp_clock_gen_i(.resetn(rst_sync_n), .clk_in1(CLK100MHZ), .locked(dvp_locked), .clk_out1(dvp_clk_int));
ODDR #( //output double data rate register
  .DDR_CLK_EDGE("SAME_EDGE")
) oddr_pclk (
  .C (dvp_clk_int),   // internal 20 MHz clock from PLL/MMCM
  .CE(1'b1),        // clock enable (always enabled)
  .D1(1'b1),        // output value on rising edge
  .D2(1'b0),        // output value on falling edge
  .Q (CLK20MHZ),    // output pin signal
  .R (1'b0),        // reset
  .S (1'b0)         // set
);

  fifo_interface #(.DWIDTH(8)) in_if();
  dvp_packer #(
    .LINE_WIDTH (16),//(127),//160
    .LINE_COUNT (16)//(129)//120
  ) dvp_packer (
    .dvp_clk    (dvp_clk_int),
    .rst_n      (rst_n),
    .inputBus  (in_if),     // fifo_interface.consumer_ports inside the module
    .hsync      (hSync),
    .vsync      (vSync),
    .data_out   (dvp_out)
  );

logic dvp_full;

wire fifo_empty;
assign in_if.valid = ~fifo_empty;
xpm_fifo_async #(
    .FIFO_MEMORY_TYPE("auto"),     // String
    .FIFO_WRITE_DEPTH(2048),       // DECIMAL
    .READ_DATA_WIDTH(8),          // DECIMAL
    .USE_ADV_FEATURES("0707"),     // String
    .WRITE_DATA_WIDTH(8),        // DECIMAL
    .READ_MODE("fwft")
   // .PROG_EMPTY_THRESH(2048-3-2)  ///Min_Value = 5 Max_Value = (FIFO_WRITE_DEPTH-3) - 2
)
dvp_fifo (
    .rst        (~rst_sync_n),
    .wr_clk     (CLK100MHZ),
    .wr_en      (uart_valid),
    .din        (uart_out),
    .full       (dvp_full),

    .rd_clk     (dvp_clk_int),
    .rd_en      (in_if.ready && in_if.valid),
    .dout       (in_if.data),
    .empty      (fifo_empty)
);





// (* DONT_TOUCH = "TRUE" *)
// ila_0 u_ila (
//     .clk   (CLK100MHZ),       
//     .probe0(dvp_out),   
//     .probe1(in_if.ready),
//     .probe2(uart_out),
//     .probe3(in_if.valid)
// );

endmodule