// E2E rà soát & duyệt số liệu: AI giả lập (không gọi Gemini), số liệu và tên công ty đều giả.   cd finlens && npm run e2e
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { execSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
async function loadPlaywright() {
  try { return await import('playwright'); } catch (e) {
    return import(pathToFileURL(join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')).href);
  }
}
let server, base, browser;
before(async () => {
  server = http.createServer(async (req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(await readFile(join(ROOT, 'index.html'))); }).listen(0);
  base = 'http://127.0.0.1:' + server.address().port + '/';
  browser = await (await loadPlaywright()).chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

const CTY = 'CÔNG TY CỔ PHẦN GIẢ LẬP SAO MAI';
const K = 1000;   // số in trên giấy: ngàn đồng
const I = (ma_so, ten, a, b) => ({ ma_so, ma_chuan: ma_so, ten, gia_tri: a === null ? null : a * K, gia_tri_truoc: b === null ? null : b * K });
const D = (ten, a, b, x = {}) => ({ ten, nhom: null, gia_tri: a * K, gia_tri_truoc: b * K, du_phong: null, du_phong_truoc: null, la_tong: false, trong_do: false, goi_y: null, ly_do: null, ...x });
const bctc = () => ({
  company: CTY, thong_tu: 'TT99', report_date: '30/09/2026', period_type: 'QUY', report_date_iso: '2026-09-30', currency: 'VND', unit_scale: 1000,
  lctt_method: 'GIAN_TIEP', report_type: 'HOP_NHAT', audit_status: 'CHUA_KIEM_TOAN', chi_phi_in_am: false,
  reports: {
    CDKT: { found: true, items: [I('100', 'TÀI SẢN NGẮN HẠN', 7050, 5320), I('110', 'Tiền và các khoản tương đương tiền', 1000, 800), I('111', 'Tiền', 600, 500), I('112', 'Các khoản tương đương tiền', 400, 300),
      I('130', 'Các khoản phải thu ngắn hạn', 2000, 1500), I('131', 'Phải thu ngắn hạn của khách hàng', 2000, 1500), I('140', 'Hàng tồn kho', 3900, 2920), I('141', 'Hàng tồn kho', 4000, 3000), I('142', 'Dự phòng giảm giá hàng tồn kho', -100, -80),
      I('150', 'Tài sản sinh học ngắn hạn', 150, 100), I('151', 'Súc vật nuôi lấy sản phẩm một lần ngắn hạn', 100, 40), I('152', 'Cây trồng theo mùa vụ hoặc lấy sản phẩm một lần ngắn hạn', 50, 60),
      I('200', 'TÀI SẢN DÀI HẠN', 1950, 1680), I('230', 'Tài sản sinh học dài hạn', 1000, 800), I('231', 'Súc vật nuôi cho sản phẩm định kỳ', 1000, 800), I('232', 'Súc vật nuôi cho sản phẩm định kỳ chưa đến giai đoạn trưởng thành', 700, 600), I('233', 'Súc vật nuôi cho sản phẩm định kỳ đến giai đoạn trưởng thành', 300, 200),
      I('260', 'Đầu tư tài chính dài hạn', 950, 880), I('262', 'Đầu tư vào công ty liên doanh, liên kết', 950, 880), I('280', 'TỔNG CỘNG TÀI SẢN', 9000, 7000),
      I('300', 'NỢ PHẢI TRẢ', 7000, 5500), I('310', 'Nợ ngắn hạn', 5000, 3800), I('311', 'Phải trả người bán ngắn hạn', 1000, 800), I('321', 'Vay và nợ thuê tài chính ngắn hạn', 4000, 3000),
      I('330', 'Nợ dài hạn', 2000, 1700), I('339', 'Vay và nợ thuê tài chính dài hạn', 2000, 1700), I('400', 'VỐN CHỦ SỞ HỮU', 2000, 1500), I('411', 'Vốn góp của chủ sở hữu', 1500, 1200), I('420', 'Lợi nhuận sau thuế chưa phân phối', 500, 300), I('440', 'TỔNG CỘNG NGUỒN VỐN', 9000, 7000)] },
    KQKD: { found: true, ky: { cot: 'Lũy kế từ đầu năm đến cuối quý này - Năm nay', tu: '2026-01-01', den: '2026-09-30' }, items: [I('01', 'Doanh thu bán hàng và cung cấp dịch vụ', 10000, 7000), I('10', 'Doanh thu thuần', 10000, 7000), I('11', 'Giá vốn hàng bán', 8000, 5800), I('20', 'Lợi nhuận gộp', 2000, 1200), I('22', 'Doanh thu hoạt động tài chính', 100, 50),
      I('23', 'Chi phí tài chính', 300, 200), I('24', 'Chi phí đi vay', 250, 150), I('25', 'Chi phí bán hàng', 400, 300), I('26', 'Chi phí quản lý doanh nghiệp', 300, 200), I('30', 'Lợi nhuận thuần từ hoạt động kinh doanh', 1100, 550),
      I('50', 'Tổng lợi nhuận kế toán trước thuế', 1100, 550), I('51', 'Chi phí thuế TNDN hiện hành', 220, 110), I('60', 'Lợi nhuận sau thuế TNDN', 880, 440)] },
    LCTT: { found: false, items: [] },
  },
  thuyet_minh: [
    { loai: 'TIEN', tieu_de: '4. TIỀN', don_vi: 1000, dong: [D('Tiền mặt', 10, 5), D('Tiền gửi ngân hàng', 570, 480), D('Tiền đang chuyển', 20, 15), D('Khoản tương đương tiền', 400, 300)], tong: { gia_tri: 1000 * K, gia_tri_truoc: 800 * K } },
    { loai: 'HTK', tieu_de: '10. HÀNG TỒN KHO', don_vi: 1000, dong: [D('Bất động sản tồn kho', 1500, 1200), D('Hàng mua đang đi trên đường', 300, 200), D('Nguyên vật liệu', 800, 700, { du_phong: -40 * K, du_phong_truoc: -30 * K }),
      D('Thành phẩm', 500, 300, { du_phong: 60 * K, du_phong_truoc: 50 * K }), D('Hàng hóa', 400, 200), D('Chi phí sản xuất kinh doanh, dở dang', 350, 300), D('Công cụ, dụng cụ', 150, 100)], tong: { gia_tri: 4000 * K, gia_tri_truoc: 3000 * K } },
    // dòng "Ngắn hạn" là dòng cộng mà AI quên đánh dấu
    { loai: 'VAY_NH', tieu_de: '24. VAY', don_vi: 1000, dong: [D('Ngắn hạn', 4000, 3000), D('Vay ngân hàng', 3000, 2500), D('Vay từ bên khác', 100, 50), D('Vay LC Upas', 900, 450)], tong: { gia_tri: 4000 * K, gia_tri_truoc: 3000 * K } },
    { loai: 'VAY_DH', tieu_de: '24. VAY', don_vi: 1000, dong: [D('Vay ngân hàng', 1500, 1300), D('Vay thuê tài chính', 50, 20), D('Phát hành trái phiếu', 450, 380)], tong: { gia_tri: 2000 * K, gia_tri_truoc: 1700 * K } },
    { loai: 'TS_SINH_HOC', tieu_de: '13. TÀI SẢN SINH HỌC', don_vi: 1000, dong: [D('a) Súc vật nuôi lấy sản phẩm 1 lần ngắn hạn', 100, 40)], tong: {} },
  ],
});
// form cũ 2025 (đồng): BĐS tồn kho đang nằm ở "Hàng gửi đi bán", tiền đang chuyển gộp vào tiền gửi, LC Upas ở TCTD; KQKD là số CẢ NĂM
const OLD = { F2: { 111: 500, '111a': 5, '111b': 495, 112: 300, 131: 1500, 141: 3000, '141a': 200, '141b': 700, '141c': 100, '141d': 300, '141e': 300, '141f': 200, '141g': 1200, 142: -80, 151: 40, 152: 60, 232: 600, 234: 200, 262: 880, 311: 800, '321a': 2950, '321b': 50, '339a': 1320, '339b': 380, 411: 1200, 420: 300 }, F3: { '01': 12000, 11: 9500 } };

async function open(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: +(process.env.W || 1440), height: 950 }, acceptDownloads: true });
  ctx.setDefaultTimeout(12000);
  await ctx.route('https://gist.githubusercontent.com/**', r => r.abort());
  const calls = { ex: 0, re: 0, prompt: '' };
  const ans = async route => {
    const b = JSON.parse(route.request().postData()), t = b.contents[0].parts.map(p => p.text || '').join('');
    let o = {};
    if (t.includes('Bạn là người chép số liệu')) o = opts.re2 ? opts.re2(t) : { dong: [] };
    else if (t.includes('Bạn là kiểm soát viên')) { calls.re++; calls.prompt = t; if (opts.reDelay) await new Promise(r => setTimeout(r, opts.reDelay)); o = opts.re ? opts.re(t) : { sai: [], sot: [] }; }
    else if (t.includes('"thuyet_minh"')) { calls.ex++; o = (opts.ex || bctc)(calls.ex); }
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(o) }] } }] }) });
  };
  await ctx.route('https://generativelanguage.googleapis.com/**', ans); await ctx.route('https://aiplatform.googleapis.com/**', ans);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(base); await p.waitForFunction(() => window.TTReview && window.TTForm && window.JSZip && window.PDFLib);
  await p.evaluate(() => localStorage.setItem('finlens_ai_settings_v1', JSON.stringify({ keys: [{ key: 'KHOA-GIA', name: 'test', on: true }], model: '', active: 0 })));
  return { ctx, p, errs, calls };
}
async function oldForm(p, tweak = {}) {
  await p.evaluate(async ({ OLD, CTY, tweak }) => {
    const T = window.TTForm, bk = await T.open(new Blob([T.tpl()]));
    const o = { F2: { ...OLD.F2, ...tweak }, F3: OLD.F3 };
    T.khoPut(bk, { id: 'FY-2025', label: '2025', months: 12, src: 'Đã kiểm toán' }, (nm, ma) => (o[nm] && o[nm][ma] !== undefined) ? o[nm][ma] * 1e6 : null);
    const blob = await T.build(bk, 'blob');
    T.handoff.put({ bytes: await blob.arrayBuffer(), name: 'form cu.xlsx', company: CTY, periods: ['2025'] });
  }, { OLD, CTY, tweak });
}
async function extract(p, names = ['bctc-gia.pdf']) {
  await p.click('#main-tools [data-tool="extract"]');
  const pdf = await p.evaluate(async () => { const d = await PDFLib.PDFDocument.create(); d.addPage([300, 400]).drawText('BCTC gia lap'); d.addPage([300, 400]).drawText('Bat dong san ton kho   1.500.000   1.200.000', { x: 20, y: 100, size: 9 }); return Array.from(await d.save()); });
  for (const name of names) {
    await p.setInputFiles('#file-input-all', { name, mimeType: 'application/pdf', buffer: Buffer.from(pdf) });
    await p.waitForSelector('#thumb-grid [data-page]'); await p.waitForTimeout(400); await p.click('#btn-select-all');
  }
  await p.waitForSelector('#btn-extract:not([disabled])'); await p.click('#btn-extract');
  await p.waitForSelector('#rv-banner', { timeout: 30000 });
}
const row = (p, ten) => p.locator('#rv-modal tr[data-key]', { hasText: ten }).first();
async function khoOf(p, dl) {
  const { readFile: rf } = await import('node:fs/promises'); const b = await rf(await dl.path());
  return p.evaluate(async bytes => {
    const T = window.TTForm, bk = await T.open(new Blob([new Uint8Array(bytes)])), o = { rows: {}, f2: {}, ky: bk.kho.periods.map(x => x.id) };
    bk.kho.periods.forEach(pp => { const g = T.khoGet(bk, pp.id); o[pp.id] = {}; Object.keys(bk.kho.key).forEach(k => { const [nm, ma] = k.split('|'); const v = g.val(nm, ma); if (v !== null) o[pp.id][nm + '|' + ma] = v / 1e6; }); });
    Object.keys(bk.kho.key).forEach(k => { const rn = bk.kho.key[k]; o.rows[k] = T.readStrCell(T.getCell(T.getRow(bk.sheet.KHO.data, rn), 'C' + rn), bk.sst); });
    Object.entries(bk.sheet.F2.ma).forEach(([ma, rn]) => { const c = T.getCell(T.getRow(bk.sheet.F2.data, rn), 'F' + rn), f = c && c.getElementsByTagName('f')[0]; o.f2[ma] = f ? f.textContent : ''; });
    return o;
  }, [...b]);
}

