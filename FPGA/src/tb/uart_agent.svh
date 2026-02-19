class uart_agent extends uvm_agent;
  `uvm_component_utils(uart_agent)
  function new(string name="uart_agent", uvm_component parent=null);
    super.new(name, parent);
  endfunction

  uart_driver 		driver; 		// Driver handle
  uart_monitor 		monitor; 		// Monitor handle
  uvm_sequencer #(uart_data)	sequencer; 		// Sequencer Handle

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    sequencer = uvm_sequencer#(uart_data)::type_id::create("sequencer", this);
    driver = uart_driver::type_id::create("driver", this);
    monitor = uart_monitor::type_id::create("monitor", this);
  endfunction

  virtual function void connect_phase(uvm_phase phase);
    super.connect_phase(phase);
    driver.seq_item_port.connect(sequencer.seq_item_export);
  endfunction

endclass