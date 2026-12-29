// E2E Tool CIC (bản 7: 1 bookmarklet gộp hỏi tin + lấy báo cáo, lưu theo nhóm).
// Chạy bookmarklet lấy từ cic/index.html trên trang CIC GIẢ LẬP (tests/fixtures) với dữ liệu GIẢ – không có MST/CCCD thật.
//   cd cic && npm run e2e
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize } from 'node:path';
import { execSync } from 'node:child_process';
import zlib, { inflateSync } from 'node:zlib';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
async function loadPlaywright() {
  try { return await import('playwright'); } catch (e) {
    return import(pathToFileURL(join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')).href);
  }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const T = '#cic-all-tool ';
let server, base, browser, TOOL;
before(async () => {
  const html = await readFile(join(ROOT, 'index.html'), 'utf8');
  TOOL = html.match(/<script type="text\/plain" id="src">([\s\S]*?)<\/script>/)[1];
  server = http.createServer(async (req, res) => {
    const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '');
    try { const b = await readFile(join(ROOT, 'tests/fixtures', p)); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(b); }
    catch (e) { res.writeHead(404); res.end(); }
  }).listen(0);
  base = 'http://127.0.0.1:' + server.address().port + '/';
  browser = await (await loadPlaywright()).chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });   // tên file tải về có dấu
});
after(async () => { await browser?.close(); server?.close(); });

// danh sách giả: công ty (MST), cá nhân (CCCD 12 số, CCCD mất số 0 còn 11 số, CMND 9 số), MST mất số 0 (9 số + tên công ty)
const LIST = [
  '1\tCÔNG TY CỔ PHẦN ALPHA GIẢ LẬP\t0100000001',
  '2\tNGUYỄN VĂN GIẢ\t001090000001',
  '3\tTRẦN THỊ THỬ\t12090000002',
  '4\tCÔNG TY TNHH BETA GIẢ LẬP\t100000003',
  '5\tLÊ VĂN CŨ\t123456789'
].join('\n');
const DATA = {
  // hỏi lại trong ngày -> 2 dòng mới nhất "Lỗi hỏi tin trong 24H" (không có báo cáo): phải lấy bản đã trả cùng ngày
  '0100000001': [{ ma: '511', loai: 'R20', tt: 'Lỗi hỏi tin trong 24H', hoi: '01/11/2026', tl: '' }, { ma: '510', loai: 'S10A', tt: 'Lỗi hỏi tin trong 24H', hoi: '01/11/2026', tl: '' },
    { ma: '502', loai: 'R20', tt: 'Đã trả gói tin', hoi: '01/11/2026', tl: '01/11/2026' }, { ma: '501', loai: 'S10A', tt: 'Đã trả gói tin', hoi: '01/11/2026', tl: '01/11/2026' }],
  // cá nhân: S11A (bản mới + bản cũ), R21, S11T chưa trả
  '001090000001': [{ ma: '601', loai: 'S11A', tt: 'Đã trả gói tin', hoi: '02/11/2026', tl: '02/11/2026' }, { ma: '602', loai: 'R21', tt: 'Đã trả gói tin', hoi: '02/11/2026', tl: '02/11/2026' },
    { ma: '599', loai: 'S11A', tt: 'Đã trả gói tin', hoi: '01/10/2026', tl: '01/10/2026' }, { ma: '603', loai: 'S11T', tt: 'Đang xử lý', hoi: '03/11/2026', tl: '' }]
};
async function newGroup(page, text, name) {
  page.once('dialog', d => d.accept(name || 'Nhóm thử'));
  await page.fill(T + '#data', text);
  await page.click(T + '#gnew');
  await sleep(200);
}
const st = page => page.evaluate(() => JSON.parse(localStorage.getItem('cicAll_v1')));
const msgT = page => page.$eval(T + '#st', e => e.textContent);
async function waitIdle(page) { await sleep(500); for (let i = 0; i < 400; i++) { if (!(await page.$eval(T + '#rRun', b => b.disabled))) return; await sleep(250); } throw new Error('timeout'); }
async function fetchAll(page, n) {
  await page.evaluate(d => { localStorage.clear(); window.DATA = d; }, DATA);
  await page.evaluate(TOOL);
  await newGroup(page, LIST.split('\n').slice(0, n || 2).join('\n'));
  await page.click(T + '.tabs button[data-t=rep]');
  await page.click(T + '#rRun');
  await waitIdle(page);
}

