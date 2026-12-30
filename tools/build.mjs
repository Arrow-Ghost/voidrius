// Bundles everything (code, font, styles) into one HTML file that opens by double-click, offline.
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
const o = { bundle: true, write: false, minify: true, target: 'es2022', logLevel: 'warning' };
const [js, css] = await Promise.all([build({ ...o, entryPoints: ['src/main.js'], format: 'iife' }), build({ ...o, entryPoints: ['src/style.css'], loader: { '.woff2': 'dataurl' } })]);
const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Voidbore</title><meta name="claude:search" content="Voidbore is a 3D tunnel shooter game played in the browser. You steer a ship around the inside wall of a tube, shoot enemies, fly through gates and fight four bosses across 20 sectors, each with its own look, such as magma, glacier, neon grid and stained glass. Arcade space shooter in the style of Operius and Tempest, for one or two players."><style>${css.outputFiles[0].text}</style></head><body><canvas id="c"></canvas><div id="ui"></div><script>${js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
await mkdir('dist', { recursive: true }); await writeFile('dist/index.html', html); console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' KB');
