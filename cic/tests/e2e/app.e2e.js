// E2E Tool CIC: chạy 2 bookmarklet (lấy từ cic/index.html) trên trang CIC GIẢ LẬP với dữ liệu GIẢ (không có MST/CCCD thật).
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
let server, base, browser, SRC = {};
before(async () => {
  const html = await readFile(join(ROOT, 'index.html'), 'utf8');
  for (const id of ['src', 'src2']) SRC[id] = html.match(new RegExp('<script type="text/plain" id="' + id + '">([\\s\\S]*?)</script>'))[1];
  server = http.createServer(async (req, res) => {
    const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '');
    try { const b = await readFile(join(ROOT, 'tests/fixtures', p)); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(b); }
    catch (e) { res.writeHead(404); res.end(); }
  }).listen(0);
  base = 'http://127.0.0.1:' + server.address().port + '/';
  browser = await (await loadPlaywright()).chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

// danh sách giả: 2 công ty + 2 cá nhân (CCCD 12 số, CCCD mất số 0 đầu còn 11 số), 1 CMND 9 số
const LIST = [
  '1\tCÔNG TY CỔ PHẦN ALPHA GIẢ LẬP\t0100000001',
  '2\tNGUYỄN VĂN GIẢ\t001090000001',
  '3\tTRẦN THỊ THỬ\t12090000002',
  '4\tCÔNG TY TNHH BETA GIẢ LẬP\t100000003',
  '5\tLÊ VĂN CŨ\t123456789'
].join('\n');

test('đọc danh sách: phân biệt công ty (MST) và cá nhân (CCCD/CMND)', async () => {
  const page = await browser.newPage();
  await page.goto(base + 'rep.html');
  await page.evaluate(() => localStorage.clear());
  await page.evaluate(SRC.src2);
  await page.fill('#data', LIST);           // Playwright xuyên shadow DOM
  await page.click('#load');
  const S = await page.evaluate(() => JSON.parse(localStorage.cicRep_v1));
  assert.deepEqual(S.list.map(c => [c.mst, c.kind]), [
    ['0100000001', 'pn'], ['001090000001', 'tn'], ['012090000002', 'tn'], ['0100000003', 'pn'], ['123456789', 'tn']
  ]);
  assert.match(await page.$eval('#st', e => e.textContent), /2 công ty \+ 3 cá nhân/);
  assert.equal((await page.$$eval('#q .t', xs => xs.map(x => x.textContent))).filter(t => t.startsWith('👤')).length, 3);
  await page.close();
});

test('lấy báo cáo: công ty S10A/R20, cá nhân lấy mọi loại đã trả', async () => {
  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await ctx.newPage();
  await page.goto(base + 'rep.html');
  await page.evaluate(() => {
    localStorage.clear();
    DATA = {
      // hỏi lại trong ngày -> 2 dòng mới nhất bị "Lỗi hỏi tin trong 24H" (không có báo cáo): phải lấy bản đã trả cùng ngày
      '0100000001': [{ ma: '511', loai: 'R20', tt: 'Lỗi hỏi tin trong 24H', hoi: '01/11/2026', tl: '' }, { ma: '510', loai: 'S10A', tt: 'Lỗi hỏi tin trong 24H', hoi: '01/11/2026', tl: '' },
        { ma: '502', loai: 'R20', tt: 'Đã trả gói tin', hoi: '01/11/2026', tl: '01/11/2026' }, { ma: '501', loai: 'S10A', tt: 'Đã trả gói tin', hoi: '01/11/2026', tl: '01/11/2026' }],
      '001090000001': [{ ma: '601', loai: 'S11A', tt: 'Đã trả gói tin', hoi: '02/11/2026', tl: '02/11/2026' }, { ma: '602', loai: 'R21', tt: 'Đã trả gói tin', hoi: '02/11/2026', tl: '02/11/2026' },
        { ma: '599', loai: 'S11A', tt: 'Đã trả gói tin', hoi: '01/10/2026', tl: '01/10/2026' }, { ma: '603', loai: 'S11T', tt: 'Đang xử lý', hoi: '03/11/2026', tl: '' }]
    };
  });
  await page.evaluate(SRC.src2);
  await page.fill('#data', LIST.split('\n').slice(0, 2).join('\n'));
  await page.click('#load');
  await page.uncheck('#auto');
  await page.click('#run');
  for (let i = 0; i < 200 && !/Đã lấy xong/.test(await page.$eval('#st', e => e.textContent)); i++) await sleep(250);
  const opened = await page.evaluate(() => OPENED);
  assert.deepEqual(opened, ['501', '502', '602', '601'], 'công ty: S10A, R20 đã trả (bỏ dòng Lỗi hỏi tin trong 24H); cá nhân: R21 + S11A mới nhất, bỏ S11T chưa trả');
  assert.match(await page.$eval('#st', e => e.textContent), /1 công ty \+ 1 cá nhân/);
  const btns = await page.$$eval('#dls button', bs => bs.map(b => b.textContent));
  assert.deepEqual(btns, ['⬇ Tải Word R20 (1)', '⬇ Tải Word R21 (1)', '⬇ Tải Word S10A (1)', '⬇ Tải Word S11A (1)']);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#dls button[data-sp="S11A"]')]);
  const doc = await readFile(await dl.path(), 'utf8');
  assert.match(doc, /Mã số phiếu: 601/);
  assert.doesNotMatch(doc, /Mã số phiếu: 599/);
  await ctx.close();
});

test('cá nhân: chỉ lấy loại báo cáo được nhập', async () => {
  const page = await browser.newPage();
  await page.goto(base + 'rep.html');
  await page.evaluate(() => {
    localStorage.clear();
    DATA = { '001090000001': [{ ma: '601', loai: 'S11A', tt: 'Đã trả gói tin', hoi: '02/11/2026', tl: '02/11/2026' }, { ma: '602', loai: 'R21', tt: 'Đã trả gói tin', hoi: '02/11/2026', tl: '02/11/2026' }] };
  });
  await page.evaluate(SRC.src2);
  await page.fill('#data', LIST.split('\n')[1]);
  await page.click('#load');
  await page.uncheck('#auto');
  await page.fill('#tnc', 'S11A'); await page.press('#tnc', 'Tab');
  await page.click('#run');
  for (let i = 0; i < 120 && !/Đã lấy xong/.test(await page.$eval('#st', e => e.textContent)); i++) await sleep(250);
  assert.deepEqual(await page.evaluate(() => OPENED), ['601']);
  await page.close();
});

test('hỏi tin: cá nhân điền Số CMND/Hộ chiếu, tự đổi Loại khách hàng rồi dừng chờ chọn sản phẩm', async () => {
  const page = await browser.newPage();
  page.on('dialog', d => d.accept());
  await page.goto(base + 'ask.html');
  await page.evaluate(() => localStorage.clear());
  await page.evaluate(SRC.src);
  await page.fill('#data', LIST.split('\n').slice(0, 2).join('\n'));
  await page.click('#load');
  await page.check('#auto');
  await page.fill('#delay', '200'); await page.press('#delay', 'Tab');
  await page.click('#run');
  for (let i = 0; i < 120 && !/Loại sản phẩm/.test(await page.$eval('#st', e => e.textContent)); i++) await sleep(250);
  assert.equal(await page.evaluate(() => SENT.length), 1, 'công ty đã gửi');
  assert.equal(await page.evaluate(() => lkh.value), 'TN', 'tool đổi Loại khách hàng sang Thể nhân');
  assert.match(await page.$eval('#st', e => e.textContent), /NGUYỄN VĂN GIẢ là CÁ NHÂN/);
  await page.click('#run');                        // người dùng chọn sản phẩm xong, bấm Tiếp tục
  for (let i = 0; i < 120 && (await page.evaluate(() => SENT.length)) < 2; i++) await sleep(250);
  assert.deepEqual(await page.evaluate(() => SENT), [
    { kind: 'PN', name: 'CÔNG TY CỔ PHẦN ALPHA GIẢ LẬP', id: '0100000001', dk: '0100000001', addr: 'Việt Nam' },
    { kind: 'TN', name: 'NGUYỄN VĂN GIẢ', id: '001090000001', dk: '', addr: 'Việt Nam' }
  ]);
  await page.close();
});

const REP_DATA = {
  '0100000001': [{ ma: '501', loai: 'S10A', tt: 'Đã trả gói tin', hoi: '01/11/2026', tl: '01/11/2026' }, { ma: '502', loai: 'R20', tt: 'Đã trả gói tin', hoi: '01/11/2026', tl: '01/11/2026' }],
  '001090000001': [{ ma: '601', loai: 'S11A', tt: 'Đã trả gói tin', hoi: '02/11/2026', tl: '02/11/2026' }]
};
async function fetchAll(page) {
  await page.evaluate(d => { localStorage.clear(); DATA = d; }, REP_DATA);
  await page.evaluate(SRC.src2);
  await page.fill('#data', LIST.split('\n').slice(0, 2).join('\n'));
  await page.click('#load');
  await page.uncheck('#auto');
  await page.click('#run');
  for (let i = 0; i < 200 && !/Đã lấy xong/.test(await page.$eval('#st', e => e.textContent)); i++) await sleep(250);
}

test('gửi sang CIC Analyzer: trang CIC mở từ Analyzer -> gửi thẳng, đúng thứ tự, chữ có Tab như copy tay', async () => {
  const ctx = await browser.newContext();
  const an = await ctx.newPage();
  await an.goto(base + 'an.html');
  const [rep] = await Promise.all([ctx.waitForEvent('page'), an.evaluate(() => openCis())]);
  await rep.waitForLoadState();
  await fetchAll(rep);
  await rep.click('#toAn');
  for (let i = 0; i < 40 && !/Đã gửi/.test(await rep.$eval('#st', e => e.textContent)); i++) await sleep(250);
  assert.match(await rep.$eval('#st', e => e.textContent), /Đã gửi 3 báo cáo \(có 1 báo cáo cá nhân\) sang CIC Analyzer/);
  const got = await an.evaluate(() => GOT);
  assert.equal(got.length, 1);
  assert.deepEqual(got[0].reports.map(r => [r.stt, r.sp, r.kind, r.mst]), [[1, 'S10A', 'pn', '0100000001'], [1, 'R20', 'pn', '0100000001'], [2, 'S11A', 'tn', '001090000001']]);
  assert.match(got[0].reports[0].text, /Mã số phiếu: 501/);
  await ctx.close();
});

test('gửi sang CIC Analyzer: không mở từ Analyzer -> tải file gói', async () => {
  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await ctx.newPage();
  await page.goto(base + 'rep.html');
  await fetchAll(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#toAn')]);
  assert.match(dl.suggestedFilename(), /^CIC_cho_Analyzer_3bc_.*\.cicpack\.json$/);
  const pack = JSON.parse(await readFile(await dl.path(), 'utf8'));
  assert.equal(pack.type, 'cic-tool-reports');
  assert.deepEqual(pack.reports.map(r => r.sp), ['S10A', 'R20', 'S11A']);
  await ctx.close();
});
