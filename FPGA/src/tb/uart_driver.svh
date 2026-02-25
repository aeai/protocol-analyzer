class uart_driver extends uvm_driver #(uart_data);
  `uvm_component_utils(uart_driver)
  function new(string name = "uart_driver", uvm_component parent=null);
    super.new(name, parent);
  endfunction

  virtual uart_analyzer_if vif;

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db#(virtual uart_analyzer_if)::get(this, "", "uart_analyzer_if", vif))
      `uvm_fatal("DRV", "Could not get uart_analyzer_if")
  endfunction

  virtual task run_phase(uvm_phase phase);
    super.run_phase(phase);
    forever begin
      uart_data m_item;
      `uvm_info("DRV", $sformatf("Wait for item from sequencer"), UVM_HIGH)
      seq_item_port.get_next_item(m_item);
      drive_item(m_item);
      seq_item_port.item_done();
    end
  endtask

  virtual task drive_item(uart_data m_item);
  
   //start bit
   @(vif.cb_driver);
   vif.cb_driver.rx <= 0;
   //data
    for(int i = 0; i < 8; i++) begin
     @(vif.cb_driver);
      vif.cb_driver.rx <= m_item.in[i];
    end

    //stop bit
    @(vif.cb_driver);
    vif.cb_driver.rx <= 1;

    repeat (m_item.idle_cycles) begin
      @(vif.cb_driver);
      vif.cb_driver.rx <= 1;
    end
   `uvm_info("DRV", $sformatf("Contents: %s", m_item.sprint()), UVM_LOW)
  endtask
endclass