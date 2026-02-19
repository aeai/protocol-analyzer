package uart_analyzer_test_pkg;
  import uvm_pkg::*;
  `include "uvm_macros.svh"

   typedef class uart_data;
   typedef class uart_sequence;
  `include "uart_sequence.svh"
  `include "uart_driver.svh"
  `include "uart_monitor.svh"
  `include "uart_scoreboard.svh"
  `include "uart_agent.svh"
  `include "uart_analyzer_env.svh"
  `include "uart_analyzer_test1.svh"
endpackage