`default_nettype none
import control_pkg::*;
module control_action_processor( 
    input wire logic clk,
    input wire logic rst_n,
    input ctrl_action_t action, 
    input wire logic action_valid,
    output logic control_response_ready,
    //memory access
    output  logic memory_write_en,
    output  logic [ADDR_WIDTH-1:0] memory_addr,
    output  logic [DATA_WIDTH-1:0] memory_dout
);


typedef enum logic [3:0] {IDLE, PROCESS, WAIT_FOR_MEMORY} state_type;
state_type state, state_nxt;

logic memory_write_en_nxt;
logic [ADDR_WIDTH-1:0] memory_addr_nxt;
logic [DATA_WIDTH-1:0] memory_dout_nxt;
logic control_response_ready_nxt;

//memory registers should not use asyncronous reset, it violates REQP-1839 DRC rule
always_ff @(posedge clk) begin
    if(!rst_n) begin
         memory_addr <= 'b0;
         memory_write_en <= 1'b0;
         memory_dout <= 'b0;
    end else begin
         memory_addr <= memory_addr_nxt;
         memory_dout <= memory_dout_nxt;
         memory_write_en <= memory_write_en_nxt;
    end
end


always_ff @(posedge clk or negedge rst_n) begin
    if(!rst_n) begin
        state <= IDLE;
        control_response_ready <= 1'b0;
    end else begin
        state <= state_nxt;
        control_response_ready <= control_response_ready_nxt;
    end
end

always_comb begin
    state_nxt = state;
    memory_write_en_nxt = 1'b0;
    memory_addr_nxt = memory_addr;
    memory_dout_nxt = memory_dout;
    control_response_ready_nxt = 1'b0;
    case(state)
        IDLE: begin //TODO we don't really need this FSM, we uf we notice that action_valid we could just do the cmd switch, we would save 1 cycle
            if(action_valid) begin
                state_nxt = PROCESS;
            end
        end
        PROCESS: begin
            case(action.cmd)
                WRITE: begin
                    memory_addr_nxt = action.addr;
                    memory_dout_nxt = action.data;
                    memory_write_en_nxt = 1'b1;
                    state_nxt = IDLE;
                end
                READ: begin
                    memory_addr_nxt = action.addr;
                    state_nxt = WAIT_FOR_MEMORY;
                end
                
                default: ;
            endcase
           
        end

        WAIT_FOR_MEMORY: begin
            control_response_ready_nxt = 1'b1;
            state_nxt = IDLE;
        end
        default: state_nxt = IDLE;
    endcase
end

endmodule
`default_nettype wire