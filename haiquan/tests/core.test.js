// Hàm thuần trong tool.js (HQ_TOOL(base, true)). Số liệu đều là số giả.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const HQ = require('../tool.js')(null, true);
const JSZip = require('./lib/jszip.js');

const TEXT_OK = `Tra cứu thông tin tờ khai hải quan
Số tờ khai:
Mã doanh nghiệp:
THÔNG TIN TỜ KHAI
Mã hải quan\t60CB
Số tờ khai\t108000000009
Ngày đăng ký\t25-04-2026
Mã đơn vị\t4000000000
Ngày thông quan\t29-04-2026 19:29:33
Ngày qua khu vực giám sát\t04-05-2026 16:19:36
Tên luồng\tLuồng Vàng
Thông tin thuế\tSắc thuế\tPhải nộp\tĐã nộp\tCòn lại
Thuế giá trị gia tăng\t5,317,995\t5,317,995\t0
Trạng thái xử lý: Hoàn thành xử lý
Thời gian hiển thị: 11/12/2026 15:01:54
`;

test('đã thông quan', () => {
  const d = HQ.phanTich(TEXT_OK, '108000000009', '4000000000');
  assert.equal(d.thong_quan, true);
  assert.equal(d.ngay_thong_quan, '29-04-2026 19:29:33');
  assert.equal(d.so_to_khai, '108000000009');
  assert.equal(d.ten_luong, 'Luồng Vàng');
  assert.equal(d.trang_thai, 'Hoàn thành xử lý');
  assert.equal(d.thue[0].phai_nop, 5317995);
  assert.deepEqual(d.canh_bao, []);
});

test('chưa thông quan + nợ thuế + lệch số tờ khai + luồng đỏ', () => {
  const t = TEXT_OK.replace('29-04-2026 19:29:33', '').replace('5,317,995\t0', '5,317,995\t1,000').replace('Luồng Vàng', 'Luồng Đỏ');
  const d = HQ.phanTich(t, '108000000001');
  assert.equal(d.thong_quan, false);
  assert.match(d.canh_bao[0], /^CHƯA THÔNG QUAN/);
  assert.ok(d.canh_bao.includes('Còn nợ thuế 1,000 đ'));
  assert.ok(d.canh_bao.includes('Luồng Đỏ'));
  assert.ok(d.canh_bao.some((c) => /khác số đã nhập/.test(c)));
});

test('dán từ bảng kê Excel: nhận tờ khai 12 số, bỏ số tiền/ngày, ô gộp, tờ lặp gộp ghi chú', () => {
  const paste = [
    'STT\tĐỐI TÁC\tSỐ HỢP ĐỒNG\tSỐ TIỀN HỢP ĐỒNG\tTỜ KHAI THÔNG QUAN\tSỐ TIỀN TỜ KHAI\tSỐ INVOICE\tNGÀY INVOICE',
    '1\t\tHĐ-01/2026\t31,900.44\t108000000001\t2,520.22\tINV-01\t17/4/2026',
    '2\t\tHĐ-02/2026\t7,507.44\t108000000002\t7,507.44\tINV-02\t19/3/2026',
    '3\t\tHĐ-03/2026\t2,419.22\t\t\tINV-03\t3/4/2026',
    '4\t\tHĐ-04/2026\t4,725.00\t108000000002\t24,570.00\tINV-04\t20/5/2026',
    '5\t\tHĐ-05/2026\t1,558.88\t########\t1,558.88\tINV-05\t11/6/2026',
  ].join('\n');
  const ds = HQ.docDan(paste, '4000000000', '012345678901');
  assert.deepEqual(ds.map((d) => d.tk), ['108000000001', '108000000002']);
  assert.equal(ds[0].dn, '4000000000');
  assert.equal(ds[0].cmt, '012345678901');
  assert.equal(ds[0].ghichu, 'HĐ-01/2026 · INV-01');
  assert.equal(ds[1].ghichu, 'HĐ-02/2026 · INV-02 · HĐ-04/2026 · INV-04');
});

test('dán kèm MST, CCCD riêng từng dòng; CCCD mất số 0', () => {
  const ds = HQ.docDan('108000000001\t4000000001\t12345678901\n308000000002\n', '4000000000', '');
  assert.equal(ds[0].dn, '4000000001');
  assert.equal(ds[0].cmt, '012345678901');
  assert.equal(ds[1].tk, '308000000002');
  assert.equal(ds[1].dn, '4000000000');
  assert.equal(HQ.sachCaptcha(' p s t b d\n'), 'pstbd');
  assert.equal(HQ.sachCaptcha('ab'), '');
  assert.equal(HQ.textGemini({ candidates: [{ content: { parts: [{ text: 'dskwe' }] } }] }), 'dskwe');
});

