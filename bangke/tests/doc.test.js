// Soạn KUNN & PDGN: học mẫu từ file Word đã điền, nhân bảng theo danh sách, tính toán, kiểm tra, ghi lại Word.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DOCX, JSZip, docx, docXml, P, TBL, TR, TC, KUNN_BODY, PDGN_BODY, LCB } from './load.js';

const learnOf = (body) => DOCX.learn(DOCX.parse(docXml(body)));
const texts = (doc) => { const out = []; DOCX.walk(doc.blocks, (p) => out.push(DOCX.ptext(p))); return out; };

test('đọc / ghi document.xml giữ nguyên nội dung, gộp {{trường}} bị Word cắt nhiều đoạn', () => {
  const x = docXml(P('Số: {{so_', 'kunn}} ngày ', '{{ngay_gn}}') + P('A & B <c>'));
  const d = DOCX.parse(x);
  assert.deepEqual(DOCX.fieldsIn(d), ['so_kunn', 'ngay_gn']);
  const back = DOCX.parse(DOCX.serialize(d));
  assert.deepEqual(texts(back), ['Số: {{so_kunn}} ngày {{ngay_gn}}', 'A & B <c>']);
  const filled = DOCX.serialize(d, { fill: (k) => ({ so_kunn: '12(3).26', ngay_gn: '01/02/2026' }[k]) });
  assert.match(filled, /12\(3\)\.26/);
  assert.match(filled, /A &amp; B &lt;c&gt;/);
  const red = DOCX.serialize(d, { fill: () => 'X', red: true });
  assert.match(red, /<w:color w:val="FF0000"\/><w:b\/>|<w:rPr><w:color w:val="FF0000"\/><\/w:rPr><w:t xml:space="preserve">X/, 'chỗ tool điền tô đỏ khi xuất bản soát');
});

test('học mẫu KUNN đã điền: nhận số KUNN (bị cắt nhiều đoạn), ngày, số tiền, bằng chữ, dư nợ, bảng thụ hưởng', () => {
  const r = learnOf(KUNN_BODY);
  assert.equal(r.kind, 'kunn');
  const v = r.values;
  assert.equal(v.so_kunn, '5500777(2).26');
  assert.equal(v.ngay_kunn, '05/10/2026');
  assert.equal(v.ten_kh, 'CÔNG TY TNHH THỬ NGHIỆM AN BÌNH');
  assert.equal(v.dai_dien, 'TRẦN VĂN MẪU');
  assert.deepEqual([v.so_hdtd, v.ngay_hdtd], ['5500777.26', '01/09/2026']);
  assert.deepEqual([v.so_tien, v.tong_du_no], ['1,000,000,000', '5,000,000,000'], 'Bằng số lần 1 = GN, lần 2 = tổng dư nợ');
  assert.deepEqual([v.so_tien_chu, v.tong_du_no_chu], ['Một tỷ đồng', 'Năm tỷ đồng']);
  assert.deepEqual([v.ngay_gn, v.ngay_dao_han, v.lai_suat, v.ngay_tra_lai, v.ngay_tra_lai_dau], ['05/10/2026', '05/04/2027', '8.5', '25', '25/10/2026']);
  assert.deepEqual(v._tth.map((x) => [x.ben, x.tk]), [['Công ty Cũ A', '111'], ['Công ty Cũ B', '222']]);
  const t = texts(r.doc);
  assert.ok(t.includes('Bằng chữ: {{tong_du_no_chu}}.'), 'giữ dấu chấm sau bằng chữ');
  assert.ok(t.includes('Tài sản bảo đảm riêng của khách hàng An Bình.'), 'phần riêng của KH giữ nguyên');
  assert.ok(t.some((x) => /^Số:\s*\{\{so_kunn\}\}$/.test(x)));
  assert.deepEqual(DOCX.fieldsIn(r.doc).filter((k) => k.startsWith('tth.')), ['tth.stt', 'tth.ten', 'tth.tk', 'tth.nh']);
  const tb = DOCX.listTables(r.doc);
  assert.equal(tb.length, 1); assert.equal(tb[0].rows.length, 2, 'chỉ giữ dòng tiêu đề + 1 dòng mẫu');
});

test('học mẫu PDGN: ô nhãn → giá trị, CLTF, CIC, bảng chứng từ gộp ô theo bên thụ hưởng, ngày GN ở chữ ký', () => {
  const r = learnOf(PDGN_BODY);
  assert.equal(r.kind, 'pdgn');
  const v = r.values;
  assert.deepEqual([v.ten_kh_ngan, v.cif, v.ttkd, v.ma_ttkd, v.testkey, v.so_kunn], ['CÔNG TY TNHH THỬ NGHIỆM AN BÌNH', '00123456', 'CN Thử', '123', '123/9999', '5500777(2).26']);
  assert.deepEqual([v.hm_vay, v.sd_vay, v.tn_vay, v.kd_vay, v.sd_lc, v.kd_tong, v.han_hm], ['10,000', '4,000', '0', '6,000', '0', '6,000', '01/09/2027']);
  assert.deepEqual([v.ngay_cic, v.thoi_han_thang, v.ngay_dao_han], ['01/10/2026', '6', '05/04/2027']);
  assert.equal(v._ct.length, 2);
  const f = DOCX.fieldsIn(r.doc);
  for (const k of ['ct.ben', 'ct.so', 'ct.tien_tt', 'tong_hd', 'tong_tt', 'ngay_gn']) assert.ok(f.includes(k), k);
  assert.ok(texts(r.doc).includes('Giám đốc TTKD đồng ý ngày {{ngay_gn}}'));
  assert.ok(texts(r.doc).some((x) => x.includes('Số dư tại ngày {{ngay_gn}}')));
  // nhân bảng: 3 chứng từ, 2 dòng đầu cùng bên thụ hưởng → gộp ô
  const lists = DOCX.prepLists(DOCX.linesToCt([
    { ncc: 'Công ty Mới X', so_hdmb: 'HĐ 9', so_hd: '1', ngay_hd: '2026-11-01', tien_hd: 100, tien_gn: 100 },
    { ncc: 'Công ty Mới Y', so_hd: '7', ngay_hd: '2026-11-02', tien_hd: 50, tien_gn: 40 },
    { ncc: 'CÔNG TY TNHH MỚI X', so_hd: '2', ngay_hd: '2026-11-03', tien_hd: 300, tien_gn: 200 },
  ]), []);
  assert.deepEqual(lists.ct.map((x) => [x.so, x._g, x.tien_tt]), [['1', 0, '300'], ['2', 0, '300'], ['7', 1, '40']], 'gom cùng NCC liền nhau');
  assert.deepEqual(lists.tth.map((x) => [x.ten, x.tien]), [['Công ty Mới X', '300'], ['Công ty Mới Y', '40']]);
  const d = DOCX.expand(DOCX.clone(r.doc), lists);
  const t = DOCX.listTables(d)[0];
  assert.equal(t.rows.length, 5, 'tiêu đề + 3 dòng + tổng');
  const ben = t.rows.slice(1, 4).map((row) => DOCX.vMerge(row.cells[1]));
  assert.deepEqual(ben, ['restart', 'continue', '']);
  assert.equal(DOCX.ctext(t.rows[2].cells[1]), '', 'ô gộp tiếp theo để trống');
  assert.equal(DOCX.ctext(t.rows[3].cells[3]), '{{ct.2.so}}');
  const xml = DOCX.serialize(d, { fill: (k) => { const m = /^ct\.(\d)\.(\w+)$/.exec(k); return m ? lists.ct[+m[1]][m[2]] : ''; } });
  assert.match(xml, /<w:vMerge w:val="restart"\/>/);
  const back = DOCX.parse(xml);
  const tb = back.blocks.find((b) => b.t === 'tbl' && DOCX.ctext(b.rows[0].cells[0]) === 'STT');
  assert.deepEqual(tb.rows.slice(1, 4).map((row) => DOCX.ctext(row.cells[3])), ['1', '2', '7']);
  // ô tick (checkbox) giữ được và đổi được
  assert.match(DOCX.setCb(`<w14:checked w14:val="1"/><w:t>☒</w:t>`, false), /w14:val="0"\/><w:t>☐/);
});

