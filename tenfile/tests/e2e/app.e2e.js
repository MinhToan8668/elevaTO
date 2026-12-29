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
let server, base, browser, F, K, GOI;
const A = '101234567890', B = '107654321090', C = '309876543210';

const { toKhai, CSS, pdfAnh, scan, L } = require('./gia.js');

before(async () => {
  server = http.createServer((req, res) => {
    const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
    fs.readFile(join(ROOT, p), (e, b) => { res.writeHead(e ? 404 : 200, { 'content-type': { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript' }[extname(p)] || 'application/octet-stream' }); res.end(b); });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await pw.chromium.launch(process.env.E2E_CHROME ? { executablePath: process.env.E2E_CHROME } : {});
  const page = await browser.newPage({ viewport: { width: 1170, height: 1655 } }), s = (h, g) => scan(page, h, g);
  const inv = await s(L.invoice('INV-2024-001')), than = await s(L.than()), a = await s(toKhai(A)), giuaTK = await s(toKhai(A, { trang: '2/9' }));
  F = {
    '01 thuong.pdf': pdfAnh([inv, than, a]),
    '02 nguoc.pdf': pdfAnh([await s(L.invoice('INV-9'), 180), await s(toKhai(B, { dau: A, nhanh: '- 2 / 3' }), 180)]),
    '03 ngang.pdf': pdfAnh([await s(toKhai(C), 90)]),
    '04 mot cho.pdf': pdfAnh([await s(toKhai('102223334440', { to: false }))]),
    '05 than.pdf': pdfAnh([than]),
    '06 trung.pdf': pdfAnh([a]),
    '08 hong.pdf': Buffer.from('khong phai pdf'),
    '09 hoa don.pdf': pdfAnh([await s(L.hoaDon('00000123')), than]),
    '10 can doi.pdf': pdfAnh([await s(L.canDoi())]),
  };
  await page.setContent(CSS + toKhai('105556667770')); F['07 chu.pdf'] = await page.pdf({ format: 'A4', scale: 0.6 });
  K = {}; for (const [i, d] of [[1, '20/08/2024'], [2, '21/08/2024'], [3, '22/08/2024']]) K[`kk${i}.pdf`] = pdfAnh([await s(L.kiemKe('KK-000' + i, d))]);
  // 2 trang hóa đơn, packing list, tờ khai 9 trang (chỉ đọc trang đầu và cuối), biên bản lạ
  GOI = pdfAnh([inv, than, await s(L.packing('INV-2024-001')), await s(toKhai(A, { trang: '1/9' })), ...Array(7).fill(giuaTK), await s(toKhai(A, { trang: '9/9' })), await s(L.kiemKe('KK-0009'))]);
  await page.close();
});
after(async () => { await browser?.close(); server?.close(); });

async function mo(url = base, them = {}) {
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1360, height: 900 }, ...them });
  const page = await ctx.newPage(), ngoai = [];
  page.on('pageerror', (e) => { throw e; });
  page.on('dialog', (d) => d.accept());
  page.on('request', (r) => { if (/^http/.test(r.url()) && !r.url().startsWith(base)) ngoai.push(r.url()); });
  page.on('console', (m) => { if (/fake worker/.test(m.text())) ngoai.push(m.text()); });
  await page.goto(url);
  return { ctx, page, ngoai };
}
const xong = (page) => page.waitForFunction(() => files.length && !dangChay, null, { timeout: 100000 });
const up = (o) => Object.entries(o).map(([name, buffer]) => ({ name, mimeType: 'application/pdf', buffer }));
const docs = (page) => page.evaluate(() => { capNhat(); return files.flatMap((r) => r.docs.map((d) => ({ cu: r.ten, tu: d.tu, den: d.den, moi: d.moi, tt: d.tt, chon: d.chon }))); });
const chup = async (page, n) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, n + '.png') }); };
// thư mục giả trong bộ nhớ, cùng giao diện với thư mục thật
const thuMucGia = (page, o) => page.evaluate((o) => {
  const M = new Map(o.map(([n, b]) => [n, Uint8Array.from(atob(b), (c) => c.charCodeAt(0))]));
  const H = (n) => ({ kind: 'file', name: n, getFile: async () => new File([M.get(n)], n), createWritable: async () => { let d; return { write: async (x) => { d = new Uint8Array(await x.arrayBuffer()); }, close: async () => { M.set(n, d); } }; } });
  window.M = M; window.DIR = { async *values() { for (const n of [...M.keys()]) yield H(n); }, removeEntry: async (n) => { M.delete(n); }, getFileHandle: async (n, c) => { if (!M.has(n)) { if (!c?.create) throw new DOMException('', 'NotFoundError'); M.set(n, new Uint8Array()); } return H(n); } };
  window.showDirectoryPicker = async () => DIR;
}, Object.entries(o).map(([n, b]) => [n, b.toString('base64')]));
const tenTrong = (page) => page.evaluate(() => [...M.keys()].sort());

