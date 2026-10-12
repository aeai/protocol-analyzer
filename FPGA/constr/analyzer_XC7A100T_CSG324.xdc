## XC7A100T-1CSG324C master pin template
## Generated from AMD package pin file xc7a100tcsg324pkg.csv

## FPGA Configuration I/O Options
set_property CONFIG_VOLTAGE 3.3 [current_design]
set_property CFGBVS VCCO [current_design]

## Clock signal
set_property -dict { PACKAGE_PIN E3    IOSTANDARD LVCMOS33 } [get_ports { CLK100MHZ }]; #IO_L12P_T1_MRCC_35 Sch=gclk[100]
create_clock -add -name sys_clk_pin -period 10.00 -waveform {0 5} [get_ports { CLK100MHZ }];
create_generated_clock -name PCLK_OUT -divide_by 1 -source [get_pins oddr_pclk/C] [get_ports {CLKDVP}];
set_clock_groups -asynchronous -group [get_clocks sys_clk_pin] -group [get_clocks PCLK_OUT];
set_property IOB TRUE [get_ports {dvp_out[0] dvp_out[1] dvp_out[2] dvp_out[3] dvp_out[4] dvp_out[5] dvp_out[6] dvp_out[7] hSync vSync}]


########### LEDs 
set_property -dict { PACKAGE_PIN H5    IOSTANDARD LVCMOS33 } [get_ports { led[0] }]; #IO_L24N_T3_35 Sch=led[4]
set_property -dict { PACKAGE_PIN J5    IOSTANDARD LVCMOS33 } [get_ports { led[1] }]; #IO_25_35 Sch=led[5]
set_property -dict { PACKAGE_PIN T9    IOSTANDARD LVCMOS33 } [get_ports { led[2] }]; #IO_L24P_T3_A01_D17_14 Sch=led[6]
set_property -dict { PACKAGE_PIN T10   IOSTANDARD LVCMOS33 } [get_ports { led[3] }]; #IO_L24N_T3_A00_D16_14 Sch=led[7]

set_property -dict { PACKAGE_PIN T8   IOSTANDARD LVCMOS33 } [get_ports { led[0] }]; #IO_L24N_T3_34 Bank=34
set_property -dict { PACKAGE_PIN T9   IOSTANDARD LVCMOS33 } [get_ports { led[1] }]; #IO_L24P_T3_A01_D17_14 Bank=14
set_property -dict { PACKAGE_PIN T10  IOSTANDARD LVCMOS33 } [get_ports { led[2] }]; #IO_L24N_T3_A00_D16_14 Bank=14
set_property -dict { PACKAGE_PIN T11  IOSTANDARD LVCMOS33 } [get_ports { led[3] }]; #IO_L19P_T3_A10_D26_14 Bank=14
########### DVP
set_property -dict { PACKAGE_PIN A8   IOSTANDARD LVCMOS33 } [get_ports { dvp_out[0] }]; #IO_L12N_T1_MRCC_16 Bank=16
set_property -dict { PACKAGE_PIN A9   IOSTANDARD LVCMOS33 } [get_ports { dvp_out[1] }]; #IO_L14N_T2_SRCC_16 Bank=16
set_property -dict { PACKAGE_PIN A10  IOSTANDARD LVCMOS33 } [get_ports { dvp_out[2] }]; #IO_L14P_T2_SRCC_16 Bank=16
set_property -dict { PACKAGE_PIN A11  IOSTANDARD LVCMOS33 } [get_ports { dvp_out[3] }]; #IO_L4N_T0_15 Bank=15
set_property -dict { PACKAGE_PIN B11  IOSTANDARD LVCMOS33 } [get_ports { dvp_out[4] }]; #IO_L4P_T0_15 Bank=15
set_property -dict { PACKAGE_PIN B9   IOSTANDARD LVCMOS33 } [get_ports { dvp_out[5] }]; #IO_L11N_T1_SRCC_16 Bank=16
set_property -dict { PACKAGE_PIN B8   IOSTANDARD LVCMOS33 } [get_ports { dvp_out[6] }]; #IO_L12P_T1_MRCC_16 Bank=16
set_property -dict { PACKAGE_PIN B12  IOSTANDARD LVCMOS33 } [get_ports { dvp_out[7] }]; #IO_L3N_T0_DQS_AD1N_15 Bank=15

