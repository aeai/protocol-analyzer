interface uart_analyzer_if( input logic clk, input event baud_tick);
     logic rst_n;
     logic rx;
     logic valid;
     logic[7:0] out;
     logic sample_enable;
     logic [1:0] stateOut;
     logic [2:0] data_counter_out;

      clocking cb_driver @(baud_tick);
        default output #0;
        output rx;
      endclocking

     clocking cb_monitor @(baud_tick);
        default input #1step;
        input rx;
        input valid;    
        input out;
     endclocking

     clocking cb_system @(posedge clk);
        default input #1step;
        input valid;    
        input out;
     endclocking
 endinterface