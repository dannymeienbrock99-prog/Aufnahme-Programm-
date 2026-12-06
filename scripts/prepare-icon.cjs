const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

(async () => {
const root = path.resolve(__dirname, '..');
const brandDir = path.join(root, 'assets');
const userLogo = path.join(brandDir, 'Logo.webp');
const fallback = path.join(brandDir, 'brand-mark.svg');
const source = await fs.access(userLogo).then(() => userLogo).catch(() => fallback);
const sizes = [16, 24, 32, 48, 64, 128, 256];
const pngs = [];

async function render(size) {
  return sharp(source)
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

const logoPng = await render(512);
await fs.writeFile(path.join(brandDir, 'brand-logo.png'), logoPng);
const mobileAssets = path.join(root, 'mobile', 'assets');
const deckAssets = path.join(root, 'streamdeck', 'com.crazybatto.capture.sdPlugin', 'Images');
await fs.mkdir(mobileAssets, { recursive: true });
await fs.mkdir(deckAssets, { recursive: true });
await fs.writeFile(path.join(mobileAssets, 'brand-logo.png'), logoPng);
await fs.writeFile(path.join(deckAssets, 'plugin.png'), await render(256));
await fs.writeFile(path.join(deckAssets, 'plugin@2x.png'), logoPng);
await fs.writeFile(path.join(deckAssets, 'action.png'), await render(20));
await fs.writeFile(path.join(deckAssets, 'action@2x.png'), await render(40));
await fs.writeFile(path.join(deckAssets, 'action-key.png'), await render(72));
await fs.writeFile(path.join(deckAssets, 'action-key@2x.png'), await render(144));

for (const size of sizes) {
  const png = await sharp(source)
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  pngs.push({ size, png });
}

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(pngs.length, 4);
const entries = [];
let offset = 6 + pngs.length * 16;
for (const { size, png } of pngs) {
  const entry = Buffer.alloc(16);
  entry.writeUInt8(size === 256 ? 0 : size, 0);
  entry.writeUInt8(size === 256 ? 0 : size, 1);
  entry.writeUInt8(0, 2);
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(png.length, 8);
  entry.writeUInt32LE(offset, 12);
  entries.push(entry);
  offset += png.length;
}

const icon = Buffer.concat([header, ...entries, ...pngs.map((item) => item.png)]);
await fs.writeFile(path.join(brandDir, 'brand.ico'), icon);
console.log('Windows app and installer icon prepared from ' + path.basename(source));
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
