// Gói tool thành 1 file HTML chạy offline: node build.mjs [file ra]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const R = dirname(fileURLToPath(import.meta.url)), out = resolve(process.argv[2] || join(R, 'dist/DatTen_TKHQ.html'));
const NHUNG = ['pdf.worker.min.js', 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js', 'eng.traineddata.gz'];
const goi = Object.fromEntries(NHUNG.map((f) => [f, readFileSync(join(R, 'vendor', f)).toString('base64')]));
const html = readFileSync(join(R, 'index.html'), 'utf8')
  .replace(/<script src="([^"?]+)[^"]*"><\/script>/g, (_, f) => `<script>${readFileSync(join(R, f), 'utf8').replace(/<\/script/gi, '<\\/script')}</script>`)
  .replace("<script>\n'use strict';", () => `<script>window.GOI=${JSON.stringify(goi)};</script>\n<script>\n'use strict';`);
if (/<script src=/.test(html) || !html.includes('window.GOI={')) throw new Error('Gói thiếu tệp');
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, html);
console.log(out, (html.length / 1e6).toFixed(1) + ' MB');
