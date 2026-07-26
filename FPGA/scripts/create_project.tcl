# create_project.tcl
set script_dir [file dirname [file normalize [info script]]]
cd $script_dir/..
set proj_name "protocol_analyzer"
set proj_dir "./build"
create_project $proj_name $proj_dir -part xc7a100tcsg324-1 -force

# Add sources

proc rglob {dir pattern} {
    set result [glob -nocomplain -directory $dir $pattern]

    foreach subdir [glob -nocomplain -directory $dir -type d *] {
        set result [concat $result [rglob $subdir $pattern]]
    }

    return $result
}

add_files -fileset sources_1 [rglob  ./src/rtl/ *.sv]
add_files -fileset sim_1 [rglob  ./src/tb/ *.sv]
add_files -fileset constrs_1 [glob -nocomplain ./constr/*.xdc]

####################################################IP
set_property -name {xsim.compile.xvlog.more_options} -value {-L uvm} -objects [get_filesets sim_1]
set_property -name {xsim.elaborate.xelab.more_options} -value {-L uvm} -objects [get_filesets sim_1]
set_property top tb_uart_analyzer [get_filesets sim_1]
###################ILA
create_ip -name ila -vendor xilinx.com -library ip -module_name ila_0

set_property -dict [list \
  CONFIG.C_NUM_OF_PROBES {6} \
  CONFIG.C_PROBE0_WIDTH {1} \
  CONFIG.C_PROBE1_WIDTH {1} \
  CONFIG.C_PROBE2_WIDTH {1} \
  CONFIG.C_PROBE3_WIDTH {8} \
  CONFIG.C_PROBE4_WIDTH {8} \
  CONFIG.C_PROBE5_WIDTH {32} \
  CONFIG.C_DATA_DEPTH {8192} \
  CONFIG.C_EN_STRG_QUAL {1} \
] [get_ips ila_0]
# Generate IP outputs so the wrapper module exists
generate_target all [get_ips ila_0]
export_ip_user_files -of_objects [get_ips ila_0] -no_script -sync -force

###################DVP Clock
create_ip -name clk_wiz -vendor xilinx.com -library ip -version 6.0 -module_name dvp_clock_gen
# set_property -dict [list \
#   CONFIG.CLKOUT1_JITTER {193.154} \
#   CONFIG.CLKOUT1_PHASE_ERROR {109.126} \
#   CONFIG.CLKOUT1_REQUESTED_OUT_FREQ {20.000} \
#   CONFIG.MMCM_CLKFBOUT_MULT_F {8.500} \
#   CONFIG.MMCM_CLKOUT0_DIVIDE_F {42.500} \
#   CONFIG.RESET_PORT {resetn} \
#   CONFIG.RESET_TYPE {ACTIVE_LOW} \
#   CONFIG.PRIM_SOURCE {No_buffer} \
# ] [get_ips dvp_clock_gen]

# set_property -dict [list \
#   CONFIG.CLKOUT1_JITTER {290.478} \
#   CONFIG.CLKOUT1_PHASE_ERROR {133.882} \
#   CONFIG.CLKOUT1_REQUESTED_OUT_FREQ {10.000} \
#   CONFIG.MMCM_CLKFBOUT_MULT_F {15.625} \
#   CONFIG.MMCM_CLKOUT0_DIVIDE_F {78.125} \
#   CONFIG.MMCM_DIVCLK_DIVIDE {2} \
#   CONFIG.RESET_PORT {resetn} \
#   CONFIG.RESET_TYPE {ACTIVE_LOW} \
#   CONFIG.PRIM_SOURCE {No_buffer} \
# ] [get_ips dvp_clock_gen]

set_property -dict [list \
  CONFIG.CLKOUT1_JITTER {631.442} \
  CONFIG.CLKOUT1_PHASE_ERROR {346.848} \
  CONFIG.CLKOUT1_REQUESTED_OUT_FREQ {5} \
  CONFIG.MMCM_CLKFBOUT_MULT_F {32.000} \
  CONFIG.MMCM_CLKOUT0_DIVIDE_F {128.000} \
  CONFIG.MMCM_DIVCLK_DIVIDE {5} \
  CONFIG.RESET_PORT {resetn} \
  CONFIG.RESET_TYPE {ACTIVE_LOW} \
  CONFIG.PRIM_SOURCE {No_buffer} \
] [get_ips dvp_clock_gen]

# Generate IP outputs so the wrapper module exists
generate_target all [get_ips dvp_clock_gen]
export_ip_user_files -of_objects [get_ips dvp_clock_gen] -no_script -sync -force

##################################i2c sampler clock
create_ip -name clk_wiz -vendor xilinx.com -library ip -version 6.0 -module_name clk_system_gen
set_property -dict [list \
  CONFIG.CLKOUT1_JITTER {130.958} \
  CONFIG.CLKOUT1_REQUESTED_OUT_FREQ {100.000} \
  CONFIG.CLKOUT2_JITTER {114.829} \
  CONFIG.CLKOUT2_PHASE_ERROR {98.575} \
  CONFIG.CLKOUT2_REQUESTED_OUT_FREQ {200.000} \
  CONFIG.CLKOUT2_USED {true} \
  CONFIG.CLK_OUT1_PORT {clk_out_100Mhz} \
  CONFIG.CLK_OUT2_PORT {clk_out_200Mhz} \
  CONFIG.MMCM_CLKOUT0_DIVIDE_F {10.000} \
  CONFIG.MMCM_CLKOUT1_DIVIDE {5} \
  CONFIG.NUM_OUT_CLKS {2} \
  CONFIG.RESET_PORT {resetn} \
  CONFIG.RESET_TYPE {ACTIVE_LOW} \
  CONFIG.USE_LOCKED {true} \
] [get_ips clk_system_gen]

generate_target all [get_ips clk_system_gen]
export_ip_user_files -of_objects [get_ips clk_system_gen] -no_script -sync -force
####################################################IP END

# Set top module
set_property top protocol_analyzer [get_filesets sources_1]

# Run synthesis and implementation (can also call external scripts)
#source ./scripts/synth.tcl
#source ./scripts/impl.tcl