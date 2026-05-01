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
    output  logic [DATA_WIDTH-1:0] memory_dout
);

logic [ACTION_SIZE-1:0] input_fifo_din;
logic [ACTION_SIZE-1:0] input_fifo_dout;
logic input_fifo_empty;
logic input_fifo_full;
logic output_fifo_empty;
logic output_fifo_full;
logic input_fifo_not_empty;
assign input_fifo_not_empty = ~input_fifo_empty;
logic output_fifo_not_empty;
assign output_fifo_not_empty = ~output_fifo_empty;
ctrl_action_t spi_action;
assign input_fifo_din = spi_action;

ctrl_data_t spi_response;
wire logic spi_valid;
logic ready_to_respond;
spi_core spi(.rst_n(rst_n), .cs(cs), .sclk(sclk), .mosi(mosi), .miso(miso), .response_en(output_fifo_not_empty), .ready_to_respond(ready_to_respond), .response_data(spi_response), .action(spi_action), .valid(spi_valid));

wire logic ap_ready;
ctrl_action_t ap_action;
logic control_response_ready;
assign ap_action = ctrl_action_t'(input_fifo_dout);
control_action_processor action_rocessor(.clk(clk), .rst_n(rst_n), .action(ap_action), .action_valid(input_fifo_not_empty), .ready(ap_ready), .control_response_ready(control_response_ready), .memory_write_en(memory_write_en), .memory_addr(memory_addr), .memory_dout(memory_dout));


xpm_fifo_async #(
    .FIFO_MEMORY_TYPE("auto"),     
    .FIFO_WRITE_DEPTH(16),      
    .READ_DATA_WIDTH(ACTION_SIZE),        
    .USE_ADV_FEATURES("0707"),     
    .WRITE_DATA_WIDTH(ACTION_SIZE),        
    .READ_MODE("fwft")
)
input_fifo (
    .rst        (~rst_n),
    .wr_clk     (sclk),
    .wr_en      (spi_valid),
    .din        (input_fifo_din),
    .full       (input_fifo_full),

    .rd_clk     (clk),
    .rd_en      (ap_ready && input_fifo_not_empty),
    .dout       (input_fifo_dout),
    .empty      (input_fifo_empty)
);
xpm_fifo_async #(
    .FIFO_MEMORY_TYPE("auto"),     
    .FIFO_WRITE_DEPTH(16),      
    .READ_DATA_WIDTH(ACTION_SIZE),        
    .USE_ADV_FEATURES("0707"),     
    .WRITE_DATA_WIDTH(ACTION_SIZE),        
    .READ_MODE("fwft")
)

output_fifo (
    .rst        (~rst_n),
    .wr_clk     (clk),
    .wr_en      (control_response_ready),
    .din        (memory_din),
    .full       (output_fifo_full),

    .rd_clk     (sclk),
    .rd_en      (ready_to_respond && output_fifo_not_empty),
    .dout       (spi_response),
    .empty      (output_fifo_empty)
);

endmodule
`default_nettype wire