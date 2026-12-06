# Protocol Analyzer

A wireless multi-protocol serial bus analyzer. It captures UART and I²C traffic, decodes it
in hardware on an FPGA, timestamps every event, and streams the decoded events over Wi-Fi to
a browser UI.

Wireless links are too slow to carry raw samples, so all sampling and decoding happens on the
FPGA, and only compact 16-byte events leave the device.

```
 Bus signals ──▶ probes ──▶ FPGA decoders ──▶ orchestrator ──▶ event_streamer
                 (isolated)  (UART / I²C)     (round-robin)    (fake DVP "camera frames")
                                                                     │ 8-bit parallel + PCLK
                                                                     ▼
                                                  ESP32-S3 LCD_CAM (DMA) ──▶ packetizer
                                                                     │
                                                                     ▼
                                          HTTP server + WebSocket ──▶ browser UI (Preact)

 Browser ── WebSocket command ──▶ ESP32 ── SPI ──▶ FPGA control registers
```

The FPGA talks to the ESP32-S3 by acting as a camera: decoded events are packed into
32×32-byte "frames" and received by the ESP32's DVP camera interface over DMA. A separate SPI
link (ESP32 master, FPGA slave) configures the decoders.

## Features

- **UART decoding**: 8 decoders, each with an RX and a TX line. Data bits, parity and stop
  bits are set at runtime, with a manual baud rate or automatic baud detection.
- **I²C decoding**: 8 decoders running at 200 MHz. Each event carries the data byte plus
  flags for ACK, start, repeated start, stop and marginal timing.
- **Input crossbar**: any of the 40 probe pins can be routed to any decoder input at runtime.
- **Probe detection**: the ESP32 reads each probe's ID EEPROM (with a CRC check), powers the
  probe, and routes its pins to free decoders automatically. Up to 4 probes.
- **Timestamps and sequence numbers**: 48-bit timestamps (10 ns resolution) and a 32-bit
  event index, so the UI can detect and show dropped events.
- **Wi-Fi**: credentials are provisioned over BLE. Up to 4 browser clients at once.
- **Browser UI**: a raw hex view plus UART and I²C plugin tabs, a virtualized event list,
  filter expressions, a pre/post trigger, row selection shared across tabs, and export/import
  of a whole capture session as a zip.

## Repository layout

| Folder | Contents |
| --- | --- |
| `FPGA/` | SystemVerilog design for a Xilinx Artix-7 (`xc7a100tcsg324-1`), built with Vivado 2025.1 |
| `ESP32/` | ESP32-S3 firmware (ESP-IDF 6.1, C) |
| `WEB/protocol-analyzer-ui/` | Browser UI (Preact + Vite + TypeScript, tested with Vitest) |
| `HW/` | KiCad hardware: the analyzer board and a test probe |

### FPGA

- `src/rtl/protocol_analyzer.sv`: the top module. It contains the clocks, timestamp counters,
  the input crossbar, the decoders, the orchestrator, the event streamer and the control plane.
- `src/rtl/analyzers/`: the decoders (`uart/`, `i2c/`) and the shared `analyzer_if` interface
  they all drive. `analyzer_pkg.sv` defines the 16-byte event format, and
  `analyzer_orchestrator.sv` collects events from all decoders.
- `src/rtl/event_streamer.sv`: packs events into DVP frames.
- `src/rtl/control/`: the SPI slave and the register banks (global settings, crossbar
  routing, and one bank per UART decoder).
- `src/rtl/utils/`: counters, fractional clock dividers, the input crossbar and reset
  synchronizers.
- `src/tb/`: testbenches, including a UVM environment for the UART decoder.
- `constr/analyzer_XC7A100T_CSG324.xdc`: pin constraints for the analyzer board.
- `scripts/create_project.tcl`: regenerates the Vivado project and its IP.

### ESP32

All the code is in `main/`:

| File | Role |
| --- | --- |
| `main.c` | Startup sequence |
| `fpga_configurator.c` | Loads the FPGA bitstream from a flash partition (slave serial) |
| `dvp.c` | Receives the FPGA's frames through the camera driver |
| `packetizer.c` | Extracts events from frames and bundles them for the WebSocket |
| `server.c`, `keep_alive.c` | HTTP server for the UI (from SPIFFS), the `/ws` WebSocket and idle-client detection |
| `user_cmd_manager.c` | Executes commands from the browser (capture on/off, probe queries, probe setup) |
| `control.c` | SPI master for the FPGA's control registers |
| `probe_manager.c`, `i2c_controller.c` | Probe detection, plus the board's I²C devices (mux, IO expander, probe EEPROMs) |
| `wifi_manager.c`, `wifi_provisioner.c` | Wi-Fi station mode and BLE provisioning |

`patches/` holds an ESP-IDF patch that the firmware needs (see Building).

### WEB

- `src/sdk/`: the plugin SDK. It defines the packet types, the plugin interfaces, ring
  buffers, the filter engine and formatting helpers.
- `src/core/`: the app itself. It has the WebSocket connection and parser, the capture
  session, the trigger engine, the probe models, the Raw/UART/I²C plugins, the screens and
  the UI components.
- `tests/`: Vitest unit tests.

### HW

- `HW/Analyzer/`: the analyzer board. It combines the Artix-7 FPGA (configured by the ESP32,
  so it has no configuration flash), an ESP32-S3-WROOM-2 module, USB-C power with an eFuse and
  three buck regulators, a CP2102N USB-serial bridge, and 4 probe connectors. Each connector
  has its own isolated 5 V supply.
- `HW/TestProbe/`: a probe with ADuM120N digital isolators, a 24LC02B ID EEPROM and a PCA9536
  IO expander.

## Building

### Web UI

```sh
cd WEB/protocol-analyzer-ui
npm install
npm run build      # production build into dist/ (packed into the ESP32 SPIFFS image)
npm run dev        # dev server; it connects to a real analyzer over the network
npm run test:run   # unit tests
```

During development, the UI connects to the analyzer address hardcoded in
`src/core/hooks/webSocket.ts`. A production build connects to the host that served the page.

### FPGA

```sh
cd FPGA
vivado -mode batch -source scripts/create_project.tcl
```

This generates the project in `FPGA/build/`. Open it in Vivado and run synthesis,
implementation and bitstream generation. The bitstream
goes into its own flash partition on the ESP32 (see `ESP32/partitions.csv`), and the ESP32
loads it into the FPGA at every boot.

### ESP32

The firmware targets ESP-IDF 6.1. First apply the patch in
`ESP32/patches/idf-esp_driver_cam-dvp-internal-ram.patch` to your ESP-IDF checkout. Without it
the camera driver fails to start with internal-RAM frame buffers. Instructions are at the top
of the patch file.

Build the web UI first, because the SPIFFS image is created from its `dist/` folder and
flashed together with the app. Then:

```sh
cd ESP32
idf.py set-target esp32s3
idf.py build flash monitor
```

On first boot the device starts BLE provisioning and logs a QR code payload. Use it with the
Espressif provisioning app to send your Wi-Fi credentials. To wipe saved credentials and
provision again, hold the Wi-Fi button (IO48) while the device boots. Once the device is
connected, open its IP address in a browser.

## License

MIT, see [LICENSE](LICENSE).
