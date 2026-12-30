// Portraits of every enemy and boss, lit like the game. usage: node tools/foes.mjs <out.png> [sector]
import puppeteer from 'puppeteer-core'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
const [out, sec = '5'] = process.argv.slice(2);
const br = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: { width: 1600, height: 900 } });
const pg = await br.newPage(), errs = []; pg.on('console', (m) => ['error', 'warn'].includes(m.type()) && errs.push(m.text().slice(0, 900))); pg.on('pageerror', (e) => errs.push(e.stack));
await pg.goto(pathToFileURL(resolve('dist/index.html')).href + '#dev'); await pg.waitForFunction('window.vb');
console.log(await pg.evaluate((s) => {
  window.requestAnimationFrame = () => 0; vb.act('set', ['quality', 'high']); vb.start(s); vb.advance(0.05); document.getElementById('ui').style.display = 'none';
  vb.view.frame = () => {}; const V = vb.view, S = new V.scene.constructor(), info = {}; S.environment = V.scene.environment; S.background = V.scene.fog.color.clone().multiplyScalar(0.6); S.add(V.hemi, V.sun);
  const names = ['ufo', 'cube', 'twister', 'invader', 'seeker', 'saucer', 'mother', 'core'], M = V.pool.ufo.hull.matrix.constructor, C = V.colE.constructor;
  names.forEach((k, i) => { const P = V.pool[k], big = i > 4, x = big ? (i - 6) * 9 : (i - 2) * 4.6, y = big ? -3.6 : 3.4, tilt = k === 'saucer' ? 0.75 : k === 'cube' || k === 'twister' || k === 'core' ? 0.15 : 0.42, a = new M().makeRotationX(tilt), b = new M().makeRotationY(k === 'saucer' ? 0.3 : 0.45); a.multiply(b).setPosition(x, y, 0);
    for (const [m, col] of [[P.hull, new C(1, 1, 1)], [P.glow, V.colE.clone().multiplyScalar(2.3)]]) { m.setMatrixAt(0, a); m.setColorAt(0, col); m.count = 1; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; S.add(m); } info[k] = Math.round((P.hull.geometry.attributes.position.count + P.glow.geometry.attributes.position.count) / 3); });
  const cam = V.cam.clone(); cam.fov = 40; cam.aspect = 16 / 9; cam.position.set(0, 0, 22); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const rp = V.post.c.passes[0]; rp.scene = S; rp.camera = cam; V.post.u.uFlash.value.set(0, 0, 0); V.post.render(0.016, 1); return 'triangles ' + JSON.stringify(info);
}, +sec)); await pg.screenshot({ path: out }); console.log(errs.length ? errs.join('\n') : 'no console errors'); await br.close();
