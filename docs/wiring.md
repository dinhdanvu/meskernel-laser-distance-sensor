# Wiring — Meskernel LDL-10

The seller-provided wire pinout changes depending on whether the RS485 conversion board is installed or removed.

| **Wire** | **RS485 board installed** | **RS485 board removed (UART TTL)** |
| -------- | ------------------------- | ---------------------------------- |
| Red      | +5V                       | +3.3V                              |
| White    | Not used in this RS485 connection | +3.3V (same power pad as red) |
| Yellow   | RS485 B                   | Sensor TXD                         |
| Green    | GND                       | Sensor RXD                         |
| Black    | RS485 A                   | GND                                |

## RS485 (board installed)

The RS485 conversion board is supplied pre-installed with the sensor.

- Red → regulated **5V**
- Green → power **GND**
- Yellow → USB-to-RS485 adapter **B**
- Black → USB-to-RS485 adapter **A**

The white wire is not used for this external RS485 connection.

Use a USB-to-RS485 adapter. A/B labels can differ across adapters, so check the adapter manufacturer's documentation.

## UART TTL (board removed)

Only use this configuration when the RS485 conversion board has been removed and you are connecting directly to the sensor.

- Red **and White** → regulated **3.3V** (both wires connect to the same 3.3V pad)
- Black → **GND**
- Yellow (sensor TXD) → USB-to-TTL adapter **RXD**
- Green (sensor RXD) → USB-to-TTL adapter **TXD**

Use a USB-to-TTL adapter with **3.3V logic levels** and connect grounds together.

**Disconnect power before rewiring. Never supply 5V directly to the bare 3.3V UART sensor.** RS485 and UART are not electrically interchangeable.

## Serial communication

The supplied Node.js examples use **115200 baud, 8N1**, with Modbus RTU-style commands. They were originally tested through an RS485 connection. Verify direct UART operation with the actual sensor firmware before relying on it.

## Included and not included

- **Included:** LDL-10 sensor with the RS485 conversion board pre-installed.
- **Not included:** USB-to-RS485 adapter, USB-to-TTL adapter, and external power supply.
