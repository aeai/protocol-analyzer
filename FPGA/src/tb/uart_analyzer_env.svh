import uvm_pkg::*;
`include "uvm_macros.svh" 
class uart_analyzer_env extends uvm_env;
    `uvm_component_utils (uart_analyzer_env)
    
	uart_agent 		agent; 		// Agent handle
  	uart_scoreboard	scoreboard; 		// Scoreboard handle

    function new (string name, uvm_component parent);
		super.new (name, parent);
	endfunction : new

	function void build_phase (uvm_phase phase);
		super.build_phase (phase);
		agent = uart_agent::type_id::create("agent", this);
    	scoreboard = uart_scoreboard::type_id::create("scoreboard", this);
	endfunction : build_phase

 	virtual function void connect_phase(uvm_phase phase);
    	super.connect_phase(phase);
    	agent.monitor.mon_analysis_port.connect(scoreboard.m_analysis_imp);
  	endfunction

	task run_phase (uvm_phase phase);
		set_report_verbosity_level (UVM_MEDIUM);
		uvm_report_info      (get_name(), $sformatf ("Hello UVM ! Simulation has started."), UVM_MEDIUM, `__FILE__, `__LINE__);
		`uvm_info   (get_name(), $sformatf("Finishing up with run_phase ... "), UVM_LOW)
	endtask : run_phase

endclass