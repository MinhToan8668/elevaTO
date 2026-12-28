// E2E: OCR thật trong Chromium trên PDF scan giả (số giả, có nghiêng, nhiễu, trắng đen như máy MFP).
//   cd tenfile && npm run e2e      (E2E_SHOTS=/thư/mục để chụp màn hình)
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const { join, extname, normalize } = require('node:path');
const { execSync } = require('node:child_process');
const ROOT = join(__dirname, '../..');
const SHOTS = process.env.E2E_SHOTS || '';
let pw; try { pw = require('playwright'); } catch (e) { pw = require(join(execSync('npm root -g').toString().trim(), 'playwright')); }
let server, base, browser, F;

const toKhai = (so, { dau = so, nhanh = '', to = true, trang = '1/3' } = {}) => `<div style="position:relative">
<span style="float:right">${trang}</span>&lt;IMP&gt;<h2 style="margin:6px 0 6px 130px;font-size:21px">Tờ khai hàng hóa nhập khẩu (thông báo kết quả phân luồng)</h2>
${to ? `<div style="position:absolute;right:0;top:62px;font:44px Arial">${so.slice(1, 11)}</div>` : ''}
<div>Số tờ khai <b class="m" style="margin:0 40px;font-size:21px">${so}</b> Số tờ khai đầu tiên <span class="m" style="margin-left:20px">${dau} ${nhanh}</span></div>
<div>Số tờ khai tạm nhập tái xuất tương ứng</div><div>Mã phân loại kiểm tra <span class="m">2</span> &nbsp; Mã loại hình <span class="m">A11 2 [4]</span> &nbsp; Mã số hàng hóa đại diện của tờ khai <span class="m">8421</span></div>
<div>Ngày đăng ký <span class="m">18/07/2024 15:00:42</span></div><hr><div>Người nhập khẩu</div><div>&emsp;Mã <span class="m">0300000001</span></div><div>&emsp;Tên <span class="m">CONG TY TNHH VI DU</span></div>
<div>&emsp;Địa chỉ <span class="m">KCN Vi Du, Duong So 1, Tinh Mau, Viet Nam</span></div><hr><div>Người xuất khẩu</div><div>&emsp;Tên <span class="m">EXAMPLE TRADING CO LTD</span></div></div>`;
const hoaDon = '<h1>COMMERCIAL INVOICE</h1><p>No. INV-2024-001 &nbsp; Date 01/07/2024</p><p>Account 101112131415 &nbsp; Tax code 0300000001</p>' + '<p>Automotive filter parts, 120 PCS, unit price 15.00 USD, amount 1,800.00 USD</p>'.repeat(9);
const CSS = '<style>body{margin:0;width:1170px;padding:60px 70px;box-sizing:border-box;background:#fff;font:20px/1.55 Tahoma,"DejaVu Sans",sans-serif}.m{font-family:"Courier New","Liberation Mono",monospace}</style>';

