module uart_analyzer_wrapper  #( 
        parameter int unsigned OS = 16,
        parameter int unsigned BAUD_RATE = 115_200,
        parameter int unsigned CLOCK_FREQUENCY_HZ = 100_000_000
    )(uart_analyzer_if dut);
uart_analyzer  #(.BAUD_RATE(BAUD_RATE)) uart (
    .clk(dut.clk),
    .rst_n(dut.rst_n),
    .rx(dut.rx),
    .valid(dut.valid),
    .out(dut.out),
    .sample_enable(dut.sample_enable),
    .stateOut(dut.stateOut),
    .data_counter_out(dut.data_counter_out));

endmodule