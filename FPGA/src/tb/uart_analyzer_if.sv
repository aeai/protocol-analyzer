interface uart_analyzer_if( input logic clk, input event baud_tick);
     logic rst_n;
     logic rx;
     logic valid;
     logic[7:0] out;
     logic sample_enable;
     logic [1:0] stateOut;
     logic [2:0] data_counter_out;

      clocking cb @(baud_tick);
          default input #1step output #0;
 		input out;
          output rx;
          input valid;     
      endclocking

     clocking mon_cb @(baud_tick);
          default input #1step;
          input rx;
     endclocking
 endinterface