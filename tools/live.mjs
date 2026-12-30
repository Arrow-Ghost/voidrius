// Smoke test of a deployed copy. usage: node tools/live.mjs <url> <screenshot>
import puppeteer from 'puppeteer-core';
const [url, shot] = process.argv.slice(2), br = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: { width: 1280, height: 720 } });
const pg = await br.newPage(), errs = []; pg.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push(m.text().slice(0, 300))); pg.on('pageerror', (e) => errs.push(e.stack));
pg.on('response', (x) => x.status() >= 400 && errs.push(x.status() + ' ' + x.url()));
const r = await pg.goto(url); await pg.waitForSelector('.item'); console.log(r.status(), await pg.title(), 'debug hook off:', await pg.evaluate(() => !window.vb)); await new Promise((r) => setTimeout(r, 1000));
await pg.keyboard.press('Enter'); await pg.keyboard.down('Space'); await new Promise((r) => setTimeout(r, 6000)); await pg.screenshot({ path: shot }); console.log('screen:', await pg.evaluate(() => [document.getElementById('screen').className || 'playing', document.getElementById('h-name').textContent, document.getElementById('h-score').textContent].join(' / '))); console.log(errs.join('\n') || 'no errors'); await br.close();
