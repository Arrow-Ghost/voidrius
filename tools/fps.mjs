// Real frame rate with the normal loop running. usage: node tools/fps.mjs <quality> <WxH> <sectors comma list> [seconds each]
import puppeteer from 'puppeteer-core'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
const [q = 'auto', size = '1920x1080', list = '2,10,18', secs = '7', file = 'dist/index.html'] = process.argv.slice(2), [W, H] = size.split('x').map(Number);
const br = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${W},${H}`], defaultViewport: { width: W, height: H } });
const pg = await br.newPage(); await pg.goto(pathToFileURL(resolve(file)).href + '#dev'); await pg.waitForFunction('window.vb');
for (const s of list.split(',').map(Number)) console.log(JSON.stringify(await pg.evaluate(async (s, q, secs) => {
  if (vb.set.quality !== q) vb.act('set', ['quality', q]); vb.start(s); vb.sim.god = true; vb.bot = true; const f = []; let p = performance.now(), on = true; const t = (n) => { f.push(n - p); p = n; on && requestAnimationFrame(t); }; requestAnimationFrame(t);
  await new Promise((r) => setTimeout(r, secs * 1000)); on = false; const tail = f.slice(-Math.floor(f.length * 0.5)), srt = [...tail].sort((a, b) => a - b); return { s, q, fps: +(1000 / (tail.reduce((a, b) => a + b, 0) / tail.length)).toFixed(1), p99ms: +srt[Math.floor(srt.length * 0.99)].toFixed(1), worst: +Math.max(...f.slice(5)).toFixed(0), pr: vb.view.pr, oct: vb.view.q.oct };
}, s, q, +secs))); await br.close();
