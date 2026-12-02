`default_nettype none
import analyzer_pkg::*;
module analyzer_orchestrator #(
    parameter int NUM_ANALYZERS = 2,
    parameter int FIFO_DEPTH = 32
)
(
    input wire logic clk,
    input wire logic rst_n,
    input wire logic capture_enable,
    analyzer_if.orchestrator_ports analyzers[NUM_ANALYZERS],
    output analyzer_event_t out_event,
    output logic valid
);
localparam int RR_W = (NUM_ANALYZERS > 1) ? $clog2(NUM_ANALYZERS) : 1;

analyzer_event_t analyzer_event[NUM_ANALYZERS];
logic in_fifo_full[NUM_ANALYZERS];
logic in_fifo_empty[NUM_ANALYZERS];
logic in_fifo_rd_en[NUM_ANALYZERS];
analyzer_package_idx_t index_counter, index_counter_nxt;
for (genvar i = 0; i < NUM_ANALYZERS; i++) begin : g_analyzer_sync
    logic[ANALYZER_EVENT_SIZE-1:0] in_fifo_din;
    logic[ANALYZER_EVENT_SIZE-1:0] in_fifo_dout;
    logic rst_combined_n;
    assign in_fifo_din = analyzers[i].data;
    assign analyzers[i].capture_enabled = capture_enable;
    assign analyzer_event[i] = analyzer_event_t'(in_fifo_dout);
    assign rst_combined_n = analyzers[i].rst_n && rst_n;
    xpm_fifo_async #(
        .FIFO_MEMORY_TYPE("auto"),     // String
        .FIFO_WRITE_DEPTH(FIFO_DEPTH),       // DECIMAL
        .READ_DATA_WIDTH(ANALYZER_EVENT_SIZE),          // DECIMAL
        .USE_ADV_FEATURES("0707"),     // String
        .WRITE_DATA_WIDTH(ANALYZER_EVENT_SIZE),        // DECIMAL
        .READ_MODE("fwft")
    //.PROG_FULL_THRESH TODO use this to skip line in round robin if need to
    )
    analyzer_fifo (
        .rst        (~rst_combined_n),
        .wr_clk     (analyzers[i].clk),
        .wr_en      (rst_combined_n && analyzers[i].valid),
        .din        (in_fifo_din),
        .full       (in_fifo_full[i]),

        .rd_clk     (clk),
        .rd_en      (rst_combined_n && in_fifo_rd_en[i]),
        .dout       (in_fifo_dout),
        .empty      (in_fifo_empty[i])
    );
end

//typedef enum logic [1:0] {PREPARE, SAMPLE} state_t;
logic [RR_W-1:0] round_robin_counter, round_robin_counter_nxt;

always_ff @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin
        round_robin_counter <= '0;
        index_counter <= '0;
    end else begin
        round_robin_counter <= round_robin_counter_nxt;
        if(capture_enable)
            index_counter <= index_counter_nxt;
        else
            index_counter <= '0;
    end    
end

always_comb begin
    round_robin_counter_nxt = (round_robin_counter == RR_W'(NUM_ANALYZERS - 1)) ? '0 : round_robin_counter + 1'b1;
    index_counter_nxt =  index_counter;
    valid = 1'b0;
    out_event = '0;
    
    for (int j = 0; j < NUM_ANALYZERS; j++) begin
        in_fifo_rd_en[j] = 1'b0;
    end

    if(~in_fifo_empty[round_robin_counter]) begin
         in_fifo_rd_en[round_robin_counter] = 1'b1; 
        if(capture_enable) begin
            out_event = analyzer_event[round_robin_counter];
            out_event.channel = round_robin_counter;
            out_event.index = index_counter;
            valid = 1'b1;
            index_counter_nxt = index_counter + 1'b1;
        end
    end
end
endmodule
`default_nettype wire