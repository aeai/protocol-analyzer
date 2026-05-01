`default_nettype none
import control_pkg::*;

module spi_core(    
    //reset
    input wire logic sys_clk,
    input wire logic rst_n,
    //SPI wires
    input wire logic sclk, 
    input wire logic mosi,
    output logic miso,
    input wire logic cs, 
    //control
    input wire logic response_en,
    input wire ctrl_data_t response_data,
    output logic ready_to_respond,
    output logic valid,
    output ctrl_action_t action,
    output  logic debug_response_progress,
    output  logic debug_response_done,
    output  logic[7:1] debug_byte
    );
localparam int unsigned WAIT_TIME = 12;
typedef enum logic [4:0] {CMD, ADDRESS, DATA, WAIT, RESPOND, WAIT_FOR_DATA,WAIT_FOR_RESPONSE} state_type;




state_type state, state_nxt;
assign debug_byte = state;
logic valid_nxt;
ctrl_cmd_t  cmd_nxt;
ctrl_addr_t addr_nxt;
ctrl_data_t data_nxt;
logic[5:0] bit_counter, bit_counter_nxt;
logic[5:0] bit_counter_neg, bit_counter_neg_nxt;
logic ready_to_respond_nxt;
logic miso_nxt;
ctrl_data_t data_out, data_out_nxt;
logic response_in_progress,response_in_progress_nxt;
logic response_done,response_done_nxt;

logic [2:0] sclk_sync;
logic [1:0] cs_sync;
logic [2:0] mosi_sync;
assign debug_response_done = response_done;
assign debug_response_progress = response_in_progress;
always_ff @(posedge sys_clk) begin
    sclk_sync <= {sclk_sync[1:0], sclk};
    cs_sync <= {cs_sync[1:0], cs};
    mosi_sync <= {mosi_sync[1:0], mosi};
end

wire sclk_rise =  sclk_sync[1] & ~sclk_sync[2];
wire sclk_fall = ~sclk_sync[1] &  sclk_sync[2];

wire spi_active = ~cs_sync[1];
wire mosi_sample = mosi_sync[1];




always_ff @(posedge sys_clk or negedge rst_n) begin
    if(!rst_n || !spi_active) begin
        action.cmd <= NONE;
        action.addr <= 'b0;
        action.data <= 'b0;
        bit_counter <= 6'b001000;
        state <= CMD;
        valid <= 'b0;
        data_out <= 'b0;
        ready_to_respond <= 1'b0;
        response_in_progress <= 1'b0;

        miso <= 1'b0;
        bit_counter_neg <= DATA_WIDTH-1;
        response_done <= 'b0;
    end else begin
        action.cmd <= ctrl_cmd_enum'(cmd_nxt);
        action.addr <= addr_nxt;
        action.data <= data_nxt;
        state <= state_nxt;
        valid <= valid_nxt;
        bit_counter <= bit_counter_nxt;
        ready_to_respond <= ready_to_respond_nxt;
        data_out <= data_out_nxt;
        response_in_progress <= response_in_progress_nxt;

        miso <= miso_nxt;
        bit_counter_neg <= bit_counter_neg_nxt;
        response_done <= response_done_nxt;
    end    
end



always_comb begin
    state_nxt = state;
    bit_counter_nxt = bit_counter;
    cmd_nxt = action.cmd;
    addr_nxt = action.addr;
    data_nxt = action.data;
    ready_to_respond_nxt = ready_to_respond;
    data_out_nxt = data_out;
    response_in_progress_nxt = response_in_progress;
    
    miso_nxt = miso;
    bit_counter_neg_nxt = bit_counter_neg;
    response_done_nxt = response_done;
    valid_nxt = valid;
   // miso_nxt = miso;
   // bit_counter_neg_nxt = bit_counter_neg;

  //  cmd_type_nxt = action.cmd;
     valid_nxt = 1'b0;
    if(response_en & ready_to_respond) begin
        ready_to_respond_nxt = 1'b0;
        data_out_nxt = response_data;
    end
    if(sclk_rise) begin
        response_in_progress_nxt = 1'b0;
        case(state)
            CMD: begin 
                cmd_nxt = {action.cmd[CMD_WIDTH-2:0], mosi_sample};
                bit_counter_nxt = bit_counter - 6'b000001;
                if(!bit_counter_nxt) begin
                    bit_counter_nxt = 6'b001000;
                    //cmd_type_nxt = ctrl_cmd_t'(cmd_nxt);
                    state_nxt = ADDRESS;
                end
            end
            ADDRESS: begin 
                addr_nxt = {action.addr[ADDR_WIDTH-2:0], mosi_sample};
                bit_counter_nxt = bit_counter - 6'b000001;
                if(!bit_counter_nxt) begin
                    bit_counter_nxt = 6'b100000;
                    if(needs_data(action.cmd)) begin
                            bit_counter_nxt = WAIT_TIME;
                            state_nxt = WAIT_FOR_DATA;
                    end else if(needs_response(action.cmd)) begin
                            ready_to_respond_nxt = 1'b1;
                            valid_nxt = 1'b1;
                            bit_counter_nxt = WAIT_TIME;
                            state_nxt = WAIT_FOR_RESPONSE;
                        end else begin
                            bit_counter_nxt = WAIT_TIME;
                            valid_nxt = 1'b1;
                            state_nxt = WAIT;
                    end
                end
            end
            DATA: begin 
                data_nxt = {action.data[DATA_WIDTH-2:0], mosi_sample};
                bit_counter_nxt = bit_counter - 6'b000001;
                if(!bit_counter_nxt) begin
                    bit_counter_nxt = WAIT_TIME;
                    valid_nxt = 1'b1;
                    state_nxt = WAIT;
                end
            end

            WAIT: begin
                bit_counter_nxt = bit_counter - 6'b000001;
                if(!bit_counter_nxt) begin
                    bit_counter_nxt = 6'b001000;
                    state_nxt = CMD;
                end
            end
            WAIT_FOR_DATA:begin
                bit_counter_nxt = bit_counter - 6'b000001;
                if(!bit_counter_nxt) begin
                    bit_counter_nxt = 6'b100000;
                    state_nxt = DATA;
                end
            end
            WAIT_FOR_RESPONSE:begin
                bit_counter_nxt = bit_counter - 6'b000001;
                if(!bit_counter_nxt) begin
                    state_nxt = RESPOND;
                    response_in_progress_nxt = 1'b1;
                end
            end

            RESPOND: begin
                    if(response_done) begin
                        bit_counter_nxt = WAIT_TIME;
                        state_nxt = WAIT;
                    end else begin
                        response_in_progress_nxt = 1'b1;
                    end
            end      
            default: state_nxt = CMD;
        endcase
    end
    if(sclk_fall) begin
        if(!response_done & response_in_progress) begin
            miso_nxt = data_out[bit_counter_neg];
            bit_counter_neg_nxt = bit_counter_neg - 6'b000001;
            if(!bit_counter_neg) begin
                response_done_nxt = 1'b1;
                bit_counter_neg_nxt = DATA_WIDTH-1;
            end
        end     
    end
end

endmodule
`default_nettype wire