test('đọc danh sách: phân biệt công ty (MST) và cá nhân (CCCD/CMND), ô trống báo rõ', async () => {
  const page = await browser.newPage();
  await page.goto(base + 'rep.html');
  await page.evaluate(() => localStorage.clear());
  await page.evaluate(TOOL);
  assert.match(await page.$eval(T + '#data', e => e.placeholder), /^\(Ô đang trống – dán danh sách vào đây\)\nVí dụ:/);
  await page.click(T + '#gnew');
  assert.match(await msgT(page), /Ô dán đang trống/);
  await newGroup(page, LIST);
  const S = await st(page);
  assert.deepEqual(S.groups[S.cur].list.map(c => [c.mst, c.kind]), [
    ['0100000001', 'pn'], ['001090000001', 'tn'], ['012090000002', 'tn'], ['0100000003', 'pn'], ['123456789', 'tn']
  ]);
  assert.match(await msgT(page), /2 công ty \+ 3 cá nhân/);
  await page.close();
});

test('lấy báo cáo: bỏ dòng "Lỗi hỏi tin trong 24H"; cá nhân lấy mọi loại đã trả', async () => {
  const page = await browser.newPage();
  await page.goto(base + 'rep.html');
  await fetchAll(page);
  assert.deepEqual(await page.evaluate(() => OPENED), ['501', '502', '602', '601'], 'công ty: S10A, R20 đã trả; cá nhân: R21 + S11A mới nhất, bỏ S11T chưa trả');
  const S = await st(page), g = S.groups[S.cur];
  assert.equal(g.rep.st['0100000001'].S10A.ma, '501');
  assert.equal(g.rep.st['001090000001'].S11A.ma, '601');
  assert.equal(g.rep.st['001090000001'].R21.ma, '602');
  const badges = await page.$eval(T + '#q', e => e.innerText);
  assert.match(badges, /👤 NGUYỄN VĂN GIẢ/);
  assert.match(badges, /R21 ✓/); assert.match(badges, /S11A ✓/);
  await page.click(T + '#expBox summary');
  await page.waitForFunction(() => document.getElementById('cic-all-tool').shadowRoot.querySelectorAll('#expList button[data-x=w]').length >= 4, null, { polling: 200 });
  assert.deepEqual(await page.$$eval(T + '#expList button[data-x=w]', bs => bs.map(b => b.dataset.sp)), ['S10A', 'R20', 'S11A', 'R21']);
  await page.close();
});

test('cá nhân trong danh sách tự lấy đủ loại, không cần chọn gì; cài đặt cũ (gõ loại, in Ctrl+P) không còn tác dụng', async () => {
  const ctx = await browser.newContext(), page = await ctx.newPage(), pops = [];
  await page.goto(base + 'rep.html');
  await page.evaluate(d => { localStorage.setItem('cicAll_v1', JSON.stringify({ groups: {}, cur: '', cfg: { v: 5, tnc: 'S11A', doPrint: true } })); window.DATA = d; }, DATA);
  await page.evaluate(TOOL);
  assert.equal(await page.$(T + '#tnc'), null); assert.equal(await page.$(T + '#doPrint'), null);
  await newGroup(page, LIST.split('\n').slice(0, 2).join('\n'));
  await page.click(T + '.tabs button[data-t=rep]');
  ctx.on('page', p => pops.push(p));
  await page.click(T + '#rRun'); await waitIdle(page);
  assert.deepEqual(await page.evaluate(() => OPENED), ['501', '502', '602', '601']);
  assert.ok(pops.length === 4 && pops.every(p => p.isClosed()), 'cửa sổ báo cáo tự đóng');
  // tự bấm mở báo cáo cá nhân trên trang: tool cũng lưu
  await page.fill('#kw', '001090000001'); await page.click('#fnd'); await sleep(500);
  await page.evaluate(() => [...document.querySelectorAll('#res tr')].find(r => r.textContent.includes('599')).querySelector('.view').click());
  await page.click('#ok');
  for (let i = 0; i < 60 && !/Đã lưu|không phải|Không lấy/.test(await msgT(page)); i++) await sleep(200);
  assert.doesNotMatch(await msgT(page), /không phải báo cáo/);
  await ctx.close();
});

