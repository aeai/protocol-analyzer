`default_nettype none
import control_pkg::*;
import analyzer_pkg::*;
module protocol_analyzer(
  input wire logic CLK100MHZ,
  input wire logic rst_n,
  input wire logic rx,
  input wire logic sda,
  input wire logic scl,
  input wire logic ctrl_cs,
  input wire logic ctrl_mosi,
  input wire logic ctrl_sclk,
  output wire logic ctrl_miso,
  output logic CLK20MHZ,
  output logic [7:0] dvp_out,
  output logic hSync,
  output logic vSync,
  output logic[3:0] led
   );

///System clock
logic clk_200Mhz;
logic clk_100Mhz;
logic system_clock_locked;
clk_system_gen system_clock_i(.resetn(rst_n), .clk_in1(CLK100MHZ), .locked(system_clock_locked), .clk_out_100Mhz(clk_100Mhz), .clk_out_200Mhz(clk_200Mhz));

///Debouncing/syncing reset
logic rst_clean_n;
logic rst_100_n;
logic rst_200_n;

reset_sanitizer reset_sanitizer (
    .clk         (clk_100Mhz),
    .rst_n       (rst_n),
    .rst_clean_n (rst_clean_n)
);

reset_sync reset_sync_100 (
    .clk        (clk_100Mhz),
    .rst_n      (rst_clean_n & system_clock_locked),
    .rst_sync_n (rst_100_n)
);

reset_sync reset_sync_200 (
    .clk        (clk_200Mhz),
    .rst_n      (rst_clean_n & system_clock_locked),
    .rst_sync_n (rst_200_n)
);

analyzer_timestamp_t timestamp_100;
analyzer_timestamp_t timestamp_200_10ns;

counter #(
    .WIDTH        (48),
    .DROPPED_BITS (0)
) counter_timestamp_100 (
    .clk     (clk_100Mhz),
    .rst_n   (rst_100_n),
    .enabled (1'b1),
    .out     (timestamp_100)
);

counter #(
    .WIDTH        (49),
    .DROPPED_BITS (1)
) counter_timestamp_200 (
    .clk     (clk_200Mhz),
    .rst_n   (rst_200_n),
    .enabled (1'b1),
    .out     (timestamp_200_10ns)
);


localparam int unsigned BAUD_RATE = 600;
(* mark_debug = "true" *) logic[7:0] uart_out;
(* mark_debug = "true" *) logic uart_valid;
(* mark_debug = "true" *) logic sample_enable;
(* mark_debug = "true" *) logic[1:0] uart_state;
(* mark_debug = "true" *) logic[2:0] uart_counter;
uart_analyzer  #(.BAUD_RATE(BAUD_RATE)) uart (.clk(clk_100Mhz), .rst_n(rst_100_n), .rx(rx), .out(uart_out), .valid(uart_valid), .sample_enable(sample_enable), .stateOut(uart_state), .data_counter_out(uart_counter));


logic i2c_valid;
analyzer_event_t i2c_out;
logic[1:0] debug_state;
i2c_analyzer i2c(.clk(clk_200Mhz),.rst_n(rst_200_n), .sda(sda), .scl(scl), .timestamp(timestamp_200_10ns), .valid(i2c_valid), .out(i2c_out), .debug_state(debug_state));

logic we_a, we_b;
logic [ADDR_WIDTH-1:0] addr_a, addr_b;
logic [DATA_WIDTH-1:0] din_a, din_b;
logic [DATA_WIDTH-1:0] dout_a, dout_b;

sync_dual_port_ram registers(.clk(clk_100Mhz),.we_a(we_a),.we_b(we_b), .addr_a(addr_a), .addr_b(addr_b), .din_a(din_a), .din_b(din_b), .dout_a(dout_a), .dout_b(dout_b));
control_pane control_core( .clk(clk_100Mhz), .rst_n(rst_100_n), .cs(ctrl_cs), .sclk(ctrl_sclk), .mosi(ctrl_mosi), .miso(ctrl_miso), .memory_din(dout_a), .memory_write_en(we_a), .memory_addr(addr_a), .memory_dout(din_a));

always_comb begin
  addr_b = 8'h05;
end

always_ff @(posedge clk_100Mhz or negedge rst_100_n) begin
  if(!rst_100_n) begin
    led <= 4'b0000;
  end else begin
    led <= dout_b[3:0];
  end
end


logic dvp_locked;
logic dvp_clk_int;

dvp_clock_gen dvp_clock_gen_i(.resetn(rst_100_n), .clk_in1(clk_100Mhz), .locked(dvp_locked), .clk_out1(dvp_clk_int));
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
    .rst        (~rst_100_n),
    .wr_clk     (clk_100Mhz),
    .wr_en      (uart_valid),
    .din        (uart_out),
    .full       (dvp_full),

    .rd_clk     (dvp_clk_int),
    .rd_en      (in_if.ready && in_if.valid),
    .dout       (in_if.data),
    .empty      (fifo_empty)
);




(* DONT_TOUCH = "TRUE" *)
ila_0 u_ila (
    .clk   (clk_200Mhz),       
    .probe0(sda),   
    .probe1(scl),
    .probe2(i2c_valid),
    .probe3(i2c_out.payload[7:0]),
    .probe4(i2c_out.payload[15:8]),
    .probe5(debug_state)
);

endmodule