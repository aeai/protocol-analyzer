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
typedef enum logic [3:0] {IDLE, FILL_HEADER, FRAME_CHECK, SIZE, FILL_LINE, VBLANK, HBLANK, FILL_HAMMING_UPPER} state_type;
state_type state, state_next;
logic [$clog2(LINE_WIDTH+1)-1:0] hPos, hPos_nxt;
logic [15:0] validDataCount, validDataCount_nxt;
logic [$clog2(LINE_COUNT+1)-1:0] vPos, vPos_nxt;
logic vsync_nxt, hsync_nxt;
logic [7:0] data_out_nxt;
logic ready_nxt;   
localparam logic [15:0] BLANK_COUNT = 512;//128
logic [15:0] blank_counter, blank_counter_nxt;
logic [15:0] hamming_output, hamming_output_nxt;
logic [7:0] current_data, current_data_nxt;

hamming_encoder hamming_encoder_inst(.data(inputBus.data), .out(hamming_output_nxt));


//fixing DRC violation, inputBus.ready drives a fifo can't async reset
always_ff @(posedge dvp_clk) begin
 if(!rst_n) begin
         inputBus.ready <= 'b1;
    end else begin
        inputBus.ready <= ready_nxt;
    end   
end

always_ff @(posedge dvp_clk or negedge rst_n) begin
    if(!rst_n) begin
        state <= IDLE;
        data_out <= 'b0;
        validDataCount  <= 'b0;
        vsync <= 1'b0;
        hsync <= 1'b0;
        vPos <= LINE_COUNT-1;
        hPos <= LINE_WIDTH-3;
        blank_counter <= BLANK_COUNT;
        current_data <= 'b0;
        hamming_output <= 'b0;
    end else begin
        state <= state_next;
        data_out <= data_out_nxt;
        validDataCount  <= validDataCount_nxt;
        vsync <= vsync_nxt;
        hsync <= hsync_nxt;
        hPos <= hPos_nxt;
        vPos <= vPos_nxt;
        blank_counter <= blank_counter_nxt;
        current_data <= current_data_nxt;
        hamming_output <= hamming_output_nxt;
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
    current_data_nxt = inputBus.data;
    case(state)
        IDLE: begin //we start here
            state_next = FILL_HEADER;
            hPos_nxt = hPos;
        end
        FILL_HEADER: begin //fill the line header
            data_out_nxt = vPos == LINE_COUNT-1 ? 8'hFF : LINE_START_TOKEN;
            validDataCount_nxt = 'b0;
            state_next = FILL_LINE;
            hsync_nxt = 1'b1;
            ready_nxt = 1'b1;
            hPos_nxt = hPos;
        end
        SIZE: begin //fill the line size(only the top byte)
            data_out_nxt = validDataCount[15:8];
            state_next = FRAME_CHECK;
            hsync_nxt = 1'b1;
        end
        FILL_LINE: begin //fill the line with data or placeholder
            if(hPos == 'b0) begin
                state_next = SIZE;
                data_out_nxt = vPos;//validDataCount[7:0];
            end else begin   
                if(inputBus.ready == 1'b0 || inputBus.valid == 1'b0)
                    data_out_nxt =  hPos;//8'h00;//vPos == LINE_COUNT-1 ? hPos : 8'h00;//8'hFF;
                else begin
                   // data_out_nxt = hamming_output[15:8];
                  //  state_next = FILL_HAMMING_UPPER;
                  //  ready_nxt = 1'b0;
                    data_out_nxt = inputBus.data;
                    validDataCount_nxt = validDataCount + 1;
                end
            end
            hsync_nxt = 1'b1;
        end
        FILL_HAMMING_UPPER: begin //fill the line with data or placeholder
            data_out_nxt = hamming_output[7:0];
            validDataCount_nxt = validDataCount + 1;
            hsync_nxt = 1'b1;
            ready_nxt = 1'b1;
            state_next = FILL_LINE;
        end


        FRAME_CHECK: begin //check for frame end
            if(vPos == 'b0) begin
                //vsync_nxt = 1'b1;
                vPos_nxt = LINE_COUNT-1;
                state_next = VBLANK;
            end else begin
                vPos_nxt = vPos - 1;
                state_next = HBLANK;
            end
            hPos_nxt = LINE_WIDTH-3;
        end
        HBLANK:begin //horizontal blanking
            hPos_nxt = hPos;
            if(blank_counter == 'b0) begin
                state_next = FILL_HEADER;
                blank_counter_nxt = BLANK_COUNT;
            end else
                blank_counter_nxt = blank_counter - 1;
        end
        VBLANK: begin //vertical blanking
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