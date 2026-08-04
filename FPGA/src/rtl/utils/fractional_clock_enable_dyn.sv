`default_nettype none

module fractional_clock_enable_dyn
#(parameter int unsigned WIDTH = $clog2(100_000_000 + 1))
(input wire logic clk,
input wire logic rst_n,
input wire logic refresh_limit,
input wire logic[WIDTH-1:0] counter_limit,
input wire logic[WIDTH-1:0] step_size,
output logic enable);


logic[WIDTH-1:0] local_limit;
logic[WIDTH-1:0] counter;
logic[WIDTH:0] sum; //+1 to deal with overflow
assign sum = {1'b0, counter} + {1'b0, step_size};

always_ff @(posedge clk or negedge rst_n) begin
    if(!rst_n) begin
        counter <= 0;
        enable <= 0;
        local_limit <= counter_limit;
    end else if(refresh_limit) begin
        if(local_limit != counter_limit) begin
            local_limit <= counter_limit;
            counter <= 0;
        end
        enable <= 0;
    end else if(local_limit == 0) begin
        local_limit <= counter_limit;
        counter <= 0;
        enable  <= 0;
    end else begin
        if(sum >= local_limit) begin
            enable <= 1;
            counter <= sum - local_limit;
        end else begin
            enable <= 0;
            counter <= sum;
        end
    end
end

endmodule

`default_nettype wire