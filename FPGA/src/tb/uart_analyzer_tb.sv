`timescale 1ns/1ps

module tb_uart_analyzer;

  // ---------------------------------------------------------------------------
  // Config — keep OS in sync with DUT
  // ---------------------------------------------------------------------------
  localparam int CLK_HZ = 100_000_000;   // 100 MHz
  localparam int BAUD   = 115_200;       // UART line rate
  localparam int OS     = 16;            // oversampling (must match DUT)

  // Derived timing
  localparam int TICKS_PER_OS  = CLK_HZ / (BAUD * OS);   // clk cycles per oversample step
  localparam int TICKS_PER_BIT = TICKS_PER_OS * OS;      // clk cycles per UART bit
  localparam real BIT_NS       = 1e9 * 1.0 / BAUD;       // for info/prints only


byte unsigned seq1 [0:3] = '{8'h55, 8'hAA, 8'h48, 8'h69}; // "H"=0x48, "i"=0x69
byte unsigned seq2 [0:2] = '{8'h00, 8'hFF, 8'hC3};
byte unsigned seq3 [0:1] = '{8'h5A, 8'h5A};
bit seq0 [0:7] = '{1'b1, 1'b0,1'b1, 1'b0,1'b1, 1'b0,1'b1, 1'b0};
byte unsigned keep;
  // ---------------------------------------------------------------------------
  // DUT I/O
  // ---------------------------------------------------------------------------
  logic clk = 0;
  logic rst_n = 0;
  logic rx;              // UART line into DUT (idles high)
  logic [7:0] out;       // DUT output byte (updates at end of STOP)

  // ---------------------------------------------------------------------------
  // Clock + reset
  // ---------------------------------------------------------------------------
  always #5 clk = ~clk; // 100 MHz

  initial begin
    rx    = 1'b1;      // idle high
    rst_n = 1'b0;
    repeat (8) @(posedge clk);
    rst_n = 1'b1;
  end

  // ---------------------------------------------------------------------------
  // DUT instance
  // ---------------------------------------------------------------------------
  uart_analyzer #(.OS(OS)) dut (
    .clk (clk),
    .rst_n(rst_n),
    .rx  (rx),
    .out (out)
  );

  // ---------------------------------------------------------------------------
  // Helpers: drive UART waveform in clk cycles (exactly TICKS_PER_BIT per bit)
  // ---------------------------------------------------------------------------
  task automatic drive_bit(input bit v);
    repeat (TICKS_PER_BIT) @(posedge clk) rx <= v;
  endtask

  // 8N1 frame: start(0) + 8 data bits LSB-first + stop(1)
  task automatic drive_uart_byte(input byte b);
    int i;
    drive_bit(1'b0);                 // start
    for (i = 0; i < 8; i++) drive_bit(b[i]); // data bits LSB-first
    drive_bit(1'b1);                 // stop
  endtask

  // False start: brief low pulse < half bit, then back to idle
  task automatic false_start_glitch();
    int pulse = TICKS_PER_BIT/4;     // quarter bit low
    repeat (pulse) @(posedge clk) rx <= 1'b0;
    repeat (TICKS_PER_BIT) @(posedge clk) rx <= 1'b1;
  endtask

  // Wait exactly one bit time after we finish driving STOP, then sample 'out'.
  task automatic check_after_stop(input byte expected, input string tag);
    // We just finished the stop bit inside drive_uart_byte, so 'out' updates
    // right at that boundary. Sample on the next clk to be safe.
    @(posedge clk);
    if (out !== expected) begin
      $display("[%0t] FAIL (%s): expected 0x%02h, got 0x%02h", $time, tag, expected, out);
      $fatal(1);
    end else begin
      $display("[%0t] PASS (%s): out = 0x%02h", $time, tag, out);
    end
  endtask



// initial begin
//   $monitor("[%0t] clk=%0b rx=%0b", $time, clk, rx);
// end
  // ---------------------------------------------------------------------------
  // Test sequence
  // ---------------------------------------------------------------------------
initial begin : TESTS
  @(posedge rst_n);
  repeat (10) @(posedge clk);

// foreach (seq0[i]) begin
//     drive_bit(seq0[i]);
// end
  foreach (seq1[i]) begin
    drive_uart_byte(seq1[i]);
    check_after_stop(seq1[i], $sformatf("seq1[%0d]", i));
    repeat (TICKS_PER_BIT/2) @(posedge clk);
  end

  foreach (seq2[i]) begin
    drive_uart_byte(seq2[i]);
    check_after_stop(seq2[i], $sformatf("seq2[%0d]", i));
  end

  keep = out;
  false_start_glitch();
  repeat (TICKS_PER_BIT + TICKS_PER_BIT/2) @(posedge clk);
  if (out !== keep) $fatal(1, "false start changed out");

  foreach (seq3[i]) begin
    drive_uart_byte(seq3[i]);
    check_after_stop(seq3[i], $sformatf("seq3[%0d]", i));
  end

  $display("ALL TESTS PASSED");
  $finish;
end

endmodule
