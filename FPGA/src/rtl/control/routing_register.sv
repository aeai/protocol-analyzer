`default_nettype none
import control_pkg::*;

module routing_register
#(
    parameter int OUTPUT_CHANNEL_COUNT,
    parameter int SELECT_WIDTH,
    localparam int NUM_OF_REGISTERS = (OUTPUT_CHANNEL_COUNT + 3) / 4
)
(
    input wire logic clk,
    input wire logic rst_n,
    register_if.slave_ports bus,
    output logic [SELECT_WIDTH-1:0] selection[OUTPUT_CHANNEL_COUNT]
);
logic [DATA_WIDTH-1:0] backing_register[NUM_OF_REGISTERS];

for (genvar i = 0; i < OUTPUT_CHANNEL_COUNT; i++) begin : g_routing_assignment
    assign selection[i] = backing_register[i / 4][(i % 4) * 8 +: SELECT_WIDTH];
end

always_comb begin
    if(bus.addr < NUM_OF_REGISTERS)
        bus.dout = backing_register[bus.addr];
    else
        bus.dout = 32'hDEAD_BEEF;
end
always_ff @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin
        backing_register <= '{default: '1};
    end else begin
        if (bus.addr < NUM_OF_REGISTERS && bus.write_en) begin
            backing_register[bus.addr]  <= bus.din;
        end
    end
end


endmodule
`default_nettype wire