test('ô tick kiểu cũ FORMCHECKBOX: không lộ mã trường, tick/bỏ tick ghi đúng; đổi định dạng chữ / đoạn đúng thứ tự Word', () => {
  const d = DOCX.parse(docXml(LCB(true, 'Đồng ý') + LCB(false, 'Không đồng ý')));
  const [a, b] = d.blocks;
  assert.equal(a.items[0].k, 'cb'); assert.equal(a.items[0].on, true); assert.equal(b.items[0].on, false);
  assert.equal(DOCX.pview(a).trim(), '☒ Đồng ý');
  assert.doesNotMatch(DOCX.pview(b), /FORMCHECKBOX/);
  const off = DOCX.setCb(a.items[0].xml, false);
  assert.match(off, /<w:default w:val="1"\/><w:checked w:val="0"\/>/);
  assert.equal(DOCX.legacyOn(off), false);
  assert.equal(DOCX.legacyOn(DOCX.setCb(b.items[0].xml, true)), true);
  const xml = DOCX.serialize({ ...d, blocks: [{ ...a, items: [{ ...a.items[0], on: false }, ...a.items.slice(1)] }] });
  assert.match(xml, /FORMCHECKBOX[\s\S]*fldCharType="end"/, 'giữ nguyên trường Word');
  assert.equal(DOCX.parse(xml).blocks[0].items[0].on, false);
  assert.equal(DOCX.patchRPr('<w:rPr><w:sz w:val="24"/><w:rFonts w:ascii="X"/></w:rPr>', { b: true, color: 'FF0000' }), '<w:rPr><w:rFonts w:ascii="X"/><w:b/><w:bCs/><w:color w:val="FF0000"/><w:sz w:val="24"/></w:rPr>');
  assert.equal(DOCX.patchRPr('', { i: true, bg: 'FFFF00' }), '<w:rPr><w:i/><w:iCs/><w:highlight w:val="yellow"/></w:rPr>');
  assert.equal(DOCX.patchRPr('<w:rPr><w:highlight w:val="yellow"/></w:rPr>', { bg: 'ABCDEF', sz: 13 }), '<w:rPr><w:sz w:val="26"/><w:szCs w:val="26"/><w:shd w:val="clear" w:color="auto" w:fill="ABCDEF"/></w:rPr>');
  assert.equal(DOCX.patchPPr('<w:pPr><w:spacing w:after="0"/><w:ind w:firstLine="720"/><w:rPr><w:b/></w:rPr></w:pPr>', { jc: 'center', indL: 720 }), '<w:pPr><w:spacing w:after="0"/><w:ind w:left="720" w:firstLine="720"/><w:jc w:val="center"/><w:rPr><w:b/></w:rPr></w:pPr>');
  assert.equal(DOCX.patchPPr('', { jc: 'right' }), '<w:pPr><w:jc w:val="right"/></w:pPr>');
  assert.equal(DOCX.patchTblPre('<w:tblPr><w:tblStyle w:val="T"/><w:tblLook w:val="04A0"/></w:tblPr><w:tblGrid><w:gridCol w:w="100"/></w:tblGrid>', { 'w:tblW': '<w:tblW w:w="5000" w:type="pct"/>', 'w:tblLayout': '<w:tblLayout w:type="fixed"/>' }, [2000, 3000]),
    '<w:tblPr><w:tblStyle w:val="T"/><w:tblW w:w="5000" w:type="pct"/><w:tblLayout w:type="fixed"/><w:tblLook w:val="04A0"/></w:tblPr><w:tblGrid><w:gridCol w:w="2000"/><w:gridCol w:w="3000"/></w:tblGrid>');
});

test('số tiền bằng chữ (giống hàm DocSoTien của tool cũ), ngày đáo hạn, ngày trả lãi, TestKey', () => {
  assert.equal(DOCX.bangChu(2250491740), 'Hai tỷ hai trăm năm mươi triệu bốn trăm chín mươi mốt nghìn bảy trăm bốn mươi đồng');
  assert.equal(DOCX.bangChu(28354410312), 'Hai mươi tám tỷ ba trăm năm mươi tư triệu bốn trăm mười nghìn ba trăm mười hai đồng');
  assert.equal(DOCX.bangChu(1005000), 'Một triệu không trăm linh năm nghìn đồng');
  assert.equal(DOCX.bangChu(215), 'Hai trăm mười lăm đồng');
  assert.equal(DOCX.addMonths('2026-08-31', 6), '2027-02-28');
  assert.equal(DOCX.nextPayDay('2026-11-19', 25), '2026-11-25');
  assert.equal(DOCX.nextPayDay('2026-12-26', 25), '2027-01-25');
  const bang = { day: Object.fromEntries([...Array(31)].map((_, i) => [i + 1, i + 1])), mon: Object.fromEntries([...Array(12)].map((_, i) => [i + 1, 100])), cur: { VND: 7 }, dig: { N5: 1000, M0: 3 } };
  // 123 + ngày 15 + tháng 100 + VND 7 + vị trí cuối (N) chữ số 5 = 1000 + vị trí M chữ số 0 = 3 → 1248
  assert.equal(DOCX.testKey('123', '2026-10-15', 5, 'VND', bang), '123/1248');
  assert.throws(() => DOCX.testKey('1', '2026-10-15', 5, 'VND', { day: {} }), /Bảng key/);
  const hol = DOCX.parseHolidays(DOCX.HOL_DEF);
  assert.equal(hol['2027-02-06'], 'Tết Nguyên đán Đinh Mùi (dự kiến)');
  assert.equal(DOCX.workDay('2027-02-06', 1, hol), '2027-02-11');
});

