// Time from the first click to the first audible sample, on fresh pages.
import puppeteer from 'puppeteer-core'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
const br = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: { width: 640, height: 360 } });
for (let k = 0; k < 4; k++) {
  const pg = await br.newPage(); await pg.goto(pathToFileURL(resolve('dist/index.html')).href + '#dev'); await pg.waitForFunction('window.vb'); await new Promise((r) => setTimeout(r, 1200)); await pg.keyboard.press('Enter');
  console.log(JSON.stringify(await pg.evaluate(async () => { const A = vb.audio, C = A.ctx, an = C.createAnalyser(); an.fftSize = 2048; A.master.connect(an); const b = new Float32Array(2048), t0 = performance.now(), log = []; let first = null; while (performance.now() - t0 < 5000) { an.getFloatTimeDomainData(b); const p = Math.max(...b.map(Math.abs)); if (first === null && p > 0.01) first = Math.round(performance.now() - t0); if (log.length < 6 && performance.now() - t0 > log.length * 800) log.push([C.state, +C.currentTime.toFixed(2), +A.next.toFixed(2), A.step, +p.toFixed(3)]); await new Promise((r) => setTimeout(r, 25)); } return { firstMs: first, level: vb.sim.level, log }; }))); await pg.close();
}
await br.close();