describe('đặt tên file', { concurrency: 3 }, () => {
test('đổi tên hàng loạt: đọc đúng, file chưa chắc không bị đụng, nội dung giữ nguyên', { timeout: 150000 }, async () => {
  const { ctx, page, ngoai } = await mo();
  await thuMucGia(page, F); await page.click('#chonTM'); await xong(page);
  const kq = Object.fromEntries((await docs(page)).map((d) => [d.cu.slice(0, 2), [d.moi, d.tt, d.chon]]));
  assert.deepEqual(kq, {
    '01': ['TKHQ 101234567890.pdf', 'ok', true], '02': ['TKHQ 107654321090.pdf', 'ok', true], '03': ['TKHQ 309876543210.pdf', 'ok', true],
    '04': ['TKHQ 102223334440.pdf', 'xem', false], '05': ['', 'khong', false], '06': ['TKHQ 101234567890 (2).pdf', 'ok', true], '07': ['TKHQ 105556667770.pdf', 'ok', true],
    '08': ['', 'loi', false], '09': ['HD 00000123 05.07.2024.pdf', 'ok', true], '10': ['BCTC 2024 VÍ DỤ.pdf', 'ok', true],
  });
  await chup(page, 'bang');
  await page.getByLabel('Tên mới của 05 than.pdf').fill('Hồ sơ / khác'); await page.getByLabel('Tên mới của 05 than.pdf').blur();
  await page.getByLabel('Số của 04 mot cho.pdf').fill('102223334441');
  await page.click('#doi'); await page.waitForSelector('#bao:not([hidden])');
  assert.match(await page.textContent('#bao'), /Đã đổi tên 9\/9 file/);
  assert.deepEqual(await tenTrong(page), ['08 hong.pdf', 'BCTC 2024 VÍ DỤ.pdf', 'HD 00000123 05.07.2024.pdf', 'Hồ sơ - khác.pdf', 'TKHQ 101234567890 (2).pdf', 'TKHQ 101234567890.pdf', 'TKHQ 102223334441.pdf', 'TKHQ 105556667770.pdf', 'TKHQ 107654321090.pdf', 'TKHQ 309876543210.pdf']);
  const n = await page.evaluate(() => { let s = ''; for (const c of M.get('TKHQ 101234567890.pdf')) s += String.fromCharCode(c); return btoa(s); });
  assert.equal(n, F['01 thuong.pdf'].toString('base64'));
  assert.deepEqual(ngoai, [], 'không được gọi ra ngoài');
  await ctx.close();
});

test('không ghi đè file có sẵn; không xóa được bản cũ thì báo', { timeout: 60000 }, async () => {
  const { ctx, page } = await mo();
  await thuMucGia(page, { 'a.pdf': F['06 trung.pdf'] }); await page.click('#chonTM'); await xong(page);
  await page.evaluate(() => { M.set('TKHQ 101234567890.pdf', new TextEncoder().encode('cu')); });
  await page.click('#doi'); await page.waitForSelector('#bao.loi:not([hidden])');
  assert.match(await page.textContent('#bao'), /đã có file tên này/);
  assert.equal(await page.evaluate(() => new TextDecoder().decode(M.get('TKHQ 101234567890.pdf'))), 'cu');
  await page.evaluate(() => { M.delete('TKHQ 101234567890.pdf'); DIR.removeEntry = async () => { throw new Error('khóa'); }; });
  await page.click('#doi'); await page.waitForFunction(() => /chưa xóa được bản cũ/.test(document.getElementById('bao').textContent));
  await ctx.close();
});

test('loại lạ: xem trước, gán 1 lần → các báo cáo cùng loại nhận theo, mở lại vẫn nhớ', { timeout: 100000 }, async () => {
  const { ctx, page } = await mo();
  await page.setInputFiles('#inFile', up(K)); await xong(page);
  let d = await docs(page); assert.deepEqual(d.map((x) => [x.tt, x.chon]), Array(3).fill(['khong', false]), 'chưa gán thì không tự đổi tên');
  await page.locator('button', { hasText: 'Xem và đặt tên' }).first().click();
  await page.waitForFunction(() => document.getElementById('trAnh').naturalWidth > 500);
  await page.fill('#fTen', 'Biên bản kiểm kê'); await page.fill('#fMa', 'KIEMKE'); await page.fill('#fMau', '{loai}_{so}_{ngay:yyyymmdd}');
  await chup(page, 'xem');
  assert.equal(await page.textContent('#fKq'), 'KIEMKE_KK-0001_20240820.pdf');
  assert.equal(await page.textContent('#fLuu'), 'Lưu và áp dụng cho 3 báo cáo');
  await page.click('#fLuu');
  d = await docs(page); assert.deepEqual(d.map((x) => x.moi), ['KIEMKE_KK-0001_20240820.pdf', 'KIEMKE_KK-0002_20240821.pdf', 'KIEMKE_KK-0003_20240822.pdf']);
  await page.reload(); await page.setInputFiles('#inFile', up({ 'moi.pdf': K['kk2.pdf'] })); await xong(page);
  d = await docs(page); assert.deepEqual([d[0].moi, d[0].tt, d[0].chon], ['KIEMKE_KK-0002_20240821.pdf', 'ok', true]);
  // cú pháp tự đặt, lưu và áp cho mọi loại; xuất rồi nhập lại thiết lập
  await page.click('#tab2'); await page.fill('#cpMoi', '{stt:3}. {loai} {so}'); await page.fill('#cpMoi', '{sai}'); await page.click('#cpThem'); assert.match(await page.textContent('#bao'), /chưa đúng/);
  await page.fill('#cpMoi', '{ngay:yyyy}-{loai}-{so}'); await page.click('#cpThem'); await chup(page, 'loai');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#xuat')]); const tl = fs.readFileSync(await dl.path());
  await page.click('#tab1'); await page.selectOption('#chung', '{ngay:yyyy}-{loai}-{so}');
  assert.equal((await docs(page))[0].moi, '2024-KIEMKE-KK-0002.pdf');
  await page.click('#tab2'); await page.click('#goc'); assert.equal((await docs(page))[0].tt, 'khong');
  await page.setInputFiles('#inTL', { name: 'x.json', mimeType: 'application/json', buffer: tl }); await page.waitForFunction(() => /Đã nhập/.test(document.getElementById('bao').textContent));
  assert.equal((await docs(page))[0].moi, 'KIEMKE_KK-0002_20240821.pdf');
  await ctx.close();
});

test('1 file nhiều loại: lấy tên ưu tiên, tách, ghép, sửa chỗ tách bằng tay', { timeout: 100000 }, async () => {
  const { ctx, page } = await mo();
  await thuMucGia(page, { 'goi.pdf': GOI }); await page.click('#chonTM'); await xong(page);
  assert.deepEqual((await docs(page)).map((d) => d.moi), ['TKHQ 101234567890.pdf']);
  await page.selectOption('#cach', 'tach'); await xong(page);
  let d = await docs(page);
  assert.deepEqual(d.map((x) => [x.tu, x.den, x.moi.replace(/ 20.08.*/, ''), x.tt]), [[1, 2, 'INV INV-2024-001.pdf', 'ok'], [3, 3, 'PL INV-2024-001.pdf', 'ok'], [4, 12, 'TKHQ 101234567890.pdf', 'ok'], [13, 13, 'BBKKTS KK-0009', 'khong']]);
  assert.ok(await page.evaluate(() => files[0].pages.filter((p) => p && !p.bo).length) <= 9, 'phải bỏ qua phần lớn trang giữa của tờ khai');
  await chup(page, 'tach');
  await page.selectOption('#cach', 'ghep');
  d = await docs(page); assert.deepEqual([d.length, d[0].moi, d[0].chon], [1, 'INV INV-2024-001 + PL INV-2024-001 + TKHQ 101234567890.pdf', false]);
  await page.selectOption('#cach', 'tach');
  await page.locator('button', { hasText: 'Xem và đặt tên' }).first().click(); await page.click('#trSau');
  await page.click('text=Tách từ trang 2'); assert.equal((await docs(page)).length, 5);
  await page.click('text=Gộp với phần trước'); assert.equal((await docs(page)).length, 4);
  await page.click('#dong'); await page.click('#doi'); await page.waitForSelector('#bao:not([hidden])');
  assert.match(await page.textContent('#bao'), /3\/3 file.*file gốc vẫn còn/);
  assert.deepEqual(await tenTrong(page), ['INV INV-2024-001.pdf', 'PL INV-2024-001.pdf', 'TKHQ 101234567890.pdf', 'goi.pdf']);
  assert.deepEqual(await page.evaluate(async () => Promise.all(['INV INV-2024-001.pdf', 'TKHQ 101234567890.pdf', 'goi.pdf'].map(async (n) => (await PDFLib.PDFDocument.load(M.get(n))).getPageCount()))), [2, 9, 13]);
  await ctx.close();
});

test('chọn file → tải ZIP', { timeout: 60000 }, async () => {
  const { ctx, page } = await mo();
  await page.setInputFiles('#inFile', up({ 'x.pdf': F['06 trung.pdf'], 'y.pdf': F['10 can doi.pdf'] })); await xong(page);
  assert.equal(await page.isVisible('#doi'), false);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#zip')]);
  const z = await require('../../vendor/jszip.min.js').loadAsync(fs.readFileSync(await dl.path()));
  assert.deepEqual(Object.keys(z.files).sort(), ['BCTC 2024 VÍ DỤ.pdf', 'TKHQ 101234567890.pdf']);
  await ctx.close();
});

test('bản 1 file mở bằng file://, không mạng: đổi tên 40 file', { timeout: 150000 }, async () => {
  const tam = fs.mkdtempSync(join(require('node:os').tmpdir(), 'tenfile-')), out = join(tam, 'DatTen_HoSo.html');
  require('node:child_process').execFileSync(process.execPath, [join(ROOT, 'build.mjs'), out]);
  const { ctx, page, ngoai } = await mo('file://' + out, { offline: true });
  assert.equal(await page.evaluate(() => typeof showDirectoryPicker), 'function');
  const m = ['06 trung.pdf', '03 ngang.pdf', '07 chu.pdf', '10 can doi.pdf'].map((n) => F[n]);
  await thuMucGia(page, Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`scan${String(i).padStart(2, '0')}.pdf`, m[i % 4]])));
  await page.click('#chonTM'); await xong(page); await page.click('#doi'); await page.waitForSelector('#bao:not([hidden])');
  assert.match(await page.textContent('#bao'), /Đã đổi tên 40\/40 file/);
  const ten = await tenTrong(page); assert.equal(ten.length, 40); assert.ok(ten.every((n) => /^(TKHQ \d{12}|BCTC 2024 VÍ DỤ)( \(\d+\))?\.pdf$/.test(n)), ten.join());
  assert.deepEqual(ngoai, []);
  await ctx.close(); fs.rmSync(tam, { recursive: true });
});
});