test('tự tính & kiểm tra hồ sơ: tổng dư nợ, CLTF, vượt khả dụng, chứng từ > 90 ngày / sau ngày GN, CIC quá 10 ngày, đáo hạn ngày nghỉ', () => {
  const lists = DOCX.prepLists(DOCX.linesToCt([
    { ncc: 'A', so_hd: '1', ngay_hd: '2026-06-01', tien_hd: 3e9, tien_gn: 3e9 },
    { ncc: 'B', so_hd: '2', ngay_hd: '2026-11-20', tien_hd: 1e9, tien_gn: 1.5e9 },
  ]), [{ ten: 'A', tk: '1', nh: 'X' }]);
  const v = { ngay_gn: '19/11/2026', so_ngay_vay: '81', ngay_tra_lai: '25', du_no_truoc: '26,000,000,000', hm_tong: '30,000', sd_vay: '26,000', sd_lc: '0', ngay_cic: '01/11/2026', ten_kh: 'CÔNG TY CỔ PHẦN AN BÌNH', ngay_hdtd: '01/01/2026' };
  const c = DOCX.calc(v, lists);
  assert.equal(c.so_tien, '4,500,000,000');
  assert.equal(c.tong_du_no, '30,500,000,000');
  assert.equal(c.so_tien_chu, 'Bốn tỷ năm trăm triệu đồng');
  assert.equal(c.kd_tong, '4,000');
  assert.equal(c.ngay_dao_han, '08/02/2027', 'GN + số ngày vay');
  assert.equal(c.ngay_tra_lai_dau, '25/11/2026');
  assert.equal(c.ten_kh_ngan, 'CÔNG TY CP AN BÌNH');
  const ck = DOCX.checks({ ...v, ...c }, lists, ['testkey'], { hol: DOCX.parseHolidays(DOCX.HOL_DEF) });
  const msg = ck.map((x) => x.msg).join('\n');
  assert.match(msg, /vượt số dư khả dụng 4,000 triệu/);
  assert.match(msg, /Chứng từ 2 \(B\) ngày 20\/11\/2026 sau ngày giải ngân/);
  assert.match(msg, /Chứng từ 1 \(A\) đã 171 ngày \(> 90 ngày\) — cần bổ sung đối chiếu công nợ/);
  assert.match(msg, /giải ngân 1,500,000,000 > giá trị 1,000,000,000/);
  assert.match(msg, /CIC tra ngày 01\/11\/2026 — đã 18 ngày/);
  assert.match(msg, /đáo hạn 08\/02\/2027 rơi vào ngày nghỉ \(Tết Nguyên đán Đinh Mùi \(dự kiến\)\).*trước 03\/02\/2027.*sau 11\/02\/2027/);
  assert.match(msg, /“B” chưa có số tài khoản/);
  assert.match(msg, /Chưa điền: Testkey/);
  assert.equal(ck[0].sev, 3, 'lỗi xếp trước');
  // gõ đè số tiền bằng chữ sai → báo lỗi; trường gõ tay không bị tính đè
  const c2 = DOCX.calc({ ...v, so_tien_chu: 'Bốn tỷ đồng' }, lists, new Set(['so_tien_chu']));
  assert.equal(c2.so_tien_chu, undefined);
  assert.match(DOCX.checks({ ...v, ...c2, so_tien_chu: 'Bốn tỷ đồng' }, lists).map((x) => x.msg).join(), /bằng chữ không khớp/);
});

test('file .docx: học mẫu rồi xuất lại vẫn mở được (XML hợp lệ), số liệu điền đúng chỗ', async () => {
  const z = await JSZip.loadAsync(await docx(KUNN_BODY));
  const r = DOCX.learn(DOCX.parse(await z.file('word/document.xml').async('string')));
  const lists = DOCX.prepLists(DOCX.linesToCt([{ ncc: 'Công ty Mới X', so_hd: '1', ngay_hd: '2026-11-01', tien_hd: 100, tien_gn: 100 }]), [{ ten: 'Công ty Mới X', tk: '999', nh: 'NH Z' }]);
  const d = DOCX.expand(DOCX.clone(r.doc), lists);
  const vals = { ...r.values, so_kunn: '5500777(3).26', ngay_gn: '19/11/2026' };
  const xml = DOCX.serialize(d, { fill: (k) => { const m = /^(\w+)\.(\d+)\.(\w+)$/.exec(k); return m ? lists[m[1]][+m[2]][m[3]] : vals[k] ?? ''; } });
  assert.equal((xml.match(/<w:p>/g) || []).length, (xml.match(/<\/w:p>/g) || []).length);
  const t = texts(DOCX.parse(xml));
  assert.ok(t.some((x) => x.includes('5500777(3).26')));
  assert.ok(t.includes('999') && t.includes('NH Z'), 'bên thụ hưởng mới thay danh sách cũ');
  assert.ok(!t.includes('Công ty Cũ B'), 'không còn bên thụ hưởng của lần trước');
});

test('PDGN: bảng "Chứng từ bổ sung" (nằm trong bảng lớn) thành danh sách {{bs.*}}, điền theo số ngày ĐVKD yêu cầu', () => {
  const body = TBL(TR('Điều kiện', 'Theo phê duyệt', '', ''),
    TR(TC('Chứng từ bổ sung', '<w:vMerge w:val="restart"/>'), 'Tên chứng từ: hóa đơn', 'Bản Gốc/Sao', 'Ngày bổ sung dự kiến:'),
    TR(TC('', '<w:vMerge/>'), 'Hóa đơn GTGT', 'Sao', '30 ngày kể từ ngày giải ngân'),
    TR(TC('', '<w:vMerge/>'), 'Tờ khai', 'Sao', '30 ngày kể từ ngày giải ngân'),
    TR('Điều kiện khác', 'ĐVKD đã kiểm tra', '', ''));
  const d = DOCX.parse(docXml(body));
  const v = DOCX.learnBsAll(d);
  assert.deepEqual(v._bs.map((x) => x.ten), ['Hóa đơn GTGT', 'Tờ khai']);
  const t = d.blocks[0];
  assert.equal(t.rows.length, 4, 'còn 1 dòng mẫu');
  assert.equal(DOCX.ctext(t.rows[2].cells[1]), '{{bs.ten}}');
  const e = DOCX.expand(DOCX.clone(d), { bs: [{ ten: 'Thông báo tiền điện', ban: 'Sao', han: '15 ngày kể từ ngày giải ngân' }, { ten: 'Hóa đơn GTGT', ban: 'Sao', han: '45 ngày kể từ ngày giải ngân' }] });
  const xml = DOCX.serialize(e, { fill: (k) => { const m = /^bs\.(\d)\.(\w+)$/.exec(k); return m ? [{ ten: 'Thông báo tiền điện', ban: 'Sao', han: '15 ngày kể từ ngày giải ngân' }, { ten: 'Hóa đơn GTGT', ban: 'Sao', han: '45 ngày kể từ ngày giải ngân' }][+m[1]][m[2]] : ''; } });
  const back = DOCX.parse(xml).blocks[0];
  assert.equal(back.rows.length, 5);
  assert.equal(DOCX.ctext(back.rows[2].cells[1]), 'Thông báo tiền điện');
  assert.equal(DOCX.ctext(back.rows[3].cells[3]), '45 ngày kể từ ngày giải ngân');
  assert.equal(DOCX.ctext(back.rows[4].cells[0]), 'Điều kiện khác');
});

test('PDGN: đoạn "Chứng từ giải ngân" thành trường dien_giai_ct, tool viết sẵn từ bảng chứng từ', () => {
  const d = DOCX.parse(docXml(P('Chứng từ giải ngân:') + P('Giải ngân Mặt hàng thép: NCC Công ty Cổ phần Tập Đoàn Kha Tín, đơn đặt hàng PO 4300099999 ngày ký 07/10/2026') + P('→ phù hợp với quy định của VIB và pháp luật.') + P('Cam kết của QLKH:')));
  const v = DOCX.learnDienGiai(d);
  assert.match(v, /^Giải ngân Mặt hàng thép[\s\S]*pháp luật\.$/);
  assert.equal(DOCX.ptext(d.blocks[1]), '{{dien_giai_ct}}');
  assert.equal(DOCX.ptext(d.blocks[2]), '', 'dòng “→ phù hợp…” gộp vào trường');
  assert.equal(DOCX.learnDienGiai(d), '', 'chạy lại không đổi');
  const out = DOCX.calc({}, { ct: [{ ben: 'Công ty A', hd: '', so: 'PO 4300099999', ngay: '07/10/2026', gn: '1,000' }, { ben: 'Công ty B', so: '123', ngay: '01/10/2026', gn: '500' }], tth: [] });
  assert.equal(out.dien_giai_ct, 'Giải ngân thanh toán cho NCC Công ty A, đơn đặt hàng PO 4300099999 ngày 07/10/2026; NCC Công ty B, hóa đơn số 123 ngày 01/10/2026 → phù hợp với quy định của VIB và pháp luật.');
  assert.equal(DOCX.calc({}, { ct: [{ ben: 'A', gn: '1' }], tth: [] }, new Set(['dien_giai_ct'])).dien_giai_ct, undefined, 'đã sửa tay thì giữ');
});

