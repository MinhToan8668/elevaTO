const { test } = require('node:test');
const assert = require('node:assert/strict');
const { docTrang, chotFile, tenMoi } = require('../core.js');
// Số giả. Chữ sai dấu mô phỏng đúng kiểu OCR trả về.
const DAU = '© <IMP> 1/52\nTd khai hang héa nhap khau (théng bao phan ludng)\n';

test('khớp dãy số in to → chắc', () => {
  const r = docTrang(DAU + 'S6 tf khai 101234567890 SG td khai dau tign 101234567890 - 1 / 3 0123456789\nMa 0312345678');
  assert.deepEqual([r.so, r.chac, r.tieuDe], ['101234567890', true, true]);
});
test('tờ khai nhánh: lấy số của chính nó, không lấy "số tờ khai đầu tiên"', () => {
  assert.equal(docTrang(DAU + 'S6 tk khai 109999999990 S6 tg khai dau tién 101234567890 - 2/3 0999999999').so, '109999999990');
  assert.equal(docTrang(DAU + 'S6 tk khai ~~ S6 tg khai dau tién 101234567890 - 2/3').so, '');
  assert.equal(docTrang(DAU + 'S8 td khai tam nhép tai xuét tudng ing 101234567890').so, '');
});
test('OCR nhầm chữ O/l hoặc chèn khoảng trắng', () => {
  assert.equal(docTrang(DAU + 'S6 to khai l0123456789O 0123456789').so, '101234567890');
  assert.equal(docTrang(DAU + 'S6 to khai 1012345 67890').so, '101234567890');
});
test('sai 1 chữ số so với dãy in to → lệch, không tự tin', () => {
  const r = docTrang(DAU + 'S6 to khai 101234567890 0123458789');
  assert.deepEqual([r.chac, r.lech], [false, true]);
  assert.equal(chotFile([{ ...r, trang: 1 }]).tt, 'xem');
  assert.equal(chotFile([{ ...r, trang: 1 }, { ...r, trang: 2 }]).tt, 'xem');
});
test('chữ số cuối không có trong dãy in to → kiểm riêng', () => {
  assert.equal(docTrang(DAU + 'S6 to khai 101234567896 0123456789').chac, false);
  assert.equal(docTrang(DAU + 'S6 to khai 101234567892 S6 to khai dau tién 101234567892 0123456789').chac, true);
  const r = docTrang(DAU + 'S6 to khai 101234567896 S6 to khai dau tién 101234567890 0123456789');
  assert.deepEqual([r.chac, r.lech], [false, true]);
});
test('số 12 chữ số trên chứng từ khác không bị nhận là tờ khai', () => {
  assert.equal(docTrang('HOA DON GTGT\nSo tai khoan 101234567890').so, '');
  const r = docTrang('GIAY NOP TIEN\nS6 to khai: 101234567890');
  assert.equal(chotFile([{ ...r, trang: 1 }]).tt, 'xem');
});
test('chốt file: 2 trang cùng số là đủ; file gộp lấy hết số', () => {
  const p = (trang, so, chac = false) => ({ trang, so, chac, tieuDe: true, lech: false });
  assert.equal(chotFile([p(1, '101234567890')]).tt, 'xem');
  assert.equal(chotFile([p(1, '101234567890'), p(2, '101234567890')]).tt, 'ok');
  assert.deepEqual(chotFile([p(1, '101234567890', true), p(3, '301234567890', true)], true).so, ['101234567890', '301234567890']);
  const k = chotFile([p(1, '101234567890', true), p(3, '301234567890')], true);
  assert.deepEqual([k.tt, k.trang], ['xem', 3]);
  assert.equal(chotFile([]).tt, 'khong');
});
test('tên mới: mẫu, ký tự cấm, trùng tên', () => {
  assert.equal(tenMoi('TKHQ {so}', '101234567890', 'a.PDF', new Set()), 'TKHQ 101234567890.pdf');
  assert.equal(tenMoi('TKHQ', '1', 'a.pdf', new Set()), 'TKHQ 1.pdf');
  assert.equal(tenMoi('TK/HQ_{so}', '1', 'a.pdf', new Set()), 'TK HQ_1.pdf');
  assert.equal(tenMoi('TKHQ {so}', '1', 'a.pdf', new Set(['tkhq 1.pdf', 'tkhq 1 (2).pdf'])), 'TKHQ 1 (3).pdf');
  assert.equal(tenMoi('TKHQ {so}', '1', 'TKHQ 1.pdf', new Set(['tkhq 1.pdf'])), 'TKHQ 1.pdf');
});