set_property -dict { PACKAGE_PIN A18  IOSTANDARD LVCMOS33 DRIVE 8 SLEW FAST } [get_ports { CLKDVP }]; #IO_L10N_T1_AD11N_15 Bank=15
set_property -dict { PACKAGE_PIN D13  IOSTANDARD LVCMOS33 } [get_ports { hSync }]; #IO_L6N_T0_VREF_15 Bank=15
set_property -dict { PACKAGE_PIN B18  IOSTANDARD LVCMOS33 } [get_ports { vSync }]; #IO_L10P_T1_AD11P_15 Bank=15


########### Control SPI
set_property -dict { PACKAGE_PIN V17   IOSTANDARD LVCMOS33 } [get_ports { ctrl_cs }]; #IO_L18N_T2_A11_D27_14 Sch=ck_io[10]
set_property -dict { PACKAGE_PIN U18   IOSTANDARD LVCMOS33 } [get_ports { ctrl_mosi }]; #IO_L17N_T2_A13_D29_14 Sch=ck_io[11]
set_property -dict { PACKAGE_PIN R17   IOSTANDARD LVCMOS33 } [get_ports { ctrl_miso }]; #IO_L12N_T1_MRCC_14 Sch=ck_io[12]
set_property -dict { PACKAGE_PIN P17   IOSTANDARD LVCMOS33 } [get_ports { ctrl_sclk }]; #IO_L12P_T1_MRCC_14 Sch=ck_io[13]

## Unsorted
set_property -dict { PACKAGE_PIN N15   IOSTANDARD LVCMOS33 } [get_ports { sda  }]; #IO_L11P_T1_SRCC_14 Sch=ck_io[8]
set_property -dict { PACKAGE_PIN M16   IOSTANDARD LVCMOS33 } [get_ports { scl  }]; #IO_L10P_T1_D14_14 Sch=ck_io[9]

set_property -dict { PACKAGE_PIN C2    IOSTANDARD LVCMOS33 } [get_ports { rst_n }]; #IO_L16P_T2_35 Sch=ck_rst

set_property -dict { PACKAGE_PIN D12   IOSTANDARD LVCMOS33 } [get_ports { rx }]; #IO_L6P_T0_15 Sch=ja[4]

