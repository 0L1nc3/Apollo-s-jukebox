import { copyFile, mkdir, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const candidates = [
  join(scriptDir, '..', 'node_modules', 'taglib-wasm', 'dist', 'taglib-web.wasm'),
  join(scriptDir, '..', 'node_modules', 'taglib-wasm', 'taglib-web.wasm'),
];

async function resolveSource() {
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      // try next candidate
    }
  }
  throw new Error(
    'Could not find taglib-web.wasm in node_modules/taglib-wasm. ' +
      'Run "npm ci" before build/serve.',
  );
}

const dest = join(scriptDir, '..', 'public', 'taglib-web.wasm');

const src = await resolveSource();
await mkdir(dirname(dest), { recursive: true });
await copyFile(src, dest);
console.log(`[copy-taglib-wasm] ${src} -> ${dest}`);
