// E2E trong Chromium thật: bookmarklet (lấy đúng từ index.html) chạy trên trang Hải quan GIẢ LẬP (khác domain với tool).
// Trang giả có captcha đổi mỗi lần tải, sai captcha thì alert; 3 kiểu: bấm gọi AJAX / bấm tải lại cả trang / trang chặn iframe.
// Gemini giả lập (đọc đúng mã captcha hiện tại, lần đầu cố tình sai để thử lại). Số liệu đều là số giả.
//   cd haiquan && npm run e2e        (E2E_SHOTS=/thư/mục để lưu ảnh chụp)
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');
const JSZip = require('../lib/jszip.js');

const ROOT = path.join(__dirname, '..', '..');
const SHOTS = process.env.E2E_SHOTS || '';
function loadPlaywright() {
  try { return require('playwright'); } catch (e) { return require(path.join(execSync('npm root -g').toString().trim(), 'playwright')); }
}

// ------------------------------------------------------------------ trang HQ giả
let code = 'abcde';
const DATA = {
  '108000000001': { tq: '14-04-2026 16:39:12', kv: '14-04-2026 22:19:08', luong: 'Luồng Vàng', con: '0' },
  '108000000002': { tq: '', kv: '', luong: 'Luồng Đỏ', con: '1,000' },
};
function ketQua(tk, dn) {
  const d = DATA[tk];
  if (!d) return '<p style="color:red;text-align:center">Không tìm thấy thông tin tờ khai</p>';
  const rows = [['Mã hải quan', '60CB'], ['Tên hải quan', 'Hải quan cửa khẩu ABC'], ['Mã loại hình', 'A12'], ['Tên loại hình', 'Nhập kinh doanh sản xuất'], ['Năm đăng ký', '2026'],
    ['Số tờ khai', tk], ['Ngày đăng ký', '13-04-2026'], ['Mã đơn vị', dn], ['Ngày thông quan', d.tq], ['Ngày qua khu vực giám sát', d.kv], ['Tên luồng', d.luong]];
  return '<h4>THÔNG TIN TỜ KHAI</h4><table class="t">' + rows.map((r) => `<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join('') + '</table>' +
    '<h4>THÔNG TIN CHI TIẾT</h4><table class="t"><tr><th>Tên loại thuế:</th><td colspan="4">Thuế xuất nhập khẩu</td></tr><tr><th>Tên tài khoản:</th><td colspan="4">Tài khoản nộp ngân sách</td></tr>' +
    `<tr><th rowspan="2">Thông tin thuế</th><th>Sắc thuế</th><th>Phải nộp</th><th>Đã nộp</th><th>Còn lại</th></tr><tr><td>Thuế giá trị gia tăng</td><td>5,850,893</td><td>5,850,893</td><td>${d.con}</td></tr></table>` +
    '<h4>THÔNG TIN NGƯỜI KIỂM TRA</h4><table class="t"><tr><td><b>Trạng thái xử lý: Hoàn thành xử lý</b><br><br><b>Công chức kiểm tra hồ sơ: Nguyễn Văn A</b><br><br><b>Công chức kiểm tra hàng hóa:</b><br><br><b>Thời gian hiển thị: 11/12/2026 15:19:07</b></td></tr></table>';
}
// 3 kiểu hiển thị captcha: ảnh <img> (mặc định), ảnh nền CSS (kieu=bg), chữ HTML từng ô (kieu=text)
function capHtml(q) {
  if (q.get('kieu') === 'bg') return `<div id="ci" style="display:inline-block;width:60px;height:22px;background:url(/captcha?${Date.now()}) no-repeat"></div>`;
  if (q.get('kieu') === 'text') {
    code = Math.random().toString(36).replace(/[^a-z]/g, '').padEnd(5, 'x').slice(0, 5);
    return `<span id="ci" style="font:italic 15px serif;border:1px solid #99f">${code.split('').map((c) => '<i style="margin:0 3px">' + c + '</i>').join('')}</span>`;
  }
  return `<img id="ci" src="/captcha?${Date.now()}" width="60" height="22">`;
}
function trang(q) {
  const reload = q.get('mode') === 'reload';
  let kq = '', script = '';
  if (reload && q.get('tk')) {
    if (q.get('cap') !== q.get('_c')) script = '<script>alert("Mã captcha không đúng")</script>';
    else kq = ketQua(q.get('tk'), q.get('dn'));
  }
  const v = (k) => (reload && q.get(k)) || '';
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>Hải quan Việt Nam (giả lập)</title>${script}<style>
body{margin:0;font:13px Arial}header{height:140px;background:linear-gradient(90deg,#0b4ea2,#3b82c4);color:#fff}
header .c,.wrap,footer .c{width:890px;margin:0 auto}header h1{margin:0;padding:30px 0 0}nav{background:#fff;color:#0b4ea2;padding:8px;border-radius:6px;margin-top:20px}
.wrap{display:flex;gap:12px;padding:10px 0 20px}.menu{width:208px}.menu div{background:#1a7fc8;color:#fff;padding:9px;margin-bottom:3px;border-radius:4px}
.main{flex:1}.t{border-collapse:collapse;width:100%}.t th,.t td{border:1px solid #ddd;padding:7px;text-align:left}
h4{color:#0b6db8;text-align:center}footer{background:#0b4ea2;color:#fff;height:120px;border-top:3px solid #fc0}</style></head><body>
<header><div class="c"><h1>HẢI QUAN VIỆT NAM</h1><nav>TRANG CHỦ · GIỚI THIỆU · DỊCH VỤ CÔNG TRỰC TUYẾN</nav></div></header>
<div class="wrap" style="flex-direction:column"><h2 style="font-weight:400;margin:6px 0">Dịch vụ công trực tuyến</h2><div style="display:flex;gap:12px">
<div class="menu"><div>Hệ thống DVCTT</div><div>Hệ thống VNACCS/ VCIS</div><div>Cổng thanh toán điện tử</div><div>Các dịch vụ công khác</div><p>Tra cứu thông tin tờ khai</p></div>
<div id="popupGopY" style="display:none"><input name="captchaGopY" placeholder="Nhập mã captcha"><img id="capGopY" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='22'%3E%3Ctext x='4' y='16'%3Ezzzzz%3C/text%3E%3C/svg%3E"></div>
<div class="main"><h3>Tra cứu thông tin tờ khai hải quan</h3>
<form id="f" onsubmit="return false"><input type="hidden" name="mode" value="${reload ? 'reload' : ''}">
<label>Số tờ khai:</label><input name="tk" placeholder="Số tờ khai" value="${v('tk')}"><label>Mã doanh nghiệp:</label><input name="dn" placeholder="Mã doanh nghiệp" value="${v('dn')}">
<label>Số chứng minh thư:</label><input name="cmt" placeholder="Số chứng minh thư" value="${v('cmt')}"><br>
<span><input name="cap" placeholder="Nhập mã Captcha"> ${capHtml(q)} <button type="button" onclick="var c=document.getElementById('ci');if(c.tagName==='IMG')c.src='/captcha?'+Date.now()">⟳</button></span><br>
<button type="button" id="lay"><i>🔍</i> Lấy thông tin</button></form><div id="kq">${kq}</div></div></div></div>
<footer><div class="c">Cổng Thông tin điện tử Cục Hải quan (giả lập)</div></footer>
<script>
document.getElementById('lay').onclick = async () => {
  const f = document.getElementById('f'), p = new URLSearchParams(new FormData(f));
  if (${reload}) { location.href = '/index.jsp?' + p.toString(); return; }
  const r = await (await fetch('/api?' + p.toString())).json();
  if (r.err === 'captcha') { alert('Mã captcha không đúng'); ci.src = '/captcha?' + Date.now(); return; }
  document.getElementById('kq').innerHTML = r.html;
};
</script></body></html>`;
}
let hqServer, toolServer, HQ, TOOL, browser;
before(async () => {
  hqServer = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/captcha') {
      code = Math.random().toString(36).replace(/[^a-z]/g, '').padEnd(5, 'x').slice(0, 5);
      res.writeHead(200, { 'content-type': 'image/svg+xml' });
      return res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="60" height="22"><rect width="60" height="22" fill="#fff"/><text x="4" y="16" font-size="14" fill="#0000aa">${code}</text></svg>`);
    }
    if (u.pathname === '/api') {
      const q = u.searchParams;
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(q.get('cap') !== code ? { err: 'captcha' } : { html: ketQua(q.get('tk'), q.get('dn')) }));
    }
    const q = u.searchParams; q.set('_c', code);
    const h = { 'content-type': 'text/html; charset=utf-8' };
    if (q.get('xfo')) h['x-frame-options'] = 'DENY';
    res.writeHead(200, h);
    res.end(trang(q));
  });
  toolServer = http.createServer((req, res) => {
    const p = path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^[/\\]+/, '') || 'index.html';
    fs.readFile(path.join(ROOT, p), (err, body) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript' }[path.extname(p)] || 'application/octet-stream' });
      res.end(body);
    });
  });
  await new Promise((r) => hqServer.listen(0, '127.0.0.1', r));
  await new Promise((r) => toolServer.listen(0, 'localhost', r));
  HQ = `http://127.0.0.1:${hqServer.address().port}`;
  TOOL = `http://localhost:${toolServer.address().port}/`;
  const pw = loadPlaywright();
  browser = await pw.chromium.launch(process.env.E2E_CHROME ? { executablePath: process.env.E2E_CHROME } : {});
});
after(async () => { await browser?.close(); hqServer?.close(); toolServer?.close(); });

const BANG_KE = [
  'STT\tĐỐI TÁC\tSỐ HỢP ĐỒNG\tSỐ TIỀN HỢP ĐỒNG\tTỜ KHAI THÔNG QUAN\tSỐ TIỀN TỜ KHAI\tSỐ INVOICE',
  '1\t\tHĐ-01/2026\t31,900.44\t108000000001\t2,520.22\tINV-01',
  '2\t\tHĐ-02/2026\t7,507.44\t108000000002\t7,507.44\tINV-02',
  '3\t\tHĐ-03/2026\t2,419.22\t\t\tINV-03',
  '4\t\tHĐ-04/2026\t4,725.00\t108000000003\t24,570.00\tINV-04',
].join('\n');

async function moTool(params, n, opt = {}) {
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1366, height: 800 } });
  let geminiCalls = 0;
  await ctx.route('https://generativelanguage.googleapis.com/**', (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' } });
    const u = r.request().url();
    if (r.request().method() === 'GET' && /\/models\?/.test(u)) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ models: [
      { name: 'models/gemini-2.5-pro', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] },
      { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] }] }) });
    if (/gemini-cu:/.test(u)) return r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"error":{"code":404,"message":"This model models/gemini-cu is no longer available to new users."}}' });
    geminiCalls++;
    const text = geminiCalls === 1 ? 'zzzzz' : opt.verbose ? 'The captcha is: ' + code : code; // lần đầu sai → tool phải tự thử lại
    r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }) });
  });
  const errors = [];
  ctx.on('page', (p) => { p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept()); });
  const toolPage = await ctx.newPage();
  await toolPage.goto(TOOL);
  const bm = await toolPage.getAttribute('#bm', 'href');
  assert.match(bm, /^javascript:/);
  const site = await ctx.newPage();
  await site.goto(HQ + '/index.jsp?pageId=136&cid=93' + params);
  const bam = () => site.evaluate((c) => { (0, eval)(decodeURIComponent(c.slice('javascript:'.length))); }, bm); // = bấm dấu trang
  // giả lập bảng của bản cũ còn mở trên trang: bản mới phải gỡ nó đi chứ không hiện lại bảng cũ
  await site.evaluate(() => { const d = document.createElement('div'); d.id = 'bangCu'; document.body.appendChild(d); window.__hqTool = { v: 'cu', show() {}, destroy() { d.remove(); } }; });
  if (opt.model) await site.evaluate((m) => localStorage.setItem('hq_tool_v1', JSON.stringify({ cfg: { model: m, modelChon: true, gemini: true } })), opt.model);
  await bam();
  await site.locator('#mst').waitFor();
  assert.equal(await site.locator('#bangCu').count(), 0);
  assert.match(await site.evaluate(() => window.__hqTool.v), /^\d{4}\./);
  await site.locator('#mst').fill('4000000000'); await site.locator('#mst').dispatchEvent('change');
  await site.locator('#cccd').fill('012345678901'); await site.locator('#cccd').dispatchEvent('change');
  // Gemini key nằm trong ⚙ Cài đặt, mặc định ẩn, ô nhập dạng mật khẩu
  assert.equal(await site.locator('#key').isVisible(), false);
  assert.match(await site.locator('#gstat').textContent(), /tự gõ/);
  await site.locator('#gear').click();
  assert.equal(await site.locator('#key').getAttribute('type'), 'password');
  await site.locator('#key').fill('test-key');
  await site.locator('#cfgOk').click();
  assert.equal(await site.locator('#key').isVisible(), false);
  assert.match(await site.locator('#gstat').textContent(), /Gemini đọc tự động/);
  await site.locator('#ta').fill(BANG_KE);
  await site.locator('#load').click();
  assert.match(await site.locator('#msg').textContent(), /Đã nạp 3 tờ khai/);
  await site.locator('#go').click();
  const S = () => site.evaluate(() => JSON.parse(localStorage.getItem('hq_tool_v1') || '{}')).catch(() => ({}));
  return { ctx, site, errors, bam, S, ten: (params.match(/[a-z]+=\w+/g) || ['ajax']).join('_').replace(/=/g, ''), geminiCalls: () => geminiCalls };
}
async function choXong(t, n, onTick) {
  const t0 = Date.now();
  for (;;) {
    const s = await t.S();
    if (s.res && Object.keys(s.res).length >= n && !s.running) return s;
    if (Date.now() - t0 > 120000) {
      const m = await t.site.locator('#msg').textContent().catch(() => '');
      throw new Error('Quá giờ. Trạng thái: ' + JSON.stringify(s).slice(0, 600) + '\nmsg: ' + m + '\nlỗi: ' + t.errors.join('\n'));
    }
    if (onTick) await onTick();
    await new Promise((r) => setTimeout(r, 500));
  }
}
async function kiemTra(t, s) {
  assert.deepEqual(t.errors, []);
  assert.equal(s.res['108000000001'].status, 'ok');
  assert.equal(s.res['108000000001'].fields.thong_quan, true);
  assert.equal(s.res['108000000001'].fields.ngay_thong_quan, '14-04-2026 16:39:12');
  assert.equal(s.res['108000000002'].fields.thong_quan, false);
  assert.ok(s.res['108000000002'].fields.canh_bao.includes('Luồng Đỏ'));
  assert.equal(s.res['108000000003'].status, 'khong_thay');
  const al = await t.site.locator('#al').textContent();
  assert.match(al, /CẦN NOTE 2 tờ khai: 108000000002 \(chưa thông quan\), 108000000003 \(không tìm thấy\)/);
  const [dl] = await Promise.all([t.site.waitForEvent('download'), t.site.locator('#word').click()]);
  assert.match(dl.suggestedFilename(), /^KetQua_ToKhaiHQ_\d{8}_\d{4}\.docx$/);
  const z = await JSZip.loadAsync(fs.readFileSync(await dl.path()));
  const doc = await z.file('word/document.xml').async('string');
  assert.equal(Object.keys(z.files).filter((n) => n.startsWith('word/media/')).length, 3);
  assert.match(doc, /Tờ khai số 108000000001 — HĐ-01\/2026 · INV-01/);
  assert.match(doc, /Đã thông quan ngày 14-04-2026 16:39:12/);
  assert.match(doc, /CHƯA THÔNG QUAN — ô Ngày thông quan trống/);
  assert.match(doc, /KHÔNG TÌM THẤY TỜ KHAI/);
  // mọi chế độ: ảnh 1 dải dọc — header → footer, cắt ngang theo khung nội dung, không dính bảng tool
  const dims = await t.site.evaluate(() => new Promise((res) => {
    const rq = indexedDB.open('hq_tool_img', 1);
    rq.onsuccess = () => { const q = rq.result.transaction('img').objectStore('img').get('108000000001'); q.onsuccess = () => res([q.result.w, q.result.h]); };
  }));
  assert.ok(Math.abs(dims[0] - 926 * 1.5) < 6, 'bề ngang ' + dims[0]);
  assert.ok(dims[1] > 800 * 1.5 + 100, 'ảnh cao hơn màn hình (có phần tràn): ' + dims[1]);
  if (SHOTS) fs.writeFileSync(path.join(SHOTS, 'chup_' + (t.ten || 'x') + '.jpg'), await z.file('word/media/image1.jpeg').async('nodebuffer'));
  return z;
}

