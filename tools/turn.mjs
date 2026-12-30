// Measures how the ship moves on screen in a turn: rise and fall, and sudden tilt changes. usage: node tools/turn.mjs [html] [sectors]
import puppeteer from 'puppeteer-core'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
const [file = 'dist/index.html', list = '1,7,5,4'] = process.argv.slice(2);
const br = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: { width: 960, height: 540 } });
const pg = await br.newPage(); await pg.goto(pathToFileURL(resolve(file)).href + '#dev'); await pg.waitForFunction('window.vb');
for (const s of list.split(',').map(Number)) console.log(file, JSON.stringify(await pg.evaluate((s) => {
  window.requestAnimationFrame = () => 0; vb.act('set', ['quality', 'low']); vb.start(s); const S = vb.sim, V = vb.view, dt = 1 / 60; S.god = true; S.wave = () => {}; S.addPillar = () => {}; V.shakeOn = 0; V.post.render = () => {}; let x = 0; const g = V.ships[0], out = []; const step = () => { S.players[0].inv = 0; S.step(dt, [{ x, fire: false }]); S.events.length = 0; V.frame(S, dt, dt); const p = g.position.clone().project(V.cam), up = g.position.clone().set(0, 1, 0).applyQuaternion(g.quaternion).add(g.position).project(V.cam); out.push([p.x * 480, p.y * 270, Math.atan2((up.x - p.x) * 480, (up.y - p.y) * 270) * 57.3]); };
  for (let i = 0; i < 60; i++) step(); const y0 = out.at(-1)[1]; out.length = 0; for (const [dir, n] of [[1, 90], [0, 40], [-1, 90], [0, 40], [1, 12], [0, 20]]) { x = dir; for (let i = 0; i < n; i++) step(); }
  const y = out.map((o) => o[1] - y0), dt2 = out.slice(1).map((o, i) => Math.abs(o[2] - out[i][2])), jerk = y.slice(2).map((v, i) => Math.abs(v - 2 * y[i + 1] + y[i]));
  return { sector: s, risePx: +Math.max(...y).toFixed(1), dipPx: +Math.min(...y).toFixed(1), jerkPx: +Math.max(...jerk).toFixed(2), tiltStepDeg: +Math.max(...dt2).toFixed(1), sidePx: +Math.max(...out.map((o) => Math.abs(o[0]))).toFixed(0) };
}, s))); await br.close();
