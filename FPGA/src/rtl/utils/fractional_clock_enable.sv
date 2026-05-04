`default_nettype none

module fractional_clock_enable
#(parameter int unsigned STEP_SIZE_HZ,
parameter int unsigned CLOCK_FREQUENCY_HZ = 100_000_000)
(input wire logic clk,
input wire logic rst_n,
output logic enable);

localparam int unsigned W = $clog2(CLOCK_FREQUENCY_HZ);
localparam logic[W+1:0] CFH = CLOCK_FREQUENCY_HZ;

initial begin
if (STEP_SIZE_HZ == 0)
    $fatal(1, "step_size must be > 0");
if (STEP_SIZE_HZ >= CLOCK_FREQUENCY_HZ)
    $fatal(1, "step_size must be < clock_frequency (max 1 tick per clk)");
end


logic[W+1:0] counter;
logic[W+1:0] sum; //+1 to deal with overflow

always_ff @(posedge clk or negedge rst_n) begin
    if(!rst_n) begin
        counter <= 0;
        enable <= 0;
    end else begin
        sum = counter + STEP_SIZE_HZ;
        if(sum >= CFH) begin
            enable <= 1;
            counter <= sum - CFH;
        end else begin
            enable <= 0;
            counter <= sum[W:0];
        end
    end
end

endmodule

`default_nettype wire