test('gửi sang CIC Analyzer: trang CIC mở từ Analyzer -> gửi thẳng, đúng thứ tự', async () => {
  const ctx = await browser.newContext();
  const an = await ctx.newPage();
  await an.goto(base + 'an.html');
  const [rep] = await Promise.all([ctx.waitForEvent('page'), an.evaluate(() => openCis())]);
  await rep.waitForLoadState();
  await fetchAll(rep);
  await rep.click(T + '#toAn');
  for (let i = 0; i < 40 && !/Đã gửi/.test(await msgT(rep)); i++) await sleep(250);
  assert.match(await msgT(rep), /Đã gửi 4 báo cáo \(có 2 báo cáo cá nhân\)/);
  const got = await an.evaluate(() => GOT);
  assert.equal(got.length, 1);
  assert.deepEqual(got[0].reports.map(r => [r.stt, r.sp, r.kind]), [[1, 'S10A', 'pn'], [1, 'R20', 'pn'], [2, 'S11A', 'tn'], [2, 'R21', 'tn']]);
  assert.match(got[0].reports[0].text, /Mã số phiếu: 501/);
  await ctx.close();
});

const doneEv = async (an, id) => { for (let i = 0; i < 160; i++) { const e = await an.evaluate(x => EV.find(d => d.type === 'cic-tool-done' && d.job === x), id); if (e) return e; await sleep(250); } throw new Error('không thấy done ' + id); };
const JOBL = [{ name: 'CÔNG TY CỔ PHẦN ALPHA GIẢ LẬP', mst: '0100000001' }];
async function openWithJob(ctx, job, accept) {
  const an = await ctx.newPage(); await an.goto(base + 'an.html');
  const [rep] = await Promise.all([ctx.waitForEvent('page'), an.evaluate(j => { JOB = j; openCis(); }, job)]);
  await rep.waitForLoadState();
  const asked = []; rep.on('dialog', d => { asked.push(d.message()); accept ? d.accept() : d.dismiss(); });
  await rep.evaluate(d => { localStorage.clear(); window.DATA = d; }, DATA);
  await rep.evaluate(TOOL);
  return { an, rep, asked };
}

test('Analyzer giao việc: bấm ⚡ là tự lấy + tự gửi; giao lần 2 không cần bấm lại, chỉ hỏi cho phép 1 lần', async () => {
  const ctx = await browser.newContext();
  const { an, rep, asked } = await openWithJob(ctx, { type: 'cic-tool-job', id: 'j1', key: 'k1', group: 'Nhóm AN', list: JOBL, from: '', to: '', s10: true, r20: true }, true);
  const d1 = await doneEv(an, 'j1');
  assert.deepEqual([d1.sent, d1.miss, d1.err], [2, [], '']);
  assert.deepEqual(await an.evaluate(() => GOT.map(g => [g.job, g.period, g.reports.map(r => r.ma).join()])), [['j1', '', '501,502']]);
  // lần 2: cùng tên nhóm + thêm công ty, theo tháng; tool đang mở sẵn
  await an.evaluate(l => giveJob({ type: 'cic-tool-job', id: 'j2', key: 'k1', group: 'nhóm an', list: l, from: '2026-10', to: '2026-11', s10: true, r20: false }), JOBL.concat({ name: 'CÔNG TY TNHH BETA GIẢ LẬP', mst: '0100000003' }));
  const d2 = await doneEv(an, 'j2');
  assert.equal(d2.sent, 1); assert.equal(d2.miss.length, 3, d2.miss.join('|'));
  assert.equal(asked.length, 1);
  const S = await st(rep);
  assert.equal(Object.keys(S.groups).length, 1, 'dùng lại nhóm trùng tên');
  assert.deepEqual(S.groups[S.cur].list.map(c => c.mst), ['0100000001', '0100000003']);
  assert.deepEqual([S.cfg.month, S.cfg.r20], ['', true], 'cài đặt của bạn giữ nguyên');
  await ctx.close();
});

