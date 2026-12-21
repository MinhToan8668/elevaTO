// E2E Tool tra CIF: chạy bookmarklet lấy từ cif/index.html trên trang KYC GIẢ LẬP (tests/fixtures/kyc.html).
// Dữ liệu giả – không có MST/CCCD/CIF thật.   cd cif && npm run e2e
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
const T = '#cif-tool ';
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

const DB = {
  '0100000001': [['00000101', 'TỔNG CÔNG TY GIẢ LẬP ALPHA RẤT DÀI TÊN', 'BUL']],
  '0100000002': [['00000201', 'CÔNG TY BETA GIẢ', 'BUL'], ['00000202', 'CÔNG TY BETA GIẢ (CN)', 'BUL']],
  '0100000003': 'toast',
  '0100000004': 'empty',
  '0100000005': { rows: [['00000501', 'CÔNG TY CHẬM GIẢ', 'BUL']], delay: 2500 },
  '0100000006': 'silent',
  '001090000007': [['00000701', 'NGUYỄN VĂN GIẢ', 'CCCD']]
};
const LIST = [
  'STT\tMST\tTên doanh nghiệp',
  '1\t0100000001\tTổng Công ty Giả lập Alpha',
  '2\t0100000002\tCông ty TNHH Beta Giả',
  '3\t0100000003\tCông ty Cổ phần Gamma Giả',
  '4\t0100000004\tCông ty Cổ phần Delta Giả',
  '5\t0100000005\tCông ty Cổ phần Chậm Giả',
  '6\t0100000006\tCông ty Cổ phần Im Lặng Giả'
].join('\n');

async function open(page, cfg, q) {
  await page.goto(base + 'kyc.html' + (q || ''));
  await page.evaluate(([db, cfg]) => {
    localStorage.clear(); window.DB = db;
    localStorage.setItem('cifTool_v1', JSON.stringify({ cfg: Object.assign({ gap: 0, tmo: 10, quiet: 1.5 }, cfg || {}) }));
    window.__copied = []; const o = HTMLTextAreaElement.prototype.select;
    HTMLTextAreaElement.prototype.select = function () { window.__copied.push(this.value); return o.call(this); };
  }, [DB, cfg]);
  await page.evaluate(TOOL);
}
async function newGroup(page, text, name) {
  page.once('dialog', d => d.accept(name || 'Nhóm thử'));
  await page.$eval(T + '#paste', e => { e.open = true; });
  await page.fill(T + '#data', text);
  await page.click(T + '#gnew');
  await sleep(150);
}
const st = page => page.evaluate(() => JSON.parse(localStorage.getItem('cifTool_v1')));
const msgT = page => page.$eval(T + '#st', e => e.textContent);
async function waitIdle(page) { await sleep(400); for (let i = 0; i < 400; i++) { if (!(await page.$eval(T + '#run', b => b.disabled))) return; await sleep(200); } throw new Error('timeout'); }

test('đọc danh sách: MST, MST mất số 0, CCCD mất số 0, CMND, bỏ dòng tiêu đề và MST trùng', async () => {
  const page = await browser.newPage();
  await open(page);
  const r = await page.evaluate(() => window.__cifTool.parse([
    'STT\tMST\tTên doanh nghiệp', '1\t0300000001\tCông ty A', '2\t300000002\tCông ty Cổ phần B',
    '3\t12090000003\tNguyễn Văn C', '4\t123456789\tLê Thị D', '5\t0300000001\tCông ty A (trùng)', '6\t0300000009-001\tCN Công ty E', '0300000010'
  ].join('\n')));
  assert.deepEqual(r.map(c => [c.mst, c.kind]), [['0300000001', 'pn'], ['0300000002', 'pn'], ['012090000003', 'tn'], ['123456789', 'tn'], ['0300000009-001', 'pn'], ['0300000010', 'pn']]);
  assert.equal(r[0].name, 'Công ty A');
  await page.click(T + '#gnew');
  assert.match(await msgT(page), /Ô dán đang trống/);
  await page.close();
});

