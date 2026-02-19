class uart_analyzer_test1 extends uvm_test;
    `uvm_component_utils (uart_analyzer_test1)

    uart_analyzer_env   m_env;
    virtual  uart_analyzer_if dut_vi;
    uart_sequence 		seq;
    function new (string name, uvm_component parent = null);
    super.new (name, parent);
    endfunction : new

    virtual function void build_phase (uvm_phase phase);
        super.build_phase (phase);

        m_env  = uart_analyzer_env::type_id::create ("m_top_env", this);

        if (! uvm_config_db #(virtual uart_analyzer_if) :: get (this, "", "uart_analyzer_if", dut_vi)) begin
        `uvm_error (get_type_name (), "DUT Interface not found !")
        end
     //   uvm_config_db#(virtual uart_analyzer_if)::set(this, "m_top_env.agent.*", "vif", vif);
        seq = uart_sequence::type_id::create("seq");
        seq.randomize();
    endfunction : build_phase

    virtual function void end_of_elaboration_phase (uvm_phase phase);
        uvm_top.print_topology ();
    endfunction

    virtual task run_phase (uvm_phase phase);
        phase.raise_objection(this);
        // Create and instantiate the sequence
       
        apply_reset();
        // Raise objection - else this test will not consume simulation time*

        // Start the sequence on a given sequencer
        seq.start(m_env.agent.sequencer);
        #200
        @dut_vi.baud_tick;
        // Drop objection - else this test will not finish
        phase.drop_objection (this);
    endtask
    virtual task apply_reset();
        dut_vi.rst_n <= 0;
        dut_vi.rx <= 1;
        repeat(5) @ (posedge dut_vi.clk);
        dut_vi.rst_n <= 1;
        repeat(10) @ (posedge dut_vi.clk);
    endtask
endclass