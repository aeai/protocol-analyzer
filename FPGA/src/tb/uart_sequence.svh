import uvm_pkg::*;
`include "uvm_macros.svh" 
class uart_data extends uvm_sequence_item;
    `uvm_object_utils(uart_data)
    
    rand logic[7:0] in;
    function new(string name = "uart_data");
        super.new(name);
    endfunction

    virtual function void do_print(uvm_printer printer);
        super.do_print(printer);
        printer.print_field_int("in", in, $bits(in), UVM_HEX);
    endfunction
endclass

class uart_monitor_data extends uvm_sequence_item;
    `uvm_object_utils(uart_monitor_data)
    
    logic[7:0] in;
    logic[7:0] out;
    logic valid;
    function new(string name = "uart_monitor_data");
        super.new(name);
    endfunction

    virtual function void do_print(uvm_printer printer);
        super.do_print(printer);
        printer.print_field_int("in", in, $bits(in), UVM_HEX);
    endfunction
endclass

class uart_sequence extends uvm_sequence #(uart_data);
	`uvm_object_utils (uart_sequence)
    `uvm_declare_p_sequencer (uvm_sequencer #(uart_data))

	function new (string name = "uart_sequence");
		super.new (name);
	endfunction

	task body ();
		uart_data pkt;
		`uvm_do (pkt);

        `uvm_info("SEQ", $sformatf("Done generation"), UVM_LOW)
	endtask

endclass
