`default_nettype none
package control_pkg;
 localparam int unsigned ADDR_WIDTH = 16;
 localparam int unsigned SELECTOR_WIDTH = 8;
  localparam int unsigned LOCAL_ADDR_WIDTH = ADDR_WIDTH-SELECTOR_WIDTH;
 localparam int unsigned CMD_WIDTH = 8;
 localparam int unsigned DATA_WIDTH = 32;

typedef logic[ADDR_WIDTH-1:0] ctrl_addr_t;
typedef logic[CMD_WIDTH-1:0] ctrl_cmd_t;
typedef logic[DATA_WIDTH-1:0] ctrl_data_t;

//MSB in CMD mark it as something which needs data
typedef enum logic [CMD_WIDTH-1:0] {
    NONE = 8'b0000_0000,
    READ = 8'b0100_0001,
    WRITE =8'b1000_0010
} ctrl_cmd_enum;


typedef struct packed{
    ctrl_cmd_enum cmd;
    ctrl_addr_t addr;
    ctrl_data_t data;
 } ctrl_action_t;

 localparam int unsigned ACTION_SIZE = $bits(ctrl_action_t);


function automatic logic needs_data(input ctrl_cmd_enum cmd);
    return cmd[7];
endfunction
function automatic logic needs_response(input ctrl_cmd_enum cmd);
    return cmd[6];
endfunction
endpackage
`default_nettype wire