const cho = p => p.evaluate(() => +(document.querySelector('#rv-modal .ft').textContent.match(/Còn (\d+)/) || [0, 0])[1]);
async function taoFile(p, mode = 'fresh') {
  await p.evaluate(() => window.ttOpenDialog());
  await p.waitForFunction(() => /Lưu trữ đang giữ|^$|Chọn file/.test(document.querySelector('#tt-src-info')?.textContent || 'x') && !/Đang đọc/.test(document.querySelector('#tt-src-info').textContent), null, { timeout: 20000 });
  await p.waitForSelector('#tt-p3');
}

test('dòng lạ phải chờ duyệt, không tự cộng; duyệt xong ghi đúng vào form cũ và nhớ cho lần sau', async () => {
  const { ctx, p, errs, calls } = await open();
  await oldForm(p); await extract(p);
  await p.waitForSelector('#rv-modal');                                     // tự mở để báo
  assert.equal(calls.ex, 1);
  await p.waitForFunction(() => /AI đã đọc lại PDF/.test(document.querySelector('#rv-modal .hd').textContent)); assert.equal(calls.re, 1);
  assert.match(calls.prompt, /TM HTK \|  \| Bất động sản tồn kho \| 1500000 \| 1200000/);
  // chỉ 3 dòng thuyết minh lạ + mã 233 (báo cáo không in nguyên giá/hao mòn) ở 2 kỳ
  assert.deepEqual(await p.locator('#rv-modal tr.cho[data-key] td:first-child').evaluateAll(t => t.map(x => x.firstChild.textContent.trim())), ['Tiền đang chuyển', 'Bất động sản tồn kho', 'Vay LC Upas']);
  assert.equal(await p.locator('#rv-modal tr.cho[data-chk]').count(), 2);
  assert.equal(await cho(p), 5);
  assert.equal(await p.locator('#rv-modal [data-sum].gp').count(), 0, 'dòng cộng "Ngắn hạn" bị quên đánh dấu vẫn không bị cộng 2 lần');
  assert.equal(await p.isDisabled('#rv-modal [data-a=done]'), true);
  // form cũ để BĐS ở "Hàng gửi đi bán": tên không liên quan -> hỏi, không nằm trong duyệt hàng loạt
  assert.match(await row(p, 'Bất động sản tồn kho').innerText(), /Form cũ kỳ 2025 đang xếp khoản này vào “Hàng gửi đi bán”[\s\S]*Theo form cũ: Hàng gửi đi bán[\s\S]*Thêm dòng mới/);
  assert.match(await row(p, 'Vay LC Upas').innerText(), /Form cũ kỳ 2025 đang xếp khoản này vào “Nợ vay Tổ chức tín dụng ngắn hạn”/);
  await p.click('#rv-modal [data-a=all]'); assert.equal(await cho(p), 4);
  await row(p, 'Bất động sản tồn kho').locator('[data-v=NEW]').click();
  await row(p, 'Tiền đang chuyển').locator('[data-v=NEW]').click();
  await p.locator('#rv-modal tr.cho[data-chk] [data-a=fill]').first().click();   // 233 -> 234 nguyên giá, áp cho cả 2 kỳ
  assert.equal(await cho(p), 0);
  // so form cũ: chỉ các dòng chi tiết đổi cách xếp, KHÔNG có KQKD (9T/2025 không phải cả năm)
  const df = await p.locator('#rv-modal tr[data-sync]').evaluateAll(t => t.map(x => [x.dataset.sync, x.querySelector('input').checked]));
  assert.deepEqual(df.map(x => x[0]).sort(), ['FY-2025|F2|111+tien dang chuyen', 'FY-2025|F2|111b', 'FY-2025|F2|141+bat dong san ton kho', 'FY-2025|F2|141g', 'FY-2025|F2|321+vay lc upas'].sort());
  assert.ok(df.every(x => x[1]), 'tổng không đổi nên tick sẵn');
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/rs1.png' });
  await p.click('#rv-modal [data-a=done]');

  await taoFile(p);
  let [dl] = await Promise.all([p.waitForEvent('download'), p.click('#tt-go')]).catch(async e => { throw new Error(await p.textContent('#tt-msg') + e.message); });
  let k = await khoOf(p, dl); const q = k['Q3-2026'], y = k['FY-2025'];
  if (process.env.SHOT) await dl.saveAs(process.env.SHOT + '/out.xlsx');
  assert.equal(q['F2|141g'] || 0, 0); assert.equal(k.rows['F2|141h'], '¤ Bất động sản tồn kho'); assert.equal(q['F2|141h'], 1500);
  assert.equal(y['F2|141h'], 1200); assert.equal(y['F2|141g'] || 0, 0);
  assert.deepEqual(['141a', '141b', '141c', '141d', '141e', '141f'].map(m => q['F2|' + m]), [300, 800, 150, 350, 500, 400]);
  assert.deepEqual([q['F2|111a'], q['F2|111b'], q['F2|111c'], y['F2|111b'], y['F2|111c']], [10, 570, 20, 480, 15]);
  assert.deepEqual([q['F2|321a'], q['F2|321b'], q['F2|321c'], y['F2|321a'], y['F2|321c']], [3900, 100, 900, 2950, 450]);
  assert.match(k.rows['F2|321c'], /Trong đó: Vay LC Upas/);
  assert.deepEqual([q['F2|339a'], q['F2|339b'], q['F2|232'], q['F2|234'], q['F2|142']], [1550, 450, 700, 300, -100]);
  assert.equal(y['F3|01'], 12000, 'KQKD cả năm 2025 của form cũ không bị số 9 tháng đè'); assert.equal(q['F3|01'], 10000);
  assert.match(k.f2['141h'], /^IFERROR\(INDEX\('Lưu trữ'!\$D\d+:\$XFD\d+,MATCH\(F\$5,DS_Ky,0\)\),0\)$/);
  assert.match(await p.textContent('#tt-msg'), /Q3\/2026.*tổng tài sản bằng tổng nguồn vốn/); assert.match(await p.textContent('#tt-msg'), /2025: tổng tài sản bằng/);
  // tạo lại lần nữa: không sinh thêm dòng trùng
  [dl] = await Promise.all([p.waitForEvent('download'), p.click('#tt-go')]); k = await khoOf(p, dl);
  assert.equal(Object.keys(k.rows).filter(x => /^F2\|(141[h-z]|111[c-z]|321[c-z])$/.test(x)).length, 3);
  // phiên mới cùng công ty: không hỏi lại
  await p.reload(); await p.waitForFunction(() => window.TTReview && window.PDFLib); await extract(p);
  await p.waitForFunction(() => /không còn chỗ chờ duyệt/.test(document.querySelector('#rv-banner').textContent));
  assert.deepEqual(errs, []); await ctx.close();
});