test('soát toàn diện: bằng chữ viết khác hợp lệ (tư / ngàn / lẻ / chẵn) không báo; cột Số tiền có dữ liệu; bên thụ hưởng thêm tay giữ lại; nghỉ bù', () => {
  const lists = DOCX.prepLists(DOCX.linesToCt([{ id: 'a', ncc: 'CTY A', so_hd: '1', ngay_hd: '2026-11-01', tien_hd: 2354000000, tien_gn: 2354000000 }]), [{ ten: 'Kho bạc Nhà nước', tk: '7111', nh: 'KBNN' }]);
  assert.equal(lists.ct[0].tien, lists.ct[0].gn, '{{ct.tien}} = số tiền giải ngân của dòng');
  assert.deepEqual(lists.tth.map((t) => t.ten), ['CTY A', 'Kho bạc Nhà nước'], 'dòng bên thụ hưởng thêm tay không bị xóa');
  const v = DOCX.calc({ ngay_gn: '26/11/2026', so_ngay_vay: '90' }, lists, new Set());
  const ok = DOCX.checks({ ...v, so_tien_chu: 'Hai tỷ ba trăm năm mươi bốn triệu đồng chẵn' }, lists).filter((x) => /bằng chữ/.test(x.msg));
  assert.equal(ok.length, 0);
  assert.ok(DOCX.checks({ ...v, so_tien_chu: 'Hai tỷ ba trăm triệu đồng' }, lists).some((x) => /bằng chữ không khớp/.test(x.msg)));
  const hol = DOCX.parseHolidays('26/04/2026 Giỗ Tổ\n30/04/2026 → 01/05/2026 Lễ');
  assert.equal(hol['2026-04-27'], 'nghỉ bù Giỗ Tổ', 'lễ rơi Chủ nhật → nghỉ bù thứ Hai');
  assert.equal(hol['2026-05-02'], undefined, 'dải ngày không tự thêm nghỉ bù');
  // dấu đoạn đã sửa tay giữ qua lưu / mở lại
  const d = DOCX.parse('<w:document><w:body><w:p><w:r><w:t>x</w:t></w:r></w:p></w:body></w:document>');
  d.blocks[0].ed = true;
  const xml = DOCX.serialize(d, { keepMarks: true });
  assert.ok(DOCX.parse(xml).blocks[0].ed, 'bk-ed đọc lại được');
  assert.ok(!/bk-ed/.test(DOCX.serialize(d, {})), 'file xuất thật không có dấu');
});

test('TestKey: nạp bảng key từ file HTML của công cụ cũ (không chạy mã), chữ cái vị trí theo file, thiếu key thì báo nhập tay', () => {
  // bảng key GIẢ để thử — không phải bảng thật
  const T = { day: Object.fromEntries([...Array(31)].map((_, i) => [i + 1, 10 + i])), mon: Object.fromEntries([...Array(12)].map((_, i) => [i + 1, 200 + i])), cur: { VND: 5, USD: 6 },
    dig: { ...Object.fromEntries('ABCDEFGHIKMN'.split('').flatMap((ch, p) => [...Array(10)].map((_, d) => [ch + d, d ? p * 10 + d : 0])).filter(([k]) => !/^A[2-9]$/.test(k))), 'Lưu ý: thiếu A2..A9': null } };
  const html = `<html><script>\nconst T=${JSON.stringify(T)};\nconst LET='ABCDEFGHIKMN';\nfunction calc(){}\n</script></html>`;
  const b = DOCX.extractKeyTable(html);
  assert.equal(DOCX.keyTableError(b), '');
  assert.equal(b.letters, 'ABCDEFGHIKMN');
  assert.match(b.note, /thiếu A2/);
  assert.deepEqual(DOCX.keyTableInfo(b).miss, ['A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9']);
  // 880 + ngày 25 (34) + tháng 11 (210) + VND 5 + 1.000.000.005 = 001000000005: C1 (21) + N5 (115) = 1265
  assert.equal(DOCX.testKey('880', '2026-11-25', 1000000005, 'VND', b), '880/1265');
  assert.throws(() => DOCX.testKey('880', '2026-11-25', 250e9, 'VND', b), /thiếu “A2”.*nhập TestKey tay/);
  assert.throws(() => DOCX.testKey('880', '2026-11-25', 5, 'EUR', b), /không có loại tiền EUR/);
  assert.equal(DOCX.extractKeyTable('<html>không có bảng</html>'), null);
  // JSON thuần và JS không đặt ngoặc kép tên khóa
  assert.equal(DOCX.keyTableError(DOCX.extractKeyTable(JSON.stringify(T))), '');
  const js = `var KEY = { day: ${JSON.stringify(T.day)}, mon: ${JSON.stringify(T.mon)}, cur: {VND: 5,}, dig: ${JSON.stringify(T.dig)} };`;
  assert.equal(DOCX.keyTableError(DOCX.extractKeyTable(js)), '');
});

test('TestKey: đọc bảng key từ file Excel — bảng chữ số hai chiều, danh sách Ngày / Tháng / Loại tiền dọc hoặc ngang', () => {
  // bảng key GIẢ
  const L = 'ABCDEFGHIKMN'.split('');
  const a = [['Ngày', 'Key', '', 'Tháng', 'Key', '', 'Loại tiền', 'Key'],
    ...[...Array(31)].map((_, i) => [i + 1, 10 + i, '', i < 12 ? i + 1 : '', i < 12 ? 200 + i : '', '', ['VND', 'USD', 'EUR'][i] || '', [5, 6, 7][i] ?? '']),
    [], ['Vị trí', 0, 1, 2, 3, 4, 5, 6, 7, 8, 9], ...L.map((ch, p) => [ch, ...[...Array(10)].map((_, d) => (d ? p * 10 + d : 0))])];
  const b = DOCX.keyTableFromGrids({ Key: a });
  assert.equal(DOCX.keyTableError(b), '');
  assert.equal(b.letters, 'ABCDEFGHIKMN');
  assert.equal(DOCX.testKey('880', '2026-11-25', 1000000005, 'VND', b), '880/1265');
  // chiều ngược lại: hàng chữ cái, cột chữ số; ngày / tháng nằm ngang
  const t = [['Ngày', ...[...Array(31)].map((_, i) => i + 1)], ['', ...[...Array(31)].map((_, i) => 10 + i)],
    ['Tháng', ...[...Array(12)].map((_, i) => i + 1)], ['', ...[...Array(12)].map((_, i) => 200 + i)], ['Loại tiền', 'VND'], ['', 5], [],
    ['', ...L], ...[...Array(10)].map((_, d) => [String(d), ...L.map((_, p) => (d ? p * 10 + d : 0))])];
  const b2 = DOCX.keyTableFromGrids({ S1: t });
  assert.equal(DOCX.keyTableError(b2), '');
  assert.equal(DOCX.testKey('880', '2026-11-25', 1000000005, 'VND', b2), '880/1265');
  assert.ok(DOCX.keyTableError(DOCX.keyTableFromGrids({ X: [['abc']] })), 'không có bảng key → để AI đọc');
});

test('bên thụ hưởng: dòng thêm tay (kể cả còn trống) không bị bỏ khi tính lại theo bảng chứng từ', () => {
  const ct = DOCX.linesToCt([{ id: 'a', ncc: 'CTY A', so_hd: '1', ngay_hd: '2026-11-01', tien_hd: 100, tien_gn: 100 }]);
  let l = DOCX.prepLists(ct, []);
  l = DOCX.prepLists(l.ct, [...l.tth, { ten: '', tk: '', nh: '', tien: '', _m: true }]);
  assert.equal(l.tth.length, 2);
  l.tth[1].ten = 'Kho bạc'; l.tth[1].tien = '5';
  l = DOCX.prepLists(l.ct, l.tth);
  assert.deepEqual(l.tth.map((t) => [t.ten, t.tien, t.stt]), [['CTY A', '100', '1'], ['Kho bạc', '5', '2']]);
});