## -----------------------------------------------------------------------------
## BANK 14
## -----------------------------------------------------------------------------
#set_property -dict { PACKAGE_PIN R11  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_0_14 Bank=14
#set_property -dict { PACKAGE_PIN K17  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L1P_T0_D00_MOSI_14 Bank=14
#set_property -dict { PACKAGE_PIN K18  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L1N_T0_D01_DIN_14 Bank=14
#set_property -dict { PACKAGE_PIN L14  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L2P_T0_D02_14 Bank=14
#set_property -dict { PACKAGE_PIN M14  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L2N_T0_D03_14 Bank=14
#set_property -dict { PACKAGE_PIN L15  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L3P_T0_DQS_PUDC_B_14 Bank=14
#set_property -dict { PACKAGE_PIN L16  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L3N_T0_DQS_EMCCLK_14 Bank=14
#set_property -dict { PACKAGE_PIN L18  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L4P_T0_D04_14 Bank=14
#set_property -dict { PACKAGE_PIN M18  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L4N_T0_D05_14 Bank=14
#set_property -dict { PACKAGE_PIN R12  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L5P_T0_D06_14 Bank=14
#set_property -dict { PACKAGE_PIN R13  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L5N_T0_D07_14 Bank=14
#set_property -dict { PACKAGE_PIN L13  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L6P_T0_FCS_B_14 Bank=14
#set_property -dict { PACKAGE_PIN M13  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L6N_T0_D08_VREF_14 Bank=14
#set_property -dict { PACKAGE_PIN R18  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L7P_T1_D09_14 Bank=14
#set_property -dict { PACKAGE_PIN T18  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L7N_T1_D10_14 Bank=14
#set_property -dict { PACKAGE_PIN N14  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L8P_T1_D11_14 Bank=14
#set_property -dict { PACKAGE_PIN P14  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L8N_T1_D12_14 Bank=14
#set_property -dict { PACKAGE_PIN N17  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L9P_T1_DQS_14 Bank=14
#set_property -dict { PACKAGE_PIN P18  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L9N_T1_DQS_D13_14 Bank=14
#set_property -dict { PACKAGE_PIN M16  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L10P_T1_D14_14 Bank=14
#set_property -dict { PACKAGE_PIN M17  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L10N_T1_D15_14 Bank=14
#set_property -dict { PACKAGE_PIN N15  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L11P_T1_SRCC_14 Bank=14
#set_property -dict { PACKAGE_PIN N16  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L11N_T1_SRCC_14 Bank=14
#set_property -dict { PACKAGE_PIN P17  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L12P_T1_MRCC_14 Bank=14
#set_property -dict { PACKAGE_PIN R17  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L12N_T1_MRCC_14 Bank=14
#set_property -dict { PACKAGE_PIN P15  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L13P_T2_MRCC_14 Bank=14
#set_property -dict { PACKAGE_PIN R15  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L13N_T2_MRCC_14 Bank=14
#set_property -dict { PACKAGE_PIN T14  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L14P_T2_SRCC_14 Bank=14
#set_property -dict { PACKAGE_PIN T15  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L14N_T2_SRCC_14 Bank=14
#set_property -dict { PACKAGE_PIN R16  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L15P_T2_DQS_RDWR_B_14 Bank=14
#set_property -dict { PACKAGE_PIN T16  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L15N_T2_DQS_DOUT_CSO_B_14 Bank=14
#set_property -dict { PACKAGE_PIN V15  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L16P_T2_CSI_B_14 Bank=14
#set_property -dict { PACKAGE_PIN V16  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L16N_T2_A15_D31_14 Bank=14
#set_property -dict { PACKAGE_PIN U17  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L17P_T2_A14_D30_14 Bank=14
#set_property -dict { PACKAGE_PIN U18  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L17N_T2_A13_D29_14 Bank=14
#set_property -dict { PACKAGE_PIN U16  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L18P_T2_A12_D28_14 Bank=14
#set_property -dict { PACKAGE_PIN V17  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L18N_T2_A11_D27_14 Bank=14
#set_property -dict { PACKAGE_PIN T11  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L19P_T3_A10_D26_14 Bank=14
#set_property -dict { PACKAGE_PIN U11  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L19N_T3_A09_D25_VREF_14 Bank=14
#set_property -dict { PACKAGE_PIN U12  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L20P_T3_A08_D24_14 Bank=14
#set_property -dict { PACKAGE_PIN V12  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L20N_T3_A07_D23_14 Bank=14
#set_property -dict { PACKAGE_PIN V10  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L21P_T3_DQS_14 Bank=14
#set_property -dict { PACKAGE_PIN V11  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L21N_T3_DQS_A06_D22_14 Bank=14
#set_property -dict { PACKAGE_PIN U14  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L22P_T3_A05_D21_14 Bank=14
#set_property -dict { PACKAGE_PIN V14  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L22N_T3_A04_D20_14 Bank=14
#set_property -dict { PACKAGE_PIN T13  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L23P_T3_A03_D19_14 Bank=14
#set_property -dict { PACKAGE_PIN U13  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L23N_T3_A02_D18_14 Bank=14
#set_property -dict { PACKAGE_PIN T9   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L24P_T3_A01_D17_14 Bank=14
#set_property -dict { PACKAGE_PIN T10  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L24N_T3_A00_D16_14 Bank=14
#set_property -dict { PACKAGE_PIN R10  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_25_14 Bank=14