test('AJAX: bookmarklet tự chạy cả danh sách, captcha sai thì thử lại, chụp nguyên trang, xuất Word', async () => {
  const t = await moTool('', 3);
  const s = await choXong(t, 3);
  assert.ok(t.geminiCalls() >= 4, 'có thử lại sau captcha sai');
  const z = await kiemTra(t, s);
  if (SHOTS) await t.site.screenshot({ path: path.join(SHOTS, 'panel.png') });
  // copy kết quả
  await t.site.locator('#copy').click();
  assert.match(await t.site.locator('#msg').textContent(), /Đã copy/);
  // bấm lại dấu trang sau khi tải lại trang: vẫn còn danh sách & kết quả
  await t.site.reload(); await t.bam();
  assert.match(await t.site.locator('#al').textContent(), /CẦN NOTE 2 tờ khai/);
  await t.ctx.close();
});

test('Trang tải lại khi bấm (form kiểu JSP): chạy trong khung, không mất', async () => {
  const t = await moTool('&mode=reload', 3);
  const s = await choXong(t, 3);
  await kiemTra(t, s);
  await t.ctx.close();
});

test('Trang chặn khung (X-Frame-Options): chạy thẳng trên trang, AJAX', async () => {
  const t = await moTool('&xfo=1', 3);
  const s = await choXong(t, 3);
  await kiemTra(t, s);
  assert.equal(await t.site.locator('iframe').count(), 0);
  await t.ctx.close();
});

