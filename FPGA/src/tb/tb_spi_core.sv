`timescale 1ns/1ps
`default_nettype none
import control_pkg::*;
module tb_spi_core;

  // ===== Test inputs/params (declared up-front as requested) =====
  // Clocks & reset
  localparam int unsigned CLK100MHZ_FREQ_HZ = 100_000_000;
  localparam time         CLK100MHZ_T_NS    = 1_000_000_000 / CLK100MHZ_FREQ_HZ; // 10ns

  localparam int unsigned CLK1MHZ_FREQ_HZ = 1_000_000;
  localparam time         CLK1MHZ_T_NS    = 1_000_000_000 / CLK1MHZ_FREQ_HZ; // 10ns
  localparam int unsigned DATA_WIDTH = 32;
  localparam int unsigned ADDR_WIDTH = 16;
  localparam int unsigned DUMMY_CYCLES = 12;
  logic CLK100MHZ = 0;
  logic CLK1MHZ = 0;
  logic rst_n     = 0;

logic ctrl_cs;
logic ctrl_mosi;
logic ctrl_miso;
logic marker;

  logic we_a,we_b;
  logic [ADDR_WIDTH-1:0] addr_a, addr_b;
  logic [DATA_WIDTH-1:0] din_a, din_b;
  logic [DATA_WIDTH-1:0] dout_a, dout_b;

sync_dual_port_ram memory(.clk(CLK100MHZ), .we_a(we_a),.we_b(we_b), .addr_a(addr_a), .addr_b(addr_b), .din_a(din_a), .din_b(din_b),.dout_a(dout_a),.dout_b(dout_b));

control_pane control(.clk(CLK100MHZ), .rst_n(rst_n), .cs(ctrl_cs), .sclk(CLK1MHZ), .mosi(ctrl_mosi), .miso(ctrl_miso),.memory_din(dout_a), .memory_write_en(we_a), .memory_addr(addr_a), .memory_dout(din_a) );

  // ===== 100 MHz clock =====
  always #(CLK100MHZ_T_NS/2) CLK100MHZ = ~CLK100MHZ;
  always #(CLK1MHZ_T_NS/2) if(ctrl_cs) CLK1MHZ = 0; else  CLK1MHZ = ~CLK1MHZ;

  task automatic tx_byte(input logic [7:0] b);
    integer i;
    begin
      for (i = 0; i < 8; i++) begin
        ctrl_mosi = b[7-i]; 
          @(negedge CLK1MHZ);
      end
    end
  endtask
  task automatic tx_int(input int unsigned b);
    integer i;
    begin
      for (i = 0; i < 32; i++) begin
       
        ctrl_mosi = b[31-i]; 
          @(negedge CLK1MHZ);
      end
    
    end
  endtask

    task automatic rx_int();
    integer i;
    int unsigned d;
    begin
      for (i = 31; i >=0; i--) begin
        @(posedge CLK1MHZ);
        d[i] = ctrl_miso; 
         
      end
      $display("\nReceived: hex=%h bin=%b dec=%0d", d, d, d);
    end
  endtask
  task automatic tx_all();
    begin
        ctrl_cs = 0;
        tx_byte(ctrl_cmd_t'(WRITE));
        tx_byte(1);
        tx_byte(1);
        repeat (DUMMY_CYCLES) @(negedge CLK1MHZ);
        tx_int(25);
        repeat (DUMMY_CYCLES) @(negedge CLK1MHZ);

        tx_byte(ctrl_cmd_t'(WRITE));
        tx_byte(2);
        tx_byte(5);
        repeat (DUMMY_CYCLES) @(negedge CLK1MHZ);
        tx_int(1985);
        repeat (DUMMY_CYCLES) @(negedge CLK1MHZ);

        tx_byte(ctrl_cmd_t'(READ));
        tx_byte(1);
        tx_byte(1);
        marker = 1'b1;
        repeat (DUMMY_CYCLES) @(posedge CLK1MHZ);
        marker = 1'b0;
        rx_int();
        repeat (DUMMY_CYCLES) @(negedge CLK1MHZ);
        ctrl_cs = 1;
    end
  endtask


  // ===== Stimulus =====
  initial begin
   
    // Apply reset
    ctrl_cs = 1;
    rst_n = 0;
    repeat (10) @(posedge CLK100MHZ);
    rst_n = 1;
    repeat (50) @(posedge CLK100MHZ);

    tx_all();

    repeat (20000) @(posedge CLK100MHZ);

    $display("\n[TB] Finished.");
    $finish;
  end

endmodule