## -----------------------------------------------------------------------------
## BANK 15
## -----------------------------------------------------------------------------
#set_property -dict { PACKAGE_PIN G13  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_0_15 Bank=15
#set_property -dict { PACKAGE_PIN D14  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L1P_T0_AD0P_15 Bank=15
#set_property -dict { PACKAGE_PIN C14  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L1N_T0_AD0N_15 Bank=15
#set_property -dict { PACKAGE_PIN B13  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L2P_T0_AD8P_15 Bank=15
#set_property -dict { PACKAGE_PIN B14  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L2N_T0_AD8N_15 Bank=15
#set_property -dict { PACKAGE_PIN C12  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L3P_T0_DQS_AD1P_15 Bank=15
#set_property -dict { PACKAGE_PIN B12  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L3N_T0_DQS_AD1N_15 Bank=15
#set_property -dict { PACKAGE_PIN B11  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L4P_T0_15 Bank=15
#set_property -dict { PACKAGE_PIN A11  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L4N_T0_15 Bank=15
#set_property -dict { PACKAGE_PIN F13  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L5P_T0_AD9P_15 Bank=15
#set_property -dict { PACKAGE_PIN F14  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L5N_T0_AD9N_15 Bank=15
#set_property -dict { PACKAGE_PIN D12  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L6P_T0_15 Bank=15
#set_property -dict { PACKAGE_PIN D13  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L6N_T0_VREF_15 Bank=15
#set_property -dict { PACKAGE_PIN B16  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L7P_T1_AD2P_15 Bank=15
#set_property -dict { PACKAGE_PIN B17  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L7N_T1_AD2N_15 Bank=15
#set_property -dict { PACKAGE_PIN A15  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L8P_T1_AD10P_15 Bank=15
#set_property -dict { PACKAGE_PIN A16  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L8N_T1_AD10N_15 Bank=15
#set_property -dict { PACKAGE_PIN A13  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L9P_T1_DQS_AD3P_15 Bank=15
#set_property -dict { PACKAGE_PIN A14  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L9N_T1_DQS_AD3N_15 Bank=15
#set_property -dict { PACKAGE_PIN B18  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L10P_T1_AD11P_15 Bank=15
#set_property -dict { PACKAGE_PIN A18  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L10N_T1_AD11N_15 Bank=15
#set_property -dict { PACKAGE_PIN E15  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L11P_T1_SRCC_15 Bank=15
#set_property -dict { PACKAGE_PIN E16  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L11N_T1_SRCC_15 Bank=15
#set_property -dict { PACKAGE_PIN D15  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L12P_T1_MRCC_15 Bank=15
#set_property -dict { PACKAGE_PIN C15  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L12N_T1_MRCC_15 Bank=15
#set_property -dict { PACKAGE_PIN H16  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L13P_T2_MRCC_15 Bank=15
#set_property -dict { PACKAGE_PIN G16  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L13N_T2_MRCC_15 Bank=15
#set_property -dict { PACKAGE_PIN F15  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L14P_T2_SRCC_15 Bank=15
#set_property -dict { PACKAGE_PIN F16  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L14N_T2_SRCC_15 Bank=15
#set_property -dict { PACKAGE_PIN H14  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L15P_T2_DQS_15 Bank=15
#set_property -dict { PACKAGE_PIN G14  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L15N_T2_DQS_ADV_B_15 Bank=15
#set_property -dict { PACKAGE_PIN E17  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L16P_T2_A28_15 Bank=15
#set_property -dict { PACKAGE_PIN D17  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L16N_T2_A27_15 Bank=15
#set_property -dict { PACKAGE_PIN K13  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L17P_T2_A26_15 Bank=15
#set_property -dict { PACKAGE_PIN J13  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L17N_T2_A25_15 Bank=15
#set_property -dict { PACKAGE_PIN H17  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L18P_T2_A24_15 Bank=15
#set_property -dict { PACKAGE_PIN G17  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L18N_T2_A23_15 Bank=15
#set_property -dict { PACKAGE_PIN J14  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L19P_T3_A22_15 Bank=15
#set_property -dict { PACKAGE_PIN H15  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L19N_T3_A21_VREF_15 Bank=15
#set_property -dict { PACKAGE_PIN C16  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L20P_T3_A20_15 Bank=15
#set_property -dict { PACKAGE_PIN C17  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L20N_T3_A19_15 Bank=15
#set_property -dict { PACKAGE_PIN E18  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L21P_T3_DQS_15 Bank=15
#set_property -dict { PACKAGE_PIN D18  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L21N_T3_DQS_A18_15 Bank=15
#set_property -dict { PACKAGE_PIN G18  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L22P_T3_A17_15 Bank=15
#set_property -dict { PACKAGE_PIN F18  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L22N_T3_A16_15 Bank=15
#set_property -dict { PACKAGE_PIN J17  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L23P_T3_FOE_B_15 Bank=15
#set_property -dict { PACKAGE_PIN J18  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L23N_T3_FWE_B_15 Bank=15
#set_property -dict { PACKAGE_PIN K15  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L24P_T3_RS1_15 Bank=15
#set_property -dict { PACKAGE_PIN J15  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L24N_T3_RS0_15 Bank=15
#set_property -dict { PACKAGE_PIN K16  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_25_15 Bank=15