test('Analyzer giao việc: từ chối thì không lấy, không gửi gì; cửa sổ khác không giao được việc', async () => {
  const ctx = await browser.newContext();
  const { an, rep } = await openWithJob(ctx, { type: 'cic-tool-job', id: 'j1', key: 'la', group: 'X', list: JOBL }, false);
  assert.match((await doneEv(an, 'j1')).err, /từ chối/);
  await rep.evaluate(l => window.postMessage({ type: 'cic-tool-job', id: 'j9', key: 'la', group: 'Y', list: l }, '*'), JOBL);
  await sleep(800);
  assert.deepEqual(await rep.evaluate(() => OPENED), []);
  assert.equal(await an.evaluate(() => GOT.length), 0);
  assert.deepEqual(Object.keys((await st(rep)).groups), []);
  await ctx.close();
});

test('gửi sang CIC Analyzer: tab mở riêng -> chép vào bộ nhớ tạm, không tải file; máy cấm chép mới tải file', async () => {
  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await ctx.newPage();
  await page.goto(base + 'rep.html');
  await fetchAll(page);
  const files = []; page.on('download', d => files.push(d));
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.click(T + '#toAn');
  for (let i = 0; i < 50 && !/Ctrl\+V/.test(await msgT(page)); i++) await sleep(100);
  assert.match(await msgT(page), /Đã chép 4 báo cáo/);
  assert.deepEqual(JSON.parse(await page.evaluate(() => navigator.clipboard.readText())).reports.map(r => r.sp), ['S10A', 'R20', 'S11A', 'R21']);
  assert.equal(files.length, 0, 'không tải file');
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('cấm')); document.execCommand = () => false; });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click(T + '#toAn')]);
  const pack = JSON.parse(await readFile(await dl.path(), 'utf8'));
  assert.equal(pack.type, 'cic-tool-reports');
  assert.deepEqual(pack.reports.map(r => r.sp), ['S10A', 'R20', 'S11A', 'R21']);
  await ctx.close();
});

test('hỏi tin: cá nhân điền Số CMND/Hộ chiếu, tự đổi Loại khách hàng rồi dừng chờ chọn sản phẩm', async () => {
  const page = await browser.newPage();
  await page.goto(base + 'ask.html');
  await page.evaluate(() => localStorage.clear());
  await page.evaluate(TOOL);
  await newGroup(page, LIST.split('\n').slice(0, 2).join('\n'));
  await page.click(T + '.tabs button[data-t=ask]');
  await page.check(T + '#autoXn');
  await page.fill(T + '#delay', '200'); await page.press(T + '#delay', 'Tab');
  page.on('dialog', d => d.accept());
  await page.click(T + '#aRun');
  for (let i = 0; i < 120 && !/Loại sản phẩm/.test(await msgT(page)); i++) await sleep(250);
  assert.equal(await page.evaluate(() => SENT.length), 1, 'công ty đã gửi');
  assert.equal(await page.evaluate(() => lkh.value), 'TN', 'tool đổi Loại khách hàng sang Thể nhân');
  assert.match(await msgT(page), /NGUYỄN VĂN GIẢ là CÁ NHÂN/);
  await page.click(T + '#aRun');
  for (let i = 0; i < 120 && (await page.evaluate(() => SENT.length)) < 2; i++) await sleep(250);
  assert.deepEqual(await page.evaluate(() => SENT), [
    { kind: 'PN', name: 'CÔNG TY CỔ PHẦN ALPHA GIẢ LẬP', id: '0100000001', dk: '0100000001', addr: 'Việt Nam' },
    { kind: 'TN', name: 'NGUYỄN VĂN GIẢ', id: '001090000001', dk: '', addr: 'Việt Nam' }
  ]);
  await page.close();
});