test('bảng “Tên chủ tài khoản | Số tài khoản | Mở tại Ngân hàng” (không có STT) nhận là bảng bên thụ hưởng — cả mẫu đã nạp từ trước', () => {
  const xml = docXml(P('2.5 Phương thức giải ngân: chuyển khoản vào khoản của bên thụ hưởng :') + TBL(TR('Tên chủ tài khoản', 'Số tài khoản', 'Mở tại Ngân hàng'), TR('Công ty Cũ', '111222333', 'Ngân hàng Cũ – CN HCM')));
  const doc = DOCX.parse(xml);
  assert.equal(DOCX.learnTthAll(doc), 1);
  const t = doc.blocks.find((b) => b.t === 'tbl');
  assert.equal(t.list, 'tth');
  assert.equal(DOCX.learnTthAll(doc), 0, 'học rồi thì không học lại');
  const out = DOCX.expand(DOCX.clone(doc), { tth: [{ ten: 'CÔNG TY A', tk: '604080009294', nh: 'Cathay – CN HCM' }, { ten: 'Kho bạc', tk: '7111', nh: 'KBNN' }] });
  const tt = out.blocks.find((b) => b.t === 'tbl');
  assert.equal(tt.rows.length, 3, 'tiêu đề + 2 bên thụ hưởng');
  const txt = DOCX.serialize(out, { fill: (k) => ({ 'tth.0.ten': 'CÔNG TY A', 'tth.0.tk': '604080009294', 'tth.1.tk': '7111' })[k] || '' });
  assert.match(txt, /604080009294[\s\S]*7111/);
  assert.doesNotMatch(txt, /111222333/, 'không còn số cũ của mẫu');
});

test('PDGN — bảng hạn mức có dòng Bảo lãnh: học thành trường, thu nợ / số dư BL trống ghi 0, khả dụng = hạn mức − tổng số dư (vay + L/C + BL)', () => {
  const body = [P('PHÊ DUYỆT KIÊM ĐỀ NGHỊ THỰC HIỆN GIẢI NGÂN'),
    TBL(TR('Hình thức cấp tín dụng', '', 'Hạn mức được cấp', 'Số dư hiện hữu', 'Thanh toán LC /Thu nợ', 'Hạn mức khả dụng (trđ)'),
      TR('Cấp tín dụng theo Hạn mức', 'Cho vay', '500,000', '400,000', '0', '50,000'), TR('', 'Bảo lãnh', '500,000', '0', '0', '50,000'),
      TR('', 'L/C (*)', '500,000', '50,000', '0', '50,000'), TR('Tổng cộng', '', '500,000', '450,000', '0', '50,000'))];
  const r = DOCX.learn(DOCX.parse(docXml(body)));
  assert.deepEqual([r.values.hm_bl, r.values.sd_bl, r.values.kd_bl], ['500,000', '0', '50,000']);
  const c = DOCX.calc({ hm_tong: '500,000', sd_vay: '400,000', sd_lc: '50,000' }, { ct: [], tth: [] });
  assert.deepEqual([c.tn_vay, c.tn_lc, c.tn_bl, c.sd_bl, c.hm_bl, c.sd_tong, c.kd_tong, c.kd_vay, c.kd_bl, c.kd_lc], ['0', '0', '0', '0', '500,000', '450,000', '50,000', '50,000', '50,000', '50,000']);
  assert.equal(DOCX.calc({ hm_tong: '500,000', sd_vay: '1', tn_vay: '5' }, { ct: [], tth: [] }).tn_vay, undefined, 'đã nhập thu nợ → giữ');
});

test('PDGN — diễn giải chứng từ: NCC nhiều hóa đơn gộp dải số + khoảng ngày', () => {
  const ct = [...Array(22)].map((_, i) => ({ ben: 'CÔNG TY TNHH CƠ KHÍ MẪU', hd: 'HĐMB 01/2024', so: String(1501 + i), ngay: i < 10 ? '20/11/2026' : '25/11/2026', gn: '1' }))
    .concat([{ ben: 'CÔNG TY B', so: '12', ngay: '01/11/2026', gn: '1' }]);
  const t = DOCX.calc({}, { ct, tth: [] }).dien_giai_ct;
  assert.match(t, /NCC CÔNG TY TNHH CƠ KHÍ MẪU, hợp đồng HĐMB 01\/2024, 22 hóa đơn số 1501–1522 \(ngày 20\/11\/2026 – 25\/11\/2026\)/);
  assert.match(t, /NCC CÔNG TY B, hóa đơn số 12 ngày 01\/11\/2026/);
  assert.ok(t.length < 260, t);
});

test('PDGN — mẫu đã học từ trước còn dòng Bảo lãnh chữ số cũ → mở là đổi thành trường, ô đã là {{…}} giữ nguyên', () => {
  const body = [TBL(TR('Hình thức cấp tín dụng', '', 'Hạn mức được cấp', 'Số dư hiện hữu', 'Thanh toán LC /Thu nợ', 'Hạn mức khả dụng (trđ)'),
    TR('Cấp tín dụng theo Hạn mức', 'Cho vay', '{{hm_vay}}', '{{sd_vay}}', '{{tn_vay}}', '{{kd_vay}}'), TR('', 'Bảo lãnh', '500,000', '0', '0', '50,000'),
    TR('', 'L/C (*)', '{{hm_lc}}', '{{sd_lc}}', '{{tn_lc}}', '{{kd_lc}}'))];
  const doc = DOCX.parse(docXml(body));
  assert.equal(DOCX.learnCltfAll(doc), 4);
  const f = DOCX.fieldsIn(doc);
  for (const k of ['hm_bl', 'sd_bl', 'tn_bl', 'kd_bl', 'hm_vay', 'kd_lc']) assert.ok(f.includes(k), k);
  assert.equal(DOCX.learnCltfAll(doc), 0, 'chạy lại không đổi gì');
});

test('PDGN — diễn giải: số trùng đếm một lần, giữ số 0 đầu, không rút gọn kiểu “đầu … cuối”', () => {
  const mk = (so) => ({ ben: 'CÔNG TY A', so, ngay: '20/11/2026', gn: '1' });
  const t = DOCX.calc({}, { ct: ['0201', '0202', '0202', '0203', '0310', '0311'].map(mk), tth: [] }).dien_giai_ct;
  assert.match(t, /5 hóa đơn số 0201–0203, 0310–0311 \(ngày 20\/11\/2026\)/);
  const t2 = DOCX.calc({}, { ct: ['1', '5', '9', '13', '17', '21', '25', '29'].map(mk), tth: [] }).dien_giai_ct;
  assert.match(t2, /8 hóa đơn số 1, 5, 9, 13, 17, 21, 25, 29/);
});

