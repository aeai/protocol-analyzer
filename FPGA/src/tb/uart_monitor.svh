class uart_monitor extends uvm_monitor;
  `uvm_component_utils(uart_monitor)
  function new(string name="uart_monitor", uvm_component parent=null);
    super.new(name, parent);
  endfunction

  uvm_analysis_port  #(uart_monitor_data) mon_analysis_port;
  virtual uart_analyzer_if vif;

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db#(virtual uart_analyzer_if)::get(this, "", "uart_analyzer_if", vif))
      `uvm_fatal("MON", "Could not get vif")
    mon_analysis_port = new ("mon_analysis_port", this);
  endfunction

  logic[9:0] data;
  logic [7:0] byte_val;
  bit stop;


  byte unsigned exp_q[$];   // queue of expected bytes from RX line

// Thread 1: reconstruct from rx using baud tick
task automatic capture_rx_frames();
  logic[7:0] b;
  forever begin
    // wait start bit on baud domain
    do @(vif.cb_monitor); while (vif.cb_monitor.rx !== 1'b0);

    b = 0;
    for (int i=0; i<8; i++) begin
      @(vif.cb_monitor);
      b[i] = vif.cb_monitor.rx;
    end
  exp_q.push_back(b);
    @(vif.cb_monitor); // stop bit
    stop = vif.cb_monitor.rx;
  if (stop !== 1'b1)
    `uvm_error("MON", $sformatf("Bad stop bit: %b (byte was 0x%02h)", stop, b))
  end
endtask

// Thread 2: sample DUT outputs on clk domain
task automatic capture_dut_outputs();
  uart_monitor_data item;
  logic[7:0] b;

  forever begin
    @(vif.cb_system);
    if (!vif.rst_n) begin
      exp_q.delete();
      continue;
    end

    if (vif.cb_system.valid) begin
      `uvm_info("MON", $sformatf("VALID qsize=%0d out=0x%0h @%0t", exp_q.size(), vif.cb_system.out, $time), UVM_LOW)
      if (exp_q.size() == 0) begin
        `uvm_error("MON", "valid asserted but no expected byte in queue")
      end else begin
        b = exp_q.pop_front();

        item = uart_monitor_data::type_id::create("monitor_item", this);
        item.in    = b;
        item.out   = vif.cb_system.out;     // sample on clk: safe
        item.valid = 1'b1;

        mon_analysis_port.write(item);
      end
    end
  end
endtask

  virtual task run_phase(uvm_phase phase);
    super.run_phase(phase);
  fork
    capture_rx_frames();
    capture_dut_outputs();
  join
  endtask
endclass