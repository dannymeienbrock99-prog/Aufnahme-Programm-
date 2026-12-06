const fs = require('node:fs');
const path = require('node:path');

const [archivePath, outputPath] = process.argv.slice(2);
if (!archivePath || !outputPath) throw new Error('Usage: node extract-asar-packages.cjs app.asar output-node_modules');
const archive = fs.readFileSync(archivePath);
if (archive.readUInt32LE(0) !== 4) throw new Error('Unrecognized ASAR header.');
const headerSize = archive.readUInt32LE(12);
const dataStart = 16 + headerSize;
const header = JSON.parse(archive.toString('utf8', 16, dataStart));
const unpackedRoot = `${archivePath}.unpacked`;

function entryAt(relativePath) {
  let entry = header;
  for (const part of relativePath.split('/')) {
    entry = entry.files && entry.files[part];
    if (!entry) throw new Error(`Missing ASAR entry: ${relativePath}`);
  }
  return entry;
}

function copyTree(entry, relativePath) {
  const destination = path.join(outputPath, ...relativePath.split('/'));
  if (entry.files) {
    fs.mkdirSync(destination, { recursive: true });
    for (const [name, child] of Object.entries(entry.files)) {
      copyTree(child, `${relativePath}/${name}`);
    }
    return;
  }
  if (entry.link) throw new Error(`Unexpected ASAR symlink: ${relativePath}`);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  if (entry.unpacked) {
    fs.copyFileSync(path.join(unpackedRoot, ...relativePath.split('/')), destination);
    return;
  }
  const offset = Number(entry.offset);
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(entry.size)) {
    throw new Error(`Invalid ASAR entry metadata: ${relativePath}`);
  }
  const start = dataStart + offset;
  fs.writeFileSync(destination, archive.subarray(start, start + entry.size));
}

const packages = [
  'obs-websocket-js', '@msgpack/msgpack', 'crypto-js', 'debug',
  'eventemitter3', 'isomorphic-ws', 'type-fest', 'ws', 'ms'
];
for (const name of packages) copyTree(entryAt(`node_modules/${name}`), name);
console.log(`Extracted ${packages.length} runtime packages.`);
