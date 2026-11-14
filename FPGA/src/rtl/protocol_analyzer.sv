`default_nettype none
import control_pkg::*;
import analyzer_pkg::*;
module protocol_analyzer(
  input wire logic CLK100MHZ,
  input wire logic ctrl_cs,
  input wire logic ctrl_mosi,
  input wire logic ctrl_sclk,
  input wire logic [39:0] probe_channels,
  output wire logic ctrl_miso,
  output logic CLKDVP,
  output logic [7:0] dvp_out,
  output logic hSync,
  output logic vSync,
  output logic[3:0] led
   );
localparam int unsigned NUM_OF_ANALYZERS = 4; //must be power of 2

///System clock
logic clk_200Mhz;
logic clk_100Mhz;
logic system_clock_locked;
clk_system_gen system_clock_i(.resetn(1'b1), .clk_in1(CLK100MHZ), .locked(system_clock_locked), .clk_out_100Mhz(clk_100Mhz), .clk_out_200Mhz(clk_200Mhz));

///Debouncing/syncing reset
logic rst_100_n;
logic rst_200_n;
logic rst_dvp_n;
logic [7:0] startupCounter = '0;
logic startupDone = 1'b0;
always_ff @(posedge clk_100Mhz) begin
if (system_clock_locked && !startupDone) begin
        startupCounter <= startupCounter + 1'b1;
    if (startupCounter == '1)
        startupDone <= 1'b1;
    end
end

reset_sync reset_sync_100 (
    .clk        (clk_100Mhz),
    .rst_n      (startupDone & system_clock_locked),
    .rst_sync_n (rst_100_n)
);

reset_sync reset_sync_200 (
    .clk        (clk_200Mhz),
    .rst_n      (startupDone & system_clock_locked),
    .rst_sync_n (rst_200_n)
);

analyzer_timestamp_t timestamp_100;
analyzer_timestamp_t timestamp_200_10ns;

counter #(
    .WIDTH        (48),
    .DROPPED_BITS (0)
) counter_timestamp_100 (
    .clk     (clk_100Mhz),
    .rst_n   (rst_100_n),
    .enabled (1'b1),
    .out     (timestamp_100)
);

counter #(
    .WIDTH        (49),
    .DROPPED_BITS (1)
) counter_timestamp_200 (
    .clk     (clk_200Mhz),
    .rst_n   (rst_200_n),
    .enabled (1'b1),
    .out     (timestamp_200_10ns)
);


logic we_a, we_b;
logic [ADDR_WIDTH-1:0] addr_a; //addr_b;
logic [DATA_WIDTH-1:0] din_a;// din_b;
logic [DATA_WIDTH-1:0] dout_a;// dout_b;

//sync_dual_port_ram registers(.clk(clk_100Mhz),.we_a(we_a),.we_b(we_b), .addr_a(addr_a), .addr_b(addr_b), .din_a(din_a), .din_b(din_b), .dout_a(dout_a), .dout_b(dout_b));
register_if register_banks [2] ();

control_register_bus #(.NUM_OF_SLAVES(2))register_bus(.bus(register_banks), .write_en(we_a),.addr(addr_a),.din(din_a), .dout(dout_a));
control_pane control_core( .clk(clk_100Mhz), .rst_n(rst_100_n), .cs(ctrl_cs), .sclk(ctrl_sclk), .mosi(ctrl_mosi), .miso(ctrl_miso), .memory_din(dout_a), .memory_write_en(we_a), .memory_addr(addr_a), .memory_dout(din_a));
logic[3:0] led_out; 
logic capture_enable;
logic[31:0] active_channels_1;
global_register global_reg( .clk(clk_100Mhz), .rst_n(rst_100_n), .bus(register_banks[0]), .leds_out(led_out),.capture_enable_out(capture_enable) , .active_channel_1_out(active_channels_1));
assign led = led_out;

logic dvp_locked;
logic dvp_clk_int;

dvp_clock_gen dvp_clock_gen_i(.resetn(rst_100_n), .clk_in1(clk_100Mhz), .locked(dvp_locked), .clk_out1(dvp_clk_int));

reset_sync reset_sync_dvp (
    .clk        (dvp_clk_int),
    .rst_n      (startupDone & system_clock_locked & dvp_locked),
    .rst_sync_n (rst_dvp_n)
);

ODDR #( //output double data rate register
  .DDR_CLK_EDGE("SAME_EDGE")
) oddr_pclk (
  .C (dvp_clk_int),   // internal 20 MHz clock from PLL/MMCM
  .CE(1'b1),        // clock enable (always enabled)
  .D1(1'b1),        // output value on rising edge
  .D2(1'b0),        // output value on falling edge
  .Q (CLKDVP),    // output pin signal
  .R (1'b0),        // reset
  .S (1'b0)         // set
);

logic[7:0] debug_out;
logic hsync_debug;
logic vsync_debug;
  fifo_interface #(.DWIDTH(ANALYZER_EVENT_SIZE)) in_if();
 event_streamer #(
    .LINE_WIDTH (32),//(127),//160
    .LINE_COUNT (32)//(129)//120
  ) dvp_packer (
    .clk    (dvp_clk_int),
    .rst_n      (rst_dvp_n),
    .inputBus  (in_if),     // fifo_interface.consumer_ports inside the module
    .hsync      (hSync),
    .vsync      (vSync),
    .data_out   (dvp_out)
  );

analyzer_if analyzers [NUM_OF_ANALYZERS] ();
analyzer_event_t orc_out_event;
logic orc_valid;
logic[ANALYZER_EVENT_SIZE-1:0] orc_out_bits;
assign orc_out_bits = orc_out_event;
analyzer_orchestrator #(.NUM_ANALYZERS(NUM_OF_ANALYZERS)) orchestrator(.clk(clk_100Mhz), .rst_n(rst_100_n), .capture_enable(capture_enable), .analyzers(analyzers), .out_event(orc_out_event), .valid(orc_valid));

assign analyzers[0].clk   = clk_100Mhz;
assign analyzers[0].rst_n = rst_100_n;
assign analyzers[0].timestamp = timestamp_100;
assign analyzers[0].enabled = active_channels_1[0];

assign analyzers[1].clk   = clk_100Mhz;
assign analyzers[1].rst_n = rst_100_n;
assign analyzers[1].timestamp = timestamp_100;
assign analyzers[1].enabled = active_channels_1[1];

assign analyzers[2].clk   = clk_200Mhz;
assign analyzers[2].rst_n = rst_200_n;
assign analyzers[2].timestamp = timestamp_200_10ns;
assign analyzers[2].enabled = active_channels_1[2];

assign analyzers[3].clk   = clk_200Mhz;
assign analyzers[3].rst_n = rst_200_n;
assign analyzers[3].timestamp = timestamp_200_10ns;
assign analyzers[3].enabled = 1'b0;

localparam int unsigned BAUD_RATE = 600;
//uart_analyzer  #(.BAUD_RATE(BAUD_RATE)) uart (.rx(rx), .orc_bus(analyzers[0]));
logic[31:0] debug_br;
logic[4:0] debug_state2;
logic debug_baud_change;
complex_uart_analyzer uart (.rx(probe_channels[0]), .tx(probe_channels[1]), .rx_bus(analyzers[0]),.tx_bus(analyzers[1]), .registers(register_banks[1]));
logic[1:0] debug_state;
i2c_analyzer i2c(.sda(probe_channels[4]), .scl(probe_channels[5]), .debug_state(debug_state), .orc_bus(analyzers[2]));




logic dvp_full;
wire fifo_empty;
assign in_if.valid = ~fifo_empty;
xpm_fifo_async #(
    .FIFO_MEMORY_TYPE("auto"),     // String
    .FIFO_WRITE_DEPTH(64),       // DECIMAL
    .READ_DATA_WIDTH(ANALYZER_EVENT_SIZE),          // DECIMAL
    .USE_ADV_FEATURES("0707"),     // String
    .WRITE_DATA_WIDTH(ANALYZER_EVENT_SIZE),        // DECIMAL
    .READ_MODE("fwft")
   // .PROG_EMPTY_THRESH(2048-3-2)  ///Min_Value = 5 Max_Value = (FIFO_WRITE_DEPTH-3) - 2
)
dvp_fifo (
    .rst        (~rst_100_n),
    .wr_clk     (clk_100Mhz),
    .wr_en      (orc_valid),
    .din        (orc_out_bits),
    .full       (dvp_full),

    .rd_clk     (dvp_clk_int),
    .rd_en      (in_if.ready && in_if.valid),
    .dout       (in_if.data),
    .empty      (fifo_empty)
);

(* DONT_TOUCH = "TRUE" *)
ila_0 u_ila (
    .clk   (clk_100Mhz),       
    .probe0(we_a),   //1
    .probe1(register_banks[0].write_en),   //1
    .probe2(debug_baud_change), //1
    .probe3(debug_br[7:0]), //8
    .probe4(debug_state2),  //8
    .probe5(active_channels_1) //32
);

endmodule