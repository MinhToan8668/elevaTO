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
  const g = B.goiY(k.tieuDe, B.layGiaTri(p, null)); assert.deepEqual([g.ma, g.mau], ['BB kiểm kê tài sản', '{loai} {so}']);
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
const tien = (t) => B.chuTien(B.docTien(t));
test('số tiền: kiểu Anh, kiểu Việt, dính chữ, không lấy nhầm khối lượng hay ngày', () => {
  assert.equal(tien('USD 111,222.33'), 'USD 111,222.33'); assert.equal(tien('USD111,222.33'), 'USD 111,222.33'); assert.equal(tien('111.222,33 EUR'), 'EUR 111,222.33');
  assert.equal(tien('1.234.567.890 VND'), 'VND 1,234,567,890'); assert.equal(tien('15,900.000KGS'), ''); assert.equal(tien('09.12.2026'), ''); assert.equal(tien('84.76CBM'), '');
  assert.equal(B.chuTien({ tt: 'USD', so: 5.5, le: 2 }, ['sau']), '5.50 USD'); assert.equal(B.chuTien({ tt: 'USD', so: 5.5, le: 2 }, ['so']), '5.50');
});
test('chứng từ LC của ngân hàng: đúng tên kiểu người dùng đang đặt', () => {
  const ten = (t) => { const p = trang(1, t), k = B.phanLoai(p, loai()), g = B.layGiaTri(p, co(k.id)); return B.dungTen(co(k.id).mau, { loai: co(k.id).ma, so: g.so?.v, lc: g.lc?.v, tien: g.tien?.v, ngay: g.ngay?.v }).ten; };
  assert.equal(ten('^THÔNG BÁO\n^Bộ chứng từ hợp lệ\nKính gửi: VI DU COMPANY LIMITED | Ngày: 09-Dec-2026\nSố tham chiếu của VIB: 9990015200250 | Số tham chiếu của 129BP0000092\nThư tín dụng số: 9990011500143\nĐơn vị trả tiền: VI DU | Trị giá đòi tiền: USD 111,222.33'), 'TB BCT LC 9990011500143 - 9990015200250 USD 111,222.33');
  assert.equal(ten('XÁC NHẬN GIAO DỊCH KIỂM TRA CHỨNG TỪ THEO LC GỬI ĐI\nNgày: 09/12/2026 | Testkey: 111/2222\nMã khách hàng: 02040000 | Số LC: 9990011500143___\nProfit centre: 111 | Trị giá đòi tiền: USD 222,333.44__\nSố tiền | USD 25.00'), 'XNGD kiểm tra BCT LC 9990011500143 USD 222,333.44');
  assert.equal(ten('^Commercial Invoice\nContract No: HD-250 | Contract Date:10/09/2026\nInvoice No: 26AB0001C | Invoice Date:11/11/2026\nL/C NUMBER:9990011500143 | Currency: USD\nAxle | 54 | 1,000.00 | 54,000.00\nTOTAL: | 54 | USD54,000.00'), 'Invoice 26AB0001C LC 9990011500143 USD 54,000.00');
});
test('vận đơn mẫu của hãng, không đọc được tiêu đề: nhận theo ô đặc trưng, bỏ số container', () => {
  const p = trang(1, 'Shipper | TR.ABCDEF261123429D\nVI DU AXLE CO., LTD\nConsignee (if To Order)\nTO ORDER OF VI DU BANK\nNotify party\nOcean vessel | Port of loading\nABCD1234567\nL/C NO.:9990011500143');
  assert.equal(B.phanLoai(p, loai()).id, 'bl');
  const g = B.layGiaTri(p, co('bl')); assert.deepEqual([g.so.v, g.so.doan, g.lc.v], ['ABCDEF261123429D', false, '9990011500143']);
});
test('trang liệt kê chứng từ không bị nhận nhầm thành chứng từ', () => {
  assert.equal(B.phanLoai(trang(1, 'EXAMPLE BANK\nPLEASE FIND ENCLOSED\nCOMMERCIAL INVOICE | 3\nPACKING LIST | 3\nBILL OF LADING | 3\nCERTIFICATE OF ORIGIN | 1'), loai()).id, 'thubct');
});
test('bộ chứng từ LC: gom số LC, số tiền; lệch thì báo', () => {
  const bo = (...a) => { const x = B.timBo(...a); if (x) delete x.khopDoi; return x; }, u = (so) => ({ tt: 'USD', so, le: 2 }), r = co('bctlc'), f = [{ id: 'pl' }, { id: 'bl', lc: 'A12345' }];
  assert.deepEqual(bo([{ id: 'inv', so: '1', lc: 'A12345', tien: u(10) }, ...f], r), { lc: 'A12345', tien: u(10), lo: [] });
  assert.deepEqual(bo([{ id: 'inv', so: '1', lc: 'A12345', tien: u(10) }, { id: 'inv', so: '2', tien: u(5.5) }, { id: 'hp', tien: u(15.5) }, ...f], r), { lc: 'A12345', tien: u(15.5), lo: [] });
  assert.equal(bo([{ id: 'inv', so: '1', tien: u(10) }, { id: 'hp', tien: u(9) }, ...f], r).lo.length, 1);
  assert.equal(bo([{ id: 'inv', so: '1', lc: 'A12345', tien: u(10) }, { id: 'pl' }], r), null);
});
test('sửa dấu tiêu đề và rút gọn tên gợi ý', () => {
  assert.equal(B.suaDau('BIEN BẠN KIEM KẾ TÀI SẲN'), 'BIÊN BẢN KIỂM KÊ TÀI SẢN'); assert.equal(B.suaDau('INSPECTION REPORT'), 'INSPECTION REPORT');
  assert.equal(B.tenGon('BIÊN BẢN NGHIỆM THU CÔNG TRÌNH'), 'BB nghiệm thu công trình'); assert.ok(B.tenGon('GIẤY ĐỀ NGHỊ '.repeat(9)).length <= 41);
});
const lay = (id, t) => { const p = trang(1, t); return B.layGiaTri(p, co(id)); };
const tienCua = (id, t) => { const x = lay(id, t).tien; return x ? [B.chuTien(x.v), !!x.ngo] : null; };
test('số tiền: không lấy nhầm khối lượng, phí, hạn mức, dòng hàng', () => {
  const inv = '^COMMERCIAL INVOICE\nInvoice No: AB-0012\nItem | Amount (USD)\nSteel | 54,000.00\n';
  assert.deepEqual(tienCua('inv', inv + 'TOTAL | 54,000.00\nTotal net weight (KGS): | 1,250.00'), ['USD 54,000.00', false]);
  assert.deepEqual(tienCua('inv', inv + 'TOTAL | 54,000.00\nTotal quantity: | 1,250'), ['USD 54,000.00', false]);
  assert.equal(tienCua('inv', inv + 'TOTAL | 54,000.00 | 1,250.00')[1], true, 'dòng tổng 2 số, không ghi loại tiền → để người dùng xem');
  assert.equal(tienCua('inv', inv + 'TOTAL | 54,000.00 | 125,000.00')[1], true);
  assert.deepEqual(tienCua('inv', '^COMMERCIAL INVOICE\nTOTAL NET AMOUNT: USD 54,000.00'), ['USD 54,000.00', false]);
  assert.deepEqual(tienCua('inv', '^COMMERCIAL INVOICE\nTOTAL: 1,250 PCS | USD 54,000.00'), ['USD 54,000.00', false]);
  assert.equal(tienCua('inv', '^COMMERCIAL INVOICE\nCurrency: USD\nItem | Amount\nAxle | 5,000.00\nAxle | 6,000.00')[1], true, 'chưa thấy dòng tổng');
  assert.deepEqual(tienCua('inv', '^COMMERCIAL INVOICE\nTOTAL CIF VALUE: USD 54,000.00\nTotal freight charge: USD 2,000.00'), ['USD 54,000.00', false]);
  assert.deepEqual(tienCua('tbbct', 'Trị giá bộ chứng từ: USD 54,000.00\nPhí bất hợp lệ: USD 80.00\nTổng cộng phí: USD 80.00'), ['USD 54,000.00', false]);
  assert.deepEqual(tienCua('thubct', 'L/C amount: USD 500,000.00\nAmount claimed: USD 54,000.00'), ['USD 54,000.00', false]);
  assert.deepEqual(tienCua('unc', 'Số tiền phí: 22.000 VND\nSố tiền: 1.234.567.890 VND'), ['VND 1,234,567,890', false]);
  assert.deepEqual(tienCua('gnt', 'Nội dung | Số tiền (VND)\nThuế GTGT | 120.000.000\nThuế TNDN | 30.000.000\nTổng tiền | 150.000.000'), ['VND 150,000,000', false]);
  assert.deepEqual(tienCua('kunn', 'Tổng giá trị hạn mức: 50.000.000.000 VND\nSố tiền nhận nợ: 3.000.000.000 VND'), ['VND 3,000,000,000', false]);
  assert.equal(tienCua('inv', '^COMMERCIAL INVOICE\nTOTAL: USD75,619⁄35')[1], true, 'còn thừa chữ số → chưa trọn');
});
test('số chứng từ: không lấy số nhà, số luật', () => {
  const h = 'CÔNG TY TNHH VÍ DỤ\n', t = '\n^HÓA ĐƠN GIÁ TRỊ GIA TĂNG\nKý hiệu: 1C26TAA | Số: 123\n^Ngày 05 tháng 11 năm 2026';
  assert.equal(lay('gtgt', h + 'Số 45 Đường Ví Dụ, Quận 1' + t).so.v, '123');
  assert.equal(lay('gtgt', h + 'Địa chỉ: | Số 45 Đường Ví Dụ' + t).so.v, '123');
  assert.equal(lay('gtgt', h + 'Số 45 Đường Ví Dụ, Quận 1\n^HÓA ĐƠN GIÁ TRỊ GIA TĂNG').so, null);
  const a = lay('hdmb', '^HỢP ĐỒNG KINH TẾ\nSố: 12/2026/HĐKT\n- Căn cứ Luật Thương mại số 36/2005/QH11 ngày 14/06/2005;\nHôm nay, ngày 05/11/2026, chúng tôi gồm:');
  assert.deepEqual([a.so.v, a.ngay.v.y, !!a.ngay.ngo], ['12/2026/HĐKT', 2026, false]);
  const b = lay('hdmb', '^HỢP ĐỒNG KINH TẾ\nHợp đồng số: 12/2026/HĐKT\nCăn cứ Bộ luật Dân sự nước Cộng hòa xã hội chủ nghĩa Việt Nam\nsố 91/2015/QH13 ngày 24/11/2015;\nHôm nay, ngày 05 tháng 11 năm 2026');
  assert.deepEqual([b.so.v, b.ngay.v.y], ['12/2026/HĐKT', 2026]);
  assert.equal(lay('hdtc', '^HỢP ĐỒNG THẾ CHẤP\nSố: 05/2026/HĐTC\nBảo đảm nghĩa vụ theo Hợp đồng số 12/2026/HĐTD').so.v, '05/2026/HĐTC');
  assert.ok(lay('unc', 'In lúc 14/06/2025\nỦy nhiệm chi').ngay.ngo, 'ngày không có chữ đứng trước → chưa chắc');
  assert.equal(lay('bbnt', 'TP.HCM, ngày 05 tháng 07 năm 2024').ngay.ngo || '', '');
});
test('kỳ báo cáo: bỏ ngày thông tư ở đầu biểu mẫu', () => {
  const d = 'CÔNG TY TNHH VÍ DỤ | Mẫu số B01-DN\nMã số thuế: 0300000001 | (Ban hành theo TT số 200/2014/TT-BTC\nĐịa chỉ: Tỉnh Mẫu | Ngày 22/12/2014 của Bộ Tài chính)\n^BẢNG CÂN ĐỐI KẾ TOÁN\n';
  const k = (t) => { const x = lay('bctc', d + t).ky; return x && [x.v, !!x.ngo]; };
  assert.deepEqual(k('^Tại ngày 31/12/2025'), ['2025', false]); assert.deepEqual(k('^Tại ngày 30/06/2026'), ['Q2.2026', false]);
  assert.deepEqual(k('^Từ ngày 01/01/2025 đến ngày 31/12/2025'), ['2025', false]); assert.equal(k(''), null);
});
test('tiêu đề đổi nghĩa: sửa đổi LC, thanh lý, phụ lục, phát hành LC', () => {
  const f = (t) => { const x = B.phanLoai(trang(1, '^' + t + '\n' + than), loai()); return [x.id, x.khop >= 0.88]; };
  assert.deepEqual(f('AMENDMENT TO DOCUMENTARY CREDIT'), ['sdlc', true]); assert.deepEqual(f('DOCUMENTARY CREDIT AMENDMENT'), ['sdlc', true]); assert.deepEqual(f('SỬA ĐỔI THƯ TÍN DỤNG'), ['sdlc', true]);
  assert.equal(f('BIÊN BẢN THANH LÝ HỢP ĐỒNG TÍN DỤNG')[0], 'bbtl'); assert.equal(f('PHỤ LỤC HỢP ĐỒNG TÍN DỤNG')[0], 'plhd');
  assert.notDeepEqual(f('BIÊN BẢN ĐIỀU CHỈNH HÓA ĐƠN GIÁ TRỊ GIA TĂNG'), ['gtgt', true]); assert.notEqual(f('XÁC NHẬN GIAO DỊCH PHÁT HÀNH LC')[0], 'xngd');
  assert.deepEqual(f('PHIẾU XUẤT KHO KIÊM VẬN CHUYỂN NỘI BỘ'), ['pxk', true]);
});
test('số LC: mẫu SWIFT, nhãn đọc sai, có ô mà không đọc được', () => {
  assert.equal(lay('lc', '^ISSUE OF A DOCUMENTARY CREDIT\n:20: 9990011500143\n:31C: 261105\n:32B: USD500000,00').so.v, '9990011500143');
  assert.equal(lay('lc', '20: Documentary Credit Number\n9990011500143\n31C: Date of Issue\n261105').so.v, '9990011500143');
  assert.equal(lay('inv', 'UC No.: 9990011500143').lc.v, '9990011500143');
  assert.equal(lay('xngd', '^KIỂM TRA CHỨNG TỪ THEO LC GỬI ĐI\nNgày: 09/12/2026 | Testkey: 111/2222\nMã: 111 | Số LG: 9990011500143').lc.v, '9990011500143');
  assert.equal(lay('xngd', '^KIỂM TRA CHỨNG TỪ THEO LC GỬI ĐI\nNgày: 09/12/2026 | Testkey: 111/2222').lc, null);
  assert.equal(lay('inv', 'LƯỢ No: 9990011500143. Currency: USD').lc.v, '9990011500143'); assert.equal(lay('bl', 'L1⁄/C N0.,:9990011500143').lc.v, '9990011500143'); assert.equal(lay('inv', 'Lot No: 9990011500143').lc, null);
  const x = lay('inv', 'Invoice No: A-1\nL/C No.:'); assert.deepEqual([x.lc, x.lcMat], [null, true]);
});
test('so 2 lần đọc: mất dấu / là khác số; dấu . và , trong số tiền coi như nhau', () => {
  assert.notEqual(B.khoaSo('INV-6786/26'), B.khoaSo('INV-678626')); assert.equal(B.khoaSo('INV–6786⁄26.'), B.khoaSo('inv-6786/26')); assert.equal(B.khoaSo('123.456.78'), B.khoaSo('123,456.78'));
  const w = B.gopDoc(trang(1, 'No: INV-6786/26').lines, trang(1, 'No: INV-678626').lines)[0].ws[1]; assert.deepEqual([w.t, !!w.kt], ['INV-6786/26', false]);
});
test('vòng 2: số của văn bản khác, invoice có giảm giá, đặt cọc, nhiều loại tiền, cộng trang', () => {
  assert.equal(lay('gtgt', '^HÓA ĐƠN GIÁ TRỊ GIA TĂNG\nSố: 00000123\nSố hợp đồng: 12/2026/HĐKT').so.v, '00000123');
  assert.equal(lay('gtgt', '^HÓA ĐƠN GIÁ TRỊ GIA TĂNG\nSố: 00000123\nĐiều chỉnh cho hóa đơn số: 00000099').so.v, '00000123');
  assert.equal(lay('hdmb', '^SALES CONTRACT\nNo.: SC-0012\nContact No.: 0281234567').so.v, 'SC-0012');
  assert.equal(lay('po', '^ĐƠN ĐẶT HÀNG\nSố báo giá: BG-11/26\nSố: DH-77/26').so.v, 'DH-77/26');
  assert.equal(lay('bg', '^BÁO GIÁ\nSố báo giá: BG-11/26').so.v, 'BG-11/26'); assert.equal(lay('hdtd', '^HỢP ĐỒNG TÍN DỤNG\nSố hợp đồng: 88/2026/HĐTD').so.v, '88/2026/HĐTD');
  const ngo = (t) => tienCua('inv', '^COMMERCIAL INVOICE\nCurrency: USD\n' + t)[1];
  assert.ok(ngo('Sub total | 10,000.00')); assert.ok(ngo('Total carried forward | 10,000.00')); assert.ok(ngo('Total | 10,000.00\nLess discount 10% | 1,000.00\nAmount payable | 9,000.00'));
  assert.ok(ngo('Total amount: USD 10,000.00\nLess deposit 30%: USD 3,000.00\nBalance due: USD 7,000.00')); assert.ok(ngo('Total amount: USD 10,000.00\nTotal amount in VND: 250,000,000 VND'));
  assert.ok(!ngo('Total | 10,000.00\nPayment: 100% T/T in advance\nL/C payable at 90 days sight'));
});
test('vòng 2: ngày song ngữ, ngày của văn bản khác, sao kê theo tháng, nhãn LC méo', () => {
  assert.equal(lay('gtgt', '^HÓA ĐƠN GIÁ TRỊ GIA TĂNG\n^Ngày (Date) 05 tháng (month) 11 năm (year) 2026\nHợp đồng số: 12/2026/HĐ ngày 01/10/2026').ngay.v.m, 11);
  assert.ok(lay('bbgn', '^BIÊN BẢN GIAO NHẬN\nTheo hợp đồng số 12/2026/HĐ ngày 01/10/2026').ngay.ngo); assert.ok(!lay('bbgn', 'Hà Nội, ngày 05 tháng 11 năm 2026').ngay.ngo);
  const k = (t) => { const x = lay('sk', '^SAO KÊ TÀI KHOẢN\n' + t).ky; return [x.v, !!x.ngo]; };
  assert.deepEqual(k('Từ ngày 01/09/2026 đến ngày 30/09/2026'), ['T09.2026', false]); assert.deepEqual(k('Từ ngày 1 tháng 10 năm 2026 đến ngày 31 tháng 10 năm 2026'), ['T10.2026', false]); assert.deepEqual(k('From 01/12/2026 to 31/12/2026'), ['T12.2026', false]);
  assert.deepEqual(k('Từ ngày 01/07/2026 đến ngày 30/09/2026'), ['Q3.2026', false]); assert.deepEqual(k('Từ ngày 01/01/2026 đến ngày 31/12/2026'), ['2026', false]); assert.equal(k('Từ ngày 15/08/2026 đến ngày 20/10/2026')[1], true);
  assert.ok(lay('inv', 'Invoice No.: A-1\nL/Ô No.: M2032-2388442').lcMat); assert.ok(!lay('inv', 'Invoice No.: A-1\nTax No.: 0300000001').lcMat); assert.ok(!lay('inv', 'Inv No.: 34075815').lcMat);
});
test('mẫu nội bộ ngân hàng: báo cáo CL-Kernel, đề nghị mở LC, phê duyệt LC', () => {
  const ten = (t) => { const p = trang(1, t), k = B.phanLoai(p, loai()), g = B.layGiaTri(p, co(k.id)); return [k.id, B.dungTen(co(k.id)?.mau, { loai: co(k.id)?.ma, so: g.so?.v, ngay: g.ngay?.v, ten: g.ten?.v, tien: g.tien?.sai ? undefined : g.tien?.v }).ten]; };
  assert.deepEqual(ten('^BÁO CÁO CL - KERNEL - TF\n^Đến ngày: 23/12/2026\nKhách hàng: 02040000/CÔNG TY TNHH VÍ DỤ\nTF-01 | ISSUE LETTER OF CREDIT | 12/08/2027'), ['cltf', 'CLTF 23.12.2026']);
  assert.deepEqual(ten('^GIẤY ĐỀ NGHỊ\n^Phát hành UPAS LC\nSố: | /LC-VD | Ngày : ..../..../2026\nVới mọi trách nhiệm, căn cứ vào hợp đồng/hóa đơn số: VD/HT001-26 Date: 21/10/2026, chúng\nLoại thư tín dụng | Ngày hết hạn/ Expiry\nIrrevocable | date: 14/03/2027'), ['dnlc', 'ĐN mở LC VD-HT001-26'], 'ngày viết tay: để trống, không lấy ngày hết hạn');
  assert.deepEqual(ten('PHÊ DUYỆT THỰC HIỆN THƯ TÍN DỤNG (L/C)\nTên KH | CÔNG TY TNHH VÍ DỤ\n(Phê duyệt tín dụng số 111/HĐTD/2026 ngày 21/07/2026) | 400,000'), ['pdlc', 'Phê duyệt LC VÍ DỤ']);
  const la = B.phanLoai(trang(1, '^BÁO CÁO HẠN MỨC NỘI BỘ\nTên | X\nTF-01 | ISSUE LETTER OF CREDIT'), loai()); assert.deepEqual([la.id, la.tieuDe], ['', 'BÁO CÁO HẠN MỨC NỘI BỘ'], 'dòng trong bảng không thắng tiêu đề');
  assert.equal(B.phanLoai(trang(1, '^THƯ TÍN DỤNG\nNo: 1'), loai()).id, 'lc');
  assert.equal(B.phanLoai(trang(1, 'MB: MB-0000\n^HỢP ĐỒNG MUA BÁN NGOẠI TỆ GIAO NGAY\n' + than), loai()).id, 'hdnt'); assert.equal(B.phanLoai(trang(1, '^HỢP ĐỒNG MUA BÁN HÀNG HÓA\n' + than), loai()).id, 'hdmb');
});
test('vòng 3: bảo lãnh, thẻ không phải LC; số trùng năm; trị giá lô ≠ trị giá LC; đề mục không cắt báo cáo', () => {
  const id = (t) => B.phanLoai(trang(1, t), loai()).id;
  for (const x of ['GIẤY ĐỀ NGHỊ PHÁT HÀNH BẢO LÃNH', 'PHÊ DUYỆT PHÁT HÀNH BẢO LÃNH', 'GIẤY ĐỀ NGHỊ PHÁT HÀNH THẺ TÍN DỤNG', 'GIẤY ĐỀ NGHỊ PHÁT HÀNH HÓA ĐƠN']) assert.ok(!['dnlc', 'pdlc', 'lc'].includes(id('^' + x + '\n' + than)), x);
  assert.equal(id('^GIẤY ĐỀ NGHỊ PHÁT HÀNH L/C'), 'dnlc'); assert.equal(id('^PHÊ DUYỆT PHÁT HÀNH LC'), 'pdlc');
  assert.equal(lay('gtgt', '^HÓA ĐƠN GIÁ TRỊ GIA TĂNG\nSố: 2015\nSố xe: 51C-12345').so.v, '2015');
  assert.deepEqual(tienCua('pdlc', 'Trị giá lô hàng: USD 900,000.00\nTrị giá LC: USD 400,000.00'), ['USD 400,000.00', false]);
  assert.equal(lay('dnlc', '^GIẤY ĐỀ NGHỊ PHÁT HÀNH LC\nNgày: ..../..../2026\nHợp đồng số: VD/HT001-26 | Ngày: 21/10/2026').ngay, null);
  assert.equal(id('DONGGUAN VIDU HARDWARE FACTORY\n^COMMERCIAL INVOICE\nInvoice No: A-1'), 'inv'); assert.equal(id('^ASEAN TRADE IN GOODS AGREEMENT\n^CERTIFICATE OF ORIGIN'), 'co');
  const c = B.chiaBaoCao([trang(1, '^BẢNG CÂN ĐỐI KẾ TOÁN'), trang(2, 'VI. THÔNG TIN BỔ SUNG CHO CÁC KHOẢN MỤC TRÌNH BÀY\n' + than), trang(3, 'VII. NHỮNG THÔNG TIN KHÁC\n' + than)], loai()); assert.equal(c.length, 1);
});
test('phân loại theo đúng việc trong tiêu đề', () => {
  const id = (t) => B.phanLoai(trang(1, '^' + t + '\n' + than), loai()).id;
  for (const x of ['XÁC NHẬN GIAO DỊCH THANH TOÁN BỘ CHỨNG TỪ THEO LC GỬI ĐI', 'XÁC NHẬN GIAO DỊCH THANH TOÁN']) assert.equal(id(x), 'xngdtt', x);
  for (const x of ['XÁC NHẬN GIAO DỊCH KIỂM TRA CHỨNG TỪ THEO LC GỬI ĐI', 'XÁC NHẬN GIAO DỊCH KlỂM TRA CHUNG TỪ THEO LC GƯI ĐI']) assert.equal(id(x), 'xngd', x);
  for (const x of ['XÁC NHẬN GIAO DỊCH PHÁT HÀNH LC', 'THÔNG BÁO THANH TOÁN BỘ CHỨNG TỪ', 'PHÊ DUYỆT THANH TOÁN LC']) assert.equal(id(x), '', x);
  const xn = loai().find((l) => l.id === 'xngd'); assert.ok(B.khacViec('Xác nhận giao dịch thanh toán', xn)); assert.ok(!B.khacViec('Xác nhận giao dịch kiểm tra chứng từ LC', xn)); assert.equal(B.loaiTheoTieuDe('Xác nhận giao dịch thanh toán bộ chứng từ', loai()), 'xngdtt');
});
test('thư viện loại: id không trùng, cú pháp chạy được', () => {
  assert.equal(new Set(LOAI.map((r) => r.id)).size, LOAI.length);
  const g = { so: '1', ngay: { d: 1, m: 1, y: 2024 }, ky: '2024', ten: 'CÔNG TY A', mst: '1', lc: '2', tien: { tt: 'USD', so: 5, le: 2 } };
  for (const r of LOAI) { const x = B.dungTen(r.mau, { ...g, loai: r.ma }); assert.deepEqual(x.thieu, [], r.id); assert.ok(x.ten.startsWith(r.ma), r.id); }
  for (const r of LOAI.filter((x) => !x.gom)) assert.equal(B.phanLoai(trang(1, '^' + r.tuKhoa[0].toUpperCase() + '\n' + than), loai()).id, r.id);
});
