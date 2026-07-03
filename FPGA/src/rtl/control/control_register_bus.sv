`default_nettype none
import control_pkg::*;
module control_register_bus
#(
    parameter int NUM_OF_SLAVES = 3
)(
    register_if.control_ports bus[NUM_OF_SLAVES],
    input  wire logic write_en,
    input  wire logic [ADDR_WIDTH-1:0] addr,
    input  wire logic [DATA_WIDTH-1:0] din,
    output logic [DATA_WIDTH-1:0] dout

);
logic[SELECTOR_WIDTH-1:0] selector;
logic[LOCAL_ADDR_WIDTH-1:0] local_addr;
logic [DATA_WIDTH-1:0] slave_douts [NUM_OF_SLAVES];
assign selector = addr[ADDR_WIDTH-1:LOCAL_ADDR_WIDTH];
assign local_addr = addr[LOCAL_ADDR_WIDTH-1:0];
    for (genvar i = 0; i < NUM_OF_SLAVES; i++) begin
        always_comb begin
            bus[i].addr     = local_addr;
            bus[i].din      = din;
            bus[i].write_en = 1'b0;
            slave_douts[i] = bus[i].dout;
            if(i == selector) begin
                bus[i].write_en = write_en;
                bus[i].addr = local_addr;
                bus[i].din = din;
            end
        end
    end
assign dout = slave_douts[selector];
endmodule
`default_nettype wire