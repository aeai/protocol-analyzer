`default_nettype none
import control_pkg::*;

// CONTROL_REG - Control register Address: 0x01 write
//                                         0x02 set
//                                         0x03 clear
// Bits:
//   [31:2] RESERVED      Reserved, write 0, read as 0
//   [0] ENABLED          Enable capture
// LED_REG - Led register Address: 0x05
// Bits:
//   [31:5] RESERVED      Reserved, write 0, read as 0
//   [3:0]     LEDS       Each bit controls a single led
module global_register
(
    input wire logic clk,
    input wire logic rst_n,
    register_if.slave_ports bus,
    output logic [3:0] leds_out,
    output logic capture_enable_out
);

localparam logic [LOCAL_ADDR_WIDTH-1:0] REG_ADDR_CONTROL           = 'h01;
localparam logic [LOCAL_ADDR_WIDTH-1:0] REG_ADDR_CONTROL_SET       = 'h02;
localparam logic [LOCAL_ADDR_WIDTH-1:0] REG_ADDR_CONTROL_CLEAR     = 'h03;
localparam logic [LOCAL_ADDR_WIDTH-1:0] REG_ADDR_LED               = 'h05;
logic [DATA_WIDTH-1:0] control_reg;
logic [DATA_WIDTH-1:0] led_reg;
assign leds_out           = led_reg[3:0];
assign capture_enable_out = control_reg[0];

always_comb begin
    bus.dout = '0;
    case (bus.addr)
        REG_ADDR_CONTROL: bus.dout = control_reg;
        REG_ADDR_LED: bus.dout = led_reg;
        default: bus.dout = 32'hDEAD_BEEF;
    endcase
end

always_ff @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin
        control_reg <= 'b0;
        led_reg <= 'b0;
    end else begin
        if (bus.write_en) begin
            case(bus.addr)
                REG_ADDR_LED: begin
                    led_reg  <= bus.din;
                end
                REG_ADDR_CONTROL: begin
                    control_reg  <= bus.din;
                end
                REG_ADDR_CONTROL_SET: begin
                    control_reg  <= control_reg | bus.din;
                end
                REG_ADDR_CONTROL_CLEAR: begin
                    control_reg  <= control_reg & ~bus.din;
                end
                default: begin
                    //TODO unknown address
                end    
            endcase
        end
    end
end


endmodule
`default_nettype wire