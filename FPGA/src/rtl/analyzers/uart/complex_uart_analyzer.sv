`default_nettype none
import analyzer_pkg::*;
import control_pkg::*;
module complex_uart_analyzer 
    #( 
        parameter int unsigned OS = 16,
        parameter int unsigned CLOCK_FREQUENCY_HZ = 100_000_000
    )
    (
    input wire logic rx,
    input wire logic tx,
    register_if.slave_ports registers,
    analyzer_if.analyzer_ports rx_bus,
    analyzer_if.analyzer_ports tx_bus
    );

localparam int unsigned TICK_WIDTH = $clog2(CLOCK_FREQUENCY_HZ+1);
localparam logic [DATA_WIDTH-1:0] TICK_MAX = CLOCK_FREQUENCY_HZ;
logic [TICK_WIDTH-1:0] tick_per_bit;
logic baud_valid;

localparam logic [LOCAL_ADDR_WIDTH-1:0] REG_ADDR_SETTINGS          = 'h01;
localparam logic [LOCAL_ADDR_WIDTH-1:0] REG_ADDR_SETTINGS_SET      = 'h02;
localparam logic [LOCAL_ADDR_WIDTH-1:0] REG_ADDR_SETTINGS_CLEAR    = 'h03;
localparam logic [LOCAL_ADDR_WIDTH-1:0] REG_ADDR_AUTO_BAUD         = 'h04;
localparam logic [LOCAL_ADDR_WIDTH-1:0] REG_ADDR_MANUAL_BAUD       = 'h05;

logic [DATA_WIDTH-1:0] manual_baud_rate, automatic_baud_rate, settings_register, baud_rate;
logic auto_baud_clear;
logic stop_bits,parity_bit,manual_baud_control;
logic[3:0] data_bits;
assign stop_bits          = settings_register[0]; ///0: 1 bit  1: 2 bit
assign parity_bit        = settings_register[1]; ///0: disabled 1: enabled
assign data_bits          = settings_register[5:2]; //number of data bits
assign manual_baud_control= settings_register[6]; //0: automatic baud is used, 1 manual baud is used

always_comb begin
    registers.dout = '0;
    case (registers.addr)
        REG_ADDR_SETTINGS: registers.dout = settings_register;
        REG_ADDR_AUTO_BAUD: registers.dout = automatic_baud_rate;
        REG_ADDR_MANUAL_BAUD: registers.dout = manual_baud_rate;
        default: registers.dout = 32'hDEAD_BEEF;
    endcase
end

always_ff @(posedge rx_bus.clk or negedge rx_bus.rst_n) begin
    if (!rx_bus.rst_n) begin
        manual_baud_rate <= 'b0;
        settings_register <= 'b0;
        auto_baud_clear <= 1'b0;
    end else begin
        auto_baud_clear <= 1'b0;
        if (registers.write_en) begin
            case(registers.addr)
                REG_ADDR_MANUAL_BAUD: begin
                    manual_baud_rate  <= registers.din;
                end
                REG_ADDR_SETTINGS: begin
                    settings_register  <= registers.din;
                end
                REG_ADDR_SETTINGS_SET: begin
                    settings_register  <= settings_register | registers.din;
                end
                REG_ADDR_SETTINGS_CLEAR: begin
                    settings_register  <= settings_register & ~registers.din;
                end
                REG_ADDR_AUTO_BAUD: begin
                    auto_baud_clear <= 1'b1;
                end
                default: begin
                    //TODO unknown address
                end    
            endcase
        end
    end
end



baud_rate_detector rate_detector(.clk(rx_bus.clk), .rst_n(rx_bus.rst_n), .clear(auto_baud_clear), .enabled((rx_bus.enabled || tx_bus.enabled) && rx_bus.capture_enabled), .data(rx), .timestamp(rx_bus.timestamp), .baud_out(automatic_baud_rate));

assign baud_rate = manual_baud_control ? manual_baud_rate : automatic_baud_rate;
assign baud_valid   = (baud_rate != 0) && (baud_rate <= TICK_MAX);
assign tick_per_bit = baud_valid ? baud_rate[TICK_WIDTH-1:0] : '0;
uart_analyzer  #(.OS(OS), .CLOCK_FREQUENCY_HZ(CLOCK_FREQUENCY_HZ)) rx_uart (.rx(rx), .orc_bus(rx_bus), .tick_per_bit(tick_per_bit), .data_bits(data_bits), .parity_bit(parity_bit), .stop_bits(stop_bits));
uart_analyzer  #(.OS(OS), .CLOCK_FREQUENCY_HZ(CLOCK_FREQUENCY_HZ)) tx_uart (.rx(tx), .orc_bus(tx_bus), .tick_per_bit(tick_per_bit), .data_bits(data_bits), .parity_bit(parity_bit), .stop_bits(stop_bits));
endmodule
`default_nettype wire