test('chưa duyệt thì "Tạo file" mở bảng rà soát; duyệt xong tự tạo tiếp', async () => {
  const { ctx, p, errs } = await open(); await extract(p); await p.waitForSelector('#rv-modal');
  await p.click('#rv-modal [data-a=x]'); await taoFile(p); let co = false; p.on('download', () => { co = true; });
  await p.click('#tt-go'); await p.waitForSelector('#rv-modal');   // form trắng chưa nạp xong thì tool tự đợi
  assert.equal(await p.locator('#rv-modal').count(), 1, await p.textContent('#tt-msg')); assert.equal(co, false);
  // không có form cũ: LC Upas chỉ là gợi ý
  assert.match(await row(p, 'Vay LC Upas').innerText(), /L\/C UPAS/);
  await row(p, 'Vay LC Upas').locator('select').selectOption('321b');
  await p.click('#rv-modal [data-a=all]'); await p.locator('#rv-modal [data-a=fill]').first().click(); assert.equal(await cho(p), 0);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#rv-modal [data-a=done]')]); const k = await khoOf(p, dl), q = k['Q3-2026'];
  assert.deepEqual([q['F2|321a'], q['F2|321b'], q['F2|321c']], [3000, 1000, undefined]); assert.equal(q['F2|141h'], 1500);
  // 2025 chưa có trong form: ghi CĐKT, để trống KQKD và nói rõ
  assert.equal(k['FY-2025']['F2|131'], 1500); assert.equal(k['FY-2025']['F3|01'], undefined); assert.match(await p.textContent('#tt-msg'), /cùng kỳ năm trước, không phải cả năm/);
  assert.deepEqual(errs, []); await ctx.close();
});

test('AI đọc sai số: máy báo lệch tổng, lượt rà lại chỉ đề xuất, bạn bấm mới sửa', async () => {
  const sai = () => { const o = bctc(); o.reports.CDKT.items.find(i => i.ma_so === '311').gia_tri = 100 * K; o.reports.CDKT.items = o.reports.CDKT.items.filter(i => i.ma_so !== '152'); o.thuyet_minh.find(t => t.loai === 'HTK').dong[4].gia_tri = 40 * K; return o; };
  const { ctx, p, errs } = await open({ ex: sai, re: t => { const id = s => +t.match(new RegExp('^(\\d+) \\| ' + s, 'm'))[1];
    return { sai: [{ id: id('CDKT \\| 311'), cot: 'ky_nay', so_dung: 1000 * K, ly_do: 'thiếu một số 0' }, { id: id('CDKT \\| 262'), cot: 'ky_nay', so_dung: 951 * K, ly_do: 'nhìn nhầm' }, { id: id('TM HTK \\|  \\| Hàng hóa'), cot: 'ky_nay', so_dung: 400 * K, ly_do: 'thiếu số 0' }, { id: id('CDKT \\| 131'), cot: 'ky_nay', so_dung: 2000 * K, ly_do: 'trùng số đang có' }],
      sot: [{ bao_cao: 'CDKT', ma_so: '152', ten: 'Cây trồng theo mùa vụ', ky_nay: 50 * K, ky_truoc: 60 * K }] }; } });
  await extract(p); await p.waitForSelector('#rv-modal tr[data-ai]');
  assert.ok(await p.locator('#rv-modal tr[data-chk]', { hasText: '310 I. Nợ ngắn hạn' }).count()); assert.ok(await p.locator('#rv-modal [data-sum].gp', { hasText: 'Q3/2026' }).count());
  assert.equal(await p.locator('#rv-modal tr[data-ai]').count(), 5, 'số trùng với số đang có thì bỏ');
  const ai = s => p.locator('#rv-modal tr[data-ai]', { hasText: s }).first();
  assert.match(await ai('Phải trả người bán').innerText(), /cộng dồn khớp hơn/); assert.match(await ai('liên doanh').innerText(), /lệch thêm/);
  await ai('liên doanh').locator('[data-a=ain]').click();
  for (let i = 0; i < 4; i++) await p.locator('#rv-modal [data-a=aiy]').first().click();
  assert.equal(await p.locator('#rv-modal tr[data-chk]', { hasText: '310 I. Nợ' }).count(), 0); assert.equal(await p.locator('#rv-modal [data-sum].gp').count(), 0);
  assert.equal(await p.locator('#rv-modal tr.cho[data-chk]').count(), 2, 'chỉ còn mã 233'); assert.deepEqual(errs, []); await ctx.close();
});

test('dòng lạ và dòng trùng mã trên mặt báo cáo không bị cộng bừa', async () => {
  const la = () => { const o = bctc(), it = o.reports.CDKT.items; o.thuyet_minh = [];
    it.find(i => i.ma_so === '262').gia_tri = 800 * K; it.push(I('269', 'Khoản đầu tư đặc biệt', 150, 0));          // thiếu đúng 150 để 260 khớp
    it.find(i => i.ma_so === '311').gia_tri = 700 * K; it.push(I('311', 'Phải trả nhà thầu nước ngoài', 300, 0));     // trùng mã, cộng vào mới khớp
    it.push(I('131', 'Trong đó: phải thu quá hạn', 90, 0)); return o; };                                               // trùng mã, cộng vào là lệch
  const { ctx, p, errs } = await open({ ex: la }); await extract(p); await p.waitForSelector('#rv-modal');
  assert.equal(await p.locator('#rv-modal tr.cho[data-face]').count(), 1);
  assert.match(await p.locator('#rv-modal tr.cho[data-face]').innerText(), /269 Khoản đầu tư đặc biệt/);
  const au = await p.locator('#rv-modal details', { hasText: 'máy tự xử lý' }).textContent();
  assert.match(au, /nhà thầu nước ngoài: trùng mã, cộng vào thì khớp/); assert.match(au, /quá hạn: trùng mã, không cộng/);
  assert.equal(await p.locator('#rv-modal tr[data-chk]', { hasText: /310 |130 / }).count(), 0);
  await p.locator('#rv-modal tr[data-face] select').selectOption('263');
  assert.equal(await p.locator('#rv-modal tr[data-chk]', { hasText: '260 ' }).count(), 0); assert.deepEqual(errs, []); await ctx.close();
});

const duyetHet = async p => { for (const s of ['[data-a=all]', 'tr.cho[data-key] [data-v=NEW]', 'tr.cho [data-a=fill]']) for (let i = 0; i < 6 && await p.locator('#rv-modal ' + s).count(); i++) await p.locator('#rv-modal ' + s).first().click(); };