test('tra cả nhóm: 1 CIF, nhiều CIF, báo không tìm thấy, bảng rỗng, trang chậm, trang im lặng', async () => {
  const page = await browser.newPage();
  await open(page);
  await newGroup(page, LIST);
  await page.click(T + '#run');
  await waitIdle(page);
  const S = await st(page), g = S.groups[S.cur];
  const res = m => g.res[m];
  assert.equal(res('0100000001').st, 'ok');
  assert.deepEqual(res('0100000001').rows[0], { cif: '00000101', name: 'TỔNG CÔNG TY GIẢ LẬP ALPHA RẤT DÀI TÊN', type: 'BUL', id: '0100000001' });
  assert.deepEqual(res('0100000002').rows.map(r => r.cif), ['00000201', '00000202']);
  assert.equal(res('0100000003').st, 'none'); assert.match(res('0100000003').note, /not found/);
  assert.equal(res('0100000004').st, 'none');
  assert.equal(res('0100000005').st, 'ok'); assert.equal(res('0100000005').rows[0].cif, '00000501');
  assert.equal(res('0100000006').st, 'none', 'bảng còn kết quả cũ của MST khác thì không được lấy nhầm');
  assert.deepEqual(await page.evaluate(() => window.CALLS), ['0100000001', '0100000002', '0100000003', '0100000004', '0100000005', '0100000006']);
  assert.match(await msgT(page), /đã tra 6 dòng, 3 dòng có CIF/);

  // copy cột CIF đúng thứ tự, dòng chưa có để trống
  await page.click(T + '#cpCif');
  assert.deepEqual((await page.evaluate(() => window.__copied)).pop().split(/\r?\n/), ['00000101', '00000201, 00000202', '', '', '00000501', '']);
  await page.click(T + '#cpAll');
  const tab = (await page.evaluate(() => window.__copied)).pop().split(/\r?\n/);
  assert.equal(tab[0], 'STT\tMST/CCCD\tTên trong DS\tCIF\tTên trên core\tID Type\tGhi chú');
  assert.equal(tab[1], '1\t0100000001\tTổng Công ty Giả lập Alpha\t00000101\tTỔNG CÔNG TY GIẢ LẬP ALPHA RẤT DÀI TÊN\tBUL\t');

  // CSV giữ số 0 đầu
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click(T + '#dlCsv')]);
  assert.equal(dl.suggestedFilename(), 'TraCIF_Nhom_thu.csv');
  const csv = await readFile(await dl.path(), 'utf8');
  assert.ok(csv.startsWith('\ufeffSTT,MST/CCCD,'));
  assert.match(csv, /\r\n1,"=""0100000001""",Tổng Công ty Giả lập Alpha,"=""00000101""",/);

  // tra lại các dòng ✗: lần này core đã có CIF cho 0100000004
  await page.evaluate(() => { window.DB['0100000004'] = [['00000401', 'DELTA GIẢ', 'BUL']]; window.CALLS = []; });
  await page.click(T + '#redo');
  await waitIdle(page);
  assert.deepEqual(await page.evaluate(() => window.CALLS), ['0100000003', '0100000004', '0100000006']);
  const S2 = await st(page);
  assert.equal(S2.groups[S2.cur].res['0100000004'].rows[0].cif, '00000401');
  await page.close();
});

test('dừng giữa chừng rồi tra tiếp; đổi sang cá nhân thì dừng chờ đổi Client Group', async () => {
  const page = await browser.newPage();
  await open(page);
  await page.evaluate(() => { window.DELAY = 600; });
  await newGroup(page, ['1\t0100000001\tCông ty A', '2\t0100000002\tCông ty B', '3\t001090000007\tNguyễn Văn Giả'].join('\n'));
  await page.click(T + '#run');
  await sleep(300);
  await page.click(T + '#stop');
  await waitIdle(page);
  let S = await st(page);
  assert.equal(Object.keys(S.groups[S.cur].res).length, 0, 'dừng khi đang chờ thì không ghi kết quả dòng đó');
  await page.click(T + '#run');
  await waitIdle(page);
  S = await st(page);
  assert.deepEqual(Object.keys(S.groups[S.cur].res), ['0100000001', '0100000002']);
  assert.match(await msgT(page), /CÁ NHÂN 👤 001090000007[\s\S]*Khách hàng cá nhân/);
  await page.click(T + '#run');
  await waitIdle(page);
  assert.match(await msgT(page), /CÁ NHÂN 👤 001090000007/, 'chưa đổi Client Group thì vẫn dừng');
  await page.selectOption('#grp', 'Khách hàng cá nhân');
  await page.click(T + '#run');
  await waitIdle(page);
  S = await st(page);
  assert.equal(S.groups[S.cur].res['001090000007'].rows[0].cif, '00000701');
  // bấm vào 1 dòng → tra lại riêng dòng đó (đã đổi Client Group về tổ chức nên không dừng)
  await page.selectOption('#grp', 'Khách hàng tổ chức');
  await page.evaluate(() => { window.CALLS = []; });
  await page.click(T + '#q div[data-i="1"]');
  await page.click(T + '#q button[data-a=one]');
  await waitIdle(page);
  assert.deepEqual(await page.evaluate(() => window.CALLS), ['0100000002']);
  await page.close();
});