## -----------------------------------------------------------------------------
## BANK 16
## -----------------------------------------------------------------------------
#set_property -dict { PACKAGE_PIN D9   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L6N_T0_VREF_16 Bank=16
#set_property -dict { PACKAGE_PIN C9   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L11P_T1_SRCC_16 Bank=16
#set_property -dict { PACKAGE_PIN B9   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L11N_T1_SRCC_16 Bank=16
#set_property -dict { PACKAGE_PIN B8   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L12P_T1_MRCC_16 Bank=16
#set_property -dict { PACKAGE_PIN A8   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L12N_T1_MRCC_16 Bank=16
#set_property -dict { PACKAGE_PIN C11  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L13P_T2_MRCC_16 Bank=16
#set_property -dict { PACKAGE_PIN C10  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L13N_T2_MRCC_16 Bank=16
#set_property -dict { PACKAGE_PIN A10  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L14P_T2_SRCC_16 Bank=16
#set_property -dict { PACKAGE_PIN A9   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L14N_T2_SRCC_16 Bank=16
#set_property -dict { PACKAGE_PIN D10  IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L19N_T3_VREF_16 Bank=16

## -----------------------------------------------------------------------------
## BANK 34
## -----------------------------------------------------------------------------
#set_property -dict { PACKAGE_PIN K6   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_0_34 Bank=34
#set_property -dict { PACKAGE_PIN L1   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L1P_T0_34 Bank=34
#set_property -dict { PACKAGE_PIN M1   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L1N_T0_34 Bank=34
#set_property -dict { PACKAGE_PIN K3   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L2P_T0_34 Bank=34
#set_property -dict { PACKAGE_PIN L3   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L2N_T0_34 Bank=34
#set_property -dict { PACKAGE_PIN N2   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L3P_T0_DQS_34 Bank=34
#set_property -dict { PACKAGE_PIN N1   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L3N_T0_DQS_34 Bank=34
#set_property -dict { PACKAGE_PIN M3   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L4P_T0_34 Bank=34
#set_property -dict { PACKAGE_PIN M2   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L4N_T0_34 Bank=34
#set_property -dict { PACKAGE_PIN K5   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L5P_T0_34 Bank=34
#set_property -dict { PACKAGE_PIN L4   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L5N_T0_34 Bank=34
#set_property -dict { PACKAGE_PIN L6   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L6P_T0_34 Bank=34
#set_property -dict { PACKAGE_PIN L5   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L6N_T0_VREF_34 Bank=34
#set_property -dict { PACKAGE_PIN U1   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L7P_T1_34 Bank=34
#set_property -dict { PACKAGE_PIN V1   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L7N_T1_34 Bank=34
#set_property -dict { PACKAGE_PIN U4   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L8P_T1_34 Bank=34
#set_property -dict { PACKAGE_PIN U3   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L8N_T1_34 Bank=34
#set_property -dict { PACKAGE_PIN U2   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L9P_T1_DQS_34 Bank=34
#set_property -dict { PACKAGE_PIN V2   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L9N_T1_DQS_34 Bank=34
#set_property -dict { PACKAGE_PIN V5   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L10P_T1_34 Bank=34
#set_property -dict { PACKAGE_PIN V4   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L10N_T1_34 Bank=34
#set_property -dict { PACKAGE_PIN R3   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L11P_T1_SRCC_34 Bank=34
#set_property -dict { PACKAGE_PIN T3   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L11N_T1_SRCC_34 Bank=34
#set_property -dict { PACKAGE_PIN T5   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L12P_T1_MRCC_34 Bank=34
#set_property -dict { PACKAGE_PIN T4   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L12N_T1_MRCC_34 Bank=34
#set_property -dict { PACKAGE_PIN N5   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L13P_T2_MRCC_34 Bank=34
#set_property -dict { PACKAGE_PIN P5   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L13N_T2_MRCC_34 Bank=34
#set_property -dict { PACKAGE_PIN P4   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L14P_T2_SRCC_34 Bank=34
#set_property -dict { PACKAGE_PIN P3   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L14N_T2_SRCC_34 Bank=34
#set_property -dict { PACKAGE_PIN P2   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L15P_T2_DQS_34 Bank=34
#set_property -dict { PACKAGE_PIN R2   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L15N_T2_DQS_34 Bank=34
#set_property -dict { PACKAGE_PIN M4   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L16P_T2_34 Bank=34
#set_property -dict { PACKAGE_PIN N4   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L16N_T2_34 Bank=34
#set_property -dict { PACKAGE_PIN R1   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L17P_T2_34 Bank=34
#set_property -dict { PACKAGE_PIN T1   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L17N_T2_34 Bank=34
#set_property -dict { PACKAGE_PIN M6   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L18P_T2_34 Bank=34
#set_property -dict { PACKAGE_PIN N6   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L18N_T2_34 Bank=34
#set_property -dict { PACKAGE_PIN R6   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L19P_T3_34 Bank=34
#set_property -dict { PACKAGE_PIN R5   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L19N_T3_VREF_34 Bank=34
#set_property -dict { PACKAGE_PIN V7   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L20P_T3_34 Bank=34
#set_property -dict { PACKAGE_PIN V6   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L20N_T3_34 Bank=34
#set_property -dict { PACKAGE_PIN U9   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L21P_T3_DQS_34 Bank=34
#set_property -dict { PACKAGE_PIN V9   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L21N_T3_DQS_34 Bank=34
#set_property -dict { PACKAGE_PIN U7   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L22P_T3_34 Bank=34
#set_property -dict { PACKAGE_PIN U6   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L22N_T3_34 Bank=34
#set_property -dict { PACKAGE_PIN R7   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L23P_T3_34 Bank=34
#set_property -dict { PACKAGE_PIN T6   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L23N_T3_34 Bank=34
#set_property -dict { PACKAGE_PIN R8   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L24P_T3_34 Bank=34
#set_property -dict { PACKAGE_PIN T8   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L24N_T3_34 Bank=34
#set_property -dict { PACKAGE_PIN U8   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_25_34 Bank=34

