`default_nettype none
module dvp_packer
#(
parameter int unsigned LINE_WIDTH = 8, //max 65535, its in bytes 
parameter int unsigned LINE_COUNT = 4
)(
    input wire logic dvp_clk,
    input wire logic rst_n,
    fifo_interface.consumer_ports inputBus,
    output logic hsync,
    output logic vsync,
    output logic[7:0] data_out
);
localparam logic [7:0] LINE_START_TOKEN = 8'h55;
typedef enum logic [3:0] {IDLE, FILL_HEADER, FRAME_CHECK, SIZE, FILL_LINE, FRAME_CHECK2, BLANK1} state_type;
state_type state, state_next;
logic [$clog2(LINE_WIDTH+1)-1:0] hPos, hPos_nxt;
logic [15:0] validDataCount, validDataCount_nxt;
logic [$clog2(LINE_COUNT+1)-1:0] vPos, vPos_nxt;
logic vsync_nxt, hsync_nxt;
logic [7:0] data_out_nxt;
logic ready_nxt;   
localparam logic [15:0] BLANK_COUNT = 128;
logic [15:0] blank_counter, blank_counter_nxt;
always_ff @(posedge dvp_clk or negedge rst_n) begin
    if(!rst_n) begin
        state <= IDLE;
        data_out <= 'b0;
        validDataCount  <= 'b0;
        vsync <= 1'b0;
        hsync <= 1'b0;
        vPos <= LINE_COUNT-1;
        hPos <= LINE_WIDTH-3;
        inputBus.ready <= 'b1;
        blank_counter <= BLANK_COUNT;
    end else begin
        state <= state_next;
        data_out <= data_out_nxt;
        validDataCount  <= validDataCount_nxt;
        vsync <= vsync_nxt;
        hsync <= hsync_nxt;
        hPos <= hPos_nxt;
        vPos <= vPos_nxt;
        inputBus.ready <= ready_nxt;
        blank_counter <= blank_counter_nxt;
    end
end

always_comb begin
    state_next = state;
    data_out_nxt = data_out;
    validDataCount_nxt = validDataCount;
    vsync_nxt = 1'b0;
    hsync_nxt = 1'b0;
    vPos_nxt = vPos;
    hPos_nxt = hPos -1;
    blank_counter_nxt = blank_counter;
    ready_nxt = inputBus.ready && inputBus.valid;
    case(state)
        IDLE: begin
            state_next = FILL_HEADER;
            hPos_nxt = hPos;
        end
        FILL_HEADER: begin
            data_out_nxt = vPos == LINE_COUNT-1 ? 8'hFF : LINE_START_TOKEN;
            validDataCount_nxt = 'b0;
            state_next = FILL_LINE;
            hsync_nxt = 1'b1;
            ready_nxt = 1'b1;
            hPos_nxt = hPos;
        end
        SIZE: begin
            data_out_nxt = validDataCount[15:8];
            state_next = FRAME_CHECK;
            hsync_nxt = 1'b1;
            // if(vPos == 'b0) begin
            //     vsync_nxt = 1'b1;
            // end
        end
        FILL_LINE: begin
            if(hPos == 'b0) begin
                state_next = SIZE;
                data_out_nxt = vPos;//validDataCount[7:0];
            end else begin   
                if(inputBus.ready == 1'b0 || inputBus.valid == 1'b0)
                    data_out_nxt =  8'h00;//vPos == LINE_COUNT-1 ? hPos : 8'h00;//8'hFF;
                else begin
                    data_out_nxt = inputBus.data;
                    validDataCount_nxt = validDataCount + 1;
                end
            end
            hsync_nxt = 1'b1;
        end
        FRAME_CHECK: begin
            if(vPos == 'b0) begin
                //vsync_nxt = 1'b1;
                vPos_nxt = LINE_COUNT-1;
                state_next = FRAME_CHECK2;
            end else begin
                vPos_nxt = vPos - 1;
                state_next = BLANK1;
            end
            hPos_nxt = LINE_WIDTH-3;
        end
        BLANK1:begin
            hPos_nxt = hPos;
            if(blank_counter == 'b0) begin
                state_next = FILL_HEADER;
                blank_counter_nxt = BLANK_COUNT;
            end else
                blank_counter_nxt = blank_counter - 1;
        end
        FRAME_CHECK2: begin
            
             vPos_nxt = LINE_COUNT-1;
             hPos_nxt = LINE_WIDTH-3;
             if(blank_counter > BLANK_COUNT - 4)
                vsync_nxt = 1'b1;
             if(blank_counter == 'b0) begin
                state_next = FILL_HEADER;
                blank_counter_nxt = BLANK_COUNT;
            end else
                blank_counter_nxt = blank_counter - 1;
        end
        default: state_next = IDLE;
    endcase
end



endmodule
`default_nettype wire