// đọc lại chữ trong PDF do tool dựng: giải nén nội dung trang, đổi mã glyph -> chữ theo bảng ToUnicode của từng font
function readPdf(buf) {
  const raw = buf.toString('latin1'), obj = {};
  for (const m of raw.matchAll(/(\d+) 0 obj\n([\s\S]*?)\nendobj/g)) obj[m[1]] = m[2];
  const inf = id => { const b = obj[id], i = b.indexOf('stream\n') + 7; return inflateSync(Buffer.from(b.slice(i, b.lastIndexOf('\nendstream')), 'latin1')).toString('latin1'); };
  const xref = +raw.match(/startxref\n(\d+)/)[1]; assert.equal(raw.slice(xref, xref + 4), 'xref');
  raw.slice(xref).match(/\d{10} 00000 n/g).forEach((l, i) => assert.ok(raw.startsWith((i + 1) + ' 0 obj', +l.slice(0, 10)), 'xref đúng vị trí'));
  const pages = Object.values(obj).filter(o => /\/Type\/Page\//.test(o)), cm = {};
  for (const [, n, id] of pages[0] && obj[pages[0].match(/\/Resources (\d+)/)[1]].matchAll(/\/F(\w) (\d+) 0 R/g)) {
    cm[n] = {}; for (const x of inf(obj[id].match(/ToUnicode (\d+)/)[1]).matchAll(/<(\w{4})> <(\w{4})>/g)) cm[n][x[1]] = String.fromCharCode(parseInt(x[2], 16));
  }
  const text = pages.map(p => { let f = ''; return [...inf(p.match(/Contents (\d+)/)[1]).matchAll(/\/F(\w) [\d.]+ Tf|<(\w+)> Tj/g)].map(m => { if (m[1]) { f = m[1]; return ''; } return m[2].match(/.{4}/g).map(g => cm[f][g]).join('') + '\n'; }).join(''); });
  return { raw: pages.map(p => inf(p.match(/Contents (\d+)/)[1])).join('\n'), pages: pages.length, text, title: Buffer.from(raw.match(/\/Title <feff(\w+)>/)[1], 'hex').swap16().toString('utf16le') };
}

test('tải PDF không cần Ctrl+P: mỗi báo cáo 1 file, đúng tên, đủ chữ, không cắt ngang dòng bảng; gom cả nhóm vào 1 file ZIP', async () => {
  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await ctx.newPage(), dl = [];
  page.on('download', d => dl.push(d));
  await page.goto(base + 'rep.html');
  await page.evaluate(d => {
    localStorage.clear(); window.DATA = d;
    // báo cáo dài nhiều trang, có đường kẻ, chữ đậm / nghiêng, kiểu riêng khi in
    ok.onclick = function () {
      modal.style.display = 'none'; const q = pending, w = window.open('', '_blank'); OPENED.push(q.r.ma);
      const rows = Array.from({ length: 90 }, (_, i) => '<tr><td>' + (i + 1) + '</td><td>Dư nợ cho vay ngắn hạn dòng-' + (i + 1) + '<br>ghi chú-' + (i + 1) + '</td><td align=right>1,234,' + (100 + i) + '</td></tr>').join('');
      setTimeout(() => w.document.write('<html><head><style>table{border-collapse:collapse;width:100%}td{border:1px solid #000;padding:6px}@media print{.no{display:none}}</style><style media=screen>.hai{display:block}</style><style media=print>.hai{display:none}</style><style>body.bc .ba{display:none}.kh{border:1px solid #f00}.kh td{border:1px hidden #f00}</style></head><body class=bc><p class=no>CHỈ HIỆN TRÊN MÀN HÌNH</p><p class=hai>CHỈ HIỆN TRÊN MÀN HÌNH 2</p><p class=ba>CHỈ HIỆN TRÊN MÀN HÌNH 3</p><table class=kh><tr><td>Ô không khung</td></tr></table><h2>BÁO CÁO TIẾNG VIỆT ĐẦY ĐỦ DẤU: ỡ ữ ặ ệ</h2><p>Số: ' + q.r.loai + '</p><p>Mã số phiếu: ' + q.r.ma + '</p><p><b>Tên:</b> <i>KH ' + q.m + '</i></p><table>' + rows + '</table></body></html>'), 150);
    };
  }, DATA);
  await page.evaluate(TOOL);
  await newGroup(page, LIST.split('\n')[0]);
  await page.click(T + '.tabs button[data-t=rep]');
  await page.click(T + '#rRun'); await waitIdle(page);   // Ctrl+P tắt sẵn: chạy một mạch
  assert.match(await page.$eval(T + '#pdfZip', e => e.textContent), /2 file/);
  await page.click(T + '#pdfAll'); await waitIdle(page);
  assert.deepEqual(dl.map(d => d.suggestedFilename()), ['ALPHA GIẢ LẬP S10A 01.11.26.pdf', 'ALPHA GIẢ LẬP R20 01.11.26.pdf']);
  const pdf = readPdf(await readFile(await dl[0].path())), all = pdf.text.join('');
  assert.equal(pdf.title, 'ALPHA GIẢ LẬP S10A 01.11.26');
  assert.ok(pdf.pages >= 4, 'nhiều trang: ' + pdf.pages);
  assert.match(all, /BÁO CÁO TIẾNG VIỆT ĐẦY ĐỦ DẤU: ỡ ữ ặ ệ/); assert.match(all, /Mã số phiếu: 501/);
  assert.doesNotMatch(all, /MÀN HÌNH/);
  assert.match(all, /Ô không khung/); assert.doesNotMatch(pdf.raw, /1 0 0 RG/, 'viền bị ô che (hidden) thì không kẻ');
  for (let i = 1; i <= 90; i++) {
    const at = pdf.text.map((t, p) => (t.includes('dòng-' + i + '\n') ? 'd' + p : '') + (t.includes('ghi chú-' + i + '\n') ? 'g' + p : '')).join('');
    assert.match(at, /^d(\d+)g\1$/, 'dòng ' + i + ' đủ và nằm trọn 1 trang: ' + at);
  }
  // gom cả nhóm vào 1 file ZIP: chỉ 1 lượt tải, tên tiếng Việt đúng, nội dung y hệt bản tải rời
  dl.length = 0;
  await page.click(T + '#pdfZip'); await waitIdle(page);
  assert.equal(dl.length, 1); assert.match(dl[0].suggestedFilename(), / - CIC \d\d\.\d\d\.\d{4}\.zip$/);
  const z = await readFile(await dl[0].path()), end = z.length - 22, got = [];
  assert.equal(z.readUInt32LE(end), 0x06054b50); assert.equal(z.readUInt16LE(end + 10), 2);
  assert.equal(z.readUInt32LE(end + 16) + z.readUInt32LE(end + 12), end);
  for (let p = z.readUInt32LE(end + 16); p < end;) {
    assert.equal(z.readUInt32LE(p), 0x02014b50); assert.equal(z.readUInt16LE(p + 8), 0x800, 'tên UTF-8');
    const size = z.readUInt32LE(p + 24), nl = z.readUInt16LE(p + 28), at = z.readUInt32LE(p + 42), name = z.toString('utf8', p + 46, p + 46 + nl);
    assert.equal(z.readUInt32LE(at), 0x04034b50); assert.equal(z.toString('utf8', at + 30, at + 30 + nl), name);
    const body = z.subarray(at + 30 + nl, at + 30 + nl + size); assert.equal(zlib.crc32(body), z.readUInt32LE(p + 16), 'CRC ' + name);
    assert.equal(readPdf(body).title + '.pdf', name); assert.ok(size > 20000); got.push(name); p += 46 + nl;
  }
  assert.deepEqual(got, ['ALPHA GIẢ LẬP S10A 01.11.26.pdf', 'ALPHA GIẢ LẬP R20 01.11.26.pdf']);
  assert.match(await msgT(page), /Đã gom 2\/2 file PDF vào 1 file ZIP/);
  if (process.env.ZIP_OUT) await dl[0].saveAs(process.env.ZIP_OUT);
  await ctx.close();
});