test('hai bảng cùng loại được nối lại; "trong đó cho vay" vẫn tách được; bảng in lặp không cộng 2 lần', async () => {
  const ex = () => { const o = bctc(), it = o.reports.CDKT.items; it.find(i => i.ma_so === '131').gia_tri = 1000 * K; it.splice(6, 0, I('135', 'Phải thu ngắn hạn khác', 1000, 0));
    const vay = [D('Ngân hàng Alpha giả', 3000, 2500), D('Vay cá nhân', 100, 50)];
    o.thuyet_minh = [{ loai: 'PHAI_THU_KHAC_NH', tieu_de: '7a. Bên thứ ba', don_vi: 1000, dong: [D('Tạm ứng', 400, 0)], tong: {} }, { loai: 'PHAI_THU_KHAC_NH', tieu_de: '7b. Bên liên quan', don_vi: 1000, dong: [D('Phải thu khác', 600, 0), D('Trong đó: Phải thu về cho vay', 500, 0, { trong_do: true })], tong: {} },
      { loai: 'VAY_NH', tieu_de: 'Vay', don_vi: 1000, dong: vay, tong: {} }, { loai: 'VAY_NH', tieu_de: 'Vay dài hạn đến hạn trả', don_vi: 1000, dong: [D('Ngân hàng TMCP Beta giả', 900, 450)], tong: {} },
      { loai: 'VAY_NH', tieu_de: 'Chi tiết khoản vay', don_vi: 1000, dong: [D('Hợp đồng vay số 01', 3100, 2550), D('Hợp đồng vay số 02', 900, 450)], tong: {} }]; return o; };
  const { ctx, p, errs } = await open({ ex }); await extract(p); await p.waitForSelector('#rv-modal');
  assert.equal(await p.locator('#rv-modal [data-sum].gp').count(), 0, (await p.locator('#rv-modal [data-sum]').allInnerTexts()).join('\n'));
  assert.equal(await p.locator('#rv-modal tr.cho[data-key]').count(), 0);
  await duyetHet(p); await p.click('#rv-modal [data-a=done]'); await taoFile(p);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#tt-go')]); const q = (await khoOf(p, dl))['Q3-2026'];
  assert.deepEqual([q['F2|135'], q['F2|135x'], q['F2|321a'], q['F2|321b']], [500, 500, 3900, 100]); assert.deepEqual(errs, []); await ctx.close();
});

test('dòng chỉ khác chữ trong ngoặc vẫn là hai dòng; chữ trong ngoặc làm đổi nghĩa thì phải hỏi', async () => {
  const ex = () => { const o = bctc(); o.thuyet_minh = o.thuyet_minh.filter(t => t.loai === 'TIEN' || t.loai === 'HTK');
    o.thuyet_minh[0].dong = [D('Tiền mặt', 10, 5), D('Tiền gửi ngân hàng (VND)', 500, 400), D('Tiền gửi ngân hàng (USD)', 90, 95), D('Khoản tương đương tiền', 400, 300)];
    o.thuyet_minh[1].dong = [D('Hàng hóa', 1000, 1000), D('Hàng hóa (bất động sản dự án A)', 2000, 1500), D('Hàng hóa (bất động sản dự án B)', 1000, 500)]; return o; };
  const { ctx, p, errs } = await open({ ex }); await extract(p); await p.waitForSelector('#rv-modal');
  assert.equal(await p.locator('#rv-modal tr.cho[data-key]').count(), 2);
  await p.evaluate(() => document.querySelectorAll('#rv-modal details').forEach(d => { d.open = true; }));
  const o = row(p, '(USD)').locator('input').first(); await o.fill('91.000'); await o.press('Tab');
  assert.equal(await row(p, '(VND)').locator('input').first().inputValue(), '500.000');
  await row(p, '(USD)').locator('input').first().fill('90.000'); await p.keyboard.press('Tab');
  await duyetHet(p); await p.click('#rv-modal [data-a=done]'); await taoFile(p);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#tt-go')]); const k = await khoOf(p, dl), q = k['Q3-2026'];
  assert.deepEqual([q['F2|111b'], q['F2|141f'], q['F2|141h'], q['F2|141i']], [590, 1000, 2000, 1000]); assert.match(k.rows['F2|141i'], /dự án B/); assert.deepEqual(errs, []); await ctx.close();
});

test('trích 2 lượt: file chỉ có thuyết minh ghép với file báo cáo, đủ cả hai kỳ', async () => {
  const ex = n => { const o = bctc(); if (n === 1) o.thuyet_minh = []; else { o.reports = { CDKT: { found: false, items: [] }, KQKD: { found: false, items: [] }, LCTT: { found: false, items: [] } }; o.report_date_iso = null; o.report_date = null; o.company = null; } return o; };
  const { ctx, p, errs } = await open({ ex }); await extract(p, ['a.pdf', 'b.pdf']); await p.waitForSelector('#rv-modal');
  assert.equal(await p.locator('#rv-modal [data-sum].good').count(), 8); assert.equal(await p.locator('#rv-modal tr.cho[data-key]').count(), 3); assert.deepEqual(errs, []); await ctx.close();
});

test('đơn vị: bảng chính triệu đồng, thuyết minh nghìn đồng, gõ số lẻ không bị nhân 1000', async () => {
  const ex = () => { const o = bctc(); o.unit_scale = 1e6; ['CDKT', 'KQKD'].forEach(k => o.reports[k].items.forEach(i => { i.gia_tri /= K; i.gia_tri_truoc /= K; }));
    o.thuyet_minh = [o.thuyet_minh[0]]; o.thuyet_minh[0].dong[1].gia_tri -= 345; o.thuyet_minh[0].dong[2].gia_tri += 345; return o; };
  const { ctx, p, errs } = await open({ ex }); await extract(p); await p.waitForSelector('#rv-modal');
  const o = () => row(p, 'Tiền đang chuyển').locator('input').first(); assert.equal(await o().inputValue(), '20,345');
  await o().fill('20,346'); await o().press('Tab'); assert.equal(await o().inputValue(), '20,346');
  await o().fill('1,234,567'); await o().press('Tab'); assert.match(await p.textContent('#toast-container'), /Số không hợp lệ/); assert.deepEqual(errs, []); await ctx.close();
});

test('LCTT chỉ in dòng tổng không làm kẹt; số AI bổ sung không mất khi duyệt dòng khác', async () => {
  const ex = () => { const o = bctc(); o.reports.CDKT.items = o.reports.CDKT.items.filter(i => i.ma_so !== '141'); o.reports.LCTT = { found: true, items: [I('20', 'Lưu chuyển tiền thuần từ HĐKD', 500, 0), I('30', 'Lưu chuyển tiền thuần từ HĐĐT', -200, 0), I('40', 'Lưu chuyển tiền thuần từ HĐTC', -100, 0), I('50', 'Lưu chuyển tiền thuần trong kỳ', 200, 0), I('60', 'Tiền đầu kỳ', 800, 0), I('70', 'Tiền cuối kỳ', 1000, 0)] }; return o; };
  const { ctx, p, errs } = await open({ ex, re: () => ({ sai: [], sot: [{ bao_cao: 'CDKT', ma_so: '141', ten: 'Hàng tồn kho', ky_nay: 4000 * K, ky_truoc: 3000 * K }] }) });
  await extract(p); await p.waitForSelector('#rv-modal tr[data-ai]');
  for (let i = 0; i < 2; i++) await p.locator('#rv-modal [data-a=aiy]').first().click();
  await p.locator('#rv-modal tr[data-chk*="F4|T20"] [data-a=fill]').click();
  assert.equal(await p.locator('#rv-modal tr[data-chk*="F4|T20"]').count(), 0);
  for (let i = 0; i < 6 && await p.locator('#rv-modal tr[data-chk*="F4"] [data-a=ack]').count(); i++) await p.locator('#rv-modal tr[data-chk*="F4"] [data-a=ack]').first().click();
  await duyetHet(p); assert.equal(await cho(p), 0);
  assert.equal(await p.locator('#rv-modal [data-sum].gp').count(), 0, 'mã 141 AI bổ sung vẫn còn');
  await p.click('#rv-modal [data-a=done]'); assert.deepEqual(errs, []); await ctx.close();
});

test('tạo file 2 lần ở chế độ dịch trái không dịch 2 lần', async () => {
  const { ctx, p, errs } = await open(); await oldForm(p); await extract(p); await p.waitForSelector('#rv-modal'); await duyetHet(p); await p.click('#rv-modal [data-a=done]');
  await p.evaluate(() => window.ttOpenDialog()); await p.waitForFunction(() => /Lưu trữ đang giữ/.test(document.querySelector('#tt-src-info').textContent));
  await p.check('input[name=tt-mode][value=shift]'); const cur = [];
  for (let i = 0; i < 2; i++) { const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#tt-go')]); const { readFile: rf } = await import('node:fs/promises'); const b = [...await rf(await dl.path())];
    cur.push(await p.evaluate(async b => JSON.stringify((await window.TTForm.open(new Blob([new Uint8Array(b)]))).kho.cur), b)); await p.waitForTimeout(300); }
  assert.equal(cur[0], cur[1]); assert.match(cur[1], /"F":"Q3-2026"/); assert.deepEqual(errs, []); await ctx.close();
});

