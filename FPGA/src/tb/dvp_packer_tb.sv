`timescale 1ns/1ps
`default_nettype none

// Import your interface (DWIDTH defaults to 8 if not overridden)
//`include "fifo_interface.sv"

module tb_dvp_packer_if_in;

  // ===== Parameters you can tweak for the TB run =====
  localparam int unsigned P_DATA_WIDTH = 8;     // keep 8 to avoid ambiguity
  localparam int unsigned P_LINE_WIDTH = 16;    // bytes per line (DUT param)
  localparam int unsigned P_LINE_COUNT = 16;     // lines per frame (DUT param)

  // ===== DUT inputs (declared up here, as requested) =====
  logic                      dvp_clk;
  logic                      rst_n;

  // Stream into the DUT (DUT is the consumer)
  fifo_interface #(.DWIDTH(8)) in_if();

  // ===== DUT outputs =====
  logic                      hsync;
  logic                      vsync;
  logic [7:0]                data_out;

  // ===== DUT instance =====
  // Assumptions:
  // - Your updated dvp_packer consumes the interface via a consumer modport.
  // - The port name below ("in_stream") may differ in your RTL; rename if needed.
  dvp_packer #(
    .LINE_WIDTH (P_LINE_WIDTH),
    .LINE_COUNT (P_LINE_COUNT)
  ) dut (
    .dvp_clk    (dvp_clk),
    .rst_n      (rst_n),
    .inputBus  (in_if),     // fifo_interface.consumer_ports inside the module
    .hsync      (hsync),
    .vsync      (vsync),
    .data_out   (data_out)
  );

  // ===== Clock gen (100 MHz) =====
  initial dvp_clk = 1'b0;
  always  #5 dvp_clk = ~dvp_clk;

  // ===== Reset =====
  initial begin
    rst_n       = 1'b0;

    // Initialize interface driving pins from TB side
    // (TB is the producer: drives valid+data; DUT drives ready)
    in_if.valid = 1'b0;
    in_if.data  = '0;

    // Waves
    `ifdef FSDB
      $fsdbDumpfile("tb_dvp_packer_if_in.fsdb");
      $fsdbDumpvars(0, tb_dvp_packer_if_in);
    `else
      $dumpfile("tb_dvp_packer_if_in.vcd");
      $dumpvars(0, tb_dvp_packer_if_in);
    `endif

    repeat (8) @(posedge dvp_clk);
    rst_n = 1'b1;
  end

  // ===== Producer driver (TB) =====
  // Advances ONLY on handshake (valid && ready). While ready==0, data stays stable.
  task automatic send_line(input byte start_val);
    byte val = start_val;
    for (int unsigned i = 0; i < P_LINE_WIDTH; i++) begin
      // present the next byte and assert valid
      in_if.data  <= val;
      in_if.valid <= 1'b1;
$display("[0x%02h] data", val);
      // wait for handshake
      do @(posedge dvp_clk); while (!(in_if.valid && in_if.ready));
  @(posedge dvp_clk);
      // handshake happened, next byte
      val++;
    end

    // deassert valid between lines (idle gap)
    @(posedge dvp_clk);
    in_if.valid <= 1'b0;
  endtask

  task automatic send_frame(input byte seed);
    byte v = seed;
    for (int unsigned l = 0; l < P_LINE_COUNT; l++) begin
      send_line(v);
      v += 8;
      // small idle gap
      repeat (3) @(posedge dvp_clk);
    end
  endtask
  
  // ===== Test sequence =====
  initial begin : main_stimulus
    // Wait for reset release
    @(posedge rst_n);
    @(posedge dvp_clk);

    $display("[%0t] === Send Frame 0 ===", $time);
    send_frame(8'h10);

    // Idle a bit with valid=0 (no input traffic)
    repeat (20) @(posedge dvp_clk);

    $display("[%0t] === Send Frame 1 ===", $time);
    send_frame(8'h80);

    // Final idle then finish
    repeat (40) @(posedge dvp_clk);

    $display("[%0t] DONE", $time);
    $finish;
  end

endmodule

`default_nettype wire
