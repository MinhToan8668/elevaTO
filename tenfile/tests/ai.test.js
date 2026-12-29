const { test } = require('node:test');
const assert = require('node:assert/strict');
const AI = require('../ai.js');
const ids = new Set(['inv', 'dnlc']), ch = (o) => AI.chuanHoa(JSON.stringify(o), ids);
test('chuẩn hóa câu trả lời của Gemini', () => {
  const o = ch({ loai_id: 'inv', ten_loai: 'Invoice', tieu_de: 'COMMERCIAL INVOICE', so: 'A-1', so_lc: '9990011500143', loai_tien: 'usd', so_tien: 75000, ngay: '2026-11-05', ky: null, ten_cong_ty: 'Công ty TNHH Ví Dụ' });
  assert.deepEqual([o.loai, o.so, o.lc, o.tien, o.ngay, o.ky, o.ten], ['inv', 'A-1', '9990011500143', { tt: 'USD', so: 75000, le: 2 }, { d: 5, m: 11, y: 2026 }, undefined, 'CÔNG TY TNHH VÍ DỤ']);
});
test('bỏ giá trị vô nghĩa, loại không có trong danh sách, ngày sai', () => {
  const o = ch({ loai_id: 'xoa_het', ten_loai: 'X', tieu_de: 'Y', so: 'không có', so_lc: '12', so_tien: -5, ngay: '2026-13-40', ky: 'abc' });
  assert.deepEqual([o.loai, o.so, o.lc, o.tien, o.ngay, o.ky], ['', undefined, undefined, undefined, undefined, undefined]);
  assert.throws(() => AI.chuanHoa('xin chào', ids), /không đúng định dạng/); assert.equal(AI.chuanHoa('```json\n{"loai_id":"dnlc","ten_loai":"a","tieu_de":"b"}\n```', ids).loai, 'dnlc');
});
