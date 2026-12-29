// E2E Tool CIC (bản 7: 1 bookmarklet gộp hỏi tin + lấy báo cáo, lưu theo nhóm).
// Chạy bookmarklet lấy từ cic/index.html trên trang CIC GIẢ LẬP (tests/fixtures) với dữ liệu GIẢ – không có MST/CCCD thật.
//   cd cic && npm run e2e
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize } from 'node:path';
import { execSync } from 'node:child_process';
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
  browser = await (await loadPlaywright()).chromium.launch();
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
  await page.uncheck(T + '#doPrint');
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

test('cá nhân: chỉ lấy loại báo cáo được nhập', async () => {
  const page = await browser.newPage();
  await page.goto(base + 'rep.html');
  await page.evaluate(d => { localStorage.clear(); window.DATA = d; }, DATA);
  await page.evaluate(TOOL);
  await newGroup(page, LIST.split('\n')[1]);
  await page.click(T + '.tabs button[data-t=rep]');
  await page.uncheck(T + '#doPrint');
  await page.fill(T + '#tnc', 'S11A'); await page.press(T + '#tnc', 'Tab');
  await page.click(T + '#rRun'); await waitIdle(page);
  assert.deepEqual(await page.evaluate(() => OPENED), ['601']);
  await page.close();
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
  assert.deepEqual([S.cfg.month, S.cfg.r20, S.cfg.doPrint], ['', true, true], 'cài đặt của bạn giữ nguyên');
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

test('gửi sang CIC Analyzer: không mở từ Analyzer -> tải file gói', async () => {
  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await ctx.newPage();
  await page.goto(base + 'rep.html');
  await fetchAll(page);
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

test('in PDF trong cửa sổ báo cáo: tên file đặt sẵn, Ctrl+P → Save xong cửa sổ tự đóng (cả cá nhân)', async () => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const titles = [], pops = [];
  ctx.on('page', async p => {   // giả lập người dùng: đợi dải vàng sẵn sàng rồi Ctrl+P → Save
    pops.push(p);
    try {
      await p.waitForFunction(() => { const h = document.getElementById('cic-hint'); return h && !h.classList.contains('wait'); }, null, { timeout: 30000, polling: 250 });
      await p.evaluate(() => dispatchEvent(new Event('beforeprint')));
      titles.push(await p.title());
      await p.evaluate(() => dispatchEvent(new Event('afterprint')));
    } catch (e) {}
  });
  await page.goto(base + 'rep.html');
  await page.evaluate(d => { localStorage.clear(); window.DATA = d; }, DATA);
  await page.evaluate(TOOL);
  await newGroup(page, LIST.split('\n').slice(0, 2).join('\n'));
  await page.click(T + '.tabs button[data-t=rep]');
  await page.click(T + '#rRun'); await waitIdle(page);
  assert.deepEqual(titles, ['ALPHA GIẢ LẬP S10A 01.11.26', 'ALPHA GIẢ LẬP R20 01.11.26', 'NGUYỄN VĂN GIẢ R21 02.11.26', 'NGUYỄN VĂN GIẢ S11A 02.11.26']);
  assert.ok(pops.length === 4 && pops.every(p => p.isClosed()), 'in xong tự đóng từng cửa sổ báo cáo');
  await ctx.close();
});
