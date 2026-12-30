// Times one frame with parts switched off. usage: node tools/prof.mjs [sector] [quality]
import puppeteer from 'puppeteer-core'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
const [sec = '2', q = 'high'] = process.argv.slice(2);
const br = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: { width: 1280, height: 720 } });
const pg = await br.newPage(); await pg.goto(pathToFileURL(resolve('dist/index.html')).href + '#dev'); await pg.waitForFunction('window.vb');
console.log(JSON.stringify(await pg.evaluate(async (s, q) => {
  vb.act('set', ['quality', q]); vb.start(s); vb.sim.god = true; vb.skip(6); const V = vb.view, G = V.r.getContext(), px = new Uint8Array(4), sync = () => G.readPixels(0, 0, 1, 1, G.RGBA, G.UNSIGNED_BYTE, px); window.requestAnimationFrame = () => 0;
  await new Promise((r) => setTimeout(r, 1500)); const out = {}; const T = (n) => { for (let i = 0; i < 4; i++) { vb.advance(1e-4); sync(); } const t = performance.now(); for (let i = 0; i < 24; i++) { vb.advance(1e-4); sync(); } out[n] = +((performance.now() - t) / 24).toFixed(1); };
  T('all'); V.post.bloom.enabled = false; T('noBloom'); V.post.bloom.enabled = true; V.tA.visible = false; T('noTube'); V.tA.visible = true; V.air.mesh.visible = false; V.sparks.mesh.visible = false; T('noParticles');
  const ms = V.post.c.renderTarget1.samples; V.scene.visible = false; T('emptyScene'); V.post.bloom.enabled = false; T('emptyNoBloom'); return { sec: s, q, ms, ...out };
}, +sec, q))); await br.close();
