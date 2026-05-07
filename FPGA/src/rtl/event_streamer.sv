`default_nettype none
module event_streamer
#(
parameter int unsigned LINE_WIDTH = 32, //max 65535, its in bytes 
parameter int unsigned LINE_COUNT = 32
)(
    input wire logic clk,
    input wire logic rst_n,
    fifo_interface.consumer_ports inputBus,
    output logic hsync,
    output logic vsync,
    output logic[7:0] data_out
);
localparam logic [7:0] EVENT_START_TOKEN = 8'h55;
localparam logic [7:0] EVENT_END_TOKEN = 8'hFA;
localparam logic [15:0] BLANK_COUNT = 512;//128
localparam int EVENT_BYTES = ANALYZER_EVENT_SIZE / 8;
typedef enum logic [3:0] { FRAME_CHECK,  VBLANK, DATA} state_t;

logic [$clog2(LINE_WIDTH+1)-1:0] hPos, hPos_nxt;
logic [$clog2(LINE_COUNT+1)-1:0] vPos, vPos_nxt;
logic vsync_nxt, hsync_nxt;
logic [15:0] blank_counter, blank_counter_nxt;
state_t state,state_nxt;
logic[7:0] data_out_nxt;
logic busy, busy_nxt;
logic [ANALYZER_EVENT_SIZE+15:0] event_shift, event_shift_nxt;
logic [$clog2((ANALYZER_EVENT_SIZE/8)+3)-1:0] bytes_left, bytes_left_nxt;
logic active_byte;
logic [7:0] stream_byte;
assign active_byte = (state == DATA);
always_ff @(posedge clk or negedge rst_n) begin
    if(!rst_n) begin
        state <= DATA;
        data_out <= '0;
        vsync <= 1'b0;
        hsync <= 1'b0;
        vPos <= LINE_COUNT-1;
        hPos <= LINE_WIDTH-1;
        busy  <=  '0;
        blank_counter <= BLANK_COUNT;
        event_shift <= '0;
        bytes_left <= '0;
    end else begin
        state <= state_nxt;
        data_out <= data_out_nxt;
        vsync <= vsync_nxt;
        hsync <= hsync_nxt;
        blank_counter <= blank_counter_nxt;
        vPos <= vPos_nxt;
        hPos <= hPos_nxt;
        busy  <=  busy_nxt;
        event_shift <= event_shift_nxt;
        bytes_left <= bytes_left_nxt;
    end
end

always_comb begin
    state_nxt = state;
    data_out_nxt = 8'h00;
    vsync_nxt = 1'b0;
    hsync_nxt = 1'b0;
    blank_counter_nxt = blank_counter;    
    hPos_nxt = hPos -1;
    vPos_nxt = vPos;
    case(state) 
        DATA: begin
            if(hPos == 'b0) begin
                state_nxt = FRAME_CHECK;
            end
            data_out_nxt = stream_byte;
            hsync_nxt = 1'b1;
        end
        FRAME_CHECK: begin //check for frame end
            if(vPos == 'b0) begin
                vPos_nxt = LINE_COUNT-1;
                state_nxt = VBLANK;
            end else begin
                vPos_nxt = vPos - 1;
                state_nxt = DATA;
            end
            hPos_nxt = LINE_WIDTH-1;
        end 
        VBLANK: begin //vertical blanking
             vPos_nxt = LINE_COUNT-1;
             hPos_nxt = LINE_WIDTH-1;
             if(blank_counter > BLANK_COUNT -4 )
                vsync_nxt = 1'b1;
             if(blank_counter == 'b0) begin
                state_nxt = DATA;
                blank_counter_nxt = BLANK_COUNT;
            end else
                blank_counter_nxt = blank_counter - 1;
        end
        default: state_nxt = DATA;
    endcase
end


logic[ANALYZER_EVENT_SIZE-1:0] debug_data;
always_comb begin
    stream_byte = 8'h00;
    inputBus.ready   = 1'b0;
    busy_nxt         = busy;
    event_shift_nxt  = event_shift;
    bytes_left_nxt   = bytes_left;

    if (!busy && inputBus.valid) begin
        inputBus.ready  = 1'b1;
        event_shift_nxt = {EVENT_START_TOKEN, inputBus.data, EVENT_END_TOKEN};
        bytes_left_nxt  = EVENT_BYTES+2;
        busy_nxt        = 1'b1;
    end
    if (busy) begin
         stream_byte = event_shift[ANALYZER_EVENT_SIZE+15 -: 8];
     end
    if (active_byte && busy) begin
        event_shift_nxt  = event_shift << 8;

        if (bytes_left == 1) begin
            bytes_left_nxt = '0;
            busy_nxt       = 1'b0;
        end else begin
            bytes_left_nxt = bytes_left - 1'b1;
        end
    end
end
endmodule
`default_nettype wire