import { SerialPort } from 'serialport';

const PORT_PATH = process.argv[2] || 'COM4';
const OLD_ID = Number(process.argv[3] || 1);
const NEW_ID = Number(process.argv[4] || 2);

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

function buildWriteSingleRegister(slaveId, registerAddr, value) {
  const body = Buffer.from([
    slaveId & 0xff,
    0x06,
    (registerAddr >> 8) & 0xff,
    registerAddr & 0xff,
    (value >> 8) & 0xff,
    value & 0xff,
  ]);
  return appendModbusCrc(body);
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
  if (!Number.isInteger(OLD_ID) || OLD_ID < 1 || OLD_ID > 247) {
    throw new Error('OLD_ID must be 1..247');
  }

  if (!Number.isInteger(NEW_ID) || NEW_ID < 1 || NEW_ID > 247) {
    throw new Error('NEW_ID must be 1..247');
  }

  if (OLD_ID === NEW_ID) {
    throw new Error('OLD_ID and NEW_ID must be different');
  }

  let port;

  try {
    console.log(`Port       : ${PORT_PATH}`);
    console.log(`Old ID     : ${OLD_ID}`);
    console.log(`New ID     : ${NEW_ID}`);
    console.log(`Serial     : ${SERIAL_CONFIG.baudRate}, 8N1`);
    console.log('');
    console.log('IMPORTANT: only connect ONE sensor while changing ID.');
    console.log('');

    port = await openPort();
    await sleep(200);

    // 1) Change ID
    const cmdChangeId = buildWriteSingleRegister(OLD_ID, 0x0000, NEW_ID);
    console.log('[1] CHANGE ID');
    console.log('TX:', bufferToHex(cmdChangeId));

    const respChange = await sendAndReceive(port, cmdChangeId, 500);
    console.log('RX:', respChange.length ? bufferToHex(respChange) : '(no response)');
    console.log('CRC valid:', respChange.length ? checkModbusCrc(respChange) : false);

    if (!respChange.length) {
      throw new Error('No response when changing ID');
    }

    if (bufferToHex(respChange) === bufferToHex(cmdChangeId)) {
      console.log('Change-ID response echoed request: looks good.');
    } else {
      console.log('Change-ID response is not exact echo; check carefully.');
    }

    await sleep(300);

    // 2) Turn on laser using NEW_ID
    const cmdLaserOn = buildLaserOnCmd(NEW_ID);
    console.log('\n[2] TURN ON LASER WITH NEW ID');
    console.log('TX:', bufferToHex(cmdLaserOn));

    const respLaserOn = await sendAndReceive(port, cmdLaserOn, 400);
    console.log('RX:', respLaserOn.length ? bufferToHex(respLaserOn) : '(no response)');
    console.log('CRC valid:', respLaserOn.length ? checkModbusCrc(respLaserOn) : false);

    await sleep(150);

    // 3) Read measurement using NEW_ID
    const cmdMeasure = buildSingleMeasureCmd(NEW_ID);
    console.log('\n[3] VERIFY NEW ID BY READING MEASUREMENT');
    console.log('TX:', bufferToHex(cmdMeasure));

    const respMeasure = await sendAndReceive(port, cmdMeasure, 600);
    console.log('RX:', respMeasure.length ? bufferToHex(respMeasure) : '(no response)');
    console.log('CRC valid:', respMeasure.length ? checkModbusCrc(respMeasure) : false);

    if (!respMeasure.length) {
      console.log('\nNo measurement response from new ID.');
    } else {
      try {
        const parsed = parseMeasureResponse(respMeasure);
        console.log('\nVerification OK');
        console.log(`slave=${parsed.slave}`);
        console.log(`distance_mm=${parsed.distance_mm}`);
        console.log(`signal_quality=${parsed.signal_quality}`);
      } catch (e) {
        console.log('\nReceived response from new ID, but parse failed.');
        console.log('Parse error:', e.message);
      }
    }

    await sleep(100);

    // 4) Turn off laser using NEW_ID
    const cmdLaserOff = buildLaserOffCmd(NEW_ID);
    console.log('\n[4] TURN OFF LASER WITH NEW ID');
    console.log('TX:', bufferToHex(cmdLaserOff));

    const respLaserOff = await sendAndReceive(port, cmdLaserOff, 400);
    console.log('RX:', respLaserOff.length ? bufferToHex(respLaserOff) : '(no response)');
    console.log('CRC valid:', respLaserOff.length ? checkModbusCrc(respLaserOff) : false);

    console.log('\nDone.');
    console.log(`Sensor ID should now be ${NEW_ID}.`);
  } catch (err) {
    console.error('ERROR:', err.message || err);
    process.exitCode = 1;
  } finally {
    await closePort(port);
  }
}

main();