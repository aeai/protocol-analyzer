import uvm_pkg::*;
`include "uvm_macros.svh" 
class uart_data extends uvm_sequence_item;
    `uvm_object_utils(uart_data)
    
    rand logic[7:0] in;
    rand logic[2:0] idle_cycles;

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
    rand byte unsigned number_of_bytes;

    constraint c_reasonable_amount_of_data{number_of_bytes < 10; number_of_bytes > 5;}
	function new (string name = "uart_sequence");
		super.new (name);
	endfunction

	task body ();
    `uvm_info("SEQ", $sformatf("Sequence length %d", number_of_bytes), UVM_LOW)
        for(int i = 0; i < number_of_bytes; i++) begin
            uart_data pkt;
            `uvm_do (pkt);
        end
        `uvm_info("SEQ", $sformatf("Done generation"), UVM_LOW)
	endtask

endclass
