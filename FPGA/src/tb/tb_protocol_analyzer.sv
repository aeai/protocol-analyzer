
`timescale 1ns/1ps
`default_nettype none

module tb_protocol_analyzer;

  // ===== Test inputs/params (declared up-front as requested) =====
  // Clocks & reset
  localparam int unsigned CLK100MHZ_FREQ_HZ = 100_000_000;
  localparam time         CLK100MHZ_T_NS    = 1_000_000_000 / CLK100MHZ_FREQ_HZ; // 10ns
  logic CLK100MHZ = 0;
  logic rst_n     = 0;

  // UART stimulus parameters
  localparam int unsigned UART_BAUD_RATE    = 115_200;
  localparam time         UART_BIT_T_NS     = 1_000_000_000 / UART_BAUD_RATE; // with `timescale 1ns
  localparam bit [7:0]    UART_MSG   [0:6]  = { "H", "E", "L", "L", "O", "\r", "\n" };
  logic rx = 1'b1; // UART idle is high

  // ===== DUT outputs =====
  wire logic CLK20MHZ;
  wire logic [7:0] dvp_out;
  wire logic hSync;
  wire logic vSync;

  // ===== Instantiate DUT =====
  protocol_analyzer dut (
    .CLK100MHZ (CLK100MHZ),
    .rst_n     (rst_n),
    .rx        (rx),
    .CLK20MHZ  (CLK20MHZ),
    .dvp_out   (dvp_out),
    .hSync     (hSync),
    .vSync     (vSync)
  );

  // ===== 100 MHz clock =====
  always #(CLK100MHZ_T_NS/2) CLK100MHZ = ~CLK100MHZ;

  // ===== Simple UART driver (8N1, LSB first) =====
  task automatic uart_tx_byte(input byte b);
    integer i;
    begin
      // start bit (0)
      rx = 1'b0; #(UART_BIT_T_NS);
      // data bits LSB-first
      for (i = 0; i < 8; i++) begin
        rx = b[i]; #(UART_BIT_T_NS);
      end
      // stop bit (1)
      rx = 1'b1; #(UART_BIT_T_NS);
      // inter-byte idle (1 bit time for readability)
      #(UART_BIT_T_NS);
    end
  endtask

  task automatic uart_tx_string(input int unsigned N);
    int unsigned k;
    begin
      for (k = 0; k < N; k++) begin
        uart_tx_byte(UART_MSG[k]);
      end
    end
  endtask

  // ===== Capture & display DVP stream on the generated 20 MHz clock =====
  // This lets you visually correlate UART input to DVP output in the waveform.
  // Also print readable chars to the console for a quick sanity check.
  byte last_ch;
  always @(posedge CLK20MHZ) begin
    last_ch <= dvp_out;
    // Print only when hSync is asserted to reduce noise (tune as needed)
    if (hSync) begin
      if (dvp_out >= 8'h20 && dvp_out <= 8'h7E)
        $write("<%s>", byte'({<<{dvp_out}}));
      //else
        //$write("<%02x>", dvp_out);
    end
     if (vSync) 
      $write("\n");
  end

  // ===== Stimulus =====
  initial begin
    // VCD for GTKWave/other simulators
    $dumpfile("tb_protocol_analyzer.vcd");
    $dumpvars(0, tb_protocol_analyzer);

    // Apply reset
    rst_n = 0;
    repeat (10) @(posedge CLK100MHZ);
    rst_n = 1;
    repeat (50) @(posedge CLK100MHZ);

    // Send ASCII string: "HELLO\r\n"
    uart_tx_string($size(UART_MSG));

    // Let the pipeline flush and DVP complete a bit
    repeat (20000) @(posedge CLK100MHZ);

    $display("\n[TB] Finished.");
    $finish;
  end

endmodule

