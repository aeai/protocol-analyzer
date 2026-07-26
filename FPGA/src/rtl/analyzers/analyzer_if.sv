`default_nettype none
import analyzer_pkg::*;
interface analyzer_if(input wire logic clk, input wire logic rst_n);  
    logic valid;
    analyzer_event_t data;
    logic enabled;
    logic capture_enabled;
    analyzer_timestamp_t timestamp;
    modport analyzer_ports (
        input clk, input rst_n, input enabled, input capture_enabled, input timestamp,
        output valid, data
    );
    modport orchestrator_ports (
        input clk,input rst_n,input valid,input data,
        output enabled, output capture_enabled
    );
endinterface
`default_nettype wire