test('Trang chặn khung + tải lại khi bấm: bấm ⚡ lại sau mỗi lần tải là chạy tiếp', async () => {
  const t = await moTool('&xfo=1&mode=reload', 3);
  let lastUrl = '';
  const s = await choXong(t, 3, async () => {
    const coPanel = await t.site.evaluate(() => !!window.__hqTool).catch(() => true);
    if (!coPanel) { await t.site.waitForLoadState(); await t.bam(); }
  });
  await kiemTra(t, s);
  await t.ctx.close();
});

test('Captcha là ảnh nền CSS + Gemini trả lời dài dòng: vẫn tự đọc và nhập', async () => {
  const t = await moTool('&kieu=bg', 3, { verbose: true });
  const s = await choXong(t, 3);
  await kiemTra(t, s);
  assert.ok(t.geminiCalls() >= 4);
  assert.match(await t.site.locator('#log').textContent(), /captcha "[a-z]{5}" \(chụp vùng\)/);
  await t.ctx.close();
});

test('Model Gemini bị Google ngừng (404): tự đổi sang model key dùng được, vẫn tự đọc', async () => {
  const t = await moTool('', 3, { model: 'gemini-cu' });
  const s = await choXong(t, 3);
  await kiemTra(t, s);
  assert.equal(s.cfg.model, 'gemini-3.5-flash-lite');
  assert.match(await t.site.locator('#log').textContent(), /gemini-cu không dùng được → tự đổi sang gemini-3\.5-flash-lite/);
  assert.match(await t.site.locator('#msel').inputValue(), /gemini-3\.5-flash-lite/);
  await t.ctx.close();
});

test('Captcha là chữ HTML: đọc thẳng, không cần Gemini', async () => {
  const t = await moTool('&kieu=text', 3);
  const s = await choXong(t, 3);
  await kiemTra(t, s);
  assert.equal(t.geminiCalls(), 0);
  // nút Chẩn đoán copy được thông tin, không lộ key
  await t.site.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await t.site.locator('#diag').click();
  await t.site.waitForFunction(() => true);
  const m = await t.site.locator('#msg').textContent();
  assert.match(m, /Đã copy thông tin chẩn đoán/);
  await t.ctx.close();
});
