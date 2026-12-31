const test = require('node:test'), assert = require('node:assert'), H = require('../hoc.js'), B = require('../loai.js');
const g = { loai: 'HĐMB ngoại tệ', tenloai: 'Hợp đồng mua bán ngoại tệ', so: '990555226001', ngay: { d: 31, m: 12, y: 2026 }, tien: { tt: 'USD', so: 48215.3, le: 2 }, lc: '9990011500713', ten: 'CÔNG TY CỔ PHẦN VÍ DỤ VIỆT NAM', goc: 'scan01' }, M = '{loai}[ {so}][ {ngay}]';
const s = (t, m = M, x = g, k) => { const r = H.suyMau(t, x, m, k); return r && [r.mau, r.ma, r.la.join(' ')]; };

test('suy cú pháp từ tên người dùng gõ', () => {
  assert.equal(s('HĐMB ngoại tệ 990555226001 31.12.2026'), null, 'giống cú pháp cũ: không có gì để học');
  assert.deepEqual(s('HĐMB ngoại tệ 31.12.2026 990555226001'), ['{loai}[ {ngay}][ {so}]', g.loai, '']);
  assert.deepEqual(s('20261231_HĐMB ngoại tệ_990555226001'), ['{ngay:yyyymmdd}_{loai}[_{so}]', g.loai, '']);
  assert.deepEqual(s('HĐMB ngoại tệ 990555226001'), ['{loai}[ {so}]', g.loai, ''], 'bỏ ngày');
  assert.deepEqual(s('HĐMB ngoại tệ 990555226001 31.12.2026 USD 48,215.30'), ['{loai}[ {so}][ {ngay}][ {tien}]', g.loai, ''], 'thêm số tiền');
  assert.deepEqual(s('HĐMB ngoại tệ VÍ DỤ VIỆT NAM 48,215.30 USD'), ['{loai}[ {ten:ngan}][ {tien:sau}]', g.loai, '']);
  assert.deepEqual(s('HDNT 990555226001 31.12.2026'), ['{loai}[ {so}][ {ngay}]', 'HDNT', ''], 'đổi tên viết tắt');
  assert.deepEqual(s('BCT mới LC số 9990011500713 USD 48,215.30', '{loai} LC số {lc} {tien}', { ...g, loai: 'BCT' })?.[2], 'moi', 'chữ lạ thì báo để hỏi');
  assert.deepEqual(s('Bộ LC số 9990011500713 USD 48,215.30', '{loai} LC số {lc} {tien}', { ...g, loai: 'BCT' }), ['{loai} LC số {lc} {tien}', 'Bộ', '']);
  assert.deepEqual(s('HDMB ngoai te 31.12.2026 990555226001', M, g, true), ['{loai}[ {ngay}][ {so}]', g.loai, ''], 'tên không dấu');
  for (const t of ['HĐMB ngoại tệ 990555226002 31.12.2026', 'hồ sơ anh Nam', 'HĐMB ngoại tệ', 'HĐMB ngoại tệ 990555226001 lần 2', 'HĐMB ngoại tệ 990555226001A']) assert.equal(s(t), null, t);
  assert.equal(s('HĐ 990555226001', '{stt:3}. {loai} {so}'), null);
});
test('tên gõ chỉ sửa giá trị', () => {
  const d = (t, m = M) => H.docTheoMau(t, g, m);
  assert.deepEqual(d('HĐMB ngoại tệ 990555226007 31.12.2026'), { so: '990555226007' });
  assert.deepEqual(d('HĐMB ngoại tệ 990555226001 30.12.2026'), { ngay: { d: 30, m: 12, y: 2026 } });
  assert.deepEqual(d('LCX VD USD 48,215.30', 'LCX[ {ten:ngan}][ {tien}]'), { ten: 'VD' }); assert.equal(d('LCX VÍ DỤ VIỆT NAM gấp USD 48,215.30', 'LCX[ {ten:ngan}][ {tien}]'), null);
  assert.equal(d('LCX VÍ DỤ VIỆT NAM USD 48,215.70', 'LCX[ {ten:ngan}][ {tien}]').tien.so, 48215.7); assert.equal(d('hồ sơ anh Nam'), null);
});
test('tên công ty: chỉ nhớ khi vẫn là công ty đó', () => {
  const c = 'CÔNG TY TNHEH MTV SẲN XUẤT VÍ DỤ HÒA BÌNH';
  for (const x of ['CÔNG TY TNHH MTV SẢN XUẤT VÍ DỤ HÒA BÌNH', 'VÍ DỤ HÒA BÌNH']) assert.ok(H.hopTen(c, x), x);
  assert.ok(H.hopTen('CÔNG TY CỔ PHẦN TÂN VÍ DỤ VIỆT NAM', 'TVD'));
  for (const x of ['CÔNG TY CỔ PHẦN BÌNH MINH', 'gấp', 'ABC', 'X']) assert.ok(!H.hopTen(c, x), x);
  assert.ok(!H.hopTen('NGÂN HÀNG TMCP VÍ DỤ', 'CÔNG TY BÌNH MINH'));
});
test('nhãn đứng trước giá trị: nhiều chỗ khác nhãn thì không đoán', () => {
  const l = (t, y) => B.taoDong(t.split(' ').map((x, i) => ({ t: x, c: 95, x0: 0.1 + i * 0.05, x1: 0.145 + i * 0.05, y0: y, y1: y + 0.012 })));
  assert.equal(H.timNhan([l('Mã giao dịch: 990555226001', 0.1)], 'so', '990555226001'), 'Mã giao dịch');
  assert.equal(H.timNhan([l('Mã giao dịch: 990555226001', 0.1), l('Tài khoản: 990555226001', 0.2)], 'so', '990555226001'), '');
  assert.equal(H.timNhan([l('Giá trị quy đổi: USD 48,215.30', 0.1)], 'tien', g.tien), 'Giá trị quy đổi');
});
