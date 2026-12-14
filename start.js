#!/usr/bin/env node
'use strict';

// Minimal runtime: fetch the core binary once, render the config from the two
// environment variables, and hand the process over to it.

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const https = require('https');
const { spawn } = require('child_process');

const PORT = process.env.PORT || '3000';
const UUID = process.env.UUID;
const WS_PATH = process.env.WS_PATH || '/ws';
const ROOT = __dirname;
const CONFIG_PATH = path.join('/tmp', 'app-config.json');

function assetName() {
  switch (process.arch) {
    case 'arm64':
      return 'Xray-linux-arm64-v8a.zip';
    case 'arm':
      return 'Xray-linux-arm32-v7a.zip';
    default:
      return 'Xray-linux-64.zip';
  }
}

function pickBinDir() {
  const candidates = [path.join(ROOT, 'bin'), path.join('/tmp', 'app-bin')];
  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.W_OK);
      return dir;
    } catch (e) {
      // try the next one
    }
  }
  throw new Error('no writable directory for the core binary');
}

function download(url, dest, redirects) {
  const hop = redirects || 0;
  return new Promise((resolve, reject) => {
    if (hop > 6) {
      reject(new Error('too many redirects'));
      return;
    }
    const req = https.get(
      url,
      { headers: { 'user-agent': 'mars-node-app', accept: '*/*' } },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          resolve(download(res.headers.location, dest, hop + 1));
          return;
        }
        if (status !== 200) {
          res.resume();
          reject(new Error('download failed: HTTP ' + status));
          return;
        }
        const out = fs.createWriteStream(dest);
        res.pipe(out);
        out.on('finish', () => out.close(() => resolve(dest)));
        out.on('error', reject);
      }
    );
    req.on('error', reject);
    req.setTimeout(60000, () => req.destroy(new Error('download timed out')));
  });
}

// Tiny zip reader: enough to pull one stored/deflated file out of the archive.
function extractEntry(file, entry) {
  const buf = fs.readFileSync(file);
  let eocd = -1;
  const floor = Math.max(0, buf.length - 22 - 65536);
  for (let i = buf.length - 22; i >= floor; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('not a zip archive');
  const count = buf.readUInt16LE(eocd + 10);
  let offset = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error('corrupt central directory');
    }
    const method = buf.readUInt16LE(offset + 10);
    const compSize = buf.readUInt32LE(offset + 20);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const localOffset = buf.readUInt32LE(offset + 42);
    const name = buf.toString('utf8', offset + 46, offset + 46 + nameLen);
    if (name === entry || name.endsWith('/' + entry)) {
      const lNameLen = buf.readUInt16LE(localOffset + 26);
      const lExtraLen = buf.readUInt16LE(localOffset + 28);
      const start = localOffset + 30 + lNameLen + lExtraLen;
      const data = buf.subarray(start, start + compSize);
      if (method === 0) return Buffer.from(data);
      if (method === 8) return zlib.inflateRawSync(data);
      throw new Error('unsupported compression method ' + method);
    }
    offset += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error('entry ' + entry + ' missing from archive');
}

async function ensureCore() {
  const dir = pickBinDir();
  const bin = path.join(dir, 'core');
  if (fs.existsSync(bin)) return bin;
  const url =
    'https://github.com/XTLS/Xray-core/releases/latest/download/' + assetName();
  const zip = path.join('/tmp', 'core-' + Date.now() + '.zip');
  console.log('fetching ' + url);
  await download(url, zip);
  const data = extractEntry(zip, 'xray');
  fs.writeFileSync(bin, data, { mode: 0o755 });
  fs.chmodSync(bin, 0o755);
  fs.unlinkSync(zip);
  console.log('core ready: ' + data.length + ' bytes');
  return bin;
}

function renderConfig() {
  const template = fs.readFileSync(path.join(ROOT, 'config.template.json'), 'utf8');
  const rendered = template
    .split('__UUID__')
    .join(UUID)
    .split('__WS_PATH__')
    .join(WS_PATH)
    .split('__PORT__')
    .join(PORT);
  JSON.parse(rendered);
  fs.writeFileSync(CONFIG_PATH, rendered);
  return CONFIG_PATH;
}

async function main() {
  if (!UUID) {
    console.error('error: UUID environment variable is required');
    process.exit(1);
  }
  const bin = await ensureCore();
  const config = renderConfig();
  console.log('starting: port=' + PORT + ' ws_path=' + WS_PATH);
  const child = spawn(bin, ['run', '-c', config], { stdio: 'inherit' });
  ['SIGTERM', 'SIGINT', 'SIGHUP'].forEach((sig) => {
    process.on(sig, () => {
      try {
        child.kill(sig);
      } catch (e) {
        // already gone
      }
    });
  });
  child.on('exit', (code, signal) => {
    process.exit(code === null || code === undefined ? 1 : code);
  });
}

main().catch((err) => {
  console.error('start failed: ' + (err && err.message ? err.message : String(err)));
  process.exit(1);
});
