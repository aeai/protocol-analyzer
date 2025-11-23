interface fifo_interface
#(parameter int unsigned DWIDTH = 8)
();

logic ready; //consumer can read data
logic valid; //we have data to read
logic [DWIDTH-1:0] data;

modport producer_ports(
    output valid,
    output data,
    input ready
 );
 modport consumer_ports(
    input valid,
    input data,
    output ready
 );
endinterface