test('hai file khác đơn vị: dòng AI bổ sung tính theo đơn vị của chính file đó', async () => {
  // a.pdf in đồng, b.pdf in nghìn đồng và sót mã 262 (kỳ 9T/2025 và 2024)
  const ex = n => { const o = bctc(); o.thuyet_minh = []; if (n === 2) { o.report_date = '30/09/2025'; o.report_date_iso = '2025-09-30'; o.reports.KQKD = { found: false, items: [] }; o.reports.CDKT.items = o.reports.CDKT.items.filter(i => i.ma_so !== '262'); return o; }
    o.unit_scale = 1; ['CDKT', 'KQKD'].forEach(k => o.reports[k].items.forEach(i => { i.gia_tri *= K; i.gia_tri_truoc *= K; })); return o; };
  const { ctx, p, errs } = await open({ ex, re: t => /\| 262 \|/.test(t) ? { sai: [], sot: [] } : { sai: [], sot: [{ bao_cao: 'CDKT', ma_so: '262', ten: 'Đầu tư liên kết', ky_nay: 950 * K, ky_truoc: 880 * K }] } });
  await extract(p, ['a.pdf', 'b.pdf']); await p.waitForSelector('#rv-modal tr[data-ai]');
  assert.match(await p.locator('#rv-modal tr[data-ai]').first().innerText(), /950\.000\.000|880\.000\.000/); assert.deepEqual(errs, []); await ctx.close();
});

