# Meskernel Laser Distance Sensor — Node.js Examples

Community-provided example scripts to read distance and change the device ID of a **Meskernel LDL-10 laser distance sensor (0.03–10 m)** using a serial connection and Modbus RTU-style commands.

> **Important:** These are independent example scripts, not official manufacturer software. The sensor is supplied with an RS485-to-TTL interface board pre-installed on its wiring. The wire functions and supply voltage are different depending on whether this board is installed or removed. Identify your hardware configuration before applying power.
>
> The RS485 interface board is included with the sensor configuration described here. A USB-to-RS485 adapter, USB-to-TTL adapter, and external power supplies are not included.

## Requirements

- Node.js and npm
- **RS485 configuration (board installed):** USB-to-RS485 adapter and regulated 5V supply
- **UART TTL configuration (board removed):** USB-to-3.3V TTL UART adapter and regulated 3.3V supply
- Windows, macOS, or Linux computer

## Wiring / Pinout

### RS485 connection example

![Meskernel LDL-10 connected to a USB-to-RS485 adapter](docs/images/ldl10-rs485-wiring.jpg)

*Example test setup showing the LDL-10 sensor, RS485 interface board, and USB-to-RS485 adapter. The interface board is supplied pre-installed in the RS485 configuration. The USB adapter and power supply shown are testing equipment and are not included.*

The following wire color mappings are provided by the seller for these two **different hardware configurations**.

| Wire color | With RS485 board installed (5V) | Without RS485 board (3.3V UART TTL) |
| --- | --- | --- |
| **Red** | **+5V power** | **+3.3V power** |
| **White** | Not used in this RS485 connection | **+3.3V power** (same pad as red) |
| **Yellow** | **RS485 B** | **TXD (sensor output)** |
| **Green** | **GND** | **RXD (sensor input)** |
| **Black** | **RS485 A** | **GND** |

### Configuration A — RS485 board installed

Use this configuration when the RS485 interface board is installed.

- Red → regulated **5V**
- Green → power **GND**
- Yellow → USB-to-RS485 adapter **B**
- Black → USB-to-RS485 adapter **A**

The white wire is not used for this external RS485 connection.

Use an appropriate RS485 adapter. A common ground may be required depending on the adapter and power setup. Some adapter manufacturers reverse A/B naming; consult their documentation.

### Configuration B — RS485 board removed (direct UART TTL)

Use this configuration only when the RS485 interface board has been removed and you are connecting directly to the sensor's UART pins.

- Red **and White** → regulated **3.3V** (both wires are connected to the same 3.3V pad)
- Black → **GND**
- Yellow (**sensor TXD**) → USB-to-TTL adapter **RXD**
- Green (**sensor RXD**) → USB-to-TTL adapter **TXD**

Use **3.3V logic levels** and connect grounds together. TX and RX are crossed because the sensor transmits to the adapter's receiver.

**Never apply 5V directly to the bare UART sensor's 3.3V power connection.** Never connect the sensor directly to a computer's RS232 serial port or RS485 A/B terminals in UART mode.

> **Warning:** Disconnect power before adding/removing the RS485 board or rewiring. The same wire colors have different functions in these two configurations. Confirm the exact board version and pinout before connecting.

The Node.js examples use a serial COM port at **115200 baud, 8N1** with Modbus RTU-style requests. They were originally used through an RS485 connection; direct UART compatibility must be confirmed on the actual sensor firmware before promising it to buyers.

See [detailed wiring notes](docs/wiring.md).

## Install

```bash
npm install
```

## Find the serial port

On Windows PowerShell:

```powershell
[System.IO.Ports.SerialPort]::GetPortNames()
```

On Linux, serial ports commonly look like `/dev/ttyUSB0`; on macOS, `/dev/tty.usbserial-*`. Port names vary.

## Read distance

With the sensor on `COM4` and device ID `1`:

```bash
node examples/read_distance.js COM4 1
```

The script opens the port at **115200 baud, 8 data bits, no parity, 1 stop bit**, enables the laser, requests one measurement, prints `distance_mm` and `signal_quality`, then disables the laser.

For example, `distance_mm=1250` represents **1.250 m**.

## Change sensor ID (advanced)

Change device ID from `1` to `5` on `COM4`:

```bash
node examples/change_sensor_id.js COM4 1 5
```

Then read using the new ID:

```bash
node examples/read_distance.js COM4 5
```

**Warning:** Changing an ID modifies the sensor configuration. Connect **only one sensor**; record its previous ID. Valid script inputs are IDs 1–247. Do not change IDs merely to test a new sensor. The script attempts to verify the new ID by measuring, but you should confirm the response before relying on it.

## Troubleshooting

- **Port not found:** Replace `COM4` with the port assigned to your adapter.
- **Port busy:** Close serial monitors and other applications using the port.
- **No response:** Verify power, ground, RS485 A/B wiring, serial settings, and device ID.
- **Invalid CRC / response too short:** Check wiring and adapter compatibility, and confirm your sensor's protocol/firmware.
- **Unexpected distance:** Aim at a stable, opaque surface within the sensor's operating range and consult the manufacturer's specifications.

## What's included

- `examples/read_distance.js` — one distance measurement
- `examples/change_sensor_id.js` — change ID and attempt verification
- `docs/wiring.md` — interface wiring and precautions

## Disclaimer

Example software is provided as-is, without warranty. Observe applicable laser safety precautions; do not stare into the beam or aim it at people or vehicles.

## Buy

[Purchase the Meskernel LDL-10 Laser Distance Sensor on eBay](https://ebay.io/m/rct1wP)
