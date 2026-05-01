`default_nettype none
import control_pkg::*;
module control_pane( 
    input wire logic clk,
    input wire logic rst_n,
    //spi
     input wire logic cs,
     input wire logic mosi,
     input wire logic sclk,
     output  logic miso,
    //memory access
    input wire logic [DATA_WIDTH-1:0] memory_din,
    output  logic memory_write_en,
    output  logic [ADDR_WIDTH-1:0] memory_addr,
    output  logic [DATA_WIDTH-1:0] memory_dout,
    output wire ctrl_action_t action_debug,
    output logic valid,
    output  logic debug_response_progress,
    output  logic debug_response_done,
    output  logic[7:1] debug_byte
);

ctrl_action_t spi_action;
assign action_debug = spi_action;
assign valid = control_response_ready;
wire logic spi_valid;
logic ready_to_respond;
spi_core spi(.sys_clk(clk), .rst_n(rst_n), .cs(cs), .sclk(sclk), .mosi(mosi), .miso(miso), .response_en(control_response_ready), .ready_to_respond(ready_to_respond), .response_data(memory_din), .action(spi_action), .valid(spi_valid),.debug_response_progress(debug_response_progress), .debug_response_done(debug_response_done), .debug_byte(debug_byte));

wire logic ap_ready; //TODO remove
logic control_response_ready;
control_action_processor action_rocessor(.clk(clk), .rst_n(rst_n), .action(spi_action), .action_valid(spi_valid), .ready(ap_ready), .control_response_ready(control_response_ready), .memory_write_en(memory_write_en), .memory_addr(memory_addr), .memory_dout(memory_dout));

endmodule
`default_nettype wire