test('PDGN — bảng hạn mức 2 nhóm (HMTD 1, HMTD 2): nhóm 2 có trường riêng, ngày số dư / thu nợ / hết hạn thành trường; mẫu cũ được đổi', () => {
  const H = TR('Hình thức cấp tín dụng (Phê duyệt số 1/2026)', '', 'HMTD được cấp', 'Số dư tại 05/10/2026', 'Thu nợ 05/10/2026', 'Hạn mức khả dụng');
  const body = (g2) => [TBL(H,
    TR('HMTD vay VNĐ thông thường (HMTD 1)', 'Cho vay', '500,000', '400,000', '-', '100,000'), TR('', 'Bảo lãnh', '500,000', '-', '-', '100,000'), TR('', 'L/C (*)', '500,000', '-', '-', '100,000'),
    TR('Tổng HMTD 1', '', '500,000', '400,000', '-', '100,000'),
    TR('HMTD vay VNĐ cầm cố (HMTD 2)', 'Cho vay', ...g2), TR('', 'Bảo lãnh', '60,000', '-', '-', '-'), TR('', 'L/C', '60,000', '-', '-', '-'),
    TR('Tổng HMTD 2', '', '60,000', '-', '-', '-'), TR('', 'Ngày hết hạn 2 HMTD: 01/09/2027', '', '', '', ''))];
  const r = DOCX.learn(DOCX.parse(docXml(body(['60,000', '-', '-', '-']))), 'pdgn');
  const f = DOCX.fieldsIn(r.doc);
  for (const k of ['hm_vay', 'kd_tong', 'hm_vay2', 'sd_bl2', 'kd_tong2', 'hm_tong2', 'ngay_cltf', 'han_hm']) assert.ok(f.includes(k), k);
  assert.deepEqual([r.values.hm_vay, r.values.sd_vay, r.values.hm_tong, r.values.hm_vay2, r.values.hm_tong2, r.values.han_hm, r.values.ngay_cltf], ['500,000', '400,000', '500,000', '60,000', '60,000', '01/09/2027', '05/10/2026']);
  const c = DOCX.calc({ hm_tong: '500,000', sd_vay: '410,000', sd_lc: '0', hm_tong2: '60,000', ngay_gn: '26/11/2026' }, { ct: [], tth: [] });
  assert.deepEqual([c.kd_tong, c.kd_vay, c.kd_tong2, c.kd_vay2, c.sd_tong2, c.hm_bl2, c.ngay_cltf], ['90,000', '90,000', '60,000', '60,000', '0', '60,000', '26/11/2026']);
  // mẫu đã học từ trước: nhóm 2 còn dùng trường nhóm 1 → mở là đổi
  const old = DOCX.parse(docXml([TBL(H, TR('HMTD 1', 'Cho vay', '{{hm_vay}}', '{{sd_vay}}', '{{tn_vay}}', '{{kd_vay}}'), TR('Tổng HMTD 1', '', '{{hm_tong}}', '{{sd_tong}}', '{{tn_tong}}', '{{kd_tong}}'),
    TR('HMTD 2', 'Cho vay', '{{hm_vay}}', '{{sd_vay}}', '{{tn_vay}}', '{{kd_vay}}'), TR('Tổng HMTD 2', '', '{{hm_tong}}', '{{sd_tong}}', '{{tn_tong}}', '{{kd_tong}}'))]));
  assert.ok(DOCX.learnCltfAll(old) > 0);
  const f2 = DOCX.fieldsIn(old); assert.ok(f2.includes('kd_vay2') && f2.includes('hm_tong2') && f2.includes('kd_vay'));
  // bảng 1 nhóm cũ (PDGN_BODY) giữ nguyên trường nhóm 1
  assert.ok(!DOCX.fieldsIn(learnOf(PDGN_BODY).doc).some((k) => /2$/.test(k) && /^(hm|sd|tn|kd)_/.test(k)));
});

test('KUNN — “Ngày:   /   /2026” để trống và “Số: … Ngày: …” cùng đoạn đều học thành trường', () => {
  const r = learnOf([P('Số:\t'), P('Ngày:      /      /2026'), P('ĐƠN ĐỀ NGHỊ GIẢI NGÂN KIÊM KHẾ ƯỚC NHẬN NỢ'), P('Căn cứ Hợp đồng tín dụng số 1000001.26 ngày 01/10/2026')]);
  assert.ok(DOCX.fieldsIn(r.doc).includes('ngay_kunn'));
  const r2 = learnOf([P('Số: 5500777(2).26    Ngày: 05/10/2026'), P('ĐƠN ĐỀ NGHỊ GIẢI NGÂN KIÊM KHẾ ƯỚC NHẬN NỢ'), P('Căn cứ Hợp đồng tín dụng số 1000001.26 ngày 01/10/2026')]);
  assert.deepEqual([r2.values.so_kunn, r2.values.ngay_kunn], ['5500777(2).26', '05/10/2026']);
  assert.match(texts(r2.doc).join('|'), /Số: \{\{so_kunn\}\}\s+Ngày: \{\{ngay_kunn\}\}/);
});

