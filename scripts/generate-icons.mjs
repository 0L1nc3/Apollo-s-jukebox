import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = process.argv[2] || path.join(ROOT, '_assets', 'logo.png');
const PUBLIC = path.join(ROOT, 'public');

const MASKABLE_SAFE = 0.78;
const PNG_QUALITY = { compressionLevel: 9 };

function squareCover(buf, size) {
  return sharp(buf).resize(size, size, { fit: 'cover', position: 'centre' });
}

async function main() {
  const source = await readFile(SOURCE);
  await mkdir(path.join(PUBLIC, 'icons'), { recursive: true });
  await mkdir(path.join(PUBLIC, 'logo'), { recursive: true });

  const icon512 = await squareCover(source, 512).png(PNG_QUALITY).toBuffer();
  const icon192 = await squareCover(source, 192).png(PNG_QUALITY).toBuffer();
  const apple180 = await squareCover(source, 180).png(PNG_QUALITY).toBuffer();
  const header = await squareCover(source, 128).png(PNG_QUALITY).toBuffer();

  const corner = await sharp(icon512)
    .extract({ left: 0, top: 0, width: 1, height: 1 })
    .raw()
    .toBuffer();
  const bg = `rgba(${corner[0]},${corner[1]},${corner[2]},${(corner[3] ?? 255) / 255})`;
  const artSize = Math.round(512 * MASKABLE_SAFE);
  const art = await sharp(icon512).resize(artSize, artSize).png().toBuffer();
  const maskable = await sharp({
    create: { width: 512, height: 512, channels: 4, background: bg },
  })
    .composite([{ input: art, gravity: 'centre' }])
    .png(PNG_QUALITY)
    .toBuffer();

  const ico16 = await squareCover(source, 16).png().toBuffer();
  const ico32 = await squareCover(source, 32).png().toBuffer();
  const ico48 = await squareCover(source, 48).png().toBuffer();
  const favicon = await pngToIco([ico16, ico32, ico48]);

  const writes = [
    [path.join(PUBLIC, 'icons', 'icon-512x512.png'), icon512],
    [path.join(PUBLIC, 'icons', 'icon-192x192.png'), icon192],
    [path.join(PUBLIC, 'icons', 'icon-maskable-512x512.png'), maskable],
    [path.join(PUBLIC, 'icons', 'apple-touch-icon-180x180.png'), apple180],
    [path.join(PUBLIC, 'logo', 'logo-header.png'), header],
    [path.join(PUBLIC, 'favicon.ico'), favicon],
  ];
  for (const [file, data] of writes) {
    await writeFile(file, data);
  }
  console.log('Iconos generados desde', SOURCE);
}

main().catch((err) => {
  console.error('Error generando iconos:', err?.message ?? err);
  process.exit(1);
});