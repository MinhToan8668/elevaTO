const { test } = require('node:test');
const assert = require('node:assert/strict');
const B = require('../loai.js');
const { LOAI } = require('../mau.js');
// Dựng dòng giả từ chữ: '^' căn giữa, chữ to; '|' = khoảng trống lớn giữa 2 cột
function trang(n, txt, them = {}) {
  const lines = txt.split('\n').filter((s) => s.trim()).map((s, i) => {
    const to = s.startsWith('^'); if (to) s = s.slice(1);
    const cw = to ? 0.014 : 0.009, len = s.length * cw; let x = to ? 0.5 - len / 2 : 0.06; const ws = [];
    for (const t of s.split(' ')) { if (t === '|') { x += 0.1; continue; } ws.push({ t, x0: x, x1: x + t.length * cw, y0: 0.05 + i * 0.03, y1: 0.05 + i * 0.03 + (to ? 0.02 : 0.013), c: 90 }); x += (t.length + 1) * cw; }
    return B.taoDong(ws);
  });
  return { n, lines, st: B.soTrang(lines), ...them };
}
const loai = () => LOAI.map((r) => ({ ...r }));
const co = (id) => LOAI.find((r) => r.id === id);
const than = 'Căn cứ hợp đồng mua bán số 09/2024 đã ký giữa hai bên\nHai bên thống nhất các nội dung về hàng hóa và thời hạn giao hàng\nPacking list và invoice gửi kèm theo bộ chứng từ này cho bên mua\n';

