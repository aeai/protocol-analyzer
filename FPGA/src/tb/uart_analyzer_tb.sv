`timescale 1ns/1ps
module tb_uart_analyzer;
  import uvm_pkg::*;
  import uart_analyzer_test_pkg::*;
  localparam int unsigned BAUD_RATE = 600;
  localparam time BIT_PERIOD = 1s/BAUD_RATE;
  bit clk;
  event baud_tick;
  always #5 clk <= ~clk;
  initial forever #(BIT_PERIOD) -> baud_tick;

  uart_analyzer_if  dut_if(.clk(clk),.baud_tick(baud_tick));
  uart_analyzer_wrapper   #(.BAUD_RATE(BAUD_RATE)) dut_wr0  (.dut (dut_if));

  initial begin
      uvm_config_db #(virtual uart_analyzer_if)::set (null, "", "uart_analyzer_if", dut_if);
      run_test ("uart_analyzer_test1");
  end
endmodule