test('mẫu Word theo mã VBA (file Excel QUẢN LÝ GIẢI NGÂN): đổi mã → trường tool; bảng hạn mức theo dòng; TSBĐ; danh sách; tự tính như VBA', () => {
  const body = P('Số: {{SO_KUNN}}') + P('Lãi suất {{LAI_SUAT}}%/năm, FTP {{FTP_KY_HAN}} là {{FTP}}%') + P('Tài sản bảo đảm:') + P('{{TSBD_L1}}') + P('{{TSBD_L2}}') +
    TBL(TR('Hình thức', '', 'HMTD được cấp', 'Số dư tại {{NGAY_SO_DU}}', 'Thu nợ {{NGAY_SO_DU}}', 'Hạn mức khả dụng'), TR('HMTD 1', 'Cho vay', '{{HM1}}', '{{DUNO1}}', '-', '{{KD1}}'), TR('', 'Bảo lãnh', '{{HM1}}', '-', '-', '{{KD1}}'),
      TR('Tổng HMTD 1', '', '{{HM1}}', '{{DUNO1}}', '-', '{{KD1}}'), TR('HMTD 2', 'Cho vay', '{{HM2}}', '-', '-', '-')) +
    TBL(TR('STT', 'Tên NCC', 'Mã KH', 'Ngày', 'Tiền HĐ', 'Tiền GN', 'Hàng hóa'), TR('{{HD_STT}}', '{{HD_NCC}}', '{{HD_MA}}', '{{HD_NGAY}}', '{{HD_TIEN_HD}}', '{{HD_TIEN_GN}}', '{{HD_HH}}'), TR('Tổng cộng', '', '', '', '{{TONG_TIEN_HD}}', '{{TONG_TIEN_GN}}', '')) +
    TBL(TR('{{TH_TEN}}', '{{TH_STK}}', '{{TH_NH}}')) + P('{{MA_TTKD}}/{{TESTKEY}} {{KHONG_CO_MA}}');
  const doc = DOCX.parse(docXml(body)), r = DOCX.normalizeTokens(doc, 'pdgn');
  assert.deepEqual(r.unknown, ['KHONG_CO_MA']);
  const f = DOCX.fieldsIn(doc);
  for (const k of ['so_kunn', 'lai_suat_2', 'ftp_2', 'ftp_ky_han', 'ngay_cltf', 'hm_tong', 'sd_vay', 'kd_tong', 'hm_tong2', 'ma_ttkd', 'testkey_so', 'tong_hd', 'tong_tt']) assert.ok(f.includes(k), k);
  assert.ok(!f.some((k) => /^(hm_vay|hm_bl|kd_vay|kd_bl|sd_tong)$/.test(k)), 'VBA: HM1 / KD1 / DUNO1 cùng một số ở mọi dòng của nhóm');
  assert.ok(!f.includes('sd_bl'), 'ô “-” của file Excel giữ nguyên');
  const lists = { ct: [{ ben: 'NCC A', so: '1', ngay: '01/11/2026', tien_hd: '100', gn: '100', hh: 'Thép' }, { ben: 'NCC A', so: '2', ngay: '02/11/2026', tien_hd: '50', gn: '40' }, { ben: 'NCC B', so: '3', ngay: '03/11/2026', tien_hd: '30', gn: '30' }],
    tth: [], bs: [], ts: [{ cap: '1', nd: 'Hàng tồn kho' }, { cap: '2', nd: 'Chi tiết cấp 2' }], _gop: true };
  lists.tth = DOCX.prepLists(lists.ct, lists.tth, {}, { kh: 'Cty Mẫu' }).tth;
  const ex = DOCX.expand(DOCX.clone(doc), lists), txt = [];
  DOCX.walk(ex.blocks, (q) => txt.push(DOCX.ptext(q)));
  assert.ok(txt.includes('{{ts.0.nd}}') && txt.includes('{{ts.1.nd}}') && !txt.some((t) => /ts\.nd/.test(t)), 'TSBĐ: mỗi dòng một đoạn, bỏ đoạn mẫu');
  const t2 = ex.blocks.filter((b) => b.t === 'tbl')[1];
  assert.equal(t2.rows.length, 1 + 3 + 2 + 1, 'tiêu đề + 3 dòng + 2 dòng tổng NCC + Tổng cộng');
  assert.match(t2.rows[3].cells.map(DOCX.ctext).join("|"), /^Tổng số tiền giải ngân NCC A\|150\|140\|$/);
  assert.equal(lists.tth.length, 2); assert.equal(lists.tth[0].nd, 'CTY MAU TT TIEN HANG HD 1, 2'); assert.equal(lists.tth[0].tien_chu, 'Một trăm bốn mươi đồng');
  assert.equal(DOCX.calc({ lai_suat: '8.125', ftp: '7,25' }, lists).lai_suat_2, '8.13', 'lãi suất 3 chữ số lẻ không bị hiểu là hàng nghìn');
  const c = DOCX.calc({ ngay_gn: '05/11/2026', lai_suat: '8.4', ftp: '8', gt_tsbd: '2,000', du_no_truoc: '6,000', phi_ct: 'Phí ngoài', hinh_thuc_ck: 'Chuyển tiền 247' }, lists);
  assert.deepEqual([c.ngay_gn_vn, c.lai_suat_2, c.ftp_2, c.phi_trong, c.phi_ngoai, c.ck_lnh, c.ck_247, c.loai_tien_unc], ['Ngày 05 tháng 11 năm 2026', '8.40', '8.00', '[   ]', '[X]', '[   ]', '[X]', 'VND']);
  assert.equal(c.ty_le_tsbd, (2000 / (6000 + 170) * 100).toFixed(2), 'tỷ lệ TSBĐ / tổng dư nợ sau GN');
  assert.equal(DOCX.normalizeXml('<w:t>{{MA_TTKD}}/{{TESTKEY}} – {{TEN_KH_NGAN}}</w:t>'), '<w:t>{{ma_ttkd}}/{{testkey_so}} – {{ten_kh_ngan}}</w:t>');
  // mẫu UNC: SO_TIEN là tiền của từng bên thụ hưởng; bảng có u.* không bị coi là bảng danh sách
  const u = DOCX.parse(docXml(TBL(TR('Bên thụ hưởng', '{{TEN_TK_THU_HUONG}}'), TR('Số tiền', '{{SO_TIEN}}'))));
  DOCX.normalizeTokens(u, 'unc'); assert.deepEqual(DOCX.fieldsIn(u).sort(), ['u.ten', 'u.tien']); assert.equal(DOCX.listTables(u).length, 0);
  assert.equal(DOCX.guessKind(DOCX.parse(docXml(P('ỦY NHIỆM CHI')))), 'unc'); assert.equal(DOCX.guessKind(DOCX.parse(docXml(P('BẢNG KÊ DANH MỤC HÓA ĐƠN ĐIỆN TỬ')))), 'bangke');
});

test('gộp bảng kê theo NCC: nhóm quá 25 dòng không gộp ô, ghi tên NCC mọi dòng (như GOP_TOI_DA của VBA)', () => {
  const doc = DOCX.parse(docXml(TBL(TR('STT', 'NCC', 'Tiền GN'), TR('{{HD_STT}}', '{{HD_NCC}}', '{{HD_TIEN_GN}}'))));
  DOCX.normalizeTokens(doc, 'pdgn');
  const ct = [...Array(30)].map((_, i) => ({ ben: 'NCC DÀI', so: String(i + 1), gn: '1' })).concat([{ ben: 'NCC NGẮN', so: '99', gn: '2' }, { ben: 'NCC NGẮN', so: '98', gn: '3' }]);
  DOCX.prepLists(ct, [], {});
  const t = DOCX.expand(DOCX.clone(doc), { ct, tth: [], _gop: true }).blocks[0];
  const ncc = t.rows.map((r) => r.cells[1] ? r.cells[1].pre : '');
  assert.ok(!ncc.slice(1, 31).some((p) => /vMerge/.test(p)), 'nhóm 30 dòng: không gộp');
  assert.ok(/vMerge w:val="restart"/.test(ncc[32]) && /<w:vMerge\/>/.test(ncc[33]), 'nhóm 2 dòng: gộp');
});

test('ngày trả lãi đầu tiên: KUNN cũ ghi “đầu tiên 25/12/2026” (không có “là ngày”) vẫn thành trường; tính lại theo ngày GN mỗi lần', () => {
  const r = learnOf(KUNN_BODY.replace('ngày trả lãi đầu tiên là ngày 25/10/2026', 'ngày trả lãi đầu tiên 25/12/2026'));
  assert.equal(r.values.ngay_tra_lai_dau, '25/12/2026');
  assert.ok(texts(r.doc).some((x) => /đầu tiên \{\{ngay_tra_lai_dau\}\}\./.test(x)), 'ngày cố định thành trường');
  // mẫu đã lưu từ trước còn ghi cứng ngày → learnDates đổi thành trường (một lần)
  const d = DOCX.parse(docXml(P('Ngày trả lãi: hàng tháng vào ngày 25, ngày trả lãi đầu tiên ', '25/12/2026', '.') + P('Thời hạn vay: 3 tháng, đến ngày 04/03/2027.')));
  assert.equal(DOCX.learnDates(d), 2);
  assert.deepEqual(texts(d), ['Ngày trả lãi: hàng tháng vào ngày 25, ngày trả lãi đầu tiên {{ngay_tra_lai_dau}}.', 'Thời hạn vay: 3 tháng, đến ngày {{ngay_dao_han}}.']);
  assert.equal(DOCX.learnDates(d), 0, 'đã là trường thì không đổi nữa');
  // như tool Excel: ngày N của tháng GN nếu ngày GN < N, ngược lại tháng sau; chưa có ngày trả lãi → mặc định 25
  const f = (gn, tl) => DOCX.calc({ ngay_gn: gn, ngay_tra_lai: tl }, DOCX.prepLists([], [])).ngay_tra_lai_dau;
  assert.deepEqual([f('04/12/2026', ''), f('24/12/2026', '25'), f('25/12/2026', '25'), f('26/12/2026', ''), f('19/01/2027', '10'), f('31/01/2027', '30')],
    ['25/12/2026', '25/12/2026', '25/01/2027', '25/01/2027', '10/02/2027', '28/02/2027']);
});

test('ngày trả lãi đầu tiên luôn sau ngày GN kể cả khi ngày trả lãi bị kẹp về cuối tháng', () => {
  assert.equal(DOCX.nextPayDay('2026-11-30', 31), '2026-12-31', '30/11 + ngày 31 → không được là chính ngày GN');
  assert.equal(DOCX.nextPayDay('2027-02-28', 30), '2027-03-30');
  assert.equal(DOCX.nextPayDay('2026-01-31', 31), '2026-02-28');
  assert.equal(DOCX.nextPayDay('2026-11-29', 31), '2026-11-30', 'chưa tới cuối tháng → cuối tháng GN');
});

