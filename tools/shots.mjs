// Opens the built game in real Chrome (GPU on), jumps to sectors, and saves screenshots plus shader and console errors.
// usage: node tools/shots.mjs <outDir> <sectors, e.g. 1-20> [quality] [seconds] [WxH]
import puppeteer from 'puppeteer-core'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path'; import { mkdirSync } from 'node:fs';
const [out, range = '1-20', quality = 'high', secs = '9', size = '1280x720'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const [a, b] = range.split('-').map(Number), list = b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a], [W, H] = size.split('x').map(Number);
const br = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${W},${H}`], defaultViewport: { width: W, height: H } });
const pg = await br.newPage(); const errs = new Set(); pg.on('console', (m) => { if (['error', 'warn'].includes(m.type())) errs.add(m.text().slice(0, 1200)); }); pg.on('pageerror', (e) => errs.add('PAGE ' + e.stack));
await pg.goto(pathToFileURL(resolve('dist/index.html')).href + '#dev'); await pg.waitForFunction('window.vb', { timeout: 30000 });
console.log(await pg.evaluate(() => { const g = document.getElementById('c').getContext('webgl2'); const x = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(x.UNMASKED_RENDERER_WEBGL); }));
await pg.screenshot({ path: `${out}/title.png` });
await pg.evaluate((near) => { if (near) window.__near = (s) => s.enemies.filter((e) => e.d < 60 && e.d > 24).length >= 3 || (s.boss && !s.boss.dead && s.boss.d < 84 && s.shots.length > 2); }, process.env.NEAR);
await pg.evaluate((q) => { vb.act('set', ['quality', q]); vb.act('set', ['open', true]); vb.bot = true; }, quality);
for (const s of list) {
  const r = await pg.evaluate(async (s, secs) => {
    const G = vb.view.r.getContext(), px = new Uint8Array(4), sync = () => G.readPixels(0, 0, 1, 1, G.RGBA, G.UNSIGNED_BYTE, px);
    vb.start(s); vb.sim.god = true; vb.bot = true; const t0 = performance.now(); vb.advance(0.016); sync(); const first = performance.now() - t0;
    vb.skip(secs); if (window.__near) vb.skip(8, window.__near); for (let i = 0; i < 9; i++) vb.advance(1 / 20); sync();
    const t1 = performance.now(); for (let i = 0; i < 8; i++) { vb.advance(1 / 240); sync(); } const ms = (performance.now() - t1) / 8;
    return { firstFrameMs: first | 0, ms: +ms.toFixed(1), calls: vb.view.r.info.render.calls, tris: vb.view.r.info.render.triangles, pr: vb.view.pr, st: vb.sim.state, foes: vb.sim.enemies.length };
  }, s, +secs);
  if (process.env.CLEAN) await pg.evaluate(() => { document.getElementById('banner').style.display = document.getElementById('toast').style.display = 'none'; });
  await pg.screenshot({ path: `${out}/s${String(s).padStart(2, '0')}.png` }); console.log(s, JSON.stringify(r));
}
if (errs.size) { console.log('ERRORS:'); for (const e of errs) console.log('-', e); } else console.log('no console errors'); await br.close();
