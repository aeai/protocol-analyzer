`default_nettype none
import control_pkg::*;
interface register_if();  
    logic write_en;
    logic [LOCAL_ADDR_WIDTH-1:0] addr;
    logic [DATA_WIDTH-1:0] dout;
    logic [DATA_WIDTH-1:0] din;
    modport control_ports (
        input dout,
        output write_en, addr, din
    );
    modport slave_ports (
        output dout,
        input write_en, addr, din
    );
endinterface
`default_nettype wire