test('nhận loại theo tiêu đề, kể cả OCR sai dấu, dính chữ, 2 cột, tiêu đề 2 dòng', () => {
  const id = (t) => B.phanLoai(trang(1, t + '\n' + than), loai()).id;
  assert.equal(id('^HÓA ĐƠN GIÁ TRỊ GIA TĂNG'), 'gtgt');
  assert.equal(id('^HOÁ ĐÓN GIÁ TRI GIATĂNG'), 'gtgt');
  assert.equal(id('^HÓA ĐƠN\n^GIÁ TRỊ GIA TĂNG'), 'gtgt');
  assert.equal(id('CÔNG TY TNHH VÍ DỤ | PHIẾU NHẬP KHO'), 'pnk');
  assert.equal(id('^PHỤ LỤC HỢP ĐỒNG MUA BÁN'), 'plhd');
  assert.equal(id('^GIẤY ĐỀ NGHỊ GIẢI NGÂN KIÊM KHẾ ƯỚC NHẬN NỢ'), 'kunn');
  assert.equal(id('^COMMERCIAL INVOICE'), 'inv');
  assert.equal(id('^BẢNG CÂN ĐỐI SỐ PHÁT SINH'), 'cdps');
  assert.equal(id(''), '', 'nhắc tới trong thân bài thì không tính');
});
test('tiêu đề lạ được nhặt ra, bỏ quốc hiệu và tên công ty', () => {
  const p = trang(1, '^CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM\n^CÔNG TY TNHH VÍ DỤ\n^BIÊN BẢN KIỂM KÊ TÀI SẢN\nSố: 12/BBKK\n' + than);
  const k = B.phanLoai(p, loai()); assert.deepEqual([k.id, k.tieuDe], ['', 'BIÊN BẢN KIỂM KÊ TÀI SẢN']);
  const g = B.goiY(k.tieuDe, B.layGiaTri(p, null)); assert.deepEqual([g.ma, g.mau], ['BBKKTS', '{loai} {so}']);
});
test('gán 1 lần thì các báo cáo cùng tiêu đề nhận theo, thắng loại có sẵn', () => {
  const r = { ...B.goiY('BIÊN BẢN NGHIỆM THU CÔNG TRÌNH'), id: 'r1' };
  assert.equal(B.phanLoai(trang(1, '^BIÊN BẢN NGHIỆM THU CÔNG TRÌNH\n' + than), [...loai(), r]).id, 'r1');
  assert.equal(B.phanLoai(trang(1, '^BIÊN BẢN NGHIỆM THU\n' + than), [...loai(), r]).id, 'bbnt');
});
test('lấy số, ngày, tên, mã số thuế', () => {
  const p = trang(1, 'CÔNG TY TNHH VÍ DỤ\nMã số thuế: 0300000001\n^HÓA ĐƠN GIÁ TRỊ GIA TĂNG\n^Ngày 05 tháng 07 năm 2024\nKý hiệu: 1C24TAA | Số (No.): 00000123\nSố tài khoản: 999999');
  const g = B.layGiaTri(p, co('gtgt'));
  assert.deepEqual([g.so.v, g.ngay.v, g.ten.v, g.mst.v], ['00000123', { d: 5, m: 7, y: 2024 }, 'CÔNG TY TNHH VÍ DỤ', '0300000001']);
  assert.equal(B.layGiaTri(trang(1, '^HỢP ĐỒNG MUA BÁN\nSố:01/2024/HĐMB - VD'), co('hdmb')).so.v, '01/2024/HĐMB-VD');
  assert.equal(B.layGiaTri(trang(1, 'Invoice No. | Date\nINV-2024-001 | 01/07/2024'), co('inv')).so.v, 'INV-2024-001');
  assert.equal(B.layGiaTri(trang(1, 'Mã số: 123456 kho hàng'), co('hdmb')).so, null);
});
test('ngày và kỳ', () => {
  const d = (s) => { const x = B.docNgay(s); return x && [x.d, x.m, x.y].join('/'); };
  assert.equal(d('Ngày 5 tháng 7 năm 2024'), '5/7/2024'); assert.equal(d('Date: July 18, 2024'), '18/7/2024');
  assert.equal(d('18-JUL-24'), '18/7/2024'); assert.equal(d('2024-07-18'), '18/7/2024'); assert.equal(d('45/13/2024'), null);
  assert.equal(B.docKy('Kỳ tính thuế: Quý 2 năm 2024'), 'Q2.2024'); assert.equal(B.docKy('Kỳ tính thuế: Tháng 6/2024'), 'T06.2024');
  assert.equal(B.docKy('Tại ngày 31 tháng 12 năm 2024'), '2024'); assert.equal(B.docKy('Tại ngày 30 tháng 6 năm 2024'), 'Q2.2024');
});
test('cú pháp: tùy chọn, định dạng, thiếu giá trị, ký tự cấm', () => {
  const g = { so: '01/2024', ngay: { d: 5, m: 7, y: 2024 }, ten: 'CÔNG TY TNHH VÍ DỤ', loai: 'HD', stt: 7, goc: 'scan1' };
  const t = (m, x = g) => B.dungTen(m, x).ten;
  assert.equal(t('{loai} {so}[ {ngay}]'), 'HD 01-2024 05.07.2024');
  assert.equal(t('{ngay:yyyymmdd}_{loai}_{so}'), '20240705_HD_01-2024');
  assert.equal(t('{stt:3}. {ten:ngan,khongdau} {thang}.{nam}'), '007. VI DU 07.2024');
  assert.equal(t('{loai} {so}[ {ngay}]', { loai: 'HD', so: '1' }), 'HD 1');
  assert.deepEqual(B.dungTen('{loai} {so}', { loai: 'HD' }).thieu, ['số']);
  assert.deepEqual(B.dungTen('BBNT[ {so}][ {ngay}]', {}).thieu, ['số, ngày']);
  assert.match(B.dungTen('{abc}', g).thieu[0], /biến lạ/);
  assert.equal(B.tranhTrung('TKHQ 1', 'a.PDF', new Set(['tkhq 1.pdf', 'tkhq 1 (2).pdf'])), 'TKHQ 1 (3).pdf');
  assert.equal(B.tranhTrung('TKHQ 1', 'TKHQ 1.pdf', new Set(['tkhq 1.pdf'])), 'TKHQ 1.pdf');
});
test('2 bộ đọc: khớp thì chắc, lệch thì lấy số bản tiếng Anh và đánh dấu', () => {
  const v = trang(1, 'Số: 101234587890 12/HĐ').lines, a = trang(1, 'So: 101234567890 12/HD').lines;
  const w = B.gopDoc(v, a)[0].ws;
  assert.deepEqual([w[1].t, !!w[1].kt], ['101234567890', false]); assert.deepEqual([w[2].t, w[2].kt], ['12/HĐ', true]);
});
test('chia file nhiều loại báo cáo', () => {
  const c = (ps, ...x) => B.chiaBaoCao(ps, loai(), ...x).map((d) => [d.id, d.tu, d.den]);
  const tk = (n, so, k) => trang(n, `<IMP> | | | | | | ${k}\n^Tờ khai hàng hóa nhập khẩu`, { tk: { so, chac: true, tieuDe: true } });
  const ps = [trang(1, '^COMMERCIAL INVOICE\nInvoice No: A1\n' + than), trang(2, than), trang(3, '^PACKING LIST\nInvoice No: A1\n' + than),
    tk(4, '101234567890', '1/3'), { n: 5, bo: true }, tk(6, '101234567890', '3/3'), tk(7, '309876543210', '1/1'), trang(8, '^BIÊN BẢN KIỂM KÊ TÀI SẢN\n' + than)];
  assert.deepEqual(c(ps), [['inv', 1, 2], ['pl', 3, 3], ['tkhq', 4, 6], ['tkhq', 7, 7], ['', 8, 8]]);
  assert.deepEqual(c(ps, new Set([2]), new Set([3])), [['inv', 1, 1], ['', 2, 3], ['tkhq', 4, 6], ['tkhq', 7, 7], ['', 8, 8]]);
  const hd = (n, so) => trang(n, `^HÓA ĐƠN GIÁ TRỊ GIA TĂNG\nSố: ${so}\n` + than);
  assert.deepEqual(c([hd(1, '0001'), hd(2, '0001'), hd(3, '0002')]), [['gtgt', 1, 2], ['gtgt', 3, 3]]);
  assert.deepEqual(c([trang(1, '^BẢNG CÂN ĐỐI KẾ TOÁN'), trang(2, '^BÁO CÁO LƯU CHUYỂN TIỀN TỆ')]), [['bctc', 1, 2]]);
});
test('thư viện loại: id không trùng, cú pháp chạy được', () => {
  assert.equal(new Set(LOAI.map((r) => r.id)).size, LOAI.length);
  const g = { so: '1', ngay: { d: 1, m: 1, y: 2024 }, ky: '2024', ten: 'CÔNG TY A', mst: '1' };
  for (const r of LOAI) { const x = B.dungTen(r.mau, { ...g, loai: r.ma }); assert.deepEqual(x.thieu, [], r.id); assert.ok(x.ten.startsWith(r.ma), r.id); }
  for (const r of LOAI) assert.equal(B.phanLoai(trang(1, '^' + r.tuKhoa[0].toUpperCase() + '\n' + than), loai()).id, r.id);
});
