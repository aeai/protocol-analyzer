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
  byte unsigned b;
  forever begin
    // wait start bit on baud domain
    do @(vif.mon_cb); while (vif.mon_cb.rx !== 1'b0);

    b = 0;
    for (int i=0; i<8; i++) begin
      @(vif.mon_cb);
      b[i] = vif.mon_cb.rx;
    end
  exp_q.push_back(b);
    @(vif.mon_cb); // stop bit
  if (stop !== 1'b1)
    `uvm_warning("MON", $sformatf("Bad stop bit: %b (byte was 0x%02h)", stop, b))
  end
endtask

// Thread 2: sample DUT outputs on clk domain
task automatic capture_dut_outputs();
  uart_monitor_data item;
  byte unsigned b;

  forever begin
    @(posedge vif.clk);
    if (!vif.rst_n) begin
      exp_q.delete();
      continue;
    end

    if (vif.valid) begin
      `uvm_info("MON", $sformatf("VALID qsize=%0d out=0x%0h @%0t", exp_q.size(), vif.out, $time), UVM_LOW)
      if (exp_q.size() == 0) begin
        `uvm_error("MON", "valid asserted but no expected byte in queue")
      end else begin
        b = exp_q.pop_front();

        item = uart_monitor_data::type_id::create("monitor_item", this);
        item.in    = b;
        item.out   = vif.out;     // sample on clk: safe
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
    // int counter = 0;
    // uart_monitor_data item;
    // data = '0;
    // super.run_phase(phase);
    // // This task monitors the interface for a complete
    // forever begin
    //     // wait until not in reset (rst_n active low assumed)
    //   do @(vif.mon_cb); while (!vif.rst_n);

    //   // 1) wait for start bit
    //   do @(vif.mon_cb); while (vif.mon_cb.rx !== 1'b0);

    //   // 2) sample 8 data bits (LSB first)
      
    //   for (int i = 0; i < 8; i++) begin
    //     @(vif.mon_cb);
    //     byte_val[i] = vif.mon_cb.rx;
    //   end

    //   // 3) sample stop bit
    //   @(vif.mon_cb);
    //   stop = vif.mon_cb.rx;

    //   if (stop !== 1'b1) begin
    //     `uvm_warning("MON", $sformatf("Bad stop bit: %b", stop))
    //   end

    //   // 4) create and send transaction
    //   item = uart_monitor_data::type_id::create("monitor_item");
    //   item.in    = byte_val;

    //   // If you want valid/out sampled cleanly too, put them in a *monitor* CB as inputs
    //   // and read via that CB. For now you're reading via cb (which is fine if you trigger on it).
    //   item.valid = vif.cb.valid;
    //   item.out   = vif.cb.out;

    //   mon_analysis_port.write(item);

    //   `uvm_info("MON", $sformatf("Captured RX byte: 0x%02h (%08b) Valid: %b", byte_val, byte_val, item.valid), UVM_LOW)

    // end
  endtask
endclass