## -----------------------------------------------------------------------------
## BANK 35
## -----------------------------------------------------------------------------
#set_property -dict { PACKAGE_PIN F5   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_0_35 Bank=35
#set_property -dict { PACKAGE_PIN C6   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L1P_T0_AD4P_35 Bank=35
#set_property -dict { PACKAGE_PIN C5   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L1N_T0_AD4N_35 Bank=35
#set_property -dict { PACKAGE_PIN B7   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L2P_T0_AD12P_35 Bank=35
#set_property -dict { PACKAGE_PIN B6   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L2N_T0_AD12N_35 Bank=35
#set_property -dict { PACKAGE_PIN A6   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L3P_T0_DQS_AD5P_35 Bank=35
#set_property -dict { PACKAGE_PIN A5   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L3N_T0_DQS_AD5N_35 Bank=35
#set_property -dict { PACKAGE_PIN D8   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L4P_T0_35 Bank=35
#set_property -dict { PACKAGE_PIN C7   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L4N_T0_35 Bank=35
#set_property -dict { PACKAGE_PIN E6   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L5P_T0_AD13P_35 Bank=35
#set_property -dict { PACKAGE_PIN E5   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L5N_T0_AD13N_35 Bank=35
#set_property -dict { PACKAGE_PIN E7   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L6P_T0_35 Bank=35
#set_property -dict { PACKAGE_PIN D7   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L6N_T0_VREF_35 Bank=35
#set_property -dict { PACKAGE_PIN C4   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L7P_T1_AD6P_35 Bank=35
#set_property -dict { PACKAGE_PIN B4   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L7N_T1_AD6N_35 Bank=35
#set_property -dict { PACKAGE_PIN A4   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L8P_T1_AD14P_35 Bank=35
#set_property -dict { PACKAGE_PIN A3   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L8N_T1_AD14N_35 Bank=35
#set_property -dict { PACKAGE_PIN B1   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L9P_T1_DQS_AD7P_35 Bank=35
#set_property -dict { PACKAGE_PIN A1   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L9N_T1_DQS_AD7N_35 Bank=35
#set_property -dict { PACKAGE_PIN B3   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L10P_T1_AD15P_35 Bank=35
#set_property -dict { PACKAGE_PIN B2   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L10N_T1_AD15N_35 Bank=35
#set_property -dict { PACKAGE_PIN D5   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L11P_T1_SRCC_35 Bank=35
#set_property -dict { PACKAGE_PIN D4   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L11N_T1_SRCC_35 Bank=35
#set_property -dict { PACKAGE_PIN E3   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L12P_T1_MRCC_35 Bank=35
#set_property -dict { PACKAGE_PIN D3   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L12N_T1_MRCC_35 Bank=35
#set_property -dict { PACKAGE_PIN F4   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L13P_T2_MRCC_35 Bank=35
#set_property -dict { PACKAGE_PIN F3   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L13N_T2_MRCC_35 Bank=35
#set_property -dict { PACKAGE_PIN E2   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L14P_T2_SRCC_35 Bank=35
#set_property -dict { PACKAGE_PIN D2   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L14N_T2_SRCC_35 Bank=35
#set_property -dict { PACKAGE_PIN H2   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L15P_T2_DQS_35 Bank=35
#set_property -dict { PACKAGE_PIN G2   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L15N_T2_DQS_35 Bank=35
#set_property -dict { PACKAGE_PIN C2   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L16P_T2_35 Bank=35
#set_property -dict { PACKAGE_PIN C1   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L16N_T2_35 Bank=35
#set_property -dict { PACKAGE_PIN H1   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L17P_T2_35 Bank=35
#set_property -dict { PACKAGE_PIN G1   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L17N_T2_35 Bank=35
#set_property -dict { PACKAGE_PIN F1   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L18P_T2_35 Bank=35
#set_property -dict { PACKAGE_PIN E1   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L18N_T2_35 Bank=35
#set_property -dict { PACKAGE_PIN G6   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L19P_T3_35 Bank=35
#set_property -dict { PACKAGE_PIN F6   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L19N_T3_VREF_35 Bank=35
#set_property -dict { PACKAGE_PIN G4   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L20P_T3_35 Bank=35
#set_property -dict { PACKAGE_PIN G3   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L20N_T3_35 Bank=35
#set_property -dict { PACKAGE_PIN J4   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L21P_T3_DQS_35 Bank=35
#set_property -dict { PACKAGE_PIN H4   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L21N_T3_DQS_35 Bank=35
#set_property -dict { PACKAGE_PIN J3   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L22P_T3_35 Bank=35
#set_property -dict { PACKAGE_PIN J2   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L22N_T3_35 Bank=35
#set_property -dict { PACKAGE_PIN K2   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L23P_T3_35 Bank=35
#set_property -dict { PACKAGE_PIN K1   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L23N_T3_35 Bank=35
#set_property -dict { PACKAGE_PIN H6   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L24P_T3_35 Bank=35
#set_property -dict { PACKAGE_PIN H5   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_L24N_T3_35 Bank=35
#set_property -dict { PACKAGE_PIN J5   IOSTANDARD LVCMOS33 } [get_ports { <PORT_NAME> }]; #IO_25_35 Bank=35