// PDF tối thiểu, mỗi trang 1 ảnh JPEG
function pdfAnh(anh) {
  const p = [], off = []; let len = 0;
  const w = (b) => { b = Buffer.isBuffer(b) ? b : Buffer.from(b, 'latin1'); p.push(b); len += b.length; };
  const obj = (n, f) => { off[n] = len; w(`${n} 0 obj\n`); f(); w('\nendobj\n'); };
  w('%PDF-1.4\n');
  obj(1, () => w('<</Type/Catalog/Pages 2 0 R>>'));
  obj(2, () => w(`<</Type/Pages/Count ${anh.length}/Kids[${anh.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`));
  anh.forEach((a, i) => {
    const n = 3 + i * 3, W = a.w > a.h ? 842 : 595, H = a.w > a.h ? 595 : 842, c = `q ${W} 0 0 ${H} 0 0 cm /I Do Q`;
    obj(n, () => w(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`));
    obj(n + 1, () => { w(`<</Type/XObject/Subtype/Image/Width ${a.w}/Height ${a.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${a.b.length}>>stream\n`); w(a.b); w('\nendstream'); });
    obj(n + 2, () => w(`<</Length ${c.length}>>stream\n${c}\nendstream`));
  });
  const x = len; w(`xref\n0 ${off.length}\n0000000000 65535 f \n` + off.slice(1).map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer<</Size ${off.length}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return Buffer.concat(p);
}
async function scan(page, html, goc = 0) {
  await page.setContent(CSS + html);
  const png = (await page.screenshot({ clip: { x: 0, y: 0, width: 1170, height: 1655 } })).toString('base64');
  return page.evaluate(async ([png, goc]) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + png; await im.decode();
    const k = 1.4, W = im.width * k, H = im.height * k, n = goc % 180 !== 0, c = document.createElement('canvas');
    c.width = n ? H : W; c.height = n ? W : H;
    const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.translate(c.width / 2, c.height / 2); x.rotate((goc + 0.5) * Math.PI / 180); x.drawImage(im, -W / 2, -H / 2, W, H);
    const d = x.getImageData(0, 0, c.width, c.height); let s = 7;
    for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; let v = d.data[i] + (s % 121) - 60 > 140 ? 255 : 0; if (s % 1500 === 0) v = 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; }
    x.putImageData(d, 0, 0);
    return { w: c.width, h: c.height, b: c.toDataURL('image/jpeg', 0.8).split(',')[1] };
  }, [png, goc]).then((r) => ({ ...r, b: Buffer.from(r.b, 'base64') }));
}

before(async () => {
  server = http.createServer((req, res) => {
    const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
    fs.readFile(join(ROOT, p), (e, b) => { res.writeHead(e ? 404 : 200, { 'content-type': { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript' }[extname(p)] || 'application/octet-stream' }); res.end(b); });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await pw.chromium.launch(process.env.E2E_CHROME ? { executablePath: process.env.E2E_CHROME } : {});
  const page = await browser.newPage({ viewport: { width: 1170, height: 1655 } });
  const A = '101234567890', B = '107654321090', C = '309876543210';
  const inv = await scan(page, hoaDon), a = await scan(page, toKhai(A));
  F = {
    '01 thuong.pdf': pdfAnh([inv, inv, a]),
    '02 nguoc.pdf': pdfAnh([await scan(page, hoaDon, 180), await scan(page, toKhai(B, { dau: A, nhanh: '- 2 / 3' }), 180)]),
    '03 ngang.pdf': pdfAnh([await scan(page, toKhai(C), 90)]),
    '04 mot cho.pdf': pdfAnh([await scan(page, toKhai('102223334440', { to: false }))]),
    '05 khong co.pdf': pdfAnh([inv]),
    '06 trung.pdf': pdfAnh([a]),
  };
  await page.setContent(CSS + toKhai('105556667770')); F['07 chu.pdf'] = await page.pdf({ format: 'A4', scale: 0.6 });
  F['08 hong.pdf'] = Buffer.from('khong phai pdf');
  F.gop = pdfAnh([a, inv, await scan(page, toKhai(C))]);
  await page.close();
});
after(async () => { await browser?.close(); server?.close(); });

async function mo() {
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1360, height: 900 } });
  const page = await ctx.newPage(), ngoai = [];
  page.on('pageerror', (e) => { throw e; });
  page.on('request', (r) => { if (!/^(blob|data):/.test(r.url()) && !r.url().startsWith(base)) ngoai.push(r.url()); });
  await page.goto(base);
  return { ctx, page, ngoai };
}
const xong = (page) => page.waitForFunction(() => rows.length && !dangChay, null, { timeout: 240000 });
const ds = (names) => names.map((name) => ({ name, mimeType: 'application/pdf', buffer: F[name] }));
const THUONG = () => Object.keys(F).filter((n) => /^\d/.test(n));

describe('đặt tên file', { concurrency: 4 }, () => {
test('đổi tên trong thư mục: đọc đúng, file chưa chắc không bị đụng, nội dung giữ nguyên', { timeout: 300000 }, async () => {
  const { ctx, page, ngoai } = await mo();
  await page.evaluate(async (fs) => {
    const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('scan', { create: true });
    for (const [n, b] of fs) { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(Uint8Array.from(atob(b), (c) => c.charCodeAt(0))); await w.close(); }
    window.showDirectoryPicker = async () => d; window.DIR = d;
  }, THUONG().map((n) => [n, F[n].toString('base64')]));
  await page.click('#chonTM'); await xong(page);
  const kq = await page.evaluate(() => Object.fromEntries(rows.map((r) => [r.ten.slice(0, 2), [r.so, r.tt, r.trang, r.moi, r.chon]])));
  assert.deepEqual(kq['01'], ['101234567890', 'ok', 3, 'TKHQ 101234567890.pdf', true]);
  assert.deepEqual(kq['02'], ['107654321090', 'ok', 2, 'TKHQ 107654321090.pdf', true]);
  assert.deepEqual(kq['03'], ['309876543210', 'ok', 1, 'TKHQ 309876543210.pdf', true]);
  assert.deepEqual(kq['04'], ['102223334440', 'xem', 1, 'TKHQ 102223334440.pdf', false]);
  assert.deepEqual(kq['05'].slice(0, 2), ['', 'khong']);
  assert.deepEqual(kq['06'], ['101234567890', 'ok', 1, 'TKHQ 101234567890 (2).pdf', true]);
  assert.deepEqual(kq['07'].slice(0, 2), ['105556667770', 'ok']);
  assert.equal(kq['08'][1], 'loi');
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'tenfile.png'), fullPage: true });

  await page.locator('tr', { hasText: '05 khong co.pdf' }).locator('input.so').fill('101010101010');
  await page.click('#doi'); await page.waitForSelector('#bao:not([hidden])');
  assert.match(await page.textContent('#bao'), /Đã đổi tên 6\/6 file/);
  const con = await page.evaluate(async () => { const o = {}; for await (const h of DIR.values()) { const u = new Uint8Array(await (await h.getFile()).arrayBuffer()); let s = ''; for (const c of u) s += String.fromCharCode(c); o[h.name] = btoa(s); } return o; });
  assert.deepEqual(Object.keys(con).sort(), ['04 mot cho.pdf', '08 hong.pdf', 'TKHQ 101010101010.pdf', 'TKHQ 101234567890 (2).pdf', 'TKHQ 101234567890.pdf', 'TKHQ 105556667770.pdf', 'TKHQ 107654321090.pdf', 'TKHQ 309876543210.pdf']);
  assert.equal(con['TKHQ 101234567890.pdf'], F['01 thuong.pdf'].toString('base64'));
  assert.deepEqual(ngoai, [], 'không được gọi ra ngoài');
  await ctx.close();
});

test('không ghi đè file có sẵn; không xóa được bản cũ thì báo', { timeout: 120000 }, async () => {
  const { ctx, page } = await mo();
  await page.evaluate(async (b) => {
    const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('x', { create: true });
    const w = await (await d.getFileHandle('a.pdf', { create: true })).createWritable(); await w.write(Uint8Array.from(atob(b), (c) => c.charCodeAt(0))); await w.close();
    window.showDirectoryPicker = async () => d; window.DIR = d;
  }, F['06 trung.pdf'].toString('base64'));
  await page.click('#chonTM'); await xong(page);
  await page.evaluate(async () => { const w = await (await DIR.getFileHandle('TKHQ 101234567890.pdf', { create: true })).createWritable(); await w.write('cu'); await w.close(); });
  await page.click('#doi'); await page.waitForSelector('#bao.loi:not([hidden])');
  assert.match(await page.textContent('#bao'), /đã có file tên này/);
  assert.equal(await page.evaluate(async () => (await (await DIR.getFileHandle('TKHQ 101234567890.pdf')).getFile()).text()), 'cu');
  await page.evaluate(async () => { await DIR.removeEntry('TKHQ 101234567890.pdf'); DIR.removeEntry = async () => { throw new Error('khóa'); }; });
  await page.click('#doi');
  await page.waitForFunction(() => /chưa xóa được bản cũ/.test(document.getElementById('bao').textContent));
  await ctx.close();
});

test('chọn file → tải ZIP; file gộp nhiều tờ khai; đổi mẫu tên', { timeout: 240000 }, async () => {
  const { ctx, page } = await mo();
  await page.check('#docHet');
  await page.setInputFiles('#inFile', [{ name: 'gop.pdf', mimeType: 'application/pdf', buffer: F.gop }, ...ds(['06 trung.pdf'])]);
  await xong(page);
  assert.equal(await page.isVisible('#doi'), false);
  await page.fill('#mau', 'TKHQ_{so}');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#zip')]);
  const z = await require('../../vendor/jszip.min.js').loadAsync(fs.readFileSync(await dl.path()));
  assert.deepEqual(Object.keys(z.files).sort(), ['TKHQ_101234567890, 309876543210.pdf', 'TKHQ_101234567890.pdf']);
  await ctx.close();
});

test('bản 1 file mở bằng file://, không mạng: đổi tên hàng loạt 40 file', { timeout: 200000 }, async () => {
  const tam = fs.mkdtempSync(join(require('node:os').tmpdir(), 'tenfile-')), out = join(tam, 'DatTen_TKHQ.html');
  require('node:child_process').execFileSync(process.execPath, [join(ROOT, 'build.mjs'), out]);
  const ctx = await browser.newContext({ offline: true }), page = await ctx.newPage(), ngoai = [];
  page.on('request', (r) => { if (/^http/.test(r.url())) ngoai.push(r.url()); });
  page.on('console', (m) => { if (/fake worker/.test(m.text())) ngoai.push(m.text()); });
  await page.goto('file://' + out);
  assert.equal(await page.evaluate(() => typeof showDirectoryPicker), 'function');
  // file:// không có OPFS → thư mục giả trong bộ nhớ, cùng giao diện
  await page.evaluate((fs) => {
    const M = new Map(), H = (n) => ({ kind: 'file', name: n, getFile: async () => new File([M.get(n)], n), createWritable: async () => { let d; return { write: async (x) => { d = await x.arrayBuffer(); }, close: async () => { M.set(n, d); } }; } });
    for (let i = 0; i < 40; i++) M.set(`scan${String(i).padStart(2, '0')}.pdf`, Uint8Array.from(atob(fs[i % fs.length]), (c) => c.charCodeAt(0)));
    window.M = M;
    window.showDirectoryPicker = async () => ({ async *values() { for (const n of [...M.keys()]) yield H(n); }, removeEntry: async (n) => { M.delete(n); },
      getFileHandle: async (n, o) => { if (!M.has(n)) { if (!o?.create) throw new DOMException('', 'NotFoundError'); M.set(n, new Uint8Array()); } return H(n); } });
  }, ['06 trung.pdf', '03 ngang.pdf', '07 chu.pdf'].map((n) => F[n].toString('base64')));
  await page.click('#chonTM'); await xong(page);
  await page.click('#doi'); await page.waitForSelector('#bao:not([hidden])');
  assert.match(await page.textContent('#bao'), /Đã đổi tên 40\/40 file/);
  const ten = await page.evaluate(() => [...M.keys()]);
  assert.equal(ten.length, 40); assert.ok(ten.every((n) => /^TKHQ \d{12}( \(\d+\))?\.pdf$/.test(n)), ten.join());
  assert.deepEqual(ngoai, []);
  await ctx.close(); fs.rmSync(tam, { recursive: true });
});
});
