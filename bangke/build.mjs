// Đóng gói thành MỘT file HTML tự chứa (nhúng thư viện Excel) để gửi cho team: mở bằng Chrome/Edge là chạy,
// không cần mạng (trừ khi dùng AI Gemini).   node build.mjs  →  dist/BangKe_GiaiNgan.html
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const here = (p) => new URL(p, import.meta.url);
let html = readFileSync(here('index.html'), 'utf8');
const lib = readFileSync(here('vendor/xlsx-js-style.bundle.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const tags = /<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/xlsx-js-style@1\.2\.0\/dist\/xlsx\.bundle\.js"><\/script>\n<script>window\.XLSX \|\| document\.write\([^\n]*\);<\/script>/;
if (!tags.test(html)) throw new Error('Không thấy thẻ nạp thư viện Excel trong index.html');
html = html.replace(tags, () => `<script>/* xlsx-js-style 1.2.0 — Apache-2.0 */\n${lib}\n</script>`);
// thư viện đọc/ghi Word (.docx) cho phần soạn KUNN & PDGN
const zipLib = readFileSync(here('vendor/jszip.min.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const zipTags = /<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/jszip@3\.10\.1\/dist\/jszip\.min\.js"><\/script>\n<script>window\.JSZip \|\| document\.write\([^\n]*\);<\/script>/;
if (!zipTags.test(html)) throw new Error('Không thấy thẻ nạp JSZip trong index.html');
html = html.replace(zipTags, () => `<script>/* JSZip 3.10.1 — MIT */\n${zipLib}\n</script>`);
// bộ đọc PDF (xem hóa đơn PDF bên cạnh bảng kê, khoanh chỗ cần xem) — nhúng để chạy không cần mạng
const pdfLibTxt = readFileSync(here('vendor/pdf.min.js'), 'utf8'), pdfWk = readFileSync(here('vendor/pdf.worker.min.js'), 'utf8');
if (/<\/script/i.test(pdfLibTxt + pdfWk)) throw new Error('pdf.js có chuỗi </script — không nhúng được');
const endBody = html.lastIndexOf('</body>'); if (endBody < 0) throw new Error('Không thấy </body>');
html = html.slice(0, endBody) + `<script type="text/plain" id="pdfjs-lib">/* pdf.js 3.11.174 — Apache-2.0 */\n${pdfLibTxt}</script>\n<script type="text/plain" id="pdfjs-worker">${pdfWk}</script>\n` + html.slice(endBody);
mkdirSync(here('dist/'), { recursive: true });
writeFileSync(here('dist/BangKe_GiaiNgan.html'), html);
console.log('dist/BangKe_GiaiNgan.html', (html.length / 1024).toFixed(0) + ' KB');