test('đổi công ty: không dùng nhầm form cũ của công ty trước', async () => {
  const { ctx, p, errs } = await open({ ex: n => ({ ...bctc(), company: n === 1 ? CTY : 'CÔNG TY TNHH GIẢ LẬP KHÁC' }) }); await oldForm(p);
  const form = await p.evaluate(() => { const a = window.TTForm.handoff.list()[0], b = a.b64; window.TTForm.handoff.remove(a.key); return b; });
  await extract(p); await p.waitForSelector('#rv-modal'); await p.click('#rv-modal [data-a=x]'); await taoFile(p);
  await p.setInputFiles('#tt-src', { name: 'cu.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(form, 'base64') });
  await p.waitForFunction(() => /giữ 1 kỳ/.test(document.querySelector('#tt-src-info').textContent)); await p.click('#tt-go'); await p.waitForSelector('#rv-modal');
  assert.match(await p.textContent('#rv-modal .hd'), /form cũ: 2025/); await p.click('#rv-modal [data-a=x]'); await p.evaluate(() => document.getElementById('tt-modal').remove());
  await p.waitForFunction(() => /Có \d+ chỗ/.test(document.querySelector('#rv-banner').textContent));
  await p.click('#rv-open'); assert.match(await p.textContent('#rv-modal .hd'), /Chưa có form cũ/, 'đóng bảng thì bỏ form chọn trong hộp thoại');
  assert.deepEqual(errs, []); await ctx.close();
});

test('ghi đè kỳ đã có: dòng vay tách riêng không còn thì về 0; converter hỏi trước khi xoá dòng tự thêm', async () => {
  const ex = n => { const o = bctc(); if (n > 1) { const v = o.thuyet_minh.find(t => t.loai === 'VAY_NH'); v.dong = [D('Vay ngân hàng', 3900, 2950), D('Vay từ bên khác', 100, 50)]; } return o; };
  const { ctx, p, errs } = await open({ ex }); await oldForm(p); await extract(p); await p.waitForSelector('#rv-modal'); await duyetHet(p); await p.click('#rv-modal [data-a=done]'); await taoFile(p);
  let [dl] = await Promise.all([p.waitForEvent('download'), p.click('#tt-go')]); assert.equal((await khoOf(p, dl))['Q3-2026']['F2|321c'], 900); const f1 = await dl.path();
  await p.reload(); await p.waitForFunction(() => window.TTReview && window.PDFLib); await extract(p); await p.waitForFunction(() => /không còn chỗ/.test(document.querySelector('#rv-banner').textContent)); await taoFile(p);
  await p.waitForFunction(() => /giữ 2 kỳ/.test(document.querySelector('#tt-src-info').textContent)); await p.selectOption('#tt-p3', 'X:Q3-2026'); const dls = []; p.on('download', d => dls.push(d)); await p.click('#tt-go');
  for (let i = 0; i < 40 && !dls.length; i++) { await p.waitForTimeout(150); if (await p.locator('#rv-modal [data-a=done]').count()) await p.click('#rv-modal [data-a=done]'); }
  let k = await khoOf(p, dls[0]); assert.equal(k['Q3-2026']['F2|321c'], 0); assert.equal(k['FY-2025']['F2|321c'], 0);
  // converter: nền là form vừa tạo, ghi đè kỳ 2025 bằng form cũ
  const cu = await p.evaluate(() => { const S = (t, r) => XLSX.utils.aoa_to_sheet([[t], ['Tên khách hàng', 'CÔNG TY CỔ PHẦN GIẢ LẬP SAO MAI'], [], ['Chỉ tiêu', 2025], ...r]), w = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(w, S('BẢNG CÂN ĐỐI KẾ TOÁN', [['1. Tiền', 500e6], ['IV. Hàng tồn kho', 3000e6], ['1. Hàng tồn kho', 3000e6], ['Nguyên vật liệu', 1800e6], ['Hàng hóa', 1200e6]]), 'CDKT'); return Array.from(new Uint8Array(XLSX.write(w, { type: 'array', bookType: 'xlsx' }))); });
  await p.evaluate(() => { document.getElementById('tt-modal')?.remove(); }); await p.click('#main-tools [data-tool="convert"]'); await p.click('#btnSettings'); await p.selectOption('#tplMode', 'up'); await p.setInputFiles('#tplFile', f1); await p.waitForFunction(() => /2 kỳ/.test(document.querySelector('#tplInfo').textContent));
  let hoi = ''; p.on('dialog', d => { hoi += d.message(); });
  await p.setInputFiles('#tool-convert #files', { name: 'cu.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(cu) }); await p.waitForSelector('#filesWrap .file');
  [dl] = await Promise.all([p.waitForEvent('download'), p.click('#filesWrap .file [data-k=export]')]); assert.match(hoi, /141h .*Bất động sản tồn kho/); k = await khoOf(p, dl);
  assert.equal(k['FY-2025']['F2|141h'], undefined); assert.equal(k['Q3-2026']['F2|141h'], 1500); assert.deepEqual(errs, []); await ctx.close();
});

test('sửa tay rồi duyệt dòng: vẫn Undo được; khôi phục số gốc giữ nguyên cách xếp đã duyệt', async () => {
  const { ctx, p, errs } = await open(); await extract(p); await p.waitForSelector('#rv-modal'); await p.click('#rv-modal [data-a=x]');
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => /BCTC 2026|TT99/.test(b.textContent) && b.offsetParent).click()); await p.waitForSelector('#data-tbody tr');
  const dong = c => p.evaluate(c => { const t = [...document.querySelectorAll('#data-tbody tr')].find(t => t.cells[0].textContent.trim() === c); return t && t.cells[3].textContent.trim(); }, c);
  await p.evaluate(() => [...document.querySelectorAll('#data-tbody tr')].find(t => t.cells[0].textContent.trim() === '131').cells[3].click());
  await p.fill('#data-tbody input.inline-edit', '200000'); await p.keyboard.press('Enter'); assert.equal(await dong('131'), '200.000');
  await p.click('#rv-open'); await duyetHet(p); await p.click('#rv-modal [data-a=x]');
  assert.equal(await p.isDisabled('#btn-undo'), false); await p.click('#btn-undo'); assert.equal(await dong('131'), '2.000.000'); assert.equal(await dong('141b'), '800.000');
  await p.click('#btn-redo'); assert.equal(await dong('131'), '200.000'); await p.click('#btn-reset-data'); assert.equal(await dong('131'), '2.000.000'); assert.equal(await dong('141b'), '800.000');
  assert.match(await p.textContent('#rv-banner'), /không còn chỗ chờ duyệt/); assert.deepEqual(errs, []); await ctx.close();
});

const quy = (o, ky, sua) => { o.reports.KQKD.ky = ky; if (sua) sua(o); return o; };
const hai = o => { o.reports.KQKD.items.forEach(i => { i.gia_tri = Math.round(i.gia_tri / 4); }); };   // số riêng quý 3: doanh thu 2.500

test('báo cáo chỉ có số riêng quý: nhận ra, không ghi là lũy kế; cộng được với 6 tháng của form cũ', async () => {
  const ex = () => quy(bctc(), { cot: 'Quý III năm 2026', tu: '2026-07-01', den: '2026-09-30' }, hai);
  const { ctx, p, errs } = await open({ ex }); await oldForm(p);
  await p.evaluate(async CTY => { const T = window.TTForm, r = T.handoff.list()[0], bk = await T.open(T.handoff.file(r)); T.khoPut(bk, { id: 'Q2-2026', label: '30/06/2026', months: 6, src: '' }, (nm, ma) => ({ 'F3|01': 7500e6, 'F3|11': 6000e6, 'F3|21': 5e6 })[nm + '|' + ma] ?? null);
    const b = await T.build(bk, 'blob'); T.handoff.remove(r.key); T.handoff.put({ bytes: await b.arrayBuffer(), name: 'x.xlsx', company: CTY + ' - BCTC HỢP NHẤT', periods: ['2025', '30/06/2026'] }); }, CTY);
  await extract(p); await p.waitForSelector('#rv-modal');
  assert.match(await p.textContent('#rv-modal .hd'), /form cũ: 2025, 30\/06\/2026/, 'tên form có đuôi "- BCTC HỢP NHẤT" vẫn nhận đúng công ty');
  const c = p.locator('#rv-modal [data-ky]'); assert.match(await c.innerText(), /số riêng quý 3[\s\S]*Tiêu đề cột ghi “Quý III năm 2026[\s\S]*thấp hơn lũy kế 6 tháng/);
  assert.match(await p.textContent('#rv-modal [data-sum]'), /Q3\/2026 \(riêng quý\)/);
  await c.locator('[data-v=CONG]').click(); assert.match(await p.textContent('#rv-modal [data-ky]'), /đã cộng với form cũ thành lũy kế 9 tháng/);
  await duyetHet(p); await p.click('#rv-modal [data-a=done]'); await taoFile(p);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#tt-go')]); const k = await khoOf(p, dl), q = k['Q3-2026'];
  assert.deepEqual([q['F3|01'], q['F3|11'], q['F3|21'], k['Q2-2026']['F3|01']], [10000, 8000, 5, 7500]); assert.deepEqual(k.ky, ['FY-2025', 'Q2-2026', 'Q3-2026']);
  assert.deepEqual(errs, []); await ctx.close();
});

test('không rõ riêng quý hay lũy kế thì hỏi; chọn riêng quý thì form ghi 3 tháng', async () => {
  const { ctx, p, errs } = await open({ ex: () => quy(bctc(), { cot: 'Năm nay', tu: null, den: null }) }); await extract(p); await p.waitForSelector('#rv-modal');
  assert.match(await p.textContent('#rv-modal .card.cho[data-ky]'), /riêng quý hay lũy kế từ đầu năm\?/); await p.click('#rv-modal [data-ky] [data-v=QUY]'); assert.equal(await p.locator('#rv-modal .card.cho[data-ky]').count(), 0);
  await duyetHet(p); await p.click('#rv-modal [data-a=done]'); await taoFile(p); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#tt-go')]);
  const { readFile: rf } = await import('node:fs/promises'); const b = [...await rf(await dl.path())];
  assert.deepEqual(await p.evaluate(async b => (await window.TTForm.open(new Blob([new Uint8Array(b)]))).kho.periods.filter(x => x.id === 'Q3-2026').map(x => [x.label, x.months]), b), [['Q3/2026 (riêng quý)', 3]]); assert.deepEqual(errs, []); await ctx.close();
});

test('nhiều căn cứ: lợi nhuận khớp LNST kỳ này trên bảng cân đối thì là lũy kế dù tiêu đề không ghi', async () => {
  const ex = () => quy(bctc(), { cot: 'Năm nay', tu: null, den: null }, o => o.reports.CDKT.items.push(I('420a', 'LNST lũy kế đến cuối kỳ trước', -380, 0), I('420b', 'LNST chưa phân phối kỳ này', 880, 300)));
  const { ctx, p, errs } = await open({ ex }); await extract(p); await p.waitForSelector('#rv-modal'); assert.equal(await p.locator('#rv-modal .card.cho[data-ky]').count(), 0);
  assert.match(await p.locator('#rv-modal [data-ky]').textContent(), /lũy kế 9 tháng.*LNST chưa phân phối kỳ này/s); assert.deepEqual(errs, []); await ctx.close();
});

test('PDF nằm cạnh bảng: bấm dòng thì mở đúng trang và tô đúng chỗ', async () => {
  const ex = () => { const o = bctc(); o.reports.CDKT.items.find(i => i.ma_so === '233').vt = [1, 700]; return o; };
  const { ctx, p, errs } = await open({ ex }); await extract(p); await p.waitForSelector('#rv-modal .pg');
  await row(p, 'Bất động sản tồn kho').locator('td').first().click(); await p.waitForSelector('#rv-modal .pg[data-page="2"] .hl');
  const y = await p.evaluate(() => parseFloat(document.querySelector('#rv-modal .hl').style.top)); assert.ok(y > 70 && y < 76, 'tìm theo số in trên trang: ' + y);
  await p.locator('#rv-modal tr[data-chk]').first().locator('td').first().click(); await p.waitForSelector('#rv-modal .pg[data-page="1"] .hl');   // bản scan: theo vị trí AI ghi
  await p.click('#rv-modal [data-a=pvn]'); await p.waitForSelector('#rv-modal .pg[data-page="2"]'); if (process.env.SHOT) { await row(p, 'Bất động sản tồn kho').locator('td').first().click(); await p.waitForSelector('#rv-modal .hl'); await p.screenshot({ path: process.env.SHOT + '/pdf.png' }); }
  await p.click('#rv-modal [data-a=tgpdf]'); assert.equal(await p.isVisible('#rv-modal .pv'), false); assert.deepEqual(errs, []); await ctx.close();
});

test('công ty bất động sản: 9 dòng dự án ghi chung một chỗ; thuyết minh trừ dự phòng vẫn tính là khớp', async () => {
  const ex = () => { const o = bctc(); o.thuyet_minh = [{ loai: 'HTK', tieu_de: '8. Hàng tồn kho', don_vi: 1000, dong: ['Chi phí hạ tầng, công viên và chi phí chung', 'Tiền sử dụng đất (i)', 'Dự án giả A', 'Khu II', 'Khu III', 'Khu VI'].map((t, i) => D(t, i ? 500 : 1400, i ? 400 : 920)), tong: { gia_tri: 3900 * K, gia_tri_truoc: 2920 * K } }]; return o; };
  const { ctx, p, errs } = await open({ ex }); await extract(p); await p.waitForSelector('#rv-modal [data-gop]');
  assert.equal(await p.locator('#rv-modal [data-sum].gp').count(), 0); assert.match(await p.textContent('#rv-modal [data-sum]'), /đã trừ dự phòng/);
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/bds.png' });
  assert.equal(await p.inputValue('#rv-modal [data-gs]'), '141d'); await p.selectOption('#rv-modal [data-gs]', 'NEW'); await p.fill('#rv-modal [data-gt]', 'Bất động sản dở dang'); await p.click('#rv-modal [data-a=gop]');
  assert.equal(await p.locator('#rv-modal tr.cho[data-key]').count(), 0); await duyetHet(p); await p.click('#rv-modal [data-a=done]'); await taoFile(p);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#tt-go')]); const k = await khoOf(p, dl); assert.equal(k['Q3-2026']['F2|141h'], 3900); assert.equal(k.rows['F2|141h'], '¤ Bất động sản dở dang'); assert.equal(k.rows['F2|141i'], undefined); assert.deepEqual(errs, []); await ctx.close();
});

test('bảng thuyết minh cộng lệch: AI đọc lại riêng bảng đó, khớp tổng mới thay; không khớp thì chỉ ra dòng nghi sai dấu', async () => {
  const sai = () => { const o = bctc(); o.thuyet_minh.find(t => t.loai === 'VAY_DH').dong = [D('Vay ngân hàng', 1500, 1300), D('Vay thuê tài chính', 50, 20), D('Phát hành trái phiếu', 450, 38)]; const n = o.thuyet_minh.find(t => t.loai === 'VAY_NH'); n.dong.push(D('Trừ: vay cá nhân đã tất toán', 0, 30)); n.dong[1].gia_tri_truoc = 2530 * K; return o; };
  let lan = 0; const { ctx, p, errs, calls } = await open({ ex: sai, re2: t => { lan++; const c = bctc().thuyet_minh.find(x => x.loai === (/phần vay DÀI HẠN/.test(t) ? 'VAY_DH' : 'x')); return c ? { dong: c.dong, tong: c.tong } : { dong: [], tong: {} }; } });
  await extract(p); await p.waitForSelector('#rv-modal'); await p.waitForFunction(() => /AI đã đọc lại PDF/.test(document.querySelector('#rv-modal .hd').textContent));
  await p.waitForFunction(() => document.querySelectorAll('#rv-modal [data-sum].gp').length === 1); assert.equal(lan, 2); assert.match(calls.prompt, /Thuyết minh Vay dài hạn[\s\S]*KHÔNG khớp/);
  assert.match(await p.textContent('#rv-modal'), /AI đọc lại bảng này, nay đã khớp/);
  const s = p.locator('#rv-modal [data-sum].gp'); assert.match(await s.innerText(), /thừa 60 triệu[\s\S]*là số trừ \(âm\) thì khớp/); await s.locator('[data-a=am]').click(); assert.equal(await p.locator('#rv-modal [data-sum].gp').count(), 0); assert.deepEqual(errs, []); await ctx.close();
});

test('không lấy form BCTC riêng cho báo cáo hợp nhất; form ghi nhầm 30/06/2026 thành cả năm được sửa khi mở', async () => {
  const { ctx, p, errs } = await open(); await oldForm(p);
  const r = await p.evaluate(async CTY => { const T = window.TTForm, a = T.handoff.list()[0], bk = await T.open(T.handoff.file(a)); T.khoPut(bk, { id: 'FY-2026', label: '30/06/2026', months: 12 }, () => 1); T.setCol(bk, 'F', '30/06/2026', 'FY-2026'); const b = await (await T.build(bk, 'blob')).arrayBuffer(), m = await T.open(new Blob([b]));
    T.handoff.remove(a.key); T.handoff.put({ bytes: b, name: 'r.xlsx', company: CTY + ' - BCTC RIÊNG', periods: [] }); T.handoff.put({ bytes: b, name: 'h.xlsx', company: CTY.replace('CÔNG TY CỔ PHẦN', 'Công ty Cổ phần') + ' (Hợp nhất)', periods: [] });
    const f = (n, l) => (T.handoff.find(n, l) || {}).name || null, o = { ky: m.kho.periods.map(x => [x.id, x.months]), F: m.kho.cur.F, hn: f(CTY, 'HOP_NHAT'), r: f(CTY, 'RIENG') }; T.handoff.remove(T.handoff.list().find(x => x.name === 'h.xlsx').key); o.chiRieng = f(CTY, 'HOP_NHAT'); return o; }, CTY);
  assert.deepEqual(r, { ky: [['FY-2025', 12], ['Q2-2026', 6]], F: 'Q2-2026', hn: 'h.xlsx', r: 'r.xlsx', chiRieng: null }); assert.deepEqual(errs, []); await ctx.close();
});

// form cũ có thêm một kỳ lũy kế của năm nay (triệu đồng)
const themKy = (p, id, label, months, v) => p.evaluate(async ([CTY, id, label, months, v]) => { const T = window.TTForm, r = T.handoff.list()[0], bk = await T.open(T.handoff.file(r)); T.khoPut(bk, { id, label, months, src: '' }, (nm, ma) => v[nm + '|' + ma] !== undefined ? v[nm + '|' + ma] * 1e6 : null);
  const b = await (await T.build(bk, 'blob')).arrayBuffer(); T.handoff.remove(r.key); T.handoff.put({ bytes: b, name: 'x.xlsx', company: CTY, periods: [label] }); return [...new Uint8Array(b)]; }, [CTY, id, label, months, v]);
const Q3 = { cot: 'Quý III năm 2026', tu: '2026-07-01', den: '2026-09-30' };
const daRa = p => p.waitForFunction(() => /AI đã đọc lại PDF/.test(document.querySelector('#rv-modal .hd').textContent));
const xuat = async p => { await duyetHet(p); for (const q = '#rv-modal tr.cho[data-chk] [data-a=ack]'; await p.locator(q).count();) await p.locator(q).first().click(); await p.click('#rv-modal [data-a=done]'); await taoFile(p); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#tt-go')]); return khoOf(p, dl); };
const tabKQ = async p => { await p.click('#rv-modal [data-a=x]'); return tabKQ2(p); };
const tabKQ2 = p => p.evaluate(async () => { const b = r => [...document.querySelectorAll('button')].find(x => r.test(x.textContent) && x.offsetParent); b(/BCTC 2026|TT99/)?.click(); b(/^\s*(KQKD|Kết quả)/i)?.click(); await new Promise(r => setTimeout(r, 300)); return document.querySelector('#data-tbody').closest('table').tHead.innerText.replace(/\s+/g, ' '); });

for (const loai of ['NAM', 'QUY']) test(`báo cáo quý 4 chỉ có số riêng quý (AI ghi ${loai}): không thành quý 1, không ghi số quý vào cả năm trước`, async () => {
  const ex = () => { const o = quy(bctc(), { cot: 'Quý IV năm 2026', tu: '2026-10-01', den: '2026-12-31' }, hai); o.report_date = '31/12/2026'; o.report_date_iso = '2026-12-31'; o.period_type = loai; return o; };
  const { ctx, p, errs } = await open({ ex }); await extract(p); await p.waitForSelector('#rv-modal'); assert.match(await p.innerText('#rv-modal [data-ky]'), /số riêng quý 4/);
  const k = await xuat(p); assert.ok(!k.ky.includes('Q1-2026')); assert.equal(k['FY-2026']['F3|01'], 2500); assert.ok(!k['FY-2025']['F3|01'], 'KQKD 2025 để trống'); assert.equal(k['FY-2025']['F2|131'], 1500); assert.deepEqual(errs, []); await ctx.close();
});

for (const truoc of [true, false]) test(`cộng với form cũ ${truoc ? 'trước' : 'sau'} khi AI báo sai số: số sửa vẫn được cộng đúng`, async () => {
  const re = t => ({ sai: [{ id: +t.match(/\n(\d+) \| KQKD \| 24 \|/)[1], cot: 'ky_nay', so_dung: 90000, ly_do: 'sai số' }], sot: [{ bao_cao: 'KQKD', ma_so: '21', ten: 'Doanh thu hoạt động tài chính', ky_nay: 7000, ky_truoc: null }] });
  const ex = () => quy(bctc(), Q3, o => { hai(o); o.reports.KQKD.items = o.reports.KQKD.items.filter(i => i.ma_so !== '21'); });
  const { ctx, p, errs } = await open({ ex, re, reDelay: truoc ? 2000 : 0 }); await oldForm(p); await themKy(p, 'Q2-2026', '30/06/2026', 6, { 'F3|01': 7500, 'F3|11': 6000, 'F3|24': 150, 'F3|21': 5 });
  await extract(p); await p.waitForSelector('#rv-modal'); if (!truoc) await daRa(p); await p.click('#rv-modal [data-v=CONG]'); await daRa(p);
  assert.equal(await p.locator('#rv-modal tr[data-ai]').count(), 2); while (await p.locator('#rv-modal [data-a=aiy]').count()) await p.locator('#rv-modal [data-a=aiy]').first().click();
  const k = await xuat(p); assert.deepEqual([k['Q3-2026']['F3|24'], k['Q3-2026']['F3|21']], [240, 12]); assert.deepEqual(errs, []); await ctx.close();
});

test('lưu chuyển tiền tệ chỉ có riêng quý trong cột lũy kế: phải hỏi, chọn để trống thì không ghi', async () => {
  const ex = () => { const o = bctc(); o.reports.LCTT = { found: true, ky: Q3, items: [I('01', 'Lợi nhuận trước thuế', 275, 130), I('20', 'Lưu chuyển tiền thuần từ hoạt động kinh doanh', 275, 130), I('50', 'Lưu chuyển tiền thuần trong kỳ', 275, 130), I('60', 'Tiền đầu kỳ', 725, 700), I('70', 'Tiền cuối kỳ', 1000, 830)] }; return o; };
  const { ctx, p, errs } = await open({ ex }); await extract(p); await p.waitForSelector('#rv-modal .card.cho[data-lc]'); assert.match(await p.innerText('#rv-modal [data-lc]'), /riêng quý 3[\s\S]*tiền đầu kỳ 725\.000/);
  await p.click('#rv-modal [data-lc] [data-v=BO]'); assert.equal(await p.locator('#rv-modal .card.cho[data-lc]').count(), 0);
  const k = await xuat(p); assert.ok(!k['Q3-2026']['F4|01'] && !k['Q3-2026']['F4|60']); assert.equal(k['Q3-2026']['F3|01'], 10000); assert.deepEqual(errs, []); await ctx.close();
});

test('đổi form cũ sau khi đã cộng: bắt xem lại và cộng theo form mới; nhãn không gọi số riêng quý là lũy kế', async () => {
  const { ctx, p, errs } = await open({ ex: () => quy(bctc(), Q3, hai) }); await oldForm(p); await themKy(p, 'Q2-2026', '30/06/2026', 6, { 'F3|01': 7500, 'F3|11': 6000 });
  await extract(p); await p.waitForSelector('#rv-modal'); assert.match(await tabKQ(p), /Q3\/2026 \(RIÊNG QUÝ\)/i); assert.ok(!(await p.evaluate(() => document.body.innerText)).match(/riêng quý\) \(LK\)/));
  await p.click('#rv-open'); await p.click('#rv-modal [data-v=CONG]'); const h2 = await tabKQ(p); assert.match(h2, /Cùng kỳ Q3\/2025/i); assert.doesNotMatch(h2, /9T\/2025/);
  await p.click('#rv-open'); await duyetHet(p); await p.click('#rv-modal [data-a=done]'); const cu = await p.evaluate(() => { const T = window.TTForm, r = T.handoff.list()[0]; return { k: r.key }; }); assert.ok(cu.k);
  const moi = await p.evaluate(async () => { const T = window.TTForm, bk = await T.open(new Blob([T.tpl()])), v = { 'F3|01': 9000, 'F3|11': 7000 }; T.khoPut(bk, { id: 'Q2-2026', label: 'Q2/2026 (LK 6T)', months: 6 }, (n, m) => v[n + '|' + m] !== undefined ? v[n + '|' + m] * 1e6 : null); return [...new Uint8Array(await (await T.build(bk, 'blob')).arrayBuffer())]; });
  await taoFile(p); await p.setInputFiles('#tt-src', { name: 'moi.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(moi) }); await p.waitForFunction(() => /moi\.xlsx/.test(document.querySelector('#tt-src-info').textContent));
  await p.click('#tt-go'); await p.waitForSelector('#rv-modal'); assert.match(await p.innerText('#rv-modal [data-ky]'), /Form cũ đã đổi/); await duyetHet(p);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#rv-modal [data-a=done]')]); const k = await khoOf(p, dl); assert.deepEqual([k['Q3-2026']['F3|01'], k['Q3-2026']['F3|11']], [11500, 9000]); assert.deepEqual(errs, []); await ctx.close();
});

test('ghi chung: gõ tên thì thành dòng mới, AI rà xong không làm mất chỗ đang chọn; chưa chọn thì không ghi', async () => {
  const ex = () => { const o = bctc(); o.thuyet_minh = [{ loai: 'HTK', tieu_de: '8', don_vi: 1000, dong: ['Dự án A', 'Khu C', 'Sunrise', 'Moonlight'].map(t => D(t, 1000, 750)), tong: { gia_tri: 4000 * K, gia_tri_truoc: 3000 * K } }]; return o; };
  const { ctx, p, errs } = await open({ ex, reDelay: 2500 }); await extract(p); await p.waitForSelector('#rv-modal [data-gop]'); assert.equal(await p.inputValue('#rv-modal [data-gs]'), '');
  await p.click('#rv-modal [data-a=gop]'); assert.equal(await p.locator('#rv-modal tr.cho[data-key]').count(), 4);
  await p.fill('#rv-modal [data-gt]', 'BĐS dở dang'); await daRa(p); assert.equal(await p.inputValue('#rv-modal [data-gt]'), 'BĐS dở dang');
  assert.equal(await p.evaluate(() => document.activeElement.matches('[data-gt]')), true);
  await p.click('#rv-modal [data-a=gop]'); assert.equal(await p.locator('#rv-modal tr.cho[data-key]').count(), 0);
  assert.deepEqual([...new Set(await p.locator('#rv-modal tr[data-key] select').evaluateAll(a => a.map(x => x.value)))], ['NEW~BĐS dở dang']); assert.deepEqual(errs, []); await ctx.close();
});

test('mở lại từ lịch sử: không hiện PDF của phiên khác; chọn đúng file thì xem được', async () => {
  const { ctx, p, errs } = await open({ ex: () => { const o = bctc(); o.thuyet_minh.forEach(t => t.dong.forEach(d => { d.vt = [2, 300]; })); return o; } }); await extract(p); await p.waitForSelector('#rv-modal .pg'); await daRa(p); await p.waitForTimeout(1200); await p.click('#rv-modal [data-a=x]');
  await p.click('#btn-open-history'); await p.click('[data-hopen]'); await p.waitForTimeout(500); await p.click('#rv-open'); await p.waitForSelector('#rv-modal [data-c=pdf]', { state: 'attached' }); assert.equal(await p.locator('#rv-modal .pg').count(), 0);
  const pdf = await p.evaluate(async () => { const d = await PDFLib.PDFDocument.create(); d.addPage([300, 400]); d.addPage([300, 400]); return Array.from(await d.save()); });
  await p.setInputFiles('#rv-modal [data-c=pdf]', { name: 'khac-ten.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf) }); await p.waitForSelector('#rv-modal .pg[data-page="2"] .hl'); assert.deepEqual(errs, []); await ctx.close();
});

test('tên công ty có chữ "Hợp Nhất" không bị cắt; đuôi BCTC hợp nhất / riêng vẫn nhận ra', async () => {
  const { ctx, p, errs } = await open();
  const r = await p.evaluate(() => { const H = window.TTForm.handoff, b = () => new ArrayBuffer(4); H.put({ bytes: b(), name: 'HN', company: 'Công ty CP Xây dựng Hợp Nhất Hà Nội', periods: [] }); H.put({ bytes: b(), name: 'A', company: 'CTCP Alpha Giả - BCTC HỢP NHẤT', periods: [] }); H.put({ bytes: b(), name: 'N', company: 'CTCP Hợp Nhất', periods: [] });
    const f = (n, l) => (H.find(n, l) || {}).name || null; return [f('Công ty CP Xây dựng', 'HOP_NHAT'), f('Công ty CP Xây dựng Hợp Nhất Sài Gòn'), f('Công ty CP Xây dựng Hợp Nhất Hà Nội', 'HOP_NHAT'), f('Công ty Cổ phần Alpha Giả', 'HOP_NHAT'), f('Công ty Cổ phần Alpha Giả', 'RIENG'), f('Công ty Cổ phần Hợp Nhất')]; });
  assert.deepEqual(r, [null, null, 'HN', 'A', null, 'N']); assert.deepEqual(errs, []); await ctx.close();
});

test('bảng đã đọc lại và khớp thì đề xuất cũ của AI cho ô đó không còn treo', async () => {
  const ex = () => { const o = quy(bctc(), Q3, hai); o.thuyet_minh.find(t => t.loai === 'VAY_DH').dong[2] = D('Phát hành trái phiếu', 450, 38); return o; };
  const re = t => ({ sai: [{ id: +t.split('\n').find(l => /Phát hành trái phiếu/.test(l)).split(' | ')[0], cot: 'ky_truoc', so_dung: 390000, ly_do: 'x' }], sot: [] });
  const { ctx, p, errs } = await open({ ex, re, re2: () => { const c = bctc().thuyet_minh.find(x => x.loai === 'VAY_DH'); return { dong: c.dong, tong: c.tong }; } });
  await oldForm(p); await themKy(p, 'Q2-2026', '30/06/2026', 6, { 'F3|01': 7500, 'F3|11': 6000 }); await extract(p); await p.waitForSelector('#rv-modal'); await daRa(p); await p.waitForFunction(() => /nay đã khớp/.test(document.querySelector('#rv-modal .bd').textContent));
  assert.equal(await p.locator('#rv-modal tr[data-ai]').count(), 0); await p.click('#rv-modal [data-v=CONG]'); const k = await xuat(p); assert.deepEqual([k['Q3-2026']['F3|01'], k['Q3-2026']['F3|11']], [10000, 8000]); assert.deepEqual(errs, []); await ctx.close();
});

test('đổi đơn vị sau khi đã cộng: chỉ phần của báo cáo này đổi, phần từ form cũ giữ nguyên', async () => {
  const { ctx, p, errs } = await open({ ex: () => quy(bctc(), Q3, hai) }); await oldForm(p); await themKy(p, 'Q2-2026', '30/06/2026', 6, { 'F3|01': 7500, 'F3|11': 6000 });
  await extract(p); await p.waitForSelector('#rv-modal'); await p.click('#rv-modal [data-v=CONG]'); await tabKQ(p);
  const doc = () => p.evaluate(async () => { return [...document.querySelectorAll('#data-tbody tr')].find(t => t.cells[0].textContent.trim() === '11').innerText.replace(/\s+/g, ' '); });
  const truoc = await doc(); await p.selectOption('#unit-select', '1000000'); await p.waitForTimeout(300); await tabKQ2(p); const sau = await doc();
  assert.match(truoc, /8\.000\.000/); assert.match(sau, /2\.006\.000/);   // 2.000.000 (nay là triệu) + 6.000 triệu
  assert.deepEqual(errs, []); await ctx.close();
});
