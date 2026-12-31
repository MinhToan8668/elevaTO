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
let server, base, browser, F, K, GOI, LCB, NGO, HD2, NB, TKPL, TT;
const LC = '9990011500143', BL = 'ABCDEF261123429D';
const A = '101234567890', B = '107654321090', C = '309876543210';

const { toKhai, CSS, pdfAnh, scan, L } = require('./gia.js');

before(async () => {
  server = http.createServer((req, res) => {
    const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
    fs.readFile(join(ROOT, p), (e, b) => { res.writeHead(e ? 404 : 200, { 'content-type': { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' }[extname(p)] || 'application/octet-stream' }); res.end(b); });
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
  const m = (h) => scan(page, h, 0, true), bill = await m(L.bill(BL, LC));
  LCB = {
    'a bo.pdf': pdfAnh([await s(L.thu(LC, 'USD 75,000.00')), await m(L.invLc('26AB0311111C', LC, 'USD75,000.00')), await s(L.plLc('26AB0311111C', LC)), bill]),
    'b tb.pdf': pdfAnh([await m(L.tb(LC, '9990015200250', 'USD 75,000.00'))]), 'c xngd.pdf': pdfAnh([await s(L.xngd(LC, 'USD 75,000.00'))]),
    'd bill.pdf': pdfAnh([bill]), 'e Bill 88,000.50 USD.pdf': pdfAnh([await m(L.bill('ABCDEF261199999D', LC))]),
  };
  NGO = {
    'a vang.pdf': pdfAnh([await m(L.invTo('EX-26101', LC, { nen: '#ffff00' }))]), 'b xam.pdf': pdfAnh([await m(L.invTo('EX-26102', LC, { nen: '#a6a6a6' }))]),
    'c moc.pdf': pdfAnh([await m(L.invTo('EX-26103', LC, { moc: true }))]), 'd hai trang.pdf': pdfAnh([await m(L.invTo('EX-26104', LC, { tong: '' })), await m('<table border=1 cellspacing=0 cellpadding=6 style="width:100%;font-size:18px"><tr><td>Axle<td>10<td>5,000.00<tr><td>TOTAL:<td>170<td>USD 65,000.00</table>')]),
    'f cong trang.pdf': pdfAnh([await m(L.invTo('EX-26106', LC, { tong: '' }) + '<p>Sub total: USD 60,000.00</p>'), await m('<p>Axle, 10 PCS, 5,000.00</p>'.repeat(3) + '<p>TOTAL AMOUNT: USD 75,000.00</p>')]),
    'e khong tong.pdf': pdfAnh([await m(L.invTo('EX-26105', LC, { tong: '' }))]),
  };
  NB = { 'a cltf.pdf': pdfAnh([await m(L.cltf('23/12/2026'))]), 'b dnlc.pdf': pdfAnh([await m(L.dnlc('VD/HT001-26'))]), 'c pdlc.pdf': pdfAnh([await m(L.pdlc()), await s(L.than())]) };
  const LT = 'THANH TOÁN BỘ CHỨNG TỪ THEO LC GỬI ĐI', ttt = [[LT, '9990011500713', 'USD 48,215.30'], [LT, '9990011500714', 'USD 41,200.50'], [LT, '9990011500715', 'USD 52,310.75'], ['PHÁT HÀNH LC', '9990011500716', 'USD 63,120.40']];
  TT = {}; for (const [i, x] of ttt.entries()) TT[`t${i + 1}.pdf`] = pdfAnh([await s(L.xntt(...x))]); for (const [i, x] of ['VD-24680', 'VD-13579'].entries()) TT[`v${i + 1}.pdf`] = pdfAnh([await s(L.cv(x))]);
  TKPL = pdfAnh([a, await s(L.packing('X-1'))]);
  HD2 = pdfAnh([await s(L.hoaDon('00000123')), await s(L.packing('X-1'))]);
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
    '08': ['', 'loi', false], '09': ['HĐ GTGT 00000123 05.07.2024.pdf', 'ok', true], '10': ['BCTC 2024 VÍ DỤ.pdf', 'ok', true],
  });
  await chup(page, 'bang');
  await page.getByLabel('Tên mới của 05 than.pdf').fill('Hồ sơ / khác'); await page.getByLabel('Tên mới của 05 than.pdf').blur();
  await page.getByLabel('Số của 04 mot cho.pdf').fill('102223334441');
  await page.click('#doi'); await page.waitForSelector('#bao:not([hidden])');
  assert.match(await page.textContent('#bao'), /Đã đổi tên 9\/9 file/);
  assert.deepEqual(await tenTrong(page), ['08 hong.pdf', 'BCTC 2024 VÍ DỤ.pdf', 'HĐ GTGT 00000123 05.07.2024.pdf', 'Hồ sơ - khác.pdf', 'TKHQ 101234567890 (2).pdf', 'TKHQ 101234567890.pdf', 'TKHQ 102223334441.pdf', 'TKHQ 105556667770.pdf', 'TKHQ 107654321090.pdf', 'TKHQ 309876543210.pdf']);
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
  // gõ tên không được soi lại cả lô mỗi phím (từng gây lag)
  await page.evaluate(() => { const g = cungLoai; window.SOI = 0; cungLoai = () => { SOI++; return g(); }; }); await page.click('#fTen'); await page.keyboard.type('Tên thử gõ nhanh hai mươi phím'); assert.equal(await page.evaluate(() => SOI), 0);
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
  assert.deepEqual(d.map((x) => [x.tu, x.den, x.moi.replace(/ 20.08.*/, ''), x.tt]), [[1, 2, 'Invoice INV-2024-001 USD 16,200.00.pdf', 'ok'], [3, 3, 'Packing list INV-2024-001.pdf', 'ok'], [4, 12, 'TKHQ 101234567890.pdf', 'ok'], [13, 13, 'BB kiểm kê tài sản KK-0009', 'khong']]);
  assert.ok(await page.evaluate(() => files[0].pages.filter((p) => p && !p.bo).length) <= 9, 'phải bỏ qua phần lớn trang giữa của tờ khai');
  await chup(page, 'tach');
  await page.selectOption('#cach', 'ghep');
  d = await docs(page); assert.deepEqual([d.length, d[0].moi, d[0].chon], [1, 'Invoice INV-2024-001 USD 16,200.00 + Packing list INV-2024-001 + TKHQ 101234567890.pdf', false]);
  await page.selectOption('#cach', 'tach');
  await page.locator('button', { hasText: 'Xem và đặt tên' }).first().click(); await page.click('#trSau');
  await page.click('text=Tách từ trang 2'); assert.equal((await docs(page)).length, 5);
  await page.click('text=Gộp với phần trước'); assert.equal((await docs(page)).length, 4);
  await page.click('#dong'); await page.click('#doi'); await page.waitForSelector('#bao:not([hidden])');
  assert.match(await page.textContent('#bao'), /3\/3 file.*file gốc vẫn còn/);
  assert.deepEqual(await tenTrong(page), ['Invoice INV-2024-001 USD 16,200.00.pdf', 'Packing list INV-2024-001.pdf', 'TKHQ 101234567890.pdf', 'goi.pdf']);
  assert.deepEqual(await page.evaluate(async () => Promise.all(['Invoice INV-2024-001 USD 16,200.00.pdf', 'TKHQ 101234567890.pdf', 'goi.pdf'].map(async (n) => (await PDFLib.PDFDocument.load(M.get(n))).getPageCount()))), [2, 9, 13]);
  await ctx.close();
});

test('chứng từ LC: bộ chứng từ, thông báo, xác nhận giao dịch, vận đơn; làm bộ mới', { timeout: 100000 }, async () => {
  const { ctx, page } = await mo();
  await thuMucGia(page, LCB); await page.click('#chonTM'); await xong(page);
  const d = Object.fromEntries((await docs(page)).map((x) => [x.cu[0], x]));
  assert.deepEqual([d.a.moi, d.a.tt], [`BCT LC số ${LC} USD 75,000.00.pdf`, 'ok']);
  assert.deepEqual([d.b.moi, d.b.tt], [`TB BCT LC ${LC} - 9990015200250 USD 75,000.00.pdf`, 'ok']);
  assert.deepEqual([d.c.moi, d.c.tt], [`XNGD kiểm tra BCT LC ${LC} USD 75,000.00.pdf`, 'ok']);
  assert.deepEqual([d.d.moi, d.d.tt, d.d.chon], [`Bill ABCDEF261123429D LC ${LC} USD 75,000.00.pdf`, 'ok', true], 'số tiền, số LC lấy từ bộ có cùng số vận đơn');
  assert.match(d.e.moi, /^Bill ABCDEF261199999D .*USD 88,000\.50\.pdf$/, 'số tiền lấy từ tên file cũ');
  await chup(page, 'lc'); await page.click('#nen'); await chup(page, 'lc-toi'); await page.click('#nen');
  await page.check('#khongDau'); assert.equal((await docs(page))[0].moi, `BCT LC so ${LC} USD 75,000.00.pdf`);
  await page.click('#moi'); assert.equal(await page.evaluate(() => files.length), 0); assert.equal(await page.isVisible('#kq'), false);
  assert.equal((await tenTrong(page)).length, 5, 'làm bộ mới không đụng file trong máy');
  await page.setInputFiles('#inFile', up({ 'x.pdf': F['06 trung.pdf'] })); await xong(page); assert.equal((await docs(page))[0].moi, 'TKHQ 101234567890.pdf');
  await ctx.close();
});

test('hóa đơn khó: dòng tổng tô màu, dấu đỏ đè số LC, tổng ở trang 2, không có dòng tổng', { timeout: 100000 }, async () => {
  const { ctx, page } = await mo();
  await page.setInputFiles('#inFile', up(NGO)); await xong(page);
  const d = Object.fromEntries((await docs(page)).map((x) => [x.cu[0], x])), ten = (n, t) => `Invoice EX-2610${n} LC ${LC} USD ${t}.pdf`;
  assert.deepEqual([d.d.moi, d.d.tt], [ten(4, '65,000.00'), 'ok'], 'tổng ở trang 2');
  assert.ok(d.f.moi === ten(6, '75,000.00') || d.f.tt === 'xem', `cộng trang: ${d.f.moi} ${d.f.tt}`);
  // tô nền đậm, dấu đỏ đè lên số: đọc đúng, hoặc để người dùng xem, không được tự tích số sai
  for (const [k, n] of [['a', 1], ['b', 2], ['c', 3]]) assert.ok(d[k].moi === ten(n, '80,000.00') || (d[k].tt === 'xem' && !d[k].chon), `${k}: ${d[k].moi} ${d[k].tt}`);
  assert.deepEqual([d.e.tt, d.e.chon], ['xem', false], 'không thấy dòng tổng thì không tự tích');
  await ctx.close();
});

test('an toàn: lọc, gõ số, số thứ tự, trùng tên ZIP, dừng giữa chừng, sửa bộ thì vận đơn đổi theo', { timeout: 120000 }, async () => {
  const { ctx, page } = await mo();
  // "Chọn tất cả" chỉ tác động dòng đang thấy; gõ số khi đang lọc "Cần xem" không mất dòng
  await page.setInputFiles('#inFile', up({ '1.pdf': F['06 trung.pdf'], '2.pdf': F['04 mot cho.pdf'] })); await xong(page);
  await page.click('#loc >> text=Đã khớp'); await page.click('#all'); await page.click('#all');
  assert.deepEqual((await docs(page)).map((x) => x.chon), [true, false]);
  await page.click('#loc >> text=Cần xem'); await page.getByLabel('Số của 2.pdf').click({ clickCount: 3 }); await page.keyboard.type('102223334441', { delay: 15 });
  await page.waitForTimeout(300);
  assert.equal((await docs(page))[1].moi, 'TKHQ 102223334441.pdf');
  // ZIP: tên mới trùng tên cũ của file khác
  await page.setInputFiles('#inFile', up({ 'a.pdf': F['09 hoa don.pdf'], 'HĐ GTGT 00000123 05.07.2024.pdf': HD2 })); await xong(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#zip')]);
  assert.equal(Object.keys((await require('../../vendor/jszip.min.js').loadAsync(fs.readFileSync(await dl.path()))).files).length, 2);
  // {stt} không đổi trong lúc ghi (ghi chậm)
  await thuMucGia(page, { 'k1.pdf': K['kk1.pdf'], 'k2.pdf': F['06 trung.pdf'], 'k3.pdf': F['03 ngang.pdf'] });
  await page.evaluate(() => { const g = DIR.getFileHandle; DIR.getFileHandle = async (n, c) => { if (c?.create) await new Promise((r) => setTimeout(r, 250)); return g(n, c); }; });
  await page.click('#moi'); await page.click('#chonTM'); await xong(page); await page.selectOption('#chung', '{stt:3}. {loai} {so}');
  await page.click('#doi'); await page.waitForFunction(() => /Đã đổi tên/.test(document.getElementById('bao').textContent));
  assert.deepEqual(await tenTrong(page), ['002. TKHQ 101234567890.pdf', '003. TKHQ 309876543210.pdf', 'k1.pdf']);
  await page.selectOption('#chung', '');
  // vận đơn lấy số tiền của bộ: sửa bộ thì đổi theo
  await page.setInputFiles('#inFile', up({ 'a.pdf': LCB['a bo.pdf'], 'd.pdf': LCB['d bill.pdf'] })); await xong(page); await docs(page);
  await page.evaluate(() => { const r = files[0]; sua(r, r.docs[0], { tien: { tt: 'USD', so: 12345.5, le: 2 } }); });
  assert.match((await docs(page))[1].moi, /USD 12,345\.50\.pdf$/);
  // dừng giữa chừng ở chế độ tách: không tích, không ôm trang chưa đọc
  await page.selectOption('#cach', 'tach'); await page.setInputFiles('#inFile', up({ 'goi.pdf': GOI }));
  await page.waitForFunction(() => files[0]?.pages.filter(Boolean).length >= 1); await page.click('#dung'); await page.waitForTimeout(1500);
  const d = await docs(page); assert.ok(d.every((x) => !x.chon && x.tt !== 'ok'), JSON.stringify(d)); assert.ok(d.at(-1).den < 13);
  await ctx.close();
});

test('đang ghi mà đổi cách chia, đổi cú pháp: không mất file gốc, không ghi sai; bấm Lưu thì giữ đúng giá trị đang hiện', { timeout: 100000 }, async () => {
  const { ctx, page } = await mo();
  await thuMucGia(page, { 'goi.pdf': GOI, 'x.pdf': F['06 trung.pdf'] }); await page.selectOption('#cach', 'tach'); await page.click('#chonTM'); await xong(page);
  await page.evaluate(() => { const g = DIR.getFileHandle; DIR.getFileHandle = async (n, c) => { if (c?.create) await new Promise((r) => setTimeout(r, 300)); return g(n, c); }; });
  await page.click('#doi'); await page.waitForTimeout(150);
  await page.evaluate(() => { const r = files.find((x) => x.ten === 'goi.pdf'); r.cach = 'uutien'; chot(r); TL.chung = '{so}'; tinhLai(); });
  assert.equal(await page.getByLabel('Tên mới của x.pdf').isDisabled(), true, 'khóa ô nhập khi đang ghi');
  await page.waitForFunction(() => /Đã đổi tên/.test(document.getElementById('bao').textContent));
  assert.deepEqual(await tenTrong(page), ['Invoice INV-2024-001 USD 16,200.00.pdf', 'Packing list INV-2024-001.pdf', 'TKHQ 101234567890 (2).pdf', 'TKHQ 101234567890.pdf', 'goi.pdf']);
  assert.equal(await page.evaluate(async () => (await PDFLib.PDFDocument.load(M.get('Packing list INV-2024-001.pdf'))).getPageCount()), 1);
  await page.evaluate(() => { TL.chung = ''; }); await page.click('#moi'); await page.selectOption('#cach', 'uutien');
  // số tiền lấy từ tên file cũ, bấm Lưu xong vẫn còn
  await page.setInputFiles('#inFile', up({ 'Bill 88,000.50 USD.pdf': LCB['e Bill 88,000.50 USD.pdf'] })); await xong(page);
  await page.locator('button', { hasText: 'Xem và đặt tên' }).first().click(); await page.waitForTimeout(800); await page.click('#fLuu');
  const d = (await docs(page))[0]; assert.match(d.moi, /USD 88,000\.50\.pdf$/); assert.equal(d.tt, 'tay');
  await ctx.close();
});

test('mẫu nội bộ ngân hàng và nhờ AI: chỉ gửi khi đồng ý, AI khớp máy mới tự tích, AI đọc sai thì giữ lại', { timeout: 120000 }, async () => {
  const { ctx, page, ngoai } = await mo(); const gui = [];
  let tra = () => ({}), ma = 200, loiMsg = 'API key not valid. Please pass a valid API key.';
  await page.route(/googleapis\.com/, async (r) => { const q = r.request(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } }); const b = q.postDataJSON(); gui.push({ url: q.url(), key: q.headers()['x-goog-api-key'], anh: b.contents[0].parts.filter((p) => p.inlineData).length });
    await r.fulfill({ status: ma, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(ma === 200 ? { candidates: [{ content: { parts: [{ text: JSON.stringify(tra(gui.length)) }] } }] } : { error: { message: loiMsg } }) }); });
  await page.setInputFiles('#inFile', up(NB)); await xong(page);
  let d = Object.fromEntries((await docs(page)).map((x) => [x.cu[0], x]));
  assert.deepEqual([d.a.moi, d.a.tt], ['CLTF 23.12.2026.pdf', 'ok']); assert.deepEqual([d.b.moi, d.b.tt], ['ĐN mở LC VD-HT001-26.pdf', 'xem']); assert.match(d.c.moi, /^Phê duyệt LC VÍ DỤ\.pdf$/);
  // chưa có key: mở chỗ nhập key, không gửi gì
  await page.click('#ai'); assert.equal(await page.isVisible('#aiKey'), true); assert.equal(gui.length, 0);
  ma = 400; await page.fill('#aiKey', 'KEY-GIA-KHONG-CO-THAT-0001'); await page.click('#aiLuu'); await page.click('#aiThu'); await page.waitForFunction(() => /từ chối/.test(document.getElementById('aiTT').textContent)); ma = 200;
  assert.ok(!gui.some((x) => /KEY-GIA/.test(x.url)) && gui[0].key === 'KEY-GIA-KHONG-CO-THAT-0001', 'key đi trong header, không nằm trong địa chỉ'); gui.length = 0;
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#xuat')]); assert.ok(!fs.readFileSync(await dl.path(), 'utf8').includes('KEY-GIA'), 'file thiết lập không chứa key');
  await page.click('#tab1'); await chup(page, 'ai');
  // ngày viết tay: AI đọc được, máy không đối chiếu được → có tên đầy đủ nhưng vẫn chờ xem
  tra = () => ({ loai_id: 'dnlc', ten_loai: 'Đề nghị mở LC', tieu_de: 'GIẤY ĐỀ NGHỊ Phát hành UPAS LC', so: 'VD/HT001-26', ngay: '2026-12-23' });
  await page.setInputFiles('#inFile', up({ 'b.pdf': NB['b dnlc.pdf'] })); await xong(page); await page.click('#ai'); await page.waitForFunction(() => !dangAI && /AI đã đọc/.test(document.getElementById('bao').textContent));
  d = (await docs(page))[0]; assert.deepEqual([d.moi, d.tt, d.chon], ['ĐN mở LC VD-HT001-26 23.12.2026.pdf', 'xem', false]); assert.ok(gui.length === 1 && gui[0].anh <= 3);
  // tờ khai đọc 1 chỗ: AI đọc trùng máy → khớp; AI đọc khác → giữ lại
  for (const [so, tt] of [['102223334440', 'ok'], ['102223334449', 'xem']]) {
    tra = () => ({ loai_id: 'tkhq', ten_loai: 'Tờ khai', tieu_de: 'Tờ khai hàng hóa nhập khẩu', so }); await page.setInputFiles('#inFile', up({ 't.pdf': F['04 mot cho.pdf'] })); await xong(page);
    await page.click('#ai'); await page.waitForFunction(() => !dangAI && /AI đã đọc/.test(document.getElementById('bao').textContent)); d = (await docs(page))[0]; if (tt === 'xem') assert.equal(d.tt, 'xem'); else assert.ok(d.moi === 'TKHQ 102223334440.pdf', d.moi);
  }
  // AI lấy nhầm vai trò: số có thật trên trang nhưng là mã số thuế → giữ lại
  await page.setInputFiles('#inFile', up({ 'h.pdf': F['09 hoa don.pdf'] })); await xong(page);
  assert.equal(await page.evaluate(() => { const r = files[0]; r.ai.set('1', { loai: 'gtgt', tieuDe: 'HÓA ĐƠN GIÁ TRỊ GIA TĂNG', so: '0300000001', ngay: { d: 5, m: 7, y: 2024 } }); chot(r); capNhat(); return r.docs[0].tt; }), 'xem');
  // AI trả ngày hợp đồng cho giấy đề nghị viết tay; AI đọc sai tiền invoice thì vận đơn cùng số không được mượn thành "Đã khớp"
  await page.setInputFiles('#inFile', up({ 'b.pdf': NB['b dnlc.pdf'] })); await xong(page);
  assert.equal(await page.evaluate(() => { const r = files[0]; r.ai.set('1', { loai: 'dnlc', tieuDe: 'GIẤY ĐỀ NGHỊ', so: 'VD/HT001-26', ngay: { d: 21, m: 10, y: 2026 } }); chot(r); capNhat(); return r.docs[0].tt; }), 'xem');
  await page.setInputFiles('#inFile', up({ 'a.pdf': LCB['a bo.pdf'], 'd.pdf': LCB['d bill.pdf'] })); await xong(page);
  assert.deepEqual(await page.evaluate(() => { const r = files[0], i = r.doan.find((s) => s.id === 'inv').khoa; r.ai.set(i, { loai: 'inv', tieuDe: 'Commercial Invoice', tien: { tt: 'USD', so: 30000, le: 2 } }); chot(r); capNhat(); return files.map((x) => x.docs[0].tt); }), ['xem', 'xem']);
  // tờ khai dừng ở trang 1, nhờ AI rồi mới tách: vẫn phải thấy các báo cáo sau
  tra = () => ({ loai_id: 'tkhq', ten_loai: 'Tờ khai', tieu_de: 'Tờ khai hàng hóa nhập khẩu', so: A }); await page.setInputFiles('#inFile', up({ 't.pdf': TKPL })); await xong(page);
  await page.evaluate(() => nhoAI(hetDocs())); await page.selectOption('#cach', 'tach'); await xong(page); assert.equal((await docs(page)).length, 2); await page.selectOption('#cach', 'uutien');
  // bấm dừng thì không gửi nữa; báo lỗi không lộ key
  await page.setInputFiles('#inFile', up({ 'b.pdf': NB['b dnlc.pdf'] })); await xong(page); gui.length = 0; await page.evaluate(() => { nhoAI(canAI()); $('ai').click(); }); await page.waitForTimeout(2500); assert.equal(gui.length, 0, 'đã dừng thì không gửi');
  ma = 403; loiMsg = "Consumer 'api_key:KEY-GIA-KHONG-CO-THAT-0001' has been suspended."; await page.click('#ai'); await page.waitForFunction(() => !dangAI && /từ chối/.test(document.getElementById('bao').textContent)); assert.ok(!/KEY-GIA/.test(await page.textContent('#bao'))); ma = 200;
  // loại lạ: AI đặt tên loại, bấm Lưu thì nhớ
  tra = () => ({ loai_id: '', ten_loai: 'Biên bản kiểm kê tài sản', viet_tat: 'BB kiểm kê', tieu_de: 'BIÊN BẢN KIỂM KÊ TÀI SẢN', so: 'KK-0001', ngay: '2024-08-20' });
  await page.setInputFiles('#inFile', up({ 'k.pdf': K['kk1.pdf'] })); await xong(page); await page.locator('button', { hasText: 'Xem và đặt tên' }).first().click(); await page.waitForTimeout(500); await page.click('#aiMot'); await page.waitForFunction(() => document.getElementById('fMa').value === 'BB kiểm kê'); await page.waitForFunction(() => !dangAI && document.getElementById('aiMot').textContent === 'Nhờ AI đọc');
  await chup(page, 'ai-xem'); await page.click('#fLuu'); assert.match((await docs(page))[0].moi, /^BB kiểm kê KK-0001/);
  assert.ok(ngoai.every((u) => /googleapis\.com/.test(u))); await ctx.close();
});

test('chọn file lẻ vẫn đổi tên trên máy: xin đúng thư mục chứa file, sai thư mục thì không đụng gì', { timeout: 60000 }, async () => {
  const { ctx, page } = await mo(); const a = F['06 trung.pdf'], c = F['03 ngang.pdf'];
  await page.setInputFiles('#inFile', up({ 'x.pdf': a, 'y.pdf': c })); await xong(page);
  assert.match(await page.textContent('#doi'), /Đổi tên 2 file trên máy/);
  // thư mục khác: có file trùng tên nhưng khác nội dung → không đổi
  await thuMucGia(page, { 'x.pdf': Buffer.from('file khac') }); await page.click('#doi'); await page.waitForFunction(() => /không chứa/.test(document.getElementById('bao').textContent)); assert.deepEqual(await tenTrong(page), ['x.pdf']);
  // đúng thư mục nhưng y.pdf ở nơi khác; đã có sẵn một file trùng tên mới
  await thuMucGia(page, { 'x.pdf': a, 'TKHQ 101234567890.pdf': Buffer.from('cu'), 'khac.pdf': Buffer.from('1') }); await page.click('#doi'); await page.waitForFunction(() => /1\/1 file.*Còn 1 file nằm ở thư mục khác/.test(document.getElementById('bao').textContent));
  assert.deepEqual(await tenTrong(page), ['TKHQ 101234567890 (2).pdf', 'TKHQ 101234567890.pdf', 'khac.pdf']);
  await thuMucGia(page, { 'y.pdf': c }); await page.click('#doi'); await page.waitForFunction(() => /Đã đổi tên 1\/1 file\. Bấm/.test(document.getElementById('bao').textContent)); assert.deepEqual(await tenTrong(page), ['TKHQ 309876543210.pdf']);
  await ctx.close();
});

test('phân loại theo đúng tiêu đề: thanh toán khác kiểm tra, AI chọn sai loại thì không theo', { timeout: 60000 }, async () => {
  const { ctx, page } = await mo(); await page.setInputFiles('#inFile', up({ 't1.pdf': TT['t1.pdf'], 't4.pdf': TT['t4.pdf'] })); await xong(page);
  assert.deepEqual((await docs(page)).map((d) => [d.moi, d.tt])[0], ['XNGD thanh toán BCT LC 9990011500713 USD 48,215.30.pdf', 'ok']);
  assert.equal((await docs(page))[1].tt, 'khong', 'tiêu đề khác việc thì không nhận bừa');
  // AI nói "kiểm tra" cho cả hai
  const kq = await page.evaluate(() => { files.forEach((r, i) => { r.ai.set('1', { loai: 'xngd', tenLoai: 'Xác nhận giao dịch kiểm tra chứng từ', tieuDe: i ? 'XÁC NHẬN GIAO DỊCH PHÁT HÀNH LC' : 'XÁC NHẬN GIAO DỊCH THANH TOÁN BỘ CHỨNG TỪ THEO LC GỬI ĐI', lc: '999001150071' + (i ? 6 : 3) }); chot(r); }); capNhat(); return files.map((r) => [r.docs[0].loai?.id || '', r.docs[0].tt, r.docs[0].ly]); });
  assert.deepEqual(kq[0].slice(0, 2), ['xngdtt', 'ok']); assert.deepEqual(kq[1].slice(0, 2), ['', 'khong']); assert.match(kq[1][2], /PHÁT HÀNH LC/); assert.doesNotMatch(kq[1][2], /kiểm tra/);
  // máy không đọc ra tiêu đề, AI chọn sai loại: vẫn theo tiêu đề AI chép
  assert.equal(await page.evaluate(() => { const r = files[0]; TL.loai = TL.loai.map((l) => ({ ...banSao(l) })); r.docs = []; const s = { ...r.doan[0], id: '', khop: 0 }; return chotDoan(r, s).loai.id; }), 'xngdtt');
  // thiết lập đã lưu từ bản trước (chưa có loại này, có cú pháp người dùng sửa) tự được bổ sung
  await page.evaluate(() => { const o = macDinh(); delete o.ban; delete o.hoc; o.loai = o.loai.filter((l) => l.id !== 'xngdtt'); o.loai.find((l) => l.id === 'xngd').mau = 'KT {lc}'; const p = o.loai.find((l) => l.id === 'pdlc'); p.tuKhoa = p.tuKhoa.slice(0, 2); localStorage.setItem('tenfile_v3', JSON.stringify(o)); });
  await page.reload(); assert.deepEqual(await page.evaluate(() => [!!timLoai('xngdtt'), timLoai('xngd').mau, timLoai('pdlc').tuKhoa.length > 5, TL.tuHoc]), [true, 'KT {lc}', true, true]);
  await ctx.close();
});

test('tự học từ tên đã duyệt: cách đặt tên, chỗ lấy số, loại mới; bỏ được', { timeout: 100000 }, async () => {
  const { ctx, page } = await mo(); const nap = async (o, tm = o) => { await thuMucGia(page, tm); await page.click('#chonTM'); await xong(page); };
  const go = async (cu, ten) => { const o = page.getByLabel('Tên mới của ' + cu); await o.fill(ten); await o.blur(); await page.waitForTimeout(80); }, doi = async () => { await page.click('#doi'); await page.waitForFunction(() => /Đã đổi tên/.test(document.getElementById('bao').textContent)); };
  // sửa 1 tên: tool nói rõ hiểu gì, bấm áp thì file cùng loại đổi theo ngay
  await nap({ 't1.pdf': TT['t1.pdf'], 't2.pdf': TT['t2.pdf'] }); await go('t1.pdf', '20261231_LC 9990011500713_USD 48,215.30');
  assert.match(await page.textContent('#hocTB'), /hiểu cách đặt tên mới/); assert.equal((await docs(page))[1].moi, 'XNGD thanh toán BCT LC 9990011500714 USD 41,200.50.pdf', 'chưa đồng ý thì file khác giữ nguyên');
  await chup(page, 'hoc'); await page.click('#hocTB button:has-text("Áp luôn cho 1 báo cáo")');
  assert.equal((await docs(page))[1].moi, '20261231_LC 9990011500714_USD 41,200.50.pdf');
  await page.click('#hocTB button:has-text("Bỏ nhớ")'); assert.equal((await docs(page))[1].moi, 'XNGD thanh toán BCT LC 9990011500714 USD 41,200.50.pdf');
  // sửa tên, bấm đổi: nhớ cho lần sau, cả khi mở lại trình duyệt
  await nap({ 't1.pdf': TT['t1.pdf'] }); await go('t1.pdf', '20261231_LC 9990011500713_USD 48,215.30'); await doi(); assert.match(await page.textContent('#hocTB'), /Đã nhớ cho lần sau/);
  await page.reload(); await nap({ 't3.pdf': TT['t3.pdf'] }); assert.deepEqual((await docs(page)).map((d) => [d.moi, d.tt]), [['20261231_LC 9990011500715_USD 52,310.75.pdf', 'ok']]);
  // tên có chữ riêng của một file, hoặc bấm "Chỉ file này": không học
  await go('t3.pdf', '20261231_LC 9990011500715_USD 52,310.75 gap'); await doi(); assert.equal(await page.evaluate(() => TL.hoc.length), 1);
  await nap({ 't2.pdf': TT['t2.pdf'] }); await go('t2.pdf', 'LC 9990011500714'); await page.click('#hocTB button:has-text("Chỉ file này")'); await doi(); assert.equal(await page.evaluate(() => TL.hoc.length), 1);
  // số máy không tìm ra, người dùng gõ vào: lần sau lấy đúng chỗ đó
  await nap({ 'v1.pdf': TT['v1.pdf'] }); await page.evaluate(() => sua(files[0], files[0].docs[0], { so: 'VD-24680' })); await doi(); assert.match(await page.textContent('#hocTB'), /số lấy sau chữ "Mã hồ sơ"/);
  await nap({ 'v2.pdf': TT['v2.pdf'] }); assert.match((await docs(page))[0].moi, /^Công văn VD-13579/);
  // loại lạ, gõ tên rồi duyệt: thành loại mới
  await nap({ 't4.pdf': TT['t4.pdf'] }); await go('t4.pdf', 'Phát hành LC 9990011500716'); await doi(); assert.match(await page.textContent('#hocTB'), /Loại mới/);
  await nap({ 't4.pdf': TT['t4.pdf'], 't1.pdf': TT['t1.pdf'] }); assert.deepEqual((await docs(page)).map((d) => d.moi).sort(), ['20261231_LC 9990011500713_USD 48,215.30.pdf', 'Phát hành LC 9990011500716.pdf']);
  // xem và bỏ ở tab thiết lập
  await page.click('#tab2'); assert.equal(await page.locator('#dsHoc .hoc').count(), 3); await chup(page, 'dahoc'); for (let i = 0; i < 3; i++) await page.locator('#dsHoc .hoc button').first().click();
  assert.deepEqual((await docs(page)).map((d) => [d.moi, d.tt]).sort()[1], ['XNGD thanh toán BCT LC 9990011500713 USD 48,215.30.pdf', 'ok']); assert.equal((await docs(page)).filter((d) => d.tt === 'khong').length, 1);
  // tên công ty đọc sai chữ: sửa một lần thì nhớ; file xuất thiết lập không mang theo tên công ty
  await page.evaluate(() => { TL.hoc.push({ k: 'ten', id: '', tu: 'CÔNG TY TNHEH VÍ DỤ', den: 'CÔNG TY TNHH VÍ DỤ' }); veHoc(); }); assert.equal(await page.evaluate(() => tenDaSua('Công ty TNHEH Ví Dụ')), 'CÔNG TY TNHH VÍ DỤ'); assert.equal(await page.evaluate(() => tenDaSua('CÔNG TY TNHEH VÍ DỤ 2')), undefined);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#xuat')]); assert.doesNotMatch(fs.readFileSync(await dl.path(), 'utf8'), /TNHEH/);
  await ctx.close();
});

test('khoanh vùng trên trang để đọc, đọc kỹ lại trang', { timeout: 60000 }, async () => {
  const { ctx, page } = await mo();
  await page.setInputFiles('#inFile', up({ 'c.pdf': LCB['c xngd.pdf'] })); await xong(page);
  await page.locator('button', { hasText: 'Xem và đặt tên' }).first().click(); await page.waitForFunction(() => document.getElementById('trAnh').naturalWidth > 500);
  await page.fill('#fLc', ''); assert.match(await page.textContent('#fKq'), /Còn thiếu: số LC/);
  const o = await page.evaluate((lc) => { const p = files[0].pages[1], w = p.lines.flatMap((l) => l.ws).find((x) => x.t.includes(lc)), i = document.getElementById('trAnh'), b = i.getBoundingClientRect(); return { x0: b.left + (w.x0 - 0.01) * b.width, x1: b.left + (w.x1 + 0.01) * b.width, y0: b.top + (w.y0 - 0.008) * b.width, y1: b.top + (w.y1 + 0.008) * b.width }; }, LC);
  await page.mouse.move(o.x0, o.y0); await page.mouse.down(); await page.mouse.move(o.x1, o.y1, { steps: 4 }); await page.mouse.up();
  await page.click('#kqv >> text=Là số LC'); assert.equal(await page.inputValue('#fLc'), LC); await chup(page, 'xem-lc');
  await page.click('#docKy'); await page.waitForFunction(() => document.getElementById('docKy').textContent === 'Đọc kỹ lại trang này');
  assert.equal((await docs(page))[0].moi, `XNGD kiểm tra BCT LC ${LC} USD 75,000.00.pdf`);
  await ctx.close();
});

test('thiết lập lưu từ bản trước: lên tên mới, giữ phần người dùng đã sửa', { timeout: 30000 }, async () => {
  const { ctx, page } = await mo();
  const cu = { v: 2, cach: 'tach', chung: '', cuPhap: ['{loai} {so}'], xoa: ['cv'], loai: [
    { id: 'tkhq', ma: 'TKHQ', ten: 'Tờ khai hải quan', tuKhoa: ['Tờ khai hàng hóa'], mau: 'TK_{so}' }, { id: 'gtgt', ma: 'HD', ten: 'Hóa đơn GTGT', tuKhoa: ['VAT invoice'], mau: 'HD {so}[ {ngay}]' },
    { id: 'r1', ma: 'BBKKTS', ten: 'Biên bản', tuKhoa: ['BIÊN BẢN KIỂM KÊ TÀI SẢN'], mau: '{loai} {so}[ {ngay}]', rieng: true }, { id: 'r2', ma: 'XNGDKTC', ten: 'x', tuKhoa: ['XÁC NHẬN GIAO DỊCH KIỂM TRA CHỨNG TỪ THEO LC GỬI ĐI'], mau: '{loai} {so}[ {ngay}]', rieng: true }, { id: 'r3', ma: 'CUATOI', ten: 'y', tuKhoa: ['GIẤY TỜ RIÊNG'], mau: '{loai} {so}', rieng: true }] };
  await page.evaluate((c) => localStorage.setItem('tenfile_v2', JSON.stringify(c)), cu); await page.reload();
  const l = await page.evaluate(() => ({ cach: TL.cach, d: Object.fromEntries(TL.loai.map((r) => [r.id, [r.ma, r.mau]])), i: TL.loai.map((r) => r.id).indexOf('bctlc') }));
  assert.deepEqual([l.cach, l.d.tkhq, l.d.gtgt, l.d.r1[0], l.d.r2, l.d.r3[0], l.d.cv, l.i > 0], ['tach', ['TKHQ', 'TK_{so}'], ['HĐ GTGT', '{loai} {so}[ {ngay}]'], 'BB kiểm kê tài sản', undefined, 'CUATOI', undefined, true]);
  await ctx.close();
});

test('chọn file → tải ZIP', { timeout: 60000 }, async () => {
  const { ctx, page } = await mo();
  await page.setInputFiles('#inFile', up({ 'x.pdf': F['06 trung.pdf'], 'y.pdf': F['10 can doi.pdf'] })); await xong(page);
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
