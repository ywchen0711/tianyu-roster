// Headless Chrome screenshot of the viewer: node tools/shot.mjs [query] [out.png] [move-button-index]
// Files are served from disk by request interception; /hub.js is stubbed.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('C:/WulinBricks/package.json');
const puppeteer = require('puppeteer-core');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.jpg': 'image/jpeg' };
const [query = '', out = 'shots/view.png', press = ''] = process.argv.slice(2);
const w = +(process.env.W || 1280), h = +(process.env.H || 720);
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.setViewport({ width: w, height: h });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.setRequestInterception(true);
page.on('request', (req) => {
  const u = new URL(req.url());
  if (u.hostname === 'game.local') {
    let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
    if (p === '/hub.js') return req.respond({ status: 200, contentType: 'text/javascript', body: '' });
    const f = path.join(ROOT, p);
    if (fs.existsSync(f)) req.respond({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    else req.respond({ status: 404, body: 'nf' });
  } else req.continue();
});
await page.goto('http://game.local/' + (query ? '?' + query : ''), { waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));
if (press !== '') {
  await page.evaluate((i) => { const b = document.getElementById('moves').children[+i]; if (b) b.click(); }, press);
  await new Promise((r) => setTimeout(r, 650));
}
fs.mkdirSync(path.join(ROOT, 'shots'), { recursive: true });
await page.screenshot({ path: path.join(ROOT, out) });
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
