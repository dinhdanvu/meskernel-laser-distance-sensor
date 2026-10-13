import { SerialPort } from 'serialport';

const PORT_PATH = process.argv[2] || 'COM1';
const SENSOR_ID = Number(process.argv[3] || 1);

const SERIAL_CONFIG = {
  baudRate: 115200,
  dataBits: 8,
  parity: 'none',
  stopBits: 1,
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function bufferToHex(buf) {
  return Buffer.from(buf).toString('hex').toUpperCase();
}

function crc16Modbus(buffer) {
  let crc = 0xffff;
  for (let pos = 0; pos < buffer.length; pos++) {
    crc ^= buffer[pos];
    for (let i = 0; i < 8; i++) {
      if (crc & 0x0001) {
        crc >>= 1;
        crc ^= 0xa001;
      } else {
        crc >>= 1;
      }
    }
  }
  return crc & 0xffff;
}

function appendModbusCrc(dataBuf) {
  const crc = crc16Modbus(dataBuf);
  const crcLo = crc & 0xff;
  const crcHi = (crc >> 8) & 0xff;
  return Buffer.concat([dataBuf, Buffer.from([crcLo, crcHi])]);
}

function checkModbusCrc(frame) {
  if (!frame || frame.length < 4) return false;
  const data = frame.subarray(0, frame.length - 2);
  const receivedLo = frame[frame.length - 2];
  const receivedHi = frame[frame.length - 1];
  const received = receivedLo | (receivedHi << 8);
  const calculated = crc16Modbus(data);
  return received === calculated;
}

function buildWriteSingleCoil(slaveId, coilAddr, on) {
  const valueHi = on ? 0xff : 0x00;
  const valueLo = 0x00;

  const body = Buffer.from([
    slaveId & 0xff,
    0x05,
    (coilAddr >> 8) & 0xff,
    coilAddr & 0xff,
    valueHi,
    valueLo,
  ]);
  return appendModbusCrc(body);
}

function buildLaserOnCmd(slaveId) {
  return buildWriteSingleCoil(slaveId, 0x0000, true);
}

function buildLaserOffCmd(slaveId) {
  return buildWriteSingleCoil(slaveId, 0x0000, false);
}

function buildSingleMeasureCmd(slaveId) {
  const body = Buffer.from([
    slaveId & 0xff,
    0x04,
    0x00,
    0x04,
    0x00,
    0x03,
  ]);
  return appendModbusCrc(body);
}

function parseMeasureResponse(frame) {
  if (!frame || frame.length < 11) {
    throw new Error('Response too short');
  }

  if (!checkModbusCrc(frame)) {
    throw new Error('Invalid CRC');
  }

  const slave = frame[0];
  const func = frame[1];
  const byteCount = frame[2];

  if (func !== 0x04) {
    throw new Error(`Unexpected function code: ${func}`);
  }

  if (byteCount !== 6) {
    throw new Error(`Unexpected byte count: ${byteCount}`);
  }

  const reg1 = (frame[3] << 8) | frame[4];
  const reg2 = (frame[5] << 8) | frame[6];
  const reg3 = (frame[7] << 8) | frame[8];

  return {
    slave,
    reg1,
    distance_mm: reg2,
    signal_quality: reg3,
  };
}

async function openPort() {
  const port = new SerialPort({
    path: PORT_PATH,
    autoOpen: false,
    ...SERIAL_CONFIG,
  });

  await new Promise((resolve, reject) => {
    port.open((err) => (err ? reject(err) : resolve()));
  });

  return port;
}

async function closePort(port) {
  if (!port?.isOpen) return;
  await new Promise((resolve) => port.close(() => resolve()));
}

async function sendAndReceive(port, request, waitMs = 400) {
  return new Promise((resolve, reject) => {
    let timer = null;
    const chunks = [];

    const cleanup = () => {
      if (timer) clearTimeout(timer);
      port.off('data', onData);
      port.off('error', onError);
    };

    const onData = (data) => {
      chunks.push(Buffer.from(data));
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        cleanup();
        resolve(Buffer.concat(chunks));
      }, 80);
    };

    const onError = (err) => {
      cleanup();
      reject(err);
    };

    port.on('data', onData);
    port.on('error', onError);

    port.write(request, (err) => {
      if (err) {
        cleanup();
        reject(err);
        return;
      }
      port.drain((drainErr) => {
        if (drainErr) {
          cleanup();
          reject(drainErr);
          return;
        }
        timer = setTimeout(() => {
          cleanup();
          resolve(Buffer.concat(chunks));
        }, waitMs);
      });
    });
  });
}

async function main() {
  let port;

  try {
    if (!Number.isInteger(SENSOR_ID) || SENSOR_ID < 1 || SENSOR_ID > 247) {
      throw new Error('SENSOR_ID must be 1..247');
    }

    port = await openPort();
    await sleep(200);

    const cmdLaserOn = buildLaserOnCmd(SENSOR_ID);
    const cmdMeasure = buildSingleMeasureCmd(SENSOR_ID);
    const cmdLaserOff = buildLaserOffCmd(SENSOR_ID);

    console.log(`Port      : ${PORT_PATH}`);
    console.log(`Sensor ID : ${SENSOR_ID}`);
    console.log('TX ON     :', bufferToHex(cmdLaserOn));

    const respOn = await sendAndReceive(port, cmdLaserOn, 300);
    console.log('RX ON     :', respOn.length ? bufferToHex(respOn) : '(no response)');

    await sleep(150);

    console.log('TX READ   :', bufferToHex(cmdMeasure));
    const response = await sendAndReceive(port, cmdMeasure, 500);
    console.log('RX READ   :', response.length ? bufferToHex(response) : '(no response)');

    const parsed = parseMeasureResponse(response);

    console.log('TX OFF    :', bufferToHex(cmdLaserOff));
    const respOff = await sendAndReceive(port, cmdLaserOff, 300);
    console.log('RX OFF    :', respOff.length ? bufferToHex(respOff) : '(no response)');

    console.log(`distance_mm=${parsed.distance_mm}`);
    console.log(`signal_quality=${parsed.signal_quality}`);
  } catch (err) {
    console.error('ERROR:', err.message || err);
    process.exitCode = 1;
  } finally {
    await closePort(port);
  }
}

main();