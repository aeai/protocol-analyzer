`default_nettype none

module input_crossbar #(
    parameter int INPUT_CHANNEL_COUNT = 40,
    parameter int OUTPUT_CHANNEL_COUNT = 32,
    parameter int SELECT_WIDTH = (INPUT_CHANNEL_COUNT > 1) ? $clog2(INPUT_CHANNEL_COUNT+1) : 1
 )(
     input wire logic [INPUT_CHANNEL_COUNT-1:0] input_channels,
     input wire logic [SELECT_WIDTH-1:0] selection[OUTPUT_CHANNEL_COUNT],
     input wire logic [OUTPUT_CHANNEL_COUNT-1:0] off_values,
     output logic [OUTPUT_CHANNEL_COUNT-1:0] output_channels
);

for (genvar i = 0; i < OUTPUT_CHANNEL_COUNT; i++) begin : g_crossbar
    assign output_channels[i] = selection[i] < INPUT_CHANNEL_COUNT ? input_channels[selection[i]] : off_values[i];
end


endmodule
`default_nettype wire