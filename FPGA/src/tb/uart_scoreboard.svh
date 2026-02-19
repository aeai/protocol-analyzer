class uart_scoreboard extends uvm_scoreboard;
  `uvm_component_utils(uart_scoreboard)
  function new(string name="uart_scoreboard", uvm_component parent=null);
    super.new(name, parent);
  endfunction

  uvm_analysis_imp #(uart_monitor_data, uart_scoreboard) m_analysis_imp;
  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    m_analysis_imp = new("m_analysis_imp", this);
  endfunction

  virtual function write(uart_monitor_data item);
    `uvm_info   (get_name(), $sformatf("yooooooooooooo "), UVM_LOW)
    if(item.valid) begin
      if(item.in == item.out) 
        `uvm_info("SCBD", $sformatf("Matching %08b=%08b",item.in, item.out), UVM_LOW)
      else
        `uvm_error("SCBD", $sformatf("Output mismatch %08b=%08b",item.out, item.out))

    end
  endfunction
endclass