test('không tìm được ô ID Number qua nhãn thì dùng ô người dùng vừa bấm vào', async () => {
  const page = await browser.newPage();
  await page.goto(base + 'kyc.html');
  await page.evaluate(() => { document.querySelectorAll('.lbl')[1].textContent = 'Mã định danh KH'; });
  await page.evaluate(db => { localStorage.clear(); window.DB = db; localStorage.setItem('cifTool_v1', JSON.stringify({ cfg: { gap: 0, tmo: 10, quiet: 1.5 } })); }, DB);
  await page.evaluate(TOOL);
  await newGroup(page, '1\t0100000001\tCông ty A');
  await page.click(T + '#run');
  await waitIdle(page);
  assert.match(await msgT(page), /Không thấy ô "ID Number"/);
  await page.click('#idn');
  await page.click(T + '#run');
  await waitIdle(page);
  const S = await st(page);
  assert.equal(S.groups[S.cur].res['0100000001'].rows[0].cif, '00000101');
  await page.close();
});

test('bảng kiểu trang thật: tiêu đề/thân tách rời, cột Date of Birth, lúc tải hiện tạm "No records found"', async () => {
  const page = await browser.newPage();
  await open(page, { quiet: 2 }, '?prime');
  await newGroup(page, ['1\t0100000001\tTổng Công ty A', '2\t0100000002\tCông ty B', '3\t0100000003\tCông ty C', '4\t0100000006\tCông ty Im lặng'].join('\n'));
  await page.click(T + '#run');
  await waitIdle(page);
  const S = await st(page), g = S.groups[S.cur];
  assert.deepEqual(g.list.map(c => [g.res[c.mst].st, (g.res[c.mst].rows || []).map(r => r.cif).join(',')]),
    [['ok', '00000101'], ['ok', '00000201,00000202'], ['none', ''], ['none', '']]);
  assert.equal(g.res['0100000001'].rows[0].type, 'BUL');
  assert.equal(g.res['0100000001'].rows[0].id, '0100000001');
  await page.close();
});

test('sửa MST 1 dòng (công ty đổi MST): lưu MST mới, tra lại ngay, ghi MST cũ vào Ghi chú', async () => {
  const page = await browser.newPage();
  await open(page);
  await page.evaluate(() => { window.DB['0100000008'] = [['00000801', 'CÔNG TY GAMMA GIẢ (MST MỚI)', 'BUL']]; });
  await newGroup(page, ['1\t0100000003\tCông ty Cổ phần Gamma Giả', '2\t0100000002\tCông ty TNHH Beta Giả'].join('\n'));
  await page.click(T + '#run');
  await waitIdle(page);
  let S = await st(page), g = S.groups[S.cur];
  assert.equal(g.res['0100000003'].st, 'none');

  // MST không hợp lệ → báo, không đổi
  await page.click(T + '#q div[data-i="0"]');
  await page.click(T + '#q button[data-a=edit]');
  await page.fill(T + '#emst', '12ab');
  await page.press(T + '#emst', 'Enter');
  assert.match(await msgT(page), /không hợp lệ/);
  // trùng MST dòng khác → báo, không đổi
  await page.fill(T + '#emst', '0100000002');
  await page.click(T + '#q button[data-a=save]');
  assert.match(await msgT(page), /đã có ở dòng 2/);
  S = await st(page);
  assert.equal(S.groups[S.cur].list[0].mst, '0100000003');

  // MST đúng (gõ có dấu cách) → lưu & tra lại riêng dòng đó
  await page.evaluate(() => { window.CALLS = []; });
  await page.fill(T + '#emst', '0100 000 008');
  await page.click(T + '#q button[data-a=save]');
  await waitIdle(page);
  assert.deepEqual(await page.evaluate(() => window.CALLS), ['0100000008']);
  S = await st(page); g = S.groups[S.cur];
  assert.deepEqual([g.list[0].mst, g.list[0].old, g.list[0].kind], ['0100000008', '0100000003', 'pn']);
  assert.equal(g.res['0100000008'].rows[0].cif, '00000801');
  assert.equal(g.res['0100000003'], undefined, 'bỏ kết quả của MST cũ');
  assert.match(await page.$eval(T + '#q div[data-i="0"]', e => e.textContent), /0100000008.*✎/);

  await page.click(T + '#cpCif');
  assert.deepEqual((await page.evaluate(() => window.__copied)).pop().split(/\r?\n/), ['00000801', '00000201, 00000202']);
  await page.click(T + '#cpAll');
  const tab = (await page.evaluate(() => window.__copied)).pop().split(/\r?\n/);
  assert.equal(tab[1], '1\t0100000008\tCông ty Cổ phần Gamma Giả\t00000801\tCÔNG TY GAMMA GIẢ (MST MỚI)\tBUL\tMST cũ: 0100000003');

  // sửa lại về MST ban đầu → không còn ghi MST cũ
  await page.click(T + '#q div[data-i="0"]');
  await page.click(T + '#q button[data-a=edit]');
  await page.fill(T + '#emst', '0100000003');
  await page.press(T + '#emst', 'Enter');
  await waitIdle(page);
  S = await st(page); g = S.groups[S.cur];
  assert.deepEqual([g.list[0].mst, g.list[0].old], ['0100000003', '']);
  assert.equal(g.res['0100000003'].st, 'none');
  await page.close();
});

test('sang tab khác vẫn tra tiếp: hẹn giờ của tab bị làm chậm thì tool chờ bằng Web Worker; tiêu đề tab hiện tiến độ', async () => {
  const page = await browser.newPage();
  await open(page);
  await page.evaluate(() => { window.DELAY = 200; });
  await newGroup(page, ['1\t0100000001\tA', '2\t0100000002\tB', '3\t0100000004\tC'].join('\n'));
  // giả lập tab nền: mọi setTimeout của trang chậm thêm 2 giây, document.hidden = true
  await page.evaluate(() => {
    const st = window.setTimeout.bind(window);
    window.setTimeout = (f, ms, ...a) => st(f, (ms || 0) + 2000, ...a);
    Object.defineProperty(document, 'hidden', { get: () => true });
    window.__titles = []; new MutationObserver(() => window.__titles.push(document.title)).observe(document.querySelector('title'), { childList: true, subtree: true, characterData: true });
  });
  const t0 = Date.now();
  await page.click(T + '#run');
  await waitIdle(page);
  const sec = (Date.now() - t0) / 1000;
  const S = await st(page), g = S.groups[S.cur];
  assert.deepEqual(['0100000001', '0100000002', '0100000004'].map(m => g.res[m].st), ['ok', 'ok', 'none']);
  assert.ok(sec < 12, 'tra 3 dòng mất ' + sec + ' giây (bản cũ không có Worker mất khoảng 20 giây)');
  const titles = await page.evaluate(() => window.__titles);
  assert.ok(titles.includes('[1/3] KYC giả lập') && titles.includes('[3/3] KYC giả lập'), JSON.stringify(titles));
  assert.equal(await page.title(), 'KYC giả lập');
  await page.close();
});

test('hộp thoại Error "existing in multiple CIF": tool tự bấm OK, vẫn lấy đủ CIF trong bảng, ghi chú lại, tra tiếp dòng sau', async () => {
  const page = await browser.newPage();
  await open(page);
  await page.evaluate(() => {
    window.DB['0100000008'] = { rows: [['00000801', 'CÔNG TY NHIỀU CIF GIẢ', 'BUS'], ['00000802', 'CÔNG TY NHIỀU CIF GIẢ', 'BUS']],
      modal: 'This ID Number is existing in multiple CIF. Can not continue process. Please re-check customer information.' };
  });
  await newGroup(page, ['1\t0100000008\tCông ty Nhiều CIF', '2\t0100000001\tCông ty A'].join('\n'));
  await page.click(T + '#run');
  await waitIdle(page);
  const S = await st(page), g = S.groups[S.cur];
  assert.deepEqual(g.res['0100000008'].rows.map(r => r.cif), ['00000801', '00000802']);
  assert.match(g.res['0100000008'].note, /^Trang báo: This ID Number is existing in multiple CIF/);
  assert.equal(g.res['0100000001'].rows[0].cif, '00000101');
  assert.equal(await page.evaluate(() => window.OK_CLICKS), 1);
  assert.equal(await page.$('modal-container'), null, 'hộp thoại đã được đóng');
  await page.click(T + '#cpAll');
  const tab = (await page.evaluate(() => window.__copied)).pop().split(/\r?\n/);
  assert.match(tab[1], /\t00000801, 00000802\t.*\t2 CIF; Trang báo: This ID Number is existing in multiple CIF/);
  await page.close();
});