test('zip tự viết mở được, CRC đúng', async () => {
  const data = new TextEncoder().encode('xin chào');
  const z = await JSZip.loadAsync(HQ.zip([{ name: 'a/b.txt', data }]));
  assert.equal(await z.file('a/b.txt').async('string'), 'xin chào');
  assert.equal(HQ.crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('Word: bảng tổng hợp, chữ đỏ, ảnh vừa trang, định dạng chuẩn', async () => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const ok = HQ.phanTich(TEXT_OK, '108000000009');
  const bad = HQ.phanTich(TEXT_OK.replace('29-04-2026 19:29:33', ''), '108000000009');
  const buf = HQ.buildDocx([
    { item: { tk: '108000000009', dn: '4000000000', ghichu: 'HĐ 01' }, res: { status: 'ok', fields: ok }, img: { data: png, w: 1332, h: 1830 } },
    { item: { tk: '108000000010', dn: '' }, res: { status: 'ok', fields: bad }, img: { data: png, w: 888, h: 3000 } },
    { item: { tk: '108000000011' }, res: { status: 'khong_thay', fields: {}, msg: 'Không tìm thấy thông tin tờ khai' }, img: null },
  ]);
  const z = await JSZip.loadAsync(buf);
  const doc = await z.file('word/document.xml').async('string');
  const st = await z.file('word/styles.xml').async('string');
  assert.ok(z.file('word/media/image1.png') && z.file('word/media/image2.png') && !z.file('word/media/image3.png'));
  assert.match(doc, /LƯU Ý: 2\/3 tờ khai CHƯA THÔNG QUAN hoặc không tra được: 108000000010, 108000000011/);
  assert.match(doc, /Đã thông quan ngày 29-04-2026 19:29:33 — Luồng Vàng/);
  assert.match(doc, /CHƯA THÔNG QUAN — ô Ngày thông quan trống/);
  assert.match(doc, /KHÔNG TÌM THẤY TỜ KHAI/);
  assert.match(doc, /w:pgMar w:top="1008" w:right="1152" w:bottom="1008" w:left="1152"/);
  assert.match(st, /Times New Roman/); assert.match(st, /w:sz w:val="26"/); assert.match(st, /w:line="288"/); assert.match(st, /w:jc w:val="both"/);
  assert.match(st, /w:before="120" w:after="120"/);
  const ext = [...doc.matchAll(/<wp:extent cx="(\d+)" cy="(\d+)"/g)].map((m) => [+m[1], +m[2]]);
  assert.equal(ext[0][0], 6097270, 'ảnh tỉ lệ như trang HQ thật: rộng hết trang');
  assert.ok(ext[1][1] <= 8580000 && ext[1][0] < 6097270, 'ảnh quá dài được thu nhỏ vừa trang');
});

test('đọc mã captcha từ câu trả lời của Gemini', () => {
  const ok = { 'qcme4': 'qcme4', 'The captcha is: qcme4': 'qcme4', 'q c m e 4': 'qcme4', '```\nqcme4\n```': 'qcme4', 'Captcha: Y2JUX': 'y2jux', 'qcme4 is the code': 'qcme4', '**pstbd**': 'pstbd', 'I cannot read it': '' };
  for (const [vao, ra] of Object.entries(ok)) assert.equal(HQ.layMa(vao), ra, vao);
});

test('Xếp model Gemini: chỉ model sinh văn bản, Flash-Lite đời mới trước', () => {
  const C = HQ;
  const g = (n, m = ['generateContent']) => ({ name: 'models/' + n, supportedGenerationMethods: m });
  const ds = C.xepModel([g('gemini-2.5-pro'), g('gemini-2.5-flash'), g('text-embedding-004', ['embedContent']), g('gemini-3.5-flash-lite'),
    g('gemini-3.5-flash'), g('gemini-2.5-flash-preview-tts'), g('gemini-3.5-flash-lite-preview-09-2026'), g('gemini-embedding-001', ['embedContent'])]);
  assert.deepEqual(ds, ['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite-preview-09-2026', 'gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-2.5-pro']);
  assert.equal(C.MODELS[0][0], 'gemini-3.5-flash-lite');
});
