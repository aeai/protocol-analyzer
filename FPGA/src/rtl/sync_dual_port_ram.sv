`default_nettype none
module sync_dual_port_ram 
#(
    parameter DATA_WIDTH = 32, ADDR_WIDTH = 8
)
(
    input wire logic clk,
    input wire logic we_a,we_b,
    input wire logic [ADDR_WIDTH-1:0] addr_a, addr_b,
    input wire logic [DATA_WIDTH-1:0] din_a, din_b,
    output logic [DATA_WIDTH-1:0] dout_a, dout_b
);

    logic [DATA_WIDTH-1:0] ram [0:2**ADDR_WIDTH-1];
    logic [DATA_WIDTH-1:0] data_a_reg, data_b_reg;

    always_ff @(posedge clk)
    begin
        if(we_a)
            ram[addr_a] <= din_a;
        data_a_reg <= ram[addr_a];
    end
    always_ff @(posedge clk)
    begin
        if(we_b)
            ram[addr_b] <= din_b;
        data_b_reg <= ram[addr_b];
    end
    assign dout_a = data_a_reg;
    assign dout_b = data_b_reg;

endmodule
`default_nettype wire