// Optional layout audit, outside the Karma suite. See specs/ui/README.md.
// Usage: npm run build && CHROME_BIN=/path/to/chrome node specs/ui/audit/audit.mjs [U01 U03 ...]
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';

const root = resolve('dist/karaoke/browser');
const fixtures = resolve('specs/ui/audit/fixtures');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  const file = join(root, path === '/' ? 'index.html' : path);
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise((ok) => server.listen(0, ok));

const viewports = [
  { name: 'mobile', width: 360, height: 740, touch: true },
  { name: 'landscape', width: 740, height: 360, touch: true },
  { name: 'tablet', width: 820, height: 1180, touch: true },
  { name: 'desktop', width: 1366, height: 768, touch: false },
];

const measure = () => {
  const rect = (s) => document.querySelector(s)?.getBoundingClientRect();
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[inert]');
  };
  const controls = [...document.querySelectorAll('button,select,input:not([type=file]),[role=slider],[role=tab],.seekbar')].filter(visible);
  const label = (e) => `${e.tagName.toLowerCase()}.${e.classList[0] ?? ''}`;
  const seek = document.querySelector('.seekbar');
  const lyrics = rect('.panel-lyrics');
  return {
    seekWidth: rect('.seekbar')?.width ?? 0,
    seekRole: seek?.getAttribute('role'),
    header: rect('.header')?.height ?? 0,
    chrome: ['.header', '.controls-bar', '.view-switch'].reduce((n, s) => n + (rect(s)?.height ?? 0), 0),
    small: [...new Set(controls.filter((e) => { const r = e.getBoundingClientRect(); return r.width < 44 || r.height < 44; }).map(label))],
    outside: controls.filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }).map(label),
    unnamed: controls.filter((e) => !(e.getAttribute('aria-label') || e.title || e.textContent.trim() || e.labels?.length)).map(label),
    lyricsTop: lyrics?.top ?? Infinity,
    lyricsWidth: lyrics?.width ?? 0,
  };
};

const rules = {
  U01: (m, v) => [m.seekRole === 'slider' || 'seekbar missing role=slider', m.seekWidth >= Math.min(200, v.width * 0.5) || `seekbar is ${Math.round(m.seekWidth)} px`],
  U02: (m, v) => [v.name !== 'mobile' || m.header <= 64 || `header is ${Math.round(m.header)} px`, m.outside.length === 0 || `off-screen: ${m.outside}`],
  U03: (m, v) => [!v.touch || v.name === 'tablet' || m.chrome <= v.height * 0.3 || `bars: ${Math.round(m.chrome)} of ${v.height} px`],
  U04: (m, v) => [!v.touch || m.small.length === 0 || `smaller than 44 px: ${m.small}`, m.unnamed.length === 0 || `unnamed: ${m.unnamed}`],
  U05: (m, v) => [v.name !== 'mobile' || m.lyricsTop < v.height * 0.6 || `lyrics start at y=${Math.round(m.lyricsTop)}`],
  U06: (m, v) => [v.name !== 'tablet' || m.lyricsWidth >= 420 || `lyrics are ${Math.round(m.lyricsWidth)} px`],
};

const wanted = process.argv.slice(2);
const active = Object.entries(rules).filter(([id]) => wanted.length === 0 || wanted.includes(id));
if (active.length === 0) throw new Error(`Unknown rule: ${wanted}`);

const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
const songs = (await readdir(fixtures)).map((f) => join(fixtures, f));
let failures = 0;
try {
  for (const v of viewports) {
    const page = await browser.newPage({ viewport: v, hasTouch: v.touch, isMobile: v.touch, serviceWorkers: 'block' });
    await page.addInitScript(() => { delete window.showDirectoryPicker; });
    // No external network: lyrics search must not change the result.
    await page.route((url) => url.hostname !== 'localhost', (route) => route.abort());
    await page.goto(`http://localhost:${server.address().port}/`);
    // The fallback input receives a complete folder.
    await page.locator('input[type=file][webkitdirectory]').first().setInputFiles(fixtures);
    await page.locator('.row-play').first().evaluate((el) => el.click());
    await page.locator('.view-tab').nth(1).click();
    await page.waitForTimeout(1500);
    const m = await page.evaluate(measure);
    for (const [id, rule] of active) {
      for (const result of rule(m, v)) {
        if (result !== true) { failures++; console.log(`FAIL ${id} [${v.name}] ${result}`); }
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(failures ? `AUDIT FAIL: ${failures}` : `AUDIT OK (${songs.length} songs)`);
process.exit(failures ? 1 : 0);
