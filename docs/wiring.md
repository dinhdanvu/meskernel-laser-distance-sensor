# Wiring — Meskernel LDL-10

The seller-provided pinout changes depending on whether the RS485 conversion board is installed.

| Wire   | RS485 board installed | RS485 board removed (UART TTL) |
| ------ | --------------------- | ------------------------------ |
| Red    | +5V                   | +3.3V                          |
| Yellow | RS485 B               | Sensor TXD                     |
| Green  | GND                   | Sensor RXD                     |
| Black  | RS485 A               | GND                            |

## RS485 (board installed)
Red → regulated 5V; green → GND; yellow → adapter B; black → adapter A. Use USB-to-RS485. A/B labels can differ across adapters.

## UART TTL (board removed)
Red → regulated **3.3V**; black → GND; yellow (sensor TXD) → adapter RXD; green (sensor RXD) → adapter TXD. Use a USB-to-TTL adapter with **3.3V logic** and common ground.

**Disconnect power before rewiring. Never supply 5V to the bare 3.3V UART sensor.** RS485 and UART are not electrically interchangeable. USB adapters and the RS485 conversion board are not included.

The supplied examples use 115200 baud, 8N1, Modbus RTU-style commands; verify direct UART operation with your firmware.