test('TestKey: đổi số tiền / mã TTKD mà không tính được thì xóa key cũ, báo lý do; sửa tay thì giữ', () => {
  const bang = { day: Object.fromEntries([...Array(31)].map((_, i) => [i + 1, i + 1])), mon: Object.fromEntries([...Array(12)].map((_, i) => [i + 1, 100])), cur: { VND: 7 }, dig: { N5: 1000, M0: 3 } };
  const lists = { ct: [], tth: [] };
  const ok = DOCX.calc({ ma_ttkd: '123', ngay_gn: '15/10/2026', so_tien: '5' }, lists, new Set(), { keys: bang });
  assert.equal(ok.testkey, '123/1248'); assert.equal(ok._testkeyErr, '');
  const bad = DOCX.calc({ ma_ttkd: '123', ngay_gn: '15/10/2026', so_tien: '7', testkey: '123/1248', testkey_so: '1248' }, lists, new Set(), { keys: bang });
  assert.equal(bad.testkey, '', 'key cũ không được giữ lại');
  assert.equal(bad.testkey_so, '');
  assert.match(bad._testkeyErr, /Bảng key thiếu/);
  assert.equal(DOCX.calc({ ngay_gn: '15/10/2026', so_tien: '5', testkey: 'x' }, lists, new Set(), { keys: bang })._testkeyErr, 'thiếu Mã TTKD');
  const noKeys = DOCX.calc({ ma_ttkd: '123', ngay_gn: '15/10/2026', so_tien: '5', testkey: '9/9' }, lists);
  assert.equal(noKeys.testkey, '', 'chưa nạp bảng key, chưa sửa tay → để trống');
  assert.equal(noKeys._testkeyErr, '');
  assert.equal(DOCX.calc({ ma_ttkd: '123', ngay_gn: '15/10/2026', so_tien: '7', testkey: '9/9' }, lists, new Set(['testkey']), { keys: bang }).testkey, undefined, 'đã gõ tay → giữ');
});

test('kiểm tra: tổng chuyển cho bên thụ hưởng ≠ số tiền GN, thời hạn tháng ≠ số ngày vay, gợi ý ngày làm việc khi đáo hạn ngày nghỉ', () => {
  const lists = DOCX.prepLists(DOCX.linesToCt([{ ncc: 'A', so_hd: '1', ngay_hd: '2026-11-20', tien_hd: 1e9, tien_gn: 1e9 }]), [{ ten: 'Kho bạc', tk: '9', nh: 'X', tien: '50,000,000', _m: true }, { ten: 'Thuế', tk: '8', nh: 'Y', tien: '', _m: true }]);
  const v = { ngay_gn: '26/11/2026', so_tien: '1,000,000,000' };
  const msg = DOCX.checks(v, lists).map((x) => x.msg).join('\n');
  assert.match(msg, /Tổng tiền chuyển cho bên thụ hưởng 1,050,000,000 đ ≠ số tiền giải ngân 1,000,000,000 đ/);
  assert.match(msg, /“Thuế” chưa có số tiền/);
  const one = DOCX.prepLists(DOCX.linesToCt([{ ncc: 'A', so_hd: '1', ngay_hd: '2026-11-20', tien_hd: 1e9, tien_gn: 1e9 }]), []);
  assert.doesNotMatch(DOCX.checks(v, one).map((x) => x.msg).join('\n'), /Tổng tiền chuyển/);
  const th = DOCX.checks({ ngay_gn: '26/11/2026', thoi_han_thang: '6', so_ngay_vay: '90' }, { ct: [], tth: [] });
  assert.ok(th.some((x) => x.sev === 3 && x.key === 'thoi_han_thang' && /6 tháng không khớp số ngày vay 90/.test(x.msg)));
  assert.ok(!DOCX.checks({ ngay_gn: '26/11/2026', thoi_han_thang: '3', so_ngay_vay: '90' }, { ct: [], tth: [] }).some((x) => x.key === 'thoi_han_thang'));
  // quy ước tháng = 30 ngày: GN 01/07 + 6 tháng = 01/01 (184 ngày) vs 180 ngày → không báo lỗi
  assert.ok(!DOCX.checks({ ngay_gn: '01/07/2026', thoi_han_thang: '6', so_ngay_vay: '180' }, { ct: [], tth: [] }).some((x) => x.key === 'thoi_han_thang'));
  // GN 19/11/2026 + 81 ngày = 08/02/2027 (Tết) → gợi ý số ngày vay để đáo hạn ngày làm việc
  const dh = DOCX.checks({ ngay_gn: '19/11/2026', ngay_dao_han: '08/02/2027' }, { ct: [], tth: [] }, [], { hol: DOCX.parseHolidays(DOCX.HOL_DEF) }).find((x) => x.key === 'ngay_dao_han');
  assert.deepEqual(dh.fix, [{ snv: 76, d: '03/02/2027' }, { snv: 84, d: '11/02/2027' }]);
});

test('xóa hết bảng chứng từ → bỏ dòng thụ hưởng tự lấy theo NCC cũ, giữ dòng thêm tay', () => {
  const tth = [{ ten: 'A', tk: '1', nh: 'X', tien: '1,000', _g: 0, stt: '1' }, { ten: 'Kho bạc', tk: '2', nh: 'Y', tien: '5', _m: true }];
  const r = DOCX.prepLists([], tth);
  assert.deepEqual(r.tth.map((t) => [t.ten, t.stt]), [['Kho bạc', '1']]);
  assert.equal(DOCX.prepLists([], [{ ten: 'B', tk: '3', nh: 'Z', tien: '7' }]).tth.length, 1, 'dòng không gắn NCC (hồ sơ mới) vẫn giữ');
});

test('ô nhập tay chuẩn hóa theo kiểu trường; Số dư L/C trống = 0 như số dư bảo lãnh', () => {
  assert.equal(DOCX.normVal('ngay_gn', '2026-12-01'), '01/12/2026');
  assert.equal(DOCX.normVal('ngay_cic', '1/12/26'), '01/12/2026');
  assert.equal(DOCX.normVal('so_tien', '500000000'), '500,000,000');
  assert.equal(DOCX.normVal('sd_vay', '1.234.567'), '1,234,567');
  assert.equal(DOCX.normVal('sd_vay', '12,5'), '12.5');
  assert.equal(DOCX.normVal('so_ngay_vay', '180 ngày'), '180');
  assert.equal(DOCX.normVal('lai_suat', '8,5'), '8.5');
  assert.equal(DOCX.normVal('so_kunn', ' 12(3).26 '), '12(3).26', 'trường chữ giữ nguyên');
  assert.equal(DOCX.normVal('ngay_gn', 'chưa rõ'), 'chưa rõ', 'không đọc được thì giữ chữ đã gõ');
  const c = DOCX.calc({ hm_tong: '500,000', sd_vay: '400,000' }, { ct: [], tth: [] });
  assert.equal(c.sd_lc, '0');
  assert.equal(c.kd_tong, '100,000');
  assert.equal(DOCX.calc({ hm_tong: '500,000' }, { ct: [], tth: [] }).kd_tong, '', 'chưa nhập số dư cho vay → chưa tính khả dụng');
  const ck = DOCX.checks({ hm_tong: '500,000', sd_vay: '400,000' }, { ct: [], tth: [] }, ['sd_lc', 'sd_bl']);
  assert.ok(!ck.some((x) => /Chưa điền/.test(x.msg)), 'không bắt gõ 0 cho L/C');
});
