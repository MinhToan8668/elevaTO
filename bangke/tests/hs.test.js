// Hồ sơ giải ngân theo công ty: kiểm tra tự sinh theo bộ chứng từ, mốc, đọc file Excel quản lý giải ngân, việc hôm nay.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BK, HSC, XLSX, DOCX } from './load.js';

const L = (id, ncc, so_hd, ngay_hd, tien_hd, tien_gn, so_hdmb = '') => ({ id, ncc, so_hd, ngay_hd, tien_hd, tien_gn, so_hdmb });
const D = (id, loai, f) => ({ id, fileId: 'f1', loai, f, conf: 0.9 });
const KH = { id: 'c1', name: 'CTCP An Bình', mst: '0303640880', hs: { tk: { [BK.supKey('Điện lực Bắc Ninh')]: { tk: '0351000998999', nh: 'VCB Bắc Ninh' } }, han_hm: '11/11/2027', ngay_hdtd: '11/11/2026' } };
const keys = (cs, sev) => cs.filter((c) => c.sev === sev).map((c) => c.key.replace(/_.*/, ''));

test('kiểm tra tự sinh: chỉ soát những gì bộ chứng từ có, bắt sai lệch giữa bảng kê và chứng từ', () => {
  const lines = [
    L('l1', 'Công ty TNHH Hóa Dầu Long Sơn', '830', '2026-11-04', 1116900000, 1116900000, 'HĐMB 1040006585'),
    L('l2', 'Điện lực Bắc Ninh', 'PA22040512594', '2026-11-13', 303166541, 303166541),
    L('l3', 'Hải quan cửa khẩu', '108834553000', '2026-11-19', 87005295, 87005295),
  ];
  const docs = [
    D('d1', 'hoa_don', { so: '830', ngay: '04/11/2026', ben_ban: 'CÔNG TY TNHH HÓA DẦU LONG SƠN', mst_mua: '0303640880', tien: '1116900000' }),
    D('d2', 'hdmb', { so: '1040006585', ngay: '15/10/2026', hieu_luc_den: '31/12/2026' }),
    D('d3', 'tien_dien', { so: 'PA22040512594', ngay: '13/11/2026', ben_ban: 'Điện lực Bắc Ninh', tien: '303166541', tk_nhan: '118000048033', ngan_hang: 'VietinBank' }),
    D('d4', 'to_khai', { so: '108834553000', ngay: '19/11/2026', tien: '87005295' }),
  ];
  const cs = HSC.checks({ lines, docs, ngay_gn: '2026-11-26' }, { kh: KH, kunns: [], ledger: { hm: 50e9, du_no: 47.008e9, file: 'x.xlsm' } });
  const msg = cs.map((c) => `${c.sev}|${c.title}|${c.detail}`).join('\n');
  assert.match(msg, /3\|Số tài khoản nhận tiền Điện lực Bắc Ninh không khớp\|.*118000048033 — VietinBank.*0351000998999/);
  assert.match(msg, /2\|Có tờ khai nhưng chưa có giấy nộp tiền NSNN/, 'có tờ khai → mới soát NSNN');
  assert.match(msg, /2\|Chưa có CIC trong hồ sơ/);
  assert.match(msg, /0\|3\/3 dòng bảng kê khớp/);
  assert.match(msg, /0\|1 HĐMB còn hiệu lực/);
  assert.match(msg, /0\|Khả dụng hạn mức đủ — còn 1,484,928,164 đ/);
  assert.doesNotMatch(msg, /UNC|đối chiếu công nợ/, 'không có thì không soát');
  // sửa sai: bảng kê ghi nhầm tiền & ngày, hóa đơn trước HĐMB, HĐMB hết hạn, vượt hạn mức
  const bad = HSC.checks({
    lines: [L('l1', 'Long Sơn', '830', '2026-11-05', 1116000000, 1116000000, '1040006585')],
    docs: [D('d1', 'hoa_don', { so: '830', ngay: '04/11/2026', ben_ban: 'Hóa Dầu Long Sơn', tien: '1116900000' }), D('d2', 'hdmb', { so: '1040006585', ngay: '15/11/2026', hieu_luc_den: '20/11/2026' })],
    ngay_gn: '2026-11-26',
  }, { kh: KH, ledger: { hm: 50e9, du_no: 49.5e9 } });
  const m2 = bad.filter((c) => c.sev === 3).map((c) => c.title + ' ' + c.detail).join('\n');
  assert.match(m2, /Bảng kê ghi khác Hóa đơn GTGT 830 ngày: bảng kê 05\/11\/2026, chứng từ 04\/11\/2026; tiền: bảng kê 1,116,000,000, chứng từ 1,116,900,000/);
  assert.match(m2, /lập trước ngày ký HĐMB 1040006585 \(15\/11\/2026\)/);
  assert.match(m2, /HĐMB 1040006585 hết hiệu lực 20\/11\/2026/);
  assert.match(m2, /Vượt hạn mức khả dụng/);
  // bỏ qua có lý do → không còn là lỗi
  const k = bad.find((c) => c.title.startsWith('Vượt hạn mức')).key;
  const again = HSC.checks({ lines: [L('l1', 'Long Sơn', '830', '2026-11-04', 1116900000, 1116900000)], docs: [], ngay_gn: '2026-11-26', ack: { [k]: 'đã xin ngoại lệ' } }, { kh: KH, ledger: { hm: 50e9, du_no: 49.5e9 } });
  assert.equal(again.find((c) => c.key === k).sev, 1);
});

test('soát giải ngân trùng với sổ hóa đơn, hóa đơn > 90 ngày, CIC quá 10 ngày / nhóm 2, NSNN theo tờ khai', () => {
  const old = [{ id: 'k0', so_kunn: '1(1).26', ngay_gn: '2026-09-01', lines: [L('o1', 'Công ty A', '11', '2026-08-01', 100, 100)] }];
  const cs = HSC.checks({
    lines: [L('l1', 'Công ty A', '11', '2026-08-01', 100, 50), L('l2', 'Hải quan', '108800000001', '2026-11-10', 10, 10)],
    docs: [D('h', 'hoa_don', { so: '11', ngay: '01/08/2026', tien: '100' }), D('c', 'cic', { ngay: '01/11/2026', nhom_no: '2' }),
      D('t', 'to_khai', { so: '108800000001', ngay: '10/11/2026', tien: '10' }), D('n', 'nsnn', { so: 'NS1', to_khai: '108800000001', tien: '10' })],
    ngay_gn: '2026-11-26',
  }, { kh: KH, kunns: old });
  const msg = cs.map((c) => `${c.sev}|${c.title}|${c.detail}`).join('\n');
  assert.match(msg, /3\|ĐÃ GIẢI NGÂN ĐỦ trước đó: HĐ 11 · Công ty A\|đã GN ở KUNN 1\(1\)\.26 ngày 01\/09\/2026: 100 đ/);
  assert.match(msg, /2\|Hóa đơn 11 đã 117 ngày \(> 90 ngày\) — cần đối chiếu công nợ/);
  assert.match(msg, /2\|CIC tra ngày 01\/11\/2026 — đã 25 ngày/);
  assert.match(msg, /3\|CIC: KH có nợ nhóm 2/);
  assert.match(msg, /0\|1 tờ khai có giấy nộp NSNN/);
  assert.match(msg, /2\|Chưa đọc file Excel quản lý giải ngân/);
});

test('mốc hồ sơ: mốc tự động chỉ tick khi việc đã làm thật; mốc làm tay tick lúc nào cũng được; bỏ qua được; chứng từ bổ sung', () => {
  const base = { files: [{ id: 'f' }], docs: [{ id: 'd', loai: 'hoa_don' }], lines: [{}], so_kunn: '' };
  let m = HSC.milestones(base, 0);
  assert.deepEqual(m.map((x) => x.k), ['nhan', 'kiem_tra', 'so_kunn', 'soan', 'giai_ngan'], 'chỉ các bước tool làm / theo dõi được');
  assert.deepEqual(m.map((x) => x.st), ['done', 'done', 'cur', 'todo', 'todo']);
  assert.equal(m.find((x) => x.k === 'giai_ngan').can, false, 'chưa có số KUNN / chưa soạn → chưa bấm được Đã giải ngân');
  assert.equal(HSC.milestones({ ...base, so_kunn: '1(2).26', ms: { soan: 'skip' } }, 0).find((x) => x.k === 'giai_ngan').can, true, 'mốc trước bỏ qua → bấm được');
  assert.equal(HSC.milestones({ ...base, so_kunn: '1(2).26', ms: { soan: '2026-11-20' } }, 1).find((x) => x.k === 'giai_ngan').can, false, 'còn lỗi kiểm tra → chưa bấm được');
  m = HSC.milestones({ ...base, so_kunn: '1(2).26', ms: { soan: '2026-11-20' } }, 0);
  assert.deepEqual(m.map((x) => x.st), ['done', 'done', 'done', 'done', 'cur']);
  assert.equal(m.find((x) => x.k === 'giai_ngan').can, true, 'các mốc trước xong → bấm Đã giải ngân được');
  assert.equal(HSC.stageOf({ ...base, so_kunn: '1', ms: { soan: '2026-11-20', giai_ngan: '2026-11-21' } }, 0).k, 'xong');
  assert.equal(HSC.stageOf(base, 1).k, 'kiem_tra', 'còn lỗi → đang ở bước kiểm tra');
  // chứng từ bổ sung: thiếu số ngày → cần xem; chưa chọn → nhắc nhẹ
  const ctx = { kh: {}, kunns: [] };
  const line = { id: 'l', ncc: 'A', so_hd: '1', ngay_hd: '2026-11-01', tien_hd: 1e6, tien_gn: 1e6 };
  let cs = HSC.checks({ lines: [line], docs: [], ngay_gn: '2026-11-20', bo_sung: [{ ten: 'Thông báo tiền điện', ban: 'Sao', ngay: '' }] }, ctx);
  assert.ok(cs.some((c) => c.key === 'bs_ngay' && c.sev === 2));
  cs = HSC.checks({ lines: [line], docs: [], ngay_gn: '2026-11-20', bo_sung: [] }, ctx);
  assert.ok(cs.some((c) => c.key === 'bs_chua'));
  cs = HSC.checks({ lines: [line], docs: [], ngay_gn: '2026-11-20', bo_sung: [], bs_none: true }, ctx);
  assert.ok(!cs.some((c) => /^bs_/.test(c.key)));
});

test('đọc file Excel QUẢN LÝ GIẢI NGÂN (mẫu trong giaingan/): sổ khế ước, danh mục, gói UBG, dư nợ', () => {
  const wb = XLSX.read(readFileSync(new URL('../../giaingan/excel/QUAN_LY_GIAI_NGAN_MAU.xlsx', import.meta.url)));
  const grids = Object.fromEntries(wb.SheetNames.map((n) => [n, XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' })]));
  const r = HSC.readLedger(grids);
  assert.ok(r.kunns.length >= 5);
  const k1 = r.kunns[0];
  assert.deepEqual([k1.so, k1.hm, k1.ngay_gn, k1.ls, k1.goc, k1.da_thu, k1.con_lai], ['1000001(1).26', 'HMTD 1', '2026-07-14', 8.35, 5e9, 5e9, 0]);
  assert.equal(r.kunns[3].con_lai, 7480500000 - 2e9, 'gốc còn lại = gốc − đã thu khi cột công thức chưa có giá trị');
  assert.equal(r.profile.ten_kh, 'CÔNG TY CỔ PHẦN MẪU A');
  assert.equal(r.profile.ma_ttkd, '123');
  assert.equal(r.profile.ngay_hdtd, BK.fmtDate(BK.toISO(46204)));
  assert.deepEqual(r.hmList.map((h) => h.ma), ['HMTD 1', 'HMTD 2']);
  assert.equal(r.hm, 120e9);
  assert.equal(r.ubg[0].ls, 8.35);
  assert.equal(r.du_no, BK.sum(r.kunns.map((k) => k.con_lai)));
  assert.equal(HSC.duNoTruoc(r, '1000001(2).27'), r.du_no - 3.25e9, 'bỏ chính KUNN đang xuất lại (bỏ hậu tố năm)');
  assert.throws(() => HSC.readLedger({ Sheet1: [['a']] }), /KHE_UOC/);
});

test('việc hôm nay: mỗi việc gắn một công ty; lỗi hồ sơ, hồ sơ dừng lâu, hồ sơ gốc quá hạn, đáo hạn theo sổ Excel', () => {
  const t = HSC.tasks([
    { c: { id: 'a', name: 'An Bình' }, hoso: [{ hs: { id: 'h1', ngay_gn: '2026-11-26', files: [{}], docs: [{}] }, checks: [{ sev: 3, title: 'Số tài khoản không khớp' }] }] },
    { c: { id: 'b', name: 'Minh Long' }, hoso: [{ hs: { id: 'h2', ngay_gn: '2026-11-21', so_kunn: '7(9).26', files: [{}], docs: [{}], lines: [{}], ms: { gui_ky: '2026-11-16', nhan_ky: '2026-11-17' } }, checks: [] }],
      ledger: { kunns: [{ so: '7(3).26', dao_han: '2026-12-02', con_lai: 4.2e9 }] } },
    { c: { id: 'c', name: 'Hòa Phát Thử' }, kunns: [{ id: 'k', so_kunn: '3(12).26', ngay_gn: '2026-10-01', lines: [{ goc: 'chua' }] }] },
  ], '2026-11-20');
  const s = t.map((x) => `${x.sev}|${x.cname}|${x.text}`).join('\n');
  assert.match(s, /3\|An Bình\|Hồ sơ GN 26\/11: Số tài khoản không khớp/);
  assert.match(s, /2\|Minh Long\|Hồ sơ GN 21\/11: Soạn KUNN & PDGN — chờ 3 ngày/);
  assert.match(s, /3\|Hòa Phát Thử\|KUNN 3\(12\)\.26 trễ nộp hồ sơ gốc 18 ngày/);   // hạn 31/10/2026 là T7 → hạn nộp 02/11
  assert.match(s, /1\|Minh Long\|KUNN 7\(3\)\.26 đáo hạn 02\/12\/2026/);
  assert.equal(t[0].sev, 3);
});

test('gói tải lên hệ thống: đặt tên theo loại chứng từ, xếp thứ tự, không trùng tên', () => {
  const hs = { docs: [{ fileId: 'a', loai: 'hoa_don', f: { so: '830' } }, { fileId: 'b', loai: 'to_khai', f: { so: '1088' } }, { fileId: 'b', loai: 'to_khai', f: { so: '1089' } }, { fileId: 'c', loai: 'hoa_don', f: { so: '830' } }] };
  const r = HSC.packageNames(hs, [{ id: 'a', name: 'x.PDF' }, { id: 'b', name: 'thue.pdf' }, { id: 'c', name: 'y.pdf' }, { id: 'd', name: 'bk.xls' }]);
  assert.deepEqual(r.map((x) => x.name), ['03_BANG_KE.xls', '05_HOA_DON_GTGT_830.pdf', '05_HOA_DON_GTGT_830_2.pdf', '07_TO_KHAI_HAI_QUAN_1088.pdf']);
});

test('sổ theo dõi KUNN tự lập (file nhiều sheet): gợi ý đúng sheet công ty, dò cột, nhóm HMTD, file sửa vẫn đọc lại được', () => {
  const head = ['Số KUNN', 'Ngày GN', 'Ngày đáo hạn', 'Lãi suất', 'Số tiền GN', 'Đã trả', 'Dư nợ'];
  const ktla = [
    ['THEO DÕI KHẾ ƯỚC — KHA TÍN LONG AN'], [], head,
    ['HMTD 2025'],
    ['1050807(1).26', 46217, 46353, 0.0835, 10933435095, 10933435095, 0],
    ['1050807(2).26', 46218, 46352, 0.0835, 17924201640, 17924201640, 0],
    ['1050807(5).26', 46226, 46363, 0.0835, 7533742585, 0, 7533742585],
    ['HMTD 2026'],
    ['1050807(9).26', 46258, 46415, 0.082, 32010146610, 0, 32010146610],
  ];
  const grids = { 'Tổng hợp Kha Tín Group': [['Tổng'], ['KES', 1]], KES: [['Số KUNN'], ['9990001(1).26', 46200]], KTLA: ktla, 'KTLA - theo dõi GN': [['x']], 'Dòng tiền': [] };
  const pick = HSC.pickLedgerSheet(grids, 'Công ty TNHH Kha Tín Long An');
  assert.equal(pick[0].name, 'KTLA');
  const g = HSC.ledgerGuess(ktla);
  assert.equal(g.hr, 2);
  assert.deepEqual([g.cols.so, g.cols.ngay_gn, g.cols.dao_han, g.cols.ls, g.cols.goc, g.cols.da_thu, g.cols.con_lai], [0, 1, 2, 3, 4, 5, 6]);
  const cfg = { sheet: 'KTLA', hr: g.hr, cols: g.cols };
  const L = HSC.readLedgerSheet(ktla, cfg, { hm: 60e9 });
  assert.equal(L.kunns.length, 4);
  assert.equal(L.n_live, 2);
  assert.equal(L.du_no, 7533742585 + 32010146610);
  assert.deepEqual([L.kunns[0].hm, L.kunns[3].hm, L.kunns[3].ls, L.kunns[3].dao_han], ['HMTD 2025', 'HMTD 2026', 8.2, '2027-01-28']);
  // không có tiêu đề: dò theo dữ liệu (khoản cũ hơn = cột đã trả)
  const raw = ktla.slice(3);
  const g2 = HSC.ledgerGuess(raw);
  assert.deepEqual([g2.cols.so, g2.cols.ngay_gn, g2.cols.dao_han, g2.cols.ls, g2.cols.goc, g2.cols.da_thu, g2.cols.con_lai], [0, 1, 2, 3, 4, 5, 6]);
  // file sửa: chèn 2 hàng trên cùng + chèn cột "Ghi chú" ở đầu → đọc lại theo tên tiêu đề đã nhớ
  const labels = HSC.ledgerLabels(ktla, cfg);
  const edited = [[''], ['Cập nhật 20/11'], ...ktla.map((r, i) => (i === 2 ? ['Ghi chú', ...r] : ['', ...r])), ['', '1050807(10).26', 46260, 46420, 0.0835, 6969976665, 0, 6969976665]];
  const cf = HSC.relocateLedger(edited, { ...cfg, labels });
  assert.equal(cf.moved, true);
  assert.equal(cf.hr, 4);
  assert.equal(cf.cols.so, 1);
  const L2 = HSC.readLedgerSheet(edited, cf);
  assert.equal(L2.n_live, 3, 'thấy cả KUNN mới thêm');
});

test('báo cáo CLTF (CL - KERNEL - TF): nhận loại, so hạn mức khả dụng với số tiền giải ngân, cảnh báo CLTF cũ', () => {
  const d = HSC.normDocs({ docs: [{ loai: 'khac', conf: 0.9, f: { mo_ta: 'Báo cáo CL - KERNEL - TF của khách hàng' } }] }, 'f1');
  assert.equal(d[0].loai, 'cltf');
  const doc = { id: 'c1', fileId: 'f1', loai: 'cltf', f: { ngay: '20/10/2026', hm: '350000000000', du_no: '330000000000' }, ok: true };
  const line = { id: 'l1', ncc: 'A', so_hd: 'PO 1', ngay_hd: '2026-10-07', tien_hd: 3e10, tien_gn: 28913500000 };
  const cs = HSC.checks({ lines: [line], docs: [doc], ngay_gn: '2026-10-27' }, { kh: {}, kunns: [] });
  assert.ok(cs.some((c) => c.key === 'cltf_vuot' && c.sev === 3), 'vượt khả dụng 20 tỷ');
  assert.ok(cs.some((c) => c.key === 'cltf_old' && c.sev === 2), 'CLTF cũ 7 ngày');
  const ok = HSC.checks({ lines: [line], docs: [{ ...doc, f: { ...doc.f, ngay: '27/10/2026', du_no: '100000000000' } }], ngay_gn: '2026-10-27' }, { kh: {}, kunns: [] });
  assert.ok(ok.some((c) => c.key === 'cltf_ok'));
});

test('CIC: đọc mẫu báo cáo (S10A / R20) và ngày; tên file trong gói theo mẫu', () => {
  const d = HSC.normDocs({ docs: [{ loai: 'cic', conf: 0.95, f: { mau: 'S10A', ngay: '27/10/2026', nhom_no: '1' } }, { loai: 'cic', conf: 0.95, f: { mau: 'R20', ngay: '2026-10-27' } }] }, 'f1');
  assert.deepEqual(d.map((x) => [x.f.mau, x.f.ngay]), [['S10A', '27/10/2026'], ['R20', '27/10/2026']]);
  const hs = { files: [{ id: 'a', name: 'cic1.pdf' }, { id: 'b', name: 'cic2.pdf' }, { id: 'c', name: 'x.pdf' }], docs: [{ ...d[0], fileId: 'a' }, { ...d[1], fileId: 'b' }], skipUp: { c: true } };
  assert.deepEqual(HSC.packageNames(hs, hs.files).map((x) => x.name), ['09_CIC_S10A.pdf', '09_CIC_R20.pdf'], 'file đã bỏ khỏi gói không có trong gói');
});

test('hạn mức theo thời gian (cấp lại / điều chỉnh) và gói lãi suất / UBG: chọn theo ngày GN, soát hiệu lực, hạn mức gói, kỳ hạn', () => {
  const hist = [
    { id: 'a', tu_ngay: '2025-07-14', den_ngay: '2026-07-14', so_hdtd: 'HĐTD 1', ngay_hdtd: '2025-07-14', hm_tong: 300e9 },
    { id: 'b', tu_ngay: '2026-07-14', den_ngay: '2027-07-14', so_hdtd: 'HĐTD 1 - PL 2', ngay_hdtd: '2026-07-14', hm_tong: 350e9 },
  ];
  assert.equal(HSC.hmAt(hist, '2026-03-01').id, 'a');
  assert.equal(HSC.hmAt(hist, '2026-10-27').id, 'b', 'cấp lại → hạn mức mới');
  assert.equal(HSC.hmAt(hist, '2025-01-01'), null);
  const goi = HSC.goiMerge([{ ma: 'UBG01', ten: 'Gói A', ngay: '2026-01-01', hieu_luc: '2026-06-30', ls: 7.5, so_ngay: 180, tong: 50e9 }], [{ ma: 'UBG02', ls: 8.2, tu_ngay: '2026-07-01', den_ngay: '2026-12-31', tong: 30e9, so_ngay_max: 120 }, { ma: 'UBG01', den_ngay: '2026-09-30' }]);
  assert.deepEqual(goi.map((g) => [g.ma, g.src, g.den_ngay]), [['UBG01', 'excel+tay', '2026-09-30'], ['UBG02', 'tay', '2026-12-31']], 'sửa tay ghi đè gói từ file Excel');
  assert.deepEqual(HSC.goiAt(goi, '2026-10-27').map((g) => g.ma), ['UBG02']);
  const rows = [{ so: '1(1).26', goi: 'UBG02', goc: 25e9 }, { so: '1(2).26', goi: 'ubg02', goc: 1e9 }];
  assert.equal(HSC.goiUsed(goi[1], rows), 26e9);
  const line = { id: 'l', ncc: 'A', so_hd: 'PO 1', ngay_hd: '2026-10-07', tien_hd: 9e9, tien_gn: 5e9 };
  const ctx = { kh: { hs: {} }, kunns: [], hmHist: hist, goi, goiRows: rows, ledger: { hm: 1, du_no: 100e9, kunns: [] } };
  let cs = HSC.checks({ lines: [line], docs: [], ngay_gn: '2026-10-27', goi: 'UBG02', so_ngay_vay: '150', bs_none: true }, ctx);
  const keys = cs.filter((c) => c.sev >= 2).map((c) => c.key);
  assert.ok(keys.includes('goi_vuot'), 'đã dùng 26 tỷ + 5 tỷ > 30 tỷ');
  assert.ok(keys.includes('goi_ky_han'), '150 ngày > 120 ngày');
  assert.ok(cs.some((c) => c.key === 'hm_ok' && /còn/.test(c.title)), 'khả dụng theo hạn mức 350 tỷ của phụ lục');
  cs = HSC.checks({ lines: [line], docs: [], ngay_gn: '2027-08-01', goi: 'UBG02', bs_none: true }, ctx);
  assert.ok(cs.some((c) => c.key === 'goi_het' && c.sev === 3));
  assert.ok(cs.some((c) => c.key === 'hm_het' && /PL 2/.test(c.title)));
  cs = HSC.checks({ lines: [line], docs: [], ngay_gn: '2026-10-27', bs_none: true }, ctx);
  assert.ok(cs.some((c) => c.key === 'goi_chon' && c.sev === 1), 'nhắc chọn gói khi có gói hiệu lực');
  cs = HSC.checks({ lines: [line], docs: [], ngay_gn: '2025-01-01', bs_none: true }, ctx);
  assert.ok(cs.some((c) => c.key === 'hm_chua_hl'));
  // không đếm chính hồ sơ đang xét (đã ghi sổ “(chưa số)” / số KUNN lệch đuôi năm)
  const rows2 = [{ so: '(chưa số)', goi: 'UBG02', goc: 5e9, hsId: 'h1', kid: 'k1' }, { so: '9(5).26', goi: 'UBG02', goc: 2e9 }, { so: '9(6).26', goi: 'UBG02', goc: 1e9 }];
  assert.equal(HSC.goiUsed(goi[1], rows2, { hsId: 'h1', kid: 'k1', so: '' }), 3e9);
  assert.equal(HSC.goiUsed(goi[1], rows2, { so: '9(5).27' }), 6e9, 'bỏ KUNN cùng số trong ngoặc');
  // số ngày vay của sheet UBG là mặc định, không phải kỳ hạn tối đa
  assert.equal(goi[0].so_ngay_md, 180); assert.equal(goi[0].so_ngay_max, null);
});

test('lãi suất thả nổi, nhắc hạn mức / gói sắp hết hiệu lực hoặc gần hết hạn mức gói', () => {
  const adj = [{ tu_ngay: '2026-12-01', ls: 8.6 }, { tu_ngay: '2026-11-01', ls: 8.4 }];
  assert.equal(HSC.lsAt(8.2, adj, '2026-10-15'), 8.2);
  assert.equal(HSC.lsAt(8.2, adj, '2026-11-20'), 8.4);
  assert.equal(HSC.lsAt(8.2, adj, '2027-01-01'), 8.6);
  assert.equal(HSC.lsApply(8.35, 'add', 0.25), 8.6);
  assert.equal(HSC.lsApply(8.35, 'add', -0.5), 7.85);
  assert.equal(HSC.lsApply(null, 'add', 0.25), null);
  assert.equal(HSC.lsApply(8.35, 'set', 9), 9);
  const c = { id: 'c', name: 'A', hmHist: [{ id: 'h', tu_ngay: '2026-01-01', den_ngay: '2026-12-10', so_hdtd: 'HĐTD 9', hm_tong: 1e11 }, { id: 'h2', tu_ngay: '2026-12-05', den_ngay: '2027-12-05', so_hdtd: 'PL 1', hm_tong: 2e11 }],
    goiLs: [{ ma: 'G1', tu_ngay: '2026-01-01', den_ngay: '2026-11-28', tong: 10e9 }, { ma: 'G2', tu_ngay: '2026-01-01', den_ngay: '2027-06-01', tong: 10e9 }, { ma: 'G3', tu_ngay: '2026-01-01', den_ngay: '2026-11-25', an: true }] };
  const a = HSC.creditAlerts(c, [{ so: '1', goi: 'G2', goc: 9.5e9 }], '2026-11-23');
  const s = a.map((x) => `${x.sev}|${x.text}`).join('\n');
  assert.match(s, /2\|Hạn mức \(HĐTD 9\) hết hạn duy trì 10\/12\/2026/);
  assert.match(s, /1\|Hạn mức mới PL 1 hiệu lực từ 05\/12\/2026/);
  assert.match(s, /2\|Gói G1 hết hiệu lực 28\/11\/2026/);
  assert.match(s, /2\|Gói G2 sắp hết hạn mức gói/);
  assert.doesNotMatch(s, /G3/, 'gói đã ẩn không nhắc');
});

test('tra soát hóa đơn ↔ HĐMB (bên mua / bán, giá trị, hàng hóa) và mục đích vay; kết quả AI đưa vào kiểm tra', () => {
  const kh = { name: 'Công ty CP Kha Tín Long An', hs: { muc_dich_pdgn: 'Bổ sung vốn lưu động mua thép, phôi thép phục vụ sản xuất' } };
  const L = (id, so, tien, so_hdmb) => ({ id, ncc: 'Công ty CP Tập Đoàn Kha Tín', so_hdmb, so_hd: so, ngay_hd: '2026-10-07', tien_hd: tien, tien_gn: tien });
  const hd = (id, so, mat_hang, tien) => ({ id, loai: 'hoa_don', ok: true, f: { so, ngay: '07/10/2026', ben_ban: 'Công ty CP Tập Đoàn Kha Tín', ben_mua: 'Công ty CP Kha Tín Long An', mat_hang, tien: String(tien) } });
  const c = { id: 'c1', loai: 'hdmb', ok: true, f: { so: '4300099999', ngay: '01/10/2026', ben_ban: 'Công ty CP Tập Đoàn Kha Tín', ben_mua: 'Công ty TNHH Khác', mat_hang: 'Thép cuộn cán nóng', tien: '80000000000', hieu_luc_den: '31/12/2026' } };
  const cs = HSC.checks({ lines: [L('l1', '101', 50e9), L('l2', '102', 40e9)], docs: [hd('d1', '101', 'Thép cuộn cán nóng SAE1006', 50e9), hd('d2', '102', 'Xe ô tô con 5 chỗ', 40e9), c], ngay_gn: '2026-10-27', bs_none: true,
    aiMd: { at: 1, issues: [{ muc_do: 'loi', van_de: 'Hóa đơn 102 mua ô tô không đúng mục đích', chi_tiet: 'Mục đích là mua thép', so_chung_tu: '102' }], sig: 'x' } }, { kh, kunns: [] });
  const k = (p) => cs.filter((x) => x.key.startsWith(p));
  assert.equal(k('hdmb_mua_')[0].sev, 3, 'bên mua HĐMB không phải KH');
  assert.equal(k('hdmb_vuot_')[0].sev, 3, '90 tỷ > 80 tỷ — dòng không ghi số HĐMB được ghép theo bên bán');
  assert.deepEqual(k('hdmb_hang_').map((x) => x.refs[0]), ['d2'], 'ô tô ≠ thép cuộn');
  assert.deepEqual(k('md_').map((x) => x.refs[0]), ['d2'], 'ô tô không có trong mục đích vay');
  const ai = cs.find((x) => x.key === 'aimd_0');
  assert.equal(ai.sev, 3); assert.match(ai.title, /^AI: Hóa đơn 102/); assert.match(ai.detail, /chứng từ đã đổi/);
});

test('KUNN nhập tay: hồ sơ gốc theo danh sách bổ sung; HĐMB: nhiều hợp đồng cùng bên bán, KUNN trước chỉ tính mỗi hóa đơn 1 lần, số HĐMB ngắn không khớp nhầm', () => {
  const m = BK.kunnSummary({ manual: true, so_tien: 5e9, ngay_gn: '2026-08-01', lines: [], bs: [] }, { today: '2026-11-23', hanNgay: 30 });
  assert.deepEqual([m.done, m.quaHan, m.tong_gn], [true, 0, 5e9], 'không có chứng từ bổ sung → không báo quá hạn');
  const m2 = BK.kunnSummary({ manual: true, so_tien: 1, lines: [], bs: [{ ten: 'HĐ', han: '10/11/2026' }] }, { today: '2026-11-23' });
  assert.deepEqual([m2.done, m2.quaHan], [false, 13]);
  const kh = { name: 'Công ty A' };
  const L = (id, so, ngay, tien) => ({ id, ncc: 'Công ty B', so_hd: so, ngay_hd: ngay, tien_hd: tien, tien_gn: tien });
  const H = (id, so, ngay, hl, tien) => ({ id, loai: 'hdmb', f: { so, ngay, hieu_luc_den: hl, ben_ban: 'Công ty B', ben_mua: 'Công ty A', tien: String(tien) } });
  const inv = (id, so) => ({ id, loai: 'hoa_don', f: { so, ngay: '', ben_ban: 'Công ty B', ben_mua: 'Công ty A' } });
  const cs = HSC.checks({ lines: [L('l1', '1', '2026-03-01', 0.8e9), L('l2', '2', '2026-09-01', 1.5e9)], docs: [H('c1', '01/2026', '01/01/2026', '30/06/2026', 1e9), H('c2', '02/2026', '01/07/2026', '31/12/2026', 2e9), inv('d1', '1'), inv('d2', '2')], ngay_gn: '2026-09-10', bs_none: true }, { kh, kunns: [] });
  assert.ok(!cs.some((x) => /^hdmb_vuot_/.test(x.key)), 'mỗi hóa đơn về đúng hợp đồng theo ngày');
  assert.ok(!cs.some((x) => /^hdhh_l2/.test(x.key)), 'hóa đơn 2 thuộc HĐMB 02 còn hiệu lực');
  // KUNN trước giải ngân 1 hóa đơn làm 2 lần → chỉ tính 1 lần; số HĐMB "01" không khớp "15/2025"
  const prevK = [{ id: 'k1', so_kunn: '9(1)', lines: [{ ncc: 'Công ty B', so_hd: '7', so_hdmb: 'HĐMB 01', ngay_hd: '2026-01-10', tien_hd: 600e6, tien_gn: 300e6 }] }, { id: 'k2', so_kunn: '9(2)', lines: [{ ncc: 'Công ty B', so_hd: '7', so_hdmb: 'HĐMB 01', ngay_hd: '2026-01-10', tien_hd: 600e6, tien_gn: 300e6 }, { ncc: 'Công ty B', so_hd: '8', so_hdmb: '15/2025', ngay_hd: '2026-01-10', tien_hd: 900e6, tien_gn: 900e6 }] }];
  const cs2 = HSC.checks({ lines: [{ ...L('l3', '9', '2026-02-01', 100e6), so_hdmb: 'HĐMB 01' }], docs: [{ id: 'c3', loai: 'hdmb', f: { so: '01', ngay: '01/01/2026', ben_ban: 'Công ty B', ben_mua: 'Công ty A', tien: '1000000000' } }], ngay_gn: '2026-02-05', bs_none: true }, { kh, kunns: prevK });
  assert.ok(!cs2.some((x) => /^hdmb_vuot_/.test(x.key)), '600tr + 100tr ≤ 1 tỷ');
});

test('nhập hạn mức kèm đơn vị: tỷ / tỉ / triệu / trđ / ghép “2 tỷ 500 triệu”, có chữ “đồng”; không hiểu thì báo', async () => {
  const { DOCX } = await import('./load.js');
  const src = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const i = src.indexOf('function parseVnd'), j = src.indexOf('const vndExact', i);
  const parseVnd = new Function('BK', 'DOCX', src.slice(i, j) + '; return parseVnd;')(BK, DOCX);
  const cases = { '300 tỷ': 300e9, '300 tỷ đồng': 300e9, '30 tỉ': 30e9, '500 trđ': 500e6, '500 triệu VNĐ': 500e6, '2 tỷ 500 triệu': 2.5e9, '1,2 tỷ': 1.2e9, '22,5 tỷ': 22.5e9, '47.350.000.000 đ': 47.35e9, '300.000.000.000': 300e9, '150,000': 150e9, '300': 300e6 };
  for (const [k, v] of Object.entries(cases)) assert.equal(parseVnd(k), v, k);
  assert.equal(parseVnd('abc'), null); assert.equal(parseVnd('5 tỷ x'), null);
});

test('soát toàn diện: nhắc bổ sung hạn dd/mm/yyyy (kể cả hồ sơ đã GN), khóa ẩn ổn định, đáo hạn theo bảng theo dõi, KUNN chưa GN không nhắc hồ sơ gốc', () => {
  const row = { c: { id: 'a', name: 'An Bình' }, hoso: [{ hs: { id: 'h1', ngay_gn: '2026-11-20', so_kunn: '5(1).26', done: true, files: [{}], docs: [{}], lines: [{}], bo_sung: [{ ten: 'Hóa đơn GTGT', ngay: '10', han: '30/11/2026', xong: false }, { ten: 'Tờ khai', han: '15/11/2026', xong: false }, { ten: 'Đã xong', han: '01/11/2026', xong: true }] }, checks: [] }],
    kunns: [{ id: 'k1', hsId: 'h1', so_kunn: '5(1).26', ngay_gn: '2026-11-20', lines: [{ goc: 'chua' }] }, { id: 'k2', hsId: 'hX', so_kunn: '(chưa số)', ngay_gn: '2026-09-01', lines: [{ goc: 'chua' }] }],
    ledger: { kunns: [{ so: '5(0).26', dao_han: '2026-11-10', con_lai: 1e9 }] },
    due: [{ so: '5(0).26', dao_han: '2026-12-20', con_lai: 1e9 }, { so: '9(9).26', dao_han: '2026-11-25', con_lai: 2e9 }] };
  const t = HSC.tasks([row], '2026-11-28');
  const s = t.map((x) => `${x.sev}|${x.key}|${x.text}|${x.when}`).join('\n');
  assert.match(s, /2\|bs:h1:Hóa đơn GTGT\|Bổ sung Hóa đơn GTGT — KUNN 5\(1\)\.26\|hạn 30\/11\/2026/, 'hạn dd/mm/yyyy vẫn nhắc, hồ sơ đã GN vẫn nhắc');
  assert.match(s, /3\|bs:h1:Tờ khai\|Bổ sung Tờ khai — KUNN 5\(1\)\.26\|trễ nộp 13 ngày/);
  assert.doesNotMatch(s, /Đã xong/);
  assert.doesNotMatch(s, /trễ nộp hồ sơ gốc/, 'KUNN có danh sách bổ sung riêng / chưa giải ngân không nhắc theo từng hóa đơn');
  assert.doesNotMatch(s, /5\(0\)\.26 quá hạn trả nợ/, 'đáo hạn theo danh sách due (đã gia hạn), không theo sổ Excel thô');
  assert.match(s, /3\|qh:9\(9:2026-11-25\|KUNN 9\(9\)\.26 quá hạn trả nợ 3 ngày\|quá hạn/);
  const t2 = HSC.tasks([row], '2026-11-29');
  assert.deepEqual(t.map((x) => x.key).sort(), t2.map((x) => x.key).sort(), 'khóa không đổi theo ngày → ẩn một lần là xong');
});

test('soát toàn diện: hồ sơ đã GN không báo vượt hạn mức theo dư nợ hôm nay; CIC ghi chữ / thiếu ngày; MST mất 0 đầu, chi nhánh; giải ngân một phần HĐMB; số KUNN trùng; dòng thiếu NCC', () => {
  const base = { lines: [L('l1', 'Công ty A', '11', '2026-11-01', null, 7e8, 'HĐ 01'), L('l2', '', '12', '2026-11-02', 50, 50)], ngay_gn: '2026-11-26' };
  const ctx = { kh: KH, kunns: [{ id: 'k0', so_kunn: '1(1).26', ngay_gn: '2026-09-01', lines: [L('o1', 'Công ty A', '11', '2026-08-01', 100, 100)] }], ledger: { kunns: [], du_no: 9.5e9, hm: 1e10 }, duNo: 9.5e9 };
  const done = HSC.checks({ ...base, done: true, so_kunn: '2(2).26' }, ctx), cur = HSC.checks({ ...base, so_kunn: '1(1).26' }, ctx);
  assert.ok(!done.some((x) => x.key === 'hm_vuot'), 'đã giải ngân: không tính lại vượt hạn mức');
  assert.ok(cur.some((x) => x.key === 'hm_vuot'));
  assert.ok(cur.some((x) => x.key === 'kunn_trung' && x.sev === 3), 'số KUNN đã dùng cho KUNN khác');
  assert.ok(cur.some((x) => /^(dup|ngh)_l1$/.test(x.key) && x.sev >= 2), 'không coi số KUNN trùng là thay thế → vẫn soát trùng hóa đơn 11');
  assert.ok(cur.some((x) => x.key === 'chk_l2' && x.sev === 2), 'dòng thiếu NCC: chưa soát được');
  assert.ok(!cur.some((x) => x.key === 'dup_ok'));
  // CIC: "Nhóm 2" đọc ra nhóm 2; thiếu ngày → không kết luận đạt
  const c1 = HSC.checks({ lines: [], docs: [D('c', 'cic', { ngay: '20/11/2026', nhom_no: 'Nhóm 2 (nợ cần chú ý)' })], ngay_gn: '2026-11-26' }, { kh: KH });
  assert.ok(c1.some((x) => x.key === 'cic_nhom' && x.sev === 3) && !c1.some((x) => x.key === 'cic_ok'));
  const c2 = HSC.checks({ lines: [], docs: [D('c', 'cic', { ngay: '', nhom_no: '1' })], ngay_gn: '2026-11-26' }, { kh: KH });
  assert.ok(c2.some((x) => x.key === 'cic_doc') && !c2.some((x) => x.key === 'cic_ok'));
  // MST bên mua: số mất 0 đầu không báo sai; chi nhánh chỉ nhắc
  const m1 = HSC.checks({ lines: [L('l1', 'Công ty A', '11', '2026-11-01', 100, 100)], docs: [D('h', 'hoa_don', { so: '11', ngay: '01/11/2026', tien: '100', mst_mua: 303640880 })], ngay_gn: '2026-11-26' }, { kh: KH });
  assert.ok(!m1.some((x) => x.key === 'mua_h'));
  const m2 = HSC.checks({ lines: [L('l1', 'Công ty A', '11', '2026-11-01', 100, 100)], docs: [D('h', 'hoa_don', { so: '11', ngay: '01/11/2026', tien: '100', mst_mua: '0303640880-001' })], ngay_gn: '2026-11-26' }, { kh: KH });
  assert.ok(m2.some((x) => x.key === 'mua_cn_h' && x.sev === 2) && !m2.some((x) => x.key === 'mua_h'));
  // giải ngân một phần theo HĐMB / hóa đơn: bảng kê không có cột tiền hóa đơn → không báo lệch; vượt giá trị thì báo
  const p1 = HSC.checks({ lines: [L('l1', 'Công ty A', '830', '2026-11-01', null, 7e8)], docs: [D('h', 'hoa_don', { so: '830', ngay: '01/11/2026', tien: '1000000000' })], ngay_gn: '2026-11-26' }, { kh: KH });
  assert.ok(!p1.some((x) => x.key === 'ln_l1'), 'giải ngân 700tr trên hóa đơn 1 tỷ là hợp lệ');
  const p2 = HSC.checks({ lines: [L('l1', 'Công ty A', '830', '2026-11-01', null, 1.2e9)], docs: [D('h', 'hoa_don', { so: '830', ngay: '01/11/2026', tien: '1000000000' })], ngay_gn: '2026-11-26' }, { kh: KH });
  assert.match(p2.find((x) => x.key === 'ln_l1').detail, /giải ngân 1,200,000,000 > giá trị Hóa đơn GTGT 1,000,000,000/);
  // ghép chứng từ: số chính xác ưu tiên trước số chứa đuôi
  const f1 = HSC.checks({ lines: [L('l1', 'Công ty A', '234567', '2026-11-01', 5e6, 5e6)], docs: [D('a', 'hoa_don', { so: '1234567', ngay: '01/11/2026', tien: '9000000' }), D('b', 'hoa_don', { so: '234567', ngay: '01/11/2026', tien: '5000000' })], ngay_gn: '2026-11-26' }, { kh: KH });
  assert.ok(!f1.some((x) => x.key === 'ln_l1'));
  // CLTF in thứ Sáu cho GN thứ Hai: không báo cũ
  const cl = HSC.checks({ lines: [L('l1', 'A', '1', '2026-11-20', 10, 10)], docs: [D('c', 'cltf', { ngay: '20/11/2026', kha_dung: '100' })], ngay_gn: '2026-11-23' }, { kh: KH, hol: {} });
  assert.ok(!cl.some((x) => x.key === 'cltf_old'));
});

test('CIC đặt tên rõ: mẫu (đọc từ báo cáo hoặc tên file), đối tượng tra, KH vay / cá nhân; kiểm tra theo từng đối tượng; báo bản trùng', () => {
  const kh = { name: 'Công ty Cổ phần Tập đoàn Kha Tín', mst: '0309990001' };
  const a = { id: 'a', fileId: 'fa', loai: 'cic', f: { mau: 'S10A', ben_mua: 'CÔNG TY CỔ PHẦN TẬP ĐOÀN KHA TÍN', ma_so: '0309990001', ngay: '27/10/2026', nhom_no: '1' } };
  const b = { id: 'b', fileId: 'fb', loai: 'cic', f: { mau: '', ben_mua: 'NGUYỄN VĂN AN', ma_so: '079080001234', vai_tro: 'Người đại diện', ngay: '27/10/2026', nhom_no: 'Nhóm 2' } };
  const c = { id: 'c', fileId: 'fc', loai: 'cic', f: { mau: 'S10A', ben_mua: 'Công ty CP Tập đoàn Kha Tín', ngay: '27/10/2026', nhom_no: '1' } };
  const la = HSC.cicLabel(a, kh), lb = HSC.cicLabel(b, kh, 'CIC_R20_NguyenVanAn.pdf');
  assert.equal(la.main, 'CIC S10A · CÔNG TY CỔ PHẦN TẬP ĐOÀN KHA TÍN');
  assert.match(la.sub, /^KH vay · MST 0309990001 · tra 27\/10\/2026 · nhóm nợ 1$/);
  assert.equal(lb.main, 'CIC R20 · NGUYỄN VĂN AN', 'mẫu lấy từ tên file khi báo cáo không ghi');
  assert.match(lb.sub, /^Người đại diện · CCCD 079080001234 · tra 27\/10\/2026 · nhóm nợ 2$/);
  const cs = HSC.checks({ lines: [], docs: [a, b, c], ngay_gn: '2026-10-28' }, { kh });
  const msg = cs.map((x) => `${x.sev}|${x.key}|${x.title}`).join('\n');
  assert.match(msg, /3\|cic_nhom_nguyen van an\|CIC: NGUYỄN VĂN AN có nợ nhóm 2/);
  assert.match(msg, /1\|cic_trung_S10A\|_kh\|2026-10-27\|CIC S10A của KH vay ngày 27\/10\/2026 có 2 bản giống nhau/);
  assert.ok(!cs.some((x) => x.key === 'cic_ok'));
  const hs = { files: [{ id: 'fa', name: 'x.pdf' }, { id: 'fb', name: 'CIC_R20_NguyenVanAn.pdf' }], docs: [a, b] };
  assert.deepEqual(HSC.packageNames(hs, hs.files).map((x) => x.name), ['09_CIC_S10A_TAP_DOAN_KHA_TIN.pdf', '09_CIC_R20_NGUYEN_VAN_AN.pdf']);
});

test('sổ KUNN tự lập: số dư “-” là 0; ghi chú thu nợ → loại + ngày thu (năm thiếu suy theo ngày GN)', () => {
  const t1 = HSC.thuFromNote('Trả nợ trước hạn ngày 15/11', '2023-08-10', '2026-11-26');
  assert.equal(t1.kind, 'truoc_han'); assert.deepEqual(t1.dates, ['2023-11-15']);
  const t2 = HSC.thuFromNote('thu nợ trước hạn ngày 26/1/24, toàn bộ ngày 31/1/2024', '2023-10-01', '2026-11-26');
  assert.equal(t2.kind, 'tat_toan'); assert.equal(t2.last, '2024-01-31');
  assert.equal(HSC.thuFromNote('KUNN 1050807(23).26 · HĐ 01/2026', '2026-01-01'), null, 'không nhầm số KUNN / số HĐ là ngày');
  const grid = [['SỐ KUNN', 'NGÀY GN', 'TIỀN', 'SỐ DƯ', 'Ghi chú'],
    ['9000002(1).23', '10/08/2023', 6100000000, '-', 'Trả nợ trước hạn ngày 15/11'],
    ['9000002(2).23', '12/10/2023', 4400000000, 0, 'Trả nợ trước hạn ngày 3/1/24'],
    ['9000002(3).23', '20/10/2023', 5000000000, 2000000000, '']];
  const L = HSC.readLedgerSheet(grid, { hr: 0, cols: { so: 0, ngay_gn: 1, goc: 2, con_lai: 3, note: 4 } });
  assert.deepEqual(L.kunns.map((k) => [k.con_lai, k.ngay_thu || '']), [[0, '2023-11-15'], [0, '2024-01-03'], [2000000000, '']]);
  assert.equal(L.n_live, 1); assert.equal(L.du_no, 2000000000);
});

test('ghi chú thu nợ nhiều kiểu: “thu 5.12.25”, “THU ĐÚNG HẠN”, nhiều lần thu kèm số tiền, “8.2 tỷ” không nhầm là ngày', () => {
  const T = (n, ref) => HSC.thuFromNote(n, ref, '2026-11-26');
  assert.deepEqual(T('thu ngày 3.12.25', '2025-06-20').dates, ['2025-12-03']);
  assert.deepEqual(T('THU 9.1.26', '2025-07-29').dates, ['2026-01-09']);
  assert.equal(T('THU ĐÚNG HẠN', '2025-07-08').kind, 'dung_han');
  const a = T('thu 10 tỷ 2.2.26, 5.5 tỷ  đúng hạn3.2.26', '2025-08-21');
  assert.deepEqual(a.dates, ['2026-02-02', '2026-02-03']); assert.equal(a.last, '2026-02-03');
  assert.deepEqual(a.pays, [{ amount: 10e9, date: '2026-02-02', rest: false }, { amount: 5.5e9, date: '2026-02-03', rest: false }]);
  const b = T('THU 1.5 tỷ 17.11.26, thu 2 tỷ ngày 19.11.26', '2026-06-08');
  assert.equal(b.kind, 'mot_phan'); assert.equal(b.amount, 3.5e9); assert.deepEqual(b.dates, ['2026-11-17', '2026-11-19']);
  assert.equal(T('thuế + điện', '2026-11-19'), null, 'không phải ghi chú thu nợ');
  assert.deepEqual(T('THU NGÀY 15/09/26', '2026-03-31').dates, ['2026-09-15']);
  // áp vào dòng sổ: đúng hạn không ghi ngày = ngày đáo hạn; còn dư nợ thì không coi là đã trả hết
  const grid = [['KUNN', 'NGÀY GN', 'ĐÁO HẠN', 'SỐ TIỀN', 'SỐ DƯ', 'Ghi chú'],
    ['9000003(92).24', '08/07/2025', '22/12/2025', 1100000000, '-', 'THU ĐÚNG HẠN'],
    ['9000002(15).25', '08/06/2026', '20/11/2026', 41900000000, 26500000000, 'THU 1.5 tỷ 17.11.26, thu 2 tỷ ngày 19.11.26']];
  const L = HSC.readLedgerSheet(grid, { hr: 0, cols: { so: 0, ngay_gn: 1, dao_han: 2, goc: 3, con_lai: 4, note: 5 } });
  assert.equal(L.kunns[0].ngay_thu, '2025-12-22');
  assert.equal(L.kunns[1].ngay_thu, '', 'còn dư nợ → chưa trả hết');
  assert.equal(L.kunns[1].con_lai, 23000000000, 'ghi chú không gồm phần file đã trừ (15.4 tỷ) → trừ thêm 3.5 tỷ');
});

test('ghi chú thu nợ = ngày thu thật: trả trước hạn / thu ngày … → KH trả hết; nhiều lần thu cộng dồn; hẹn thu, gia hạn không tính', () => {
  const TD = '2026-11-26';
  const K = (o) => HSC.applyThuNote({ so: '9000009(1).25', hm: '', goc: 10e9, da_thu: 0, con_lai: 10e9, ngay_thu: '', ngay_gn: '2025-01-10', dao_han: '2025-03-10', ...o }, TD);
  // dư nợ trong file chưa trừ, ghi chú nói đã trả trước hạn → trả hết ngày đó, dư nợ 0, file vẫn giữ số cũ
  const a = K({ note: 'Trả nợ trước hạn ngày 15/2' });
  assert.equal(a.ngay_thu, '2025-02-15'); assert.equal(a.con_lai, 0); assert.equal(a.con_lai_file, 10e9); assert.equal(a.thu_src, 'ghi chú');
  assert.equal(a.thu_note.pays[0].tg, 'truoc'); assert.equal(a.thu_note.pays[0].n, 23);
  assert.equal(K({ note: 'thu 29.3.25' }).thu_note.pays[0].tg, 'tre', 'thu sau đáo hạn → trễ');
  assert.equal(K({ note: 'THU ĐÚNG HẠN' }).ngay_thu, '2025-03-10', 'đúng hạn không ghi ngày = ngày đáo hạn');
  assert.equal(K({ note: 'THU ĐÚNG HẠN', dao_han: '2027-01-05' }).ngay_thu, '', 'đáo hạn chưa tới → chưa thu');
  // nhiều lần thu, số đầy đủ không đơn vị, đủ dư nợ → trả hết ngày thu cuối
  const b = K({ goc: 42345678901, con_lai: 42345678901, note: '20 TỶ NGÀY 10.2.25, 10 tỷ ngày 14/2/25. 12,345,678,901 NGÀY 20.2.25' });
  assert.deepEqual(b.thu_note.pays.map((p) => [p.date, p.amount]), [['2025-02-10', 20e9], ['2025-02-14', 10e9], ['2025-02-20', 12345678901]]);
  assert.equal(b.ngay_thu, '2025-02-20'); assert.equal(b.con_lai, 0); assert.ok(b.thu_note.paidOff); assert.equal(b.da_thu_note, 42345678901);
  // ghi tròn “5.5 tỷ”: chênh ≤ 1% vẫn là trả hết
  const c = K({ goc: 15.46e9, con_lai: 15.46e9, note: 'thu 10 tỷ 2.2.25, 5.5 tỷ đúng hạn3.3.25' });
  assert.equal(c.ngay_thu, '2025-03-03'); assert.equal(c.con_lai, 0); assert.equal(c.thu_note.diff, 40e6);
  // chưa đủ → trả 1 phần, dư nợ giảm, chưa có ngày trả hết
  const d = K({ note: 'ngày 10/2/25 thu 3 tỷ, ngày 14/2/25 thu 2 tỷ' });
  assert.deepEqual(d.thu_note.pays.map((p) => [p.date, p.amount]), [['2025-02-10', 3e9], ['2025-02-14', 2e9]], 'ngày đứng trước số tiền');
  assert.equal(d.ngay_thu, ''); assert.equal(d.con_lai, 5e9); assert.equal(d.da_thu_note, 5e9);
  // file đã có cột Đã thu → không trừ hai lần
  const e = K({ da_thu: 4e9, con_lai: 6e9, note: 'thu 4 tỷ 1/2/25' });
  assert.equal(e.con_lai, 6e9); assert.equal(e.da_thu_note, undefined);
  // file đã tự trừ dư nợ (không có cột Đã thu): số tiền − dư nợ = tổng ghi chú → giữ dư nợ của file
  const e2 = K({ goc: 41.9e9, con_lai: 26.5e9, note: 'THU 1.5 tỷ 17.11.25, thu 13.9 tỷ ngày 19.11.25' });
  assert.equal(e2.con_lai, 26.5e9); assert.equal(e2.ngay_thu, '');
  const e3 = K({ goc: 41.9e9, con_lai: 26.5e9, note: 'thu 15.4 tỷ 17.11.25, thu 26.5 tỷ 20.11.25' });
  assert.equal(e3.con_lai, 0, 'ghi chú có thêm lần thu đủ phần còn lại → trả hết'); assert.equal(e3.ngay_thu, '2025-11-20');
  // hẹn thu / gia hạn / quá hạn: không phải ngày thu
  for (const n of ['hẹn thu 30/12/2026', 'gia hạn đến 10/4/25', 'quá hạn từ 11/3/25, đang xử lý']) { const x = K({ note: n }); assert.equal(x.ngay_thu, '', n); assert.equal(x.con_lai, 10e9, n); }
  assert.equal(K({ note: 'thu 5 tỷ 1/2/25, thu 5 tỷ 30/12/26' }).con_lai, 5e9, 'lần thu sau hôm nay chưa tính');
  // áp lại nhiều lần vẫn ra cùng kết quả (file đã lưu đọc lại theo logic mới)
  const f = HSC.applyThuNote(HSC.applyThuNote({ ...b }, TD), TD);
  assert.deepEqual([f.con_lai, f.ngay_thu, f.con_lai_file], [0, '2025-02-20', 42345678901]);
  const g = HSC.applyThuNote({ ...a, note: '' }, TD);
  assert.deepEqual([g.con_lai, g.ngay_thu, g.thu_src], [10e9, '', undefined], 'xóa ghi chú → về số của file');
});

test('ghi chú thu nợ — các kiểu dễ hiểu sai: còn lại / dư nợ, thu lãi / phí, trả 1 phần không ghi số tiền, gia hạn, năm thiếu', () => {
  const TD = '2026-11-26';
  const K = (note, o = {}) => HSC.applyThuNote({ so: '9000009(2).26', hm: '', goc: 3e9, da_thu: 0, con_lai: 3e9, ngay_thu: '', ngay_gn: '2026-01-05', dao_han: '2026-12-31', note, ...o }, TD);
  const P = (x) => x.thu_note ? x.thu_note.pays.map((p) => [p.date, p.amount]) : null;
  // số tiền sau “còn lại / còn / dư nợ” không phải tiền thu
  for (const n of ['thu 1 tỷ ngày 5/6/26, còn lại 2 tỷ', 'thu 1 tỷ ngày 5/6/26, còn 2 tỷ', 'dư nợ 3 tỷ, thu 1 tỷ 5/6/26']) {
    const x = K(n); assert.deepEqual(P(x), [['2026-06-05', 1e9]], n); assert.equal(x.con_lai, 2e9, n); assert.equal(x.ngay_thu, '', n);
  }
  // thu lãi / phí không phải trả gốc
  for (const n of ['trả lãi ngày 25/10', 'đã thu lãi 25/10/26', 'thu lãi 15.000.000 ngày 5/6/26']) { const x = K(n); assert.equal(x.con_lai, 3e9, n); assert.equal(x.ngay_thu, '', n); assert.equal(x.thu_note.kind, 'lai', n); }
  assert.deepEqual([K('trả trước hạn 1/2/2026 phí 1,5 tr').ngay_thu, K('trả trước hạn 1/2/2026 phí 1,5 tr').con_lai], ['2026-02-01', 0], 'phí không cộng vào tiền gốc');
  assert.deepEqual(P(K('Thu gốc 1.000.000.000, lãi 5.000.000 ngày 5/6/26')), [['2026-06-05', 1e9]]);
  // trả 1 phần không ghi số tiền → ghi nhận lần thu, không trừ dư nợ, không coi là trả hết
  for (const n of ['Đã thu 15/11/2026. Hẹn thu phần còn lại 30/12/2026', 'trả 50% ngày 5/6/26', 'thu 1/2 gốc ngày 5/6/26', 'thu 1 phần ngày 5/6/26']) {
    const x = K(n); assert.equal(x.con_lai, 3e9, n); assert.equal(x.ngay_thu, '', n); assert.ok(x.thu_note.unk, n);
  }
  assert.deepEqual(K('thu 1/2 gốc ngày 5/6/26').thu_note.dates, ['2026-06-05'], '“1/2 gốc” không phải ngày');
  // gia hạn / hẹn không lấy làm ngày thu; ghép số tiền với ngày trong cùng vế
  assert.deepEqual(P(K('gia hạn đến 30/12/26, đã thu 1 tỷ 5/6/26')), [['2026-06-05', 1e9]]);
  assert.equal(K('gia hạn đến 30/12/26, đã thu 1 tỷ 5/6/26').con_lai, 2e9);
  const tt = K('Tất toán ngày 26/1/24 (đã thu 2 tỷ ngày 20/1/24)', { ngay_gn: '2023-10-01', dao_han: '2024-03-01' });
  assert.deepEqual(P(tt), [['2024-01-20', 2e9], ['2024-01-26', null]]); assert.equal(tt.ngay_thu, '2024-01-26'); assert.equal(tt.con_lai, 0);
  const tb = K('thu nợ trước hạn 1 tỷ ngày 26/1/26, toàn bộ ngày 31/1/26');
  assert.equal(tb.ngay_thu, '2026-01-31'); assert.equal(tb.con_lai, 0);
  const th = K('thu 15/2/26, KH hẹn trả lãi 15/12/26'); assert.equal(th.ngay_thu, '2026-02-15'); assert.equal(th.con_lai, 0);
  // quá hạn rồi thu / “đã thanh toán”
  for (const n of ['nợ quá hạn, đã thu 5/6/26', 'quá hạn 10 ngày, thu 5/6/26', 'đã thanh toán 5/6/26']) assert.equal(K(n).ngay_thu, '2026-06-05', n);
  // năm thiếu: không lùi về trước ngày giải ngân → là ngày hẹn, chưa thu
  const y = K('thu 1/12', { ngay_gn: '2026-06-01' }); assert.equal(y.ngay_thu, ''); assert.equal(y.con_lai, 3e9); assert.deepEqual(y.thu_note.hen.map((p) => p.date), ['2026-12-01']);
  // số tiền: “2.500 tr”, số liền 10 chữ số, “2 tỷ 500 triệu”
  assert.deepEqual(P(K('thu 2.500 tr ngày 5/6/26')), [['2026-06-05', 2.5e9]]);
  assert.deepEqual(P(K('thu 2000000000 ngày 5/6/26')), [['2026-06-05', 2e9]]);
  assert.deepEqual(P(K('thu 2 tỷ 500 triệu ngày 5/6/26')), [['2026-06-05', 2.5e9]]);
  assert.equal(HSC.thuFromNote('KUNN 9000001(23).26 · HĐ 0001234567', '2026-01-01', TD), null);
  // file có cột Đã thu: ghi chú liệt kê cả lần đã trừ → chỉ trừ phần thêm; ghi chú chỉ lần mới → trừ cả
  const f1 = K('thu 1 tỷ 1/2/26, thu 0.5 tỷ 1/3/26', { goc: 3e9, da_thu: 1e9, con_lai: 2e9 });
  assert.equal(f1.con_lai, 1.5e9);
  const f2 = K('thu 2 tỷ 1/3/26', { goc: 3e9, da_thu: 1e9, con_lai: 2e9 });
  assert.equal(f2.con_lai, 0); assert.equal(f2.ngay_thu, '2026-03-01');
  // “đã thu 3 tỷ” không ghi ngày mà đủ dư nợ → trả hết (không rõ ngày)
  const nd = K('đã thu 3 tỷ'); assert.equal(nd.con_lai, 0); assert.equal(nd.ngay_thu, '');
});

test('ghi chú thu nợ — vòng 2: “trước hạn” không phải “tr”, “số tiền”, số cách khoảng trắng, 1ty5, “ngày 5 tháng 6”, ngày GN / ĐH', () => {
  const TD = '2026-11-26';
  const K = (note, o = {}) => HSC.applyThuNote({ so: '9000009(3).26', hm: '', goc: 3e9, da_thu: 0, con_lai: 3e9, ngay_thu: '', ngay_gn: '2026-01-05', dao_han: '2026-12-31', note, ...o }, TD);
  const P = (x) => x.thu_note.pays.map((p) => [p.date, p.amount]);
  for (const n of ['thu 13.8.26 trước hạn', 'tất toán 10/2/26 trước hạn', 'thu 5/6/26 trễ hạn']) { const x = K(n); assert.equal(x.con_lai, 0, n); assert.ok(x.ngay_thu, n); }
  assert.deepEqual(P(K('thu 2 tỷ 5/6/26 trước hạn')), [['2026-06-05', 2e9]]);
  for (const n of ['THU NỢ 10.6.2026 SỐ TIỀN 1.000.000.000', 'thu 10/6 số tiền 1 tỷ', 'TT 1 000 000 000 ngày 10/6', 'thu 1ty 10/6']) { const x = K(n); assert.deepEqual(P(x), [['2026-06-10', 1e9]], n); assert.equal(x.con_lai, 2e9, n); }
  assert.deepEqual(P(K('thu 1ty5 10/6')), [['2026-06-10', 1.5e9]]);
  assert.equal(K('đã thu ngày 5 tháng 6').ngay_thu, '2026-06-05');
  assert.equal(K('tất toán ngày 05 tháng 06 năm 2026').ngay_thu, '2026-06-05');
  assert.deepEqual(P(K('GN 5/1 thu 1 tỷ 10/6')), [['2026-06-10', 1e9]]);
  // file đã trừ 1 tỷ (không có cột Đã thu), ghi chú lần cuối 2 tỷ = phần còn lại → trả hết
  const f = K('thu 2 tỷ 1/3/26', { con_lai: 2e9 }); assert.equal(f.con_lai, 0); assert.equal(f.ngay_thu, '2026-03-01');
  // trả hết khi file có cột Đã thu → Đã thu = cả số tiền
  const g = K('tất toán 1/3/26', { da_thu: 1e9, con_lai: 2e9 }); assert.equal(g.con_lai, 0); assert.equal(g.da_thu_note, 3e9);
});

// ── đối chiếu bảng kê ↔ hóa đơn / hợp đồng (số liệu giả) ──
const XML = (so, { kh = 'C26TAA', mst = '0309990011', ten = 'Công ty TNHH Thép Mẫu', ngay = '2026-11-05', tien = 110000000, hd = '' } = {}) => `<?xml version="1.0" encoding="UTF-8"?><HDon><DLHDon><TTChung><KHMSHDon>1</KHMSHDon><KHHDon>${kh}</KHHDon><SHDon>${so}</SHDon><NLap>${ngay}</NLap><DVTTe>VND</DVTTe></TTChung>
<NDHDon><NBan><Ten>${ten}</Ten><MST>${mst}</MST><STKNHang>1900000001</STKNHang><TNHang>Ngân hàng Mẫu</TNHang></NBan><NMua><Ten>CTCP An Bình</Ten><MST>0303640880</MST></NMua>
<DSHHDVu><HHDVu><THHDVu>Thép cuộn${hd ? ' theo hợp đồng số ' + hd : ''}</THHDVu><ThTien>100000000</ThTien></HHDVu></DSHHDVu><TToan><TgTThue>10000000</TgTThue><TgTTTBSo>${tien}</TgTTTBSo></TToan></NDHDon></DLHDon></HDon>`;

test('đọc thẳng hóa đơn điện tử XML (chuẩn TCT) và Excel danh sách hóa đơn / hợp đồng xuất từ công cụ einvoice', () => {
  const [d] = HSC.parseInvoiceXml(XML('0000123', { hd: '15/2026/HĐMB-TM' }));
  assert.equal(d.loai, 'hoa_don'); assert.equal(d.src, 'xml');
  assert.deepEqual([d.f.so, d.f.ky_hieu, d.f.ngay, d.f.mst_ban, d.f.mst_mua, d.f.tien, d.f.so_hdmb, d.f.tk_nhan], ['0000123', '1C26TAA', '05/11/2026', '0309990011', '0303640880', '110000000', '15/2026/HĐMB-TM', '1900000001']);
  assert.equal(HSC.parseInvoiceXml('<root>không phải hóa đơn</root>').length, 0);
  assert.equal(HSC.parseInvoiceXml(`<DSHDon>${XML('1')}${XML('2')}</DSHDon>`.replace(/<\?xml[^>]*\?>/g, '')).length, 2, 'một file nhiều hóa đơn');
  const inv = HSC.gridDocs([['STT', 'Nguon file', 'Ky hieu mau so', 'Ky hieu HD', 'So HD', 'Ngay lap', 'MST Nguoi ban', 'Ten Nguoi ban', 'MST Nguoi mua', 'Ten Nguoi mua', 'Tong tien TT (da gom VAT)'],
    [1, 'a.xml', '1', 'C26TAA', '123', '05/11/2026', '0309990011', 'Thép Mẫu', '0303640880', 'An Bình', 110000000]]);
  assert.equal(inv.kind, 'hoa_don'); assert.deepEqual([inv.docs[0].f.so, inv.docs[0].f.ky_hieu, inv.docs[0].f.tien], ['123', '1C26TAA', '110000000']);
  const con = HSC.gridDocs([['STT', 'So HDMB', 'Ngay HD', 'Hieu luc den', 'Ben ban', 'MST ben ban', 'Ben mua', 'Gia tri HD'], [1, 'Số: 15 / 2026 /HĐMB-TM', '01/10/2026', '31/12/2026', 'Thép Mẫu', '0309990011', 'An Bình', 500000000]]);
  assert.equal(con.kind, 'hdmb'); assert.equal(HSC.contractKey(con.docs[0].f.so), HSC.contractKey('15/2026/HĐMB-TM'));
  assert.equal(HSC.gridDocs([['STT', 'NCC', 'Số HĐ', 'Ngày HĐ', 'Số tiền HĐ', 'Số tiền vay'], [1, 'A', '1', '01/11/2026', 10, 10]]), null, 'bảng kê giải ngân không phải danh sách hóa đơn');
});

test('đối chiếu 1–1: cùng số HĐ khác NCC không ghép nhầm, lệch từng ô, chứng từ ngoài bảng kê, file trùng, theo hợp đồng', () => {
  const lines = [
    { ...L('l1', 'Thép Mẫu', 'HD-00123', '2026-11-05', 110000000, 110000000, 'HĐMB 15/2026/HĐMB-TM'), mst_ncc: '0309990011', ky_hieu: 'C26TAA' },
    { ...L('l2', 'Cơ khí Thử', '123', '2026-11-06', 50000000, 50000000), mst_ncc: '0309990022' },
    { ...L('l3', 'Thép Mẫu', '124', '2026-11-07', 220000000, 220000000, '15/2026/HĐMB-TM'), mst_ncc: '0309990011' },
    { ...L('l4', 'Thép Mẫu', '999', '2026-11-08', 1000, 1000), mst_ncc: '0309990011' },
  ];
  const x = (so, o) => ({ ...HSC.parseInvoiceXml(XML(so, o))[0] });
  const docs = [
    { id: 'a', fileId: 'fa', ...x('0000123') },
    { id: 'b', fileId: 'fb', ...x('123', { mst: '0309990022', ten: 'Cơ khí Thử', ngay: '2026-11-06', tien: 50000000, kh: 'C26TBB' }) },
    { id: 'c', fileId: 'fc', ...x('124', { ngay: '2026-11-09', tien: 200000000 }) },
    D('c2', 'hoa_don', { so: '124', ky_hieu: '1C26TAA', ngay: '09/11/2026', mst_ban: '0309990011', ben_ban: 'Thép Mẫu', tien: '200000000' }),
    { id: 'e', fileId: 'fe', ...x('777', { ngay: '2026-11-10', tien: 30000000 }) },
    D('h', 'hdmb', { so: 'Số 15/2026/HĐMB-TM', ngay: '01/10/2026', ben_ban: 'Thép Mẫu', tien: '300000000' }),
  ];
  const rc = HSC.reconcile({ lines, docs });
  const by = (id) => rc.rows.find((r) => r.line.id === id);
  assert.equal(by('l1').doc.id, 'a'); assert.equal(by('l1').st, 'ok', '“HD-00123” = “0000123”, ký hiệu C26TAA = 1C26TAA');
  assert.equal(by('l2').doc.id, 'b', 'cùng số 123 nhưng MST khác → ghép đúng hóa đơn của NCC đó');
  assert.equal(by('l3').doc.id, 'c', 'XML ưu tiên hơn bản PDF trùng');
  assert.deepEqual(by('l3').diffs.map((d) => d.f), ['ngay', 'tien']);
  assert.equal(by('l4').st, 'thieu');
  assert.deepEqual(rc.extra.map((d) => d.id), ['e']);
  assert.deepEqual(rc.dups.map((d) => d.doc.id), ['c2']);
  const con = rc.contracts.find((c) => c.doc && c.doc.id === 'h');
  assert.equal(con.lines.length, 2); assert.equal(con.sumHd, 330000000); assert.equal(con.st, 'lech'); assert.match(con.issues.join(), /330,000,000 > giá trị HĐ 300,000,000/);
  const cs = HSC.checks({ lines, docs, ngay_gn: '2026-11-26' }, { kh: KH });
  const msg = cs.map((c) => `${c.key}|${c.sev}|${c.title}|${c.detail}`).join('\n');
  assert.match(msg, /ln_l3\|3\|Bảng kê ghi khác Hóa đơn GTGT 124\|ngày: bảng kê 07\/11\/2026, chứng từ 09\/11\/2026; tiền: bảng kê 220,000,000, chứng từ 200,000,000/);
  assert.match(msg, /ct_thua\|2\|1 hóa đơn có file nhưng không có trong bảng kê\|777/);
  assert.match(msg, /ct_dup\|1\|/);
  assert.match(msg, /ln_ok\|0\|2\/4 dòng bảng kê khớp/);
  assert.match(msg, /hdmb_vuot_h\|3\|Tổng hóa đơn theo HĐMB/);
});

test('đối chiếu — các ca dễ sai: file einvoice (tổng gồm VAT, sheet tóm tắt), ký hiệu dính số HĐ, nhiều HĐ một dòng, dòng tách tiếp, hợp đồng nhiều cách ghi, “Portland” không phải PO', () => {
  // file xuất từ einvoice: lấy “Tong tien TT (da gom VAT)”, không lấy tiền trước thuế
  const H = ['STT', 'Nguon file', 'Loai', 'Loai hoa don', 'Ky hieu mau so', 'Ky hieu HD', 'So HD', 'Ngay lap', 'MST Nguoi ban', 'Ten Nguoi ban', 'MST Nguoi mua', 'Ten Nguoi mua', 'Tong tien truoc thue', 'Thue GTGT', 'Chiet khau', 'Tong tien TT (da gom VAT)'];
  const g = HSC.gridDocs([H, [1, 'a.xml', 'XML', 'HĐ GTGT', '1', 'C26TAA', '00000830', '05/11/2026', '0309990011', 'Thép Mẫu', '0303640880', 'An Bình', 100000000, 10000000, 0, 110000000]]);
  assert.equal(g.docs[0].f.tien, '110000000'); assert.ok(g.strong);
  // bảng kê KH không có cột tiền vay vẫn là bảng kê (không “strong”)
  assert.ok(!(HSC.gridDocs([['STT', 'Nhà cung cấp', 'Số HĐ', 'Ngày HĐ', 'Tổng tiền thanh toán'], [1, 'Thép A', '0000123', '05/11/2026', 110000000]]) || {}).strong);
  // tiêu đề có chữ “giải ngân” không làm mất danh sách
  assert.equal(HSC.gridDocs([['BẢNG TỔNG HỢP HÓA ĐƠN ĐẦU VÀO KÈM HỒ SƠ GIẢI NGÂN'], ['STT', 'Số hóa đơn', 'Ngày lập', 'MST người bán', 'Tên người bán', 'Tổng tiền thanh toán'], [1, '12', '01/11/2026', '0309990011', 'A', 5]]).docs.length, 1);
  // XML: “Portland / Polypropylene” không phải số PO; số hợp đồng ở TTKhac (KDLieu); ngoại tệ giữ số lẻ; mã &#x…; thiếu tổng → tiền trước thuế + thuế
  const x = (inner, tt = '<TgTTTBSo>110000000</TgTTTBSo>', cur = 'VND') => HSC.parseInvoiceXml(`<HDon><DLHDon><TTChung><KHMSHDon>1</KHMSHDon><KHHDon>C26TAA</KHHDon><SHDon>9</SHDon><NLap>2026-11-05</NLap><DVTTe>${cur}</DVTTe>${inner}</TTChung><NDHDon><NBan><Ten>C&#xF4;ng ty Th&#xE9;p M&#x1EAB;u</Ten><MST>0309990011</MST></NBan><DSHHDVu><HHDVu><THHDVu>Xi măng Portland PCB40, hạt nhựa Polypropylene</THHDVu><ThTien>100000000</ThTien></HHDVu></DSHHDVu><TToan>${tt}</TToan></NDHDon></DLHDon></HDon>`)[0];
  assert.equal(x('').f.so_hdmb, ''); assert.equal(x('').f.ben_ban, 'Công ty Thép Mẫu');
  assert.equal(x('<TTKhac><TTin><TTruong>Số hợp đồng</TTruong><KDLieu>string</KDLieu><DLieu>15/2026/HĐMB-TM</DLieu></TTin></TTKhac>').f.so_hdmb, '15/2026/HĐMB-TM');
  assert.equal(x('', '<TgTTTBSo>12345.67</TgTTTBSo>', 'USD').f.tien, '12345.67');
  const e = x('', '<TgTCThue>100000000</TgTCThue><TgTThue>10000000</TgTThue>'); assert.equal(e.f.tien, '110000000'); assert.ok(e.est);
  // ghép
  const D2 = (id, f) => ({ id, fileId: 'f' + id, loai: 'hoa_don', f, conf: 0.9 });
  const run = (lines, docs) => HSC.reconcile({ lines, docs });
  const r1 = run([{ ...L('l1', 'Công ty A', '1C26TAA-0000123', '2026-11-05', 100, 100) }], [D2('a', { so: '00000123', ky_hieu: '1C26TAA', ben_ban: 'Công ty A', tien: '100', ngay: '05/11/2026' })]);
  assert.equal(r1.rows[0].st, 'ok', 'số HĐ kèm ký hiệu'); assert.equal(r1.extra.length, 0);
  const r2 = run([L('l1', 'Công ty C', '0000125, 0000126', '2026-11-05', 300, 300)], [D2('a', { so: '125', ben_ban: 'Công ty C', tien: '100' }), D2('b', { so: '126', ben_ban: 'Công ty C', tien: '200' })]);
  assert.equal(r2.rows[0].st, 'ok'); assert.deepEqual(r2.rows[0].docs.map((d) => d.id), ['a', 'b']); assert.equal(r2.extra.length, 0);
  const r3 = run([L('l1', 'Công ty A', '830', '2026-11-05', 300, 100), L('l2', 'Công ty A', '830', '', 300, 200)], [D2('a', { so: '830', ben_ban: 'Công ty A', tien: '300', ngay: '05/11/2026' })]);
  assert.deepEqual(r3.rows.map((r) => [r.st, r.trung, r.cont]), [['ok', false, false], ['ok', false, true]], 'dòng tách tiếp dùng chung hóa đơn');
  const r4 = run([L('l1', 'Thép An Phú', '0000005', '', 100, 100), L('l2', 'Xi măng Bình Minh', '0000005', '', 200, 200)], [D2('a', { so: '5', ben_ban: 'CÔNG TY TNHH THÉP AN PHÚ', tien: '100' }), D2('b', { so: '5', ben_ban: 'CÔNG TY CỔ PHẦN XI MĂNG BÌNH MINH', tien: '200' })]);
  assert.deepEqual(r4.rows.map((r) => r.doc && r.doc.id), ['a', 'b']); assert.equal(r4.dups.length, 0, 'cùng số khác NCC không phải file trùng');
  const r5 = run([{ ...L('l1', 'Công ty A', '123', '', 100, 100), mst_ncc: '0101234567' }], [{ ...D2('x', { so: '123', mst_ban: '0101234567', ben_ban: 'Công ty A', ky_hieu: '1C26TAA', tien: '100' }), src: 'xml' }, D2('p', { so: '00000123', ben_ban: 'Công ty A', ky_hieu: '1C26TAA', tien: '100' })]);
  assert.deepEqual([r5.extra.length, r5.dups.length], [0, 1], 'PDF thiếu MST là bản trùng của XML');
  const r6 = run([{ ...L('l1', 'Công ty A', '12026', '', 100, 100, '01/2026/HĐMB'), mst_ncc: '0101234567' }], [{ id: 'h', fileId: 'fh', loai: 'hdmb', f: { so: '01/2026/HĐMB', mst_ban: '0101234567', ben_ban: 'Công ty A', tien: '500' } }]);
  assert.equal(r6.rows[0].st, 'thieu', 'hợp đồng không thay được hóa đơn qua khớp chữ số');
  assert.ok(HSC.sameContract('HĐMB 15/2026', '15/2026/HĐMB-TM')); assert.ok(HSC.sameContract('15/2026/HĐMB-TM ngày 01/03/2026', 'Số: 15 / 2026 /HĐMB-TM'));
  const r7 = run([L('l1', 'Thép Mẫu', '9', '', 100, 100, 'HĐMB 15/2026')], [D2('a', { so: '9', ben_ban: 'Thép Mẫu', tien: '100', so_hdmb: '15/2026/HĐMB-TM' }), { id: 'h', fileId: 'fh', loai: 'hdmb', f: { so: 'Số 15/2026/HĐMB-TM', ben_ban: 'Thép Mẫu', tien: '500' } }]);
  assert.equal(r7.rows[0].st, 'ok'); assert.equal(r7.contracts.length, 1); assert.equal(r7.contracts[0].st, 'ok');
});

test('đối chiếu — vòng 2: hợp đồng khác NCC cùng “01/2026”, dòng tách không cộng 2 lần vào hợp đồng, ký hiệu khác là HĐ khác, trùng thật khi một dòng thiếu MST, tên NCC lồng nhau, “và”, nhanh với 600 dòng', () => {
  const D2 = (id, f, o = {}) => ({ id, fileId: 'f' + id, loai: 'hoa_don', f, conf: 0.9, ...o });
  const H = (id, f) => ({ id, fileId: 'f' + id, loai: 'hdmb', f, conf: 0.9 });
  const run = (lines, docs) => HSC.reconcile({ lines, docs });
  const a = run([{ ...L('l1', 'Thép A', '11', '', 300, 300, '01/2026/HĐMB-TA'), mst_ncc: '0101111111' }, { ...L('l2', 'Xi măng B', '22', '', 400, 400, '01/2026/HĐKT-XMB'), mst_ncc: '0102222222' }],
    [D2('a', { so: '11', ben_ban: 'Thép A', mst_ban: '0101111111', tien: '300' }), D2('b', { so: '22', ben_ban: 'Xi măng B', mst_ban: '0102222222', tien: '400' }), H('h1', { so: '01/2026/HĐMB-TA', ben_ban: 'Thép A', tien: '500' }), H('h2', { so: '01/2026/HĐKT-XMB', ben_ban: 'Xi măng B', tien: '500' })]);
  assert.deepEqual(a.contracts.map((c) => [c.doc.id, c.lines.length, c.st]).sort(), [['h1', 1, 'ok'], ['h2', 1, 'ok']]);
  assert.ok(!HSC.sameContract('01/2026/HĐMB-TA', '01/2026/HĐKT-XYZ'));
  const b = run([L('l1', 'Công ty A', '830', '2026-11-05', 300, 100, '15/2026/HĐMB'), L('l2', 'Công ty A', '830', '', 300, 200, '15/2026/HĐMB')], [D2('a', { so: '830', ben_ban: 'Công ty A', tien: '300' }), H('h', { so: '15/2026/HĐMB', ben_ban: 'Công ty A', tien: '400' })]);
  assert.equal(b.contracts[0].sumHd, 300); assert.equal(b.contracts[0].st, 'ok');
  const c = run([{ ...L('l1', 'Công ty A', '830', '', 300, 300), ky_hieu: '1C26TAA' }, { ...L('l2', 'Công ty A', '830', '', 500, 500), ky_hieu: '1C26TBB' }], [D2('a', { so: '830', ky_hieu: '1C26TAA', ben_ban: 'Công ty A', tien: '300' }), D2('b', { so: '830', ky_hieu: '1C26TBB', ben_ban: 'Công ty A', tien: '500' })]);
  assert.deepEqual(c.rows.map((r) => [r.doc && r.doc.id, r.trung]), [['a', false], ['b', false]]);
  const d = run([{ ...L('l1', 'Công ty A', '830', '2026-11-05', 300, 300), mst_ncc: '0101234567' }, L('l2', 'Công ty A', '830', '2026-11-05', 300, 300)], [D2('a', { so: '830', mst_ban: '0101234567', ben_ban: 'Công ty A', tien: '300' })]);
  assert.deepEqual(d.rows.map((r) => r.trung), [true, true], 'cùng hóa đơn giải ngân 2 lần');
  const e = run([L('l1', 'Công ty A', '830', '', 300, null), L('l2', 'Công ty A', '830', '', 300, null)], [D2('a', { so: '830', ben_ban: 'Công ty A', tien: '300' })]);
  assert.deepEqual(e.rows.map((r) => r.trung), [true, true], 'không có tiền giải ngân → không coi là dòng tách');
  const f = run([{ ...L('l1', 'Công ty TNHH Minh An', '5', '', 100, 100), mst_ncc: '0301111111' }, L('l2', 'Công ty CP Minh An Phát', '5', '', 200, 200)],
    [D2('x', { so: '5', ky_hieu: '1C26TAA', ben_ban: 'Công ty TNHH Minh An', mst_ban: '0301111111', tien: '100' }, { src: 'xml' }), D2('p', { so: '0000005', ky_hieu: '1C26TAA', ben_ban: 'CÔNG TY CỔ PHẦN MINH AN PHÁT', tien: '200' })]);
  assert.deepEqual([f.rows.map((r) => r.doc && r.doc.id), f.dups.length], [['x', 'p'], 0]);
  const g = run([L('l1', 'Công ty C', '0000125 và 0000126', '', 300, 300)], [D2('a', { so: '125', ben_ban: 'Công ty C', tien: '100' }), D2('b', { so: '126', ben_ban: 'Công ty C', tien: '200' })]);
  assert.equal(g.rows[0].st, 'ok');
  for (const so of ['1C26TAA, 0000123', '0000123; 1C26TAA', '0000123, 05/11/2026']) assert.equal(run([L('l1', 'Công ty A', so, '', 100, 100)], [D2('a', { so: '0000123', ky_hieu: '1C26TAA', ben_ban: 'Công ty A', tien: '100' })]).rows[0].st, 'ok', so);
  // 600 dòng × 700 chứng từ
  const ls = [], ds = [];
  for (let i = 0; i < 700; i++) { const sup = `Công ty Mẫu ${i % 40}`; if (i < 600) ls.push({ ...L('l' + i, sup, String(1000 + i), '2026-11-05', 1e6 + i, 1e6 + i), mst_ncc: String(309990000 + (i % 40)).padStart(10, '0') }); ds.push(D2('d' + i, { so: String(1000 + i).padStart(7, '0'), ngay: '05/11/2026', ben_ban: sup, mst_ban: String(309990000 + (i % 40)).padStart(10, '0'), tien: String(1e6 + i) })); }
  const t0 = Date.now(), big = run(ls, ds), ms = Date.now() - t0;
  assert.deepEqual([big.counts.ok, big.counts.extra, big.counts.dup], [600, 100, 0]); assert.ok(ms < 1500, `${ms} ms`);
});

test('đối chiếu — tùy chọn so khớp: cặp chữ coi như giống nhau, lệch tiền / ngày cho phép, bỏ so ký hiệu / tên NCC / số HĐ trên hóa đơn', () => {
  const D2 = (id, f) => ({ id, fileId: 'f' + id, loai: 'hoa_don', f, conf: 0.9 });
  const lines = [L('l1', 'CTY Thép Mẫu', '9', '2026-11-05', 1000500, 1000500, '01/2024/HĐNT/TOMC')];
  const docs = [D2('a', { so: '9', ngay: '07/11/2026', ben_ban: 'Công ty Kim Khí Mẫu', tien: '1000000', so_hdmb: '01/2024/HDMB/TOMC' })];
  const f = (o, ls = lines, ds = docs) => HSC.reconcile({ lines: ls, docs: ds }, o).rows[0].diffs.map((d) => d.f).sort().join(',');
  assert.equal(f({}), 'ncc,ngay,so_hdmb,tien');
  assert.equal(f({ tolTien: 1000, tolNgay: 3, noNcc: true, eq: [['HĐNT', 'HĐMB']] }), '');
  const lk = [{ ...L('l1', 'Thép Mẫu', '9', '', 100, 100), ky_hieu: 'C26TAA' }], dk = [D2('a', { so: '9', ky_hieu: '1C26TBB', ben_ban: 'Thép Mẫu', tien: '100' })];
  assert.equal(f({}, lk, dk), 'ky_hieu'); assert.equal(f({ noKy: true }, lk, dk), '');
  assert.ok(HSC.sameContract('01/2024/HĐMB/TOMC', '01/2024/HDMB/TOMC'), 'HĐMB = HDMB luôn giống nhau');
  const cs = HSC.checks({ lines, docs, ngay_gn: '2026-11-26' }, { kh: KH, rcOpt: { tolTien: 1000, tolNgay: 3, noKy: true, noNcc: true, noHdmb: true } });
  assert.ok(!cs.some((x) => x.key === 'ln_l1'));
  assert.ok(HSC.checks({ lines, docs, ngay_gn: '2026-11-26' }, { kh: KH }).some((x) => x.key === 'ln_l1'));
});

test('tra cứu cơ quan thuế: đọc bảng kết quả tra cứu từ chữ PDF, Excel “Báo cáo tóm tắt lịch sử tra cứu”, đối chiếu với bảng kê', () => {
  // chữ PDF theo vị trí (y lớn = trên): hàng tiêu đề + 3 hóa đơn, ô “Người bán” nhiều dòng có MST
  const it = (x, y, str) => ({ x, y, str });
  const page = [it(50, 760, 'BẢNG KÊ HÓA ĐƠN ĐIỆN TỬ'), it(50, 745, 'Kết quả trích xuất và tra cứu trên Cổng hoadondientu.gdt.gov.vn'), it(50, 700, 'STT'), it(90, 700, 'Số HĐ/ Ký hiệu'), it(170, 700, 'Ngày lập'), it(240, 700, 'Người bán'), it(360, 700, 'Người mua'), it(480, 700, 'Tổng tiền (VND)'), it(560, 700, 'Kết quả tra cứu'),
    it(55, 680, '1'), it(90, 680, '1950'), it(90, 670, 'C26TAI'), it(170, 680, '18/11/2026'), it(240, 680, 'CÔNG TY TNHH MẪU A'), it(240, 670, 'MST: 0309990011'), it(360, 680, 'CTCP AN BÌNH THỬ'), it(480, 680, '24,425,593'), it(560, 680, 'HĐ gốc'),
    it(55, 640, '2'), it(90, 640, '1962'), it(90, 630, 'C26TAI'), it(170, 640, '25/11/2026'), it(240, 640, 'CÔNG TY TNHH MẪU A'), it(240, 630, 'MST: 0309990011'), it(480, 640, '59,429,614'), it(560, 640, 'HĐ bị thay thế'),
    it(55, 600, '3'), it(90, 600, '2007'), it(170, 600, '18/11/2026'), it(240, 600, 'CÔNG TY TNHH MẪU B'), it(240, 590, 'MST: 0309990022'), it(480, 600, '19,242,112'), it(560, 600, 'HĐ gốc')];
  const tc = HSC.lookupFromItems([page]);
  // PDF gộp chữ sát nhau: tiêu đề “Tổng tiền (VND) Kết quả tra cứu” và ô “24,425,593 HĐ gốc” thành một mảnh (có bề rộng w)
  const merged = page.filter((x) => !(x.y === 700 && x.x >= 480) && !(x.y === 680 && x.x >= 480)).concat([{ x: 480, y: 700, w: 150, str: 'Tổng tiền (VND) Kết quả tra cứu' }, { x: 480, y: 680, w: 120, str: '24,425,593 HĐ gốc' }]);
  assert.deepEqual(HSC.lookupFromItems([merged]).map((d) => [d.f.so, d.f.tien, d.f.ket_qua])[0], ['1950', '24425593', 'HĐ gốc']);
  assert.deepEqual(tc.map((d) => [d.f.so, d.f.ky_hieu, d.f.ngay, d.f.mst_ban, d.f.tien, d.f.ket_qua]), [['1950', 'C26TAI', '18/11/2026', '0309990011', '24425593', 'HĐ gốc'], ['1962', 'C26TAI', '25/11/2026', '0309990011', '59429614', 'HĐ bị thay thế'], ['2007', '', '18/11/2026', '0309990022', '19242112', 'HĐ gốc']]);
  assert.equal(tc[0].f.ben_ban, 'CÔNG TY TNHH MẪU A');
  assert.equal(HSC.tcOk('HĐ gốc'), true); assert.equal(HSC.tcOk('Hóa đơn bị điều chỉnh'), false); assert.equal(HSC.tcOk('Không tồn tại'), false);
  // Excel báo cáo tóm tắt: tiêu đề ở hàng 4, “Người bán (MST)” gộp tên + MST
  const g = HSC.gridDocs([['BÁO CÁO TÓM TẮT LỊCH SỬ TRA CỨU HÓA ĐƠN'], ['Tổng: 3 HĐ'], [], ['STT', 'Số HĐ', 'Ngày lập', 'Người bán (MST)', 'Người mua (MST)', 'Tổng tiền TT', 'Kết quả tra cứu'],
    [1, 1950, '18/11/2026', 'CÔNG TY TNHH MẪU A (0309990011)', 'CTCP AN BÌNH THỬ (0303640880)', 24425593, 'HĐ gốc']]);
  assert.ok(g.strong); assert.deepEqual([g.docs[0].f.so, g.docs[0].f.ben_ban, g.docs[0].f.mst_ban, g.docs[0].f.ket_qua, g.docs[0].f.tien], ['1950', 'CÔNG TY TNHH MẪU A', '0309990011', 'HĐ gốc', '24425593']);
  // đối chiếu: tra cứu thay thế → lỗi; tra cứu khác tiền → lỗi; chưa tra → cần xem
  const lines = [{ ...L('l1', 'Mẫu A', '1950', '2026-11-18', 24425593, 24425593), mst_ncc: '0309990011' }, { ...L('l2', 'Mẫu A', '1962', '2026-11-25', 59429614, 59429614), mst_ncc: '0309990011' },
    { ...L('l3', 'Mẫu B', '2007', '2026-11-18', 19000000, 19000000) }, { ...L('l4', 'Mẫu B', '2008', '2026-11-19', 5000000, 5000000) }];
  const docs = [...tc.map((d, i) => ({ ...d, id: 't' + i, fileId: 'ft' })), ...lines.map((l, i) => ({ id: 'h' + i, fileId: 'fh', loai: 'hoa_don', f: { so: l.so_hd, ngay: l.ngay_hd.split('-').reverse().join('/'), ben_ban: l.ncc, tien: String(l.tien_hd) } }))];
  const rc = HSC.reconcile({ lines, docs });
  assert.deepEqual(rc.rows.map((r) => r.tc.st), ['ok', 'bad', 'lech', 'none']);
  assert.deepEqual([rc.counts.tcOk, rc.counts.tcBad, rc.counts.tcNone], [1, 2, 1]);
  assert.equal(rc.extra.length, 0, 'bản tra cứu không bị tính là hóa đơn ngoài bảng kê');
  const msg = HSC.checks({ lines, docs, ngay_gn: '2026-11-26' }, { kh: KH }).map((c) => `${c.key}|${c.sev}|${c.title}|${c.detail}`).join('\n');
  assert.match(msg, /tc_l2\|3\|HĐ 1962: kết quả tra cứu “HĐ bị thay thế”/);
  assert.match(msg, /tc_l3\|3\|HĐ 2007: bảng kê khác kết quả tra cứu\|tiền: bảng kê 19,000,000, tra cứu 19,242,112/);
  assert.match(msg, /tc_l4\|2\|Chưa có kết quả tra cứu/);
  assert.match(msg, /tc_ok\|0\|1\/4 hóa đơn tra cứu là hóa đơn gốc hợp lệ/);
});

test('sửa tự động bảng kê theo chứng từ: số HĐ ghi nhầm (ghép tay cùng tiền / NCC / ngày) → đề xuất chắc chắn; tiền, NCC → đề xuất không tích sẵn; bổ sung MST trống', () => {
  const D2 = (id, f) => ({ id, fileId: 'f' + id, loai: 'hoa_don', f, conf: 0.9 });
  const lines = [L('l1', 'Kính Mẫu', '807', '2026-11-18', 19242112, 19242112), L('l2', 'Kính Mẫu', '901', '2026-11-19', 500, 500), { ...L('l3', 'Kính Mẫu', '902', '2026-11-20', 700, 700), ky_hieu: '' }];
  const docs = [D2('a', { so: '00002007', ngay: '18/11/2026', ben_ban: 'Kính Mẫu', mst_ban: '0309990011', tien: '19242112' }), D2('b', { so: '901', ngay: '19/11/2026', ben_ban: 'Kính Mẫu', tien: '600' }), D2('c', { so: '902', ky_hieu: '1C26TAI', ngay: '20/11/2026', ben_ban: 'Kính Mẫu', tien: '700' })];
  const plan = HSC.fixPlan(HSC.reconcile({ lines, docs }, { pins: { l1: 'a' } }));
  const pick = (lid, f) => plan.find((x) => x.lid === lid && x.f === f);
  assert.deepEqual([pick('l1', 'so').to, pick('l1', 'so').safe], ['2007', true], 'số HĐ bỏ số 0 đầu, tích sẵn');
  assert.deepEqual([pick('l1', 'bs_mst').to, pick('l1', 'bs_mst').safe], ['0309990011', false], 'bổ sung MST còn trống: đề xuất, không tích sẵn');
  assert.deepEqual([pick('l2', 'tien').to, pick('l2', 'tien').safe], [600, false], 'tiền HĐ: đề xuất, không tích sẵn');
  assert.deepEqual([pick('l3', 'bs_ky').to, pick('l3', 'bs_ky').safe], ['1C26TAI', false]);
  assert.ok(!plan.some((x) => x.lf === 'tien_gn'), 'không bao giờ đổi tiền giải ngân');
  // áp dụng → hết lệch số
  const fixed = lines.map((l) => (l.id === 'l1' ? { ...l, so_hd: '2007' } : l));
  assert.equal(HSC.reconcile({ lines: fixed, docs }, { pins: { l1: 'a' } }).rows[0].st, 'ok');
  assert.equal(HSC.fixPlan(HSC.reconcile({ lines, docs }, { pins: { l1: 'a' } }), { ln_l1: 'đã xem' }).filter((x) => x.lid === 'l1').length, 0, 'dòng đã chấp nhận không đề xuất');
});

test('đối chiếu: AI đọc số kèm ký hiệu; khác số nhưng cùng NCC + ngày + tiền (duy nhất) → tự ghép, báo lệch số', () => {
  const lines = [L('l1', 'Công ty Mẫu A', '1234', '05/11/2026', 11000000, 11000000), L('l2', 'Công ty Mẫu B', '777', '06/11/2026', 22000000, 22000000), L('l3', 'Công ty Mẫu C', '9', '07/11/2026', 5000000, 5000000), L('l4', 'Công ty Mẫu C', '10', '07/11/2026', 5000000, 5000000)];
  const docs = [D('a', 'hoa_don', { so: '1C26TAA-00001234', ben_ban: 'Công ty Mẫu A', ngay: '2026-11-05', tien: 11000000 }),
    D('b', 'hoa_don', { so: '00000778', ben_ban: 'CÔNG TY MẪU B', ngay: '06/11/2026', tien: 22000000 }),
    D('c', 'hoa_don', { so: '91', ben_ban: 'Công ty Mẫu C', ngay: '2026-11-07', tien: 5000000 }), D('c2', 'hoa_don', { so: '92', ben_ban: 'Công ty Mẫu C', ngay: '2026-11-07', tien: 5000000 })];
  const rc = HSC.reconcile({ lines, docs }), by = (id) => rc.rows.find((r) => r.line.id === id);
  assert.equal(by('l1').doc.id, 'a'); assert.equal(by('l1').st, 'ok', '“1C26TAA-00001234” = 1234');
  assert.equal(by('l2').doc.id, 'b'); assert.ok(by('l2').byAmt); assert.deepEqual(by('l2').diffs.map((d) => d.f), ['so']);
  assert.equal(by('l3').st, 'thieu', 'hai hóa đơn cùng NCC / ngày / tiền → không tự đoán'); assert.equal(by('l4').st, 'thieu');
  const fx = HSC.fixPlan(rc, {}).find((x) => x.lid === 'l2' && x.f === 'so'); assert.equal(fx.to, '778');
});

test('hợp đồng: số ghi khác giữa file và bảng kê — tự ghép (cùng số/năm + bên bán), ghép tay, bỏ qua', () => {
  assert.ok(HSC.sameContract('003/2025/HĐMB/TAGAG-BUS', '003/2025/TAGAG - BUS'));
  assert.ok(!HSC.sameContract('01/2022/TPC-BUS', '01/2022/NHUA-BUS'));
  const lines = [L('l1', 'Công ty Kính Mẫu', '1', '05/11/2026', 1000, 1000, '003/2025/TG-BUSA'), L('l2', 'Công ty Lạnh Mẫu', '2', '05/11/2026', 2000, 2000, '01/2022/TPC-BUS'), L('l3', 'Công ty Nội Thất Mẫu', '3', '05/11/2026', 3000, 3000, '001/2023/IORS-BUS')];
  const docs = [D('h1', 'hdmb', { so: '003/2025/KINH-THACO', ben_ban: 'Công ty Kính Mẫu' }), D('h2', 'hdmb', { so: '01/2022/NHUA-BUS', ben_ban: 'Công ty Nhựa Mẫu' }), D('h3', 'hdmb', { so: '17/2020/NHUA', ben_ban: 'Công ty Nhựa Mẫu' })];
  const con = (rc, id) => rc.contracts.find((c) => c.doc && c.doc.id === id);
  let rc = HSC.reconcile({ lines, docs });
  assert.equal(con(rc, 'h1').lines.length, 1, 'cùng 3/2025 + cùng bên bán → tự ghép'); assert.ok(con(rc, 'h1').auto); assert.equal(con(rc, 'h1').docSo, '003/2025/KINH-THACO');
  assert.equal(con(rc, 'h2').lines.length, 0, 'khác bên bán → không tự ghép'); assert.equal(con(rc, 'h2').st, 'lech');
  rc = HSC.reconcile({ lines, docs }, { conPins: { h3: '001/2023/IORS-BUS', h2: '-' } });
  assert.equal(con(rc, 'h3').lines.length, 1); assert.ok(con(rc, 'h3').pinned); assert.match(con(rc, 'h3').issues.join(), /bên bán/);
  assert.ok(con(rc, 'h2').ignored); assert.equal(con(rc, 'h2').st, 'ok');
});

test('đối chiếu — ghép linh hoạt tắt được: giữ số 0 đầu, không tách ký hiệu, không tự ghép theo tiền / hợp đồng', () => {
  const lines = [L('l1', 'Công ty Mẫu A', '1234', '05/11/2026', 11000000, 11000000), L('l2', 'Công ty Mẫu B', '808', '06/11/2026', 22000000, 22000000)];
  const docs = [D('a', 'hoa_don', { so: '1C26TAA-00001234', ben_ban: 'Công ty Mẫu A', ngay: '2026-11-07', tien: 1 }), D('b', 'hoa_don', { so: '00808', ben_ban: 'Công ty Mẫu B', ngay: '2026-11-08', tien: 1 })];
  const st = (o) => HSC.reconcile({ lines, docs }, o).rows.map((r) => r.st).join(',');
  assert.equal(st({}), 'lech,lech');
  assert.equal(st({ noSplit: true }), 'thieu,lech');
  assert.equal(st({ keepZero: true }), 'thieu,thieu', '00001234 ≠ 1234, 00808 ≠ 808');
  assert.ok(HSC.sameContract('01/2024/HĐMB', '01/2024/HDMB'));
});

test('UNC Excel + bảng kê chỉ có “Số tiền” + hóa đơn: đọc đúng từng loại, bắt chữ ≠ số, UNC ≠ bảng kê', () => {
  assert.deepEqual(HSC.splitSo('1C26TMB.00001234'), { no: '00001234', ky: '1C26TMB' });
  assert.equal(HSC.chuToSo('Năm tỷ năm trăm năm mươi sáu triệu bốn trăm lẻ ba ngàn ba trăm ba mươi ba đồng'), 5556403333);
  assert.equal(HSC.chuToSo('Mười lăm triệu không trăm hai mươi mốt nghìn đồng chẵn'), 15021000);
  assert.equal(HSC.chuToSo('Một trăm linh năm đồng'), 105);
  const unc = [['', '', '', '', 'Ngày lập (Document date)', '03/12/2026'], ['ỦY NHIỆM CHI (PAYMENT ORDER)'],
    ['THÔNG TIN TÀI KHOẢN GHI NỢ (DEBIT ACCOUNT INFORMATION)', '', '', 'THÔNG TIN CHUYỂN TIỀN (TRANSFER INFORMATION)'],
    ['Tên bên trả tiền (Payer Name)', 'CÔNG TY CỔ PHẦN THÉP MẪU NAM', '', 'Loại tiền (curency)', 'VND'],
    ['Số tài khoản (Account Number)', '880000111', '', 'Số tiền bằng số (Amount in figures)', 5556403330],
    ['Địa chỉ (Address)', 'Tỉnh Mẫu', '', 'Số tiền bằng chữ (Amount in words)', 'Năm tỷ năm trăm năm mươi sáu triệu bốn trăm lẻ ba ngàn ba trăm ba mươi ba đồng'],
    ['Tại ngân hàng (With bank)', 'VIB', '', 'Phí (Bank charges)', 'Phí trong (Including)'],
    ['THÔNG TIN TÀI KHOẢN GHI CÓ (CREDIT ACCOUNT INFORMATION)', '', '', 'Nội dung chuyển tiền (Details of payment)'],
    ['Tên bên thụ hưởng (Ben Name)', 'CÔNG TY CỔ PHẦN THÉP MẪU BẮC', '', 'THEP MAU NAM TT TIEN HANG HD 1C26TMB.00001234'],
    ['Số tài khoản (Account Number)', '1140000999', '', 'Ngày hiệu lực (Value date)'],
    ['Tại ngân hàng (With bank)', 'Ngân hàng TMCP Mẫu', '', 'Hình thức chuyển (Transfer Type)', 'Chuyển tiền LNH']];
  const u = HSC.uncFromGrid(unc);
  assert.equal(u.loai, 'unc');
  assert.deepEqual([u.f.ben_ban, u.f.tk_nhan, u.f.tien, u.f.ben_tra, u.f.tk_tra, u.f.ngan_hang, u.f.noi_dung, u.f.ngay], ['CÔNG TY CỔ PHẦN THÉP MẪU BẮC', '1140000999', '5556403330', 'CÔNG TY CỔ PHẦN THÉP MẪU NAM', '880000111', 'Ngân hàng TMCP Mẫu', 'THEP MAU NAM TT TIEN HANG HD 1C26TMB.00001234', '03/12/2026']);
  assert.match(u.f.tien_chu, /ba mươi ba đồng$/);
  assert.deepEqual(HSC.invRefs(u.f.noi_dung), ['1234']);
  const bk = [['', '', '', 'BẢNG KÊ ĐỀ NGHỊ GIẢI NGÂN VIB'], [], ['STT', 'MÃ NCC', 'TÊN NCC', 'Số Hóa đơn', 'Số tiền', 'Ngày Hóa đơn', 'Ngày Đề nghị', 'mặt hàng'],
    ['', '9000001', 'Công Ty Cổ Phần Thép Mẫu Bắc', '1C26TMB.00001234', 5555403330, '29/10/2026', '03/12/2026', 'Thép']];
  assert.equal(HSC.gridDocs(bk), null, 'bảng kê đề nghị giải ngân không phải danh sách hóa đơn');
  assert.equal(HSC.uncFromGrid(bk), null);
  const ap = BK.autoParseSheet(bk), l0 = ap.groups.flatMap((g) => g.lines)[0];
  assert.deepEqual([l0.so_hd, l0.tien_hd, l0.tien_gn], ['1C26TMB.00001234', null, 5555403330]);
  const lines = [{ ...l0, id: 'l1', so_hdmb: '1C26TMB.00001234' }];
  assert.equal(HSC.hdmbOf(lines[0]), '', 'số HĐMB chỉ là chép lại số hóa đơn → bỏ');
  const docs = [{ ...u, id: 'u1', fileId: 'f2' }, D('h1', 'hoa_don', { so: '00001234', ky_hieu: '1C26TMB', ngay: '29/10/2026', ben_ban: 'CÔNG TY CỔ PHẦN THÉP MẪU BẮC', tien: '5556403330', tien_chu: 'Năm tỷ năm trăm năm mươi sáu triệu bốn trăm linh ba nghìn ba trăm ba mươi đồng' })];
  const rc = HSC.reconcile({ lines, docs });
  assert.equal(rc.rows[0].doc.id, 'h1', 'bảng kê ghép với hóa đơn, không phải với UNC hay chính nó');
  assert.deepEqual(rc.rows[0].diffs, [], 'giải ngân một phần không là lỗi dòng — UNC chuyển đủ mới là lỗi (kiểm tra dưới)');
  assert.equal(rc.contracts.length, 0, 'không tạo hợp đồng từ số hóa đơn');
  const cs = HSC.checks({ lines, docs, ngay_gn: '2026-12-03' }, { kh: KH }), by = (re) => cs.filter((c) => re.test(c.key));
  assert.equal(by(/^chu_u1/).length, 1); assert.match(by(/^chu_u1/)[0].detail, /= 5,556,403,333 đ \(lệch 3 đ\)/);
  assert.equal(by(/^chu_h1/).length, 0, 'hóa đơn ghi chữ đúng');
  assert.equal(by(/^unc_tien_/).length, 1); assert.match(by(/^unc_tien_/)[0].title, /UNC chuyển 5,556,403,330 đ .* ≠ bảng kê đề nghị giải ngân 5,555,403,330 đ \(chênh \+1,000,000\)/);
  assert.match(by(/^unc_tien_/)[0].detail, /UNC chuyển đủ tiền hóa đơn/);
  assert.equal(by(/^unc_hd_/).length, 0);
  assert.equal(by(/^hdmb_/).length, 0);
});

test('UNC — đọc số tiền bằng chữ chắc chắn (≥ nghìn tỷ, “Việt Nam”, lặp “bằng chữ”, nhăm); số hóa đơn trong nội dung; nhiều mẫu UNC', () => {
  for (const n of [0, 5, 15, 21, 105, 1005, 15021000, 1e12, 1.2e12, 123456789012345, 999999999999]) assert.equal(HSC.chuToSo(DOCX.bangChu(n)), n, String(n));
  assert.equal(HSC.chuToSo('Một triệu đồng Việt Nam'), 1e6);
  assert.equal(HSC.chuToSo('Một tỷ đồng, năm 2026'), 1e9);
  assert.equal(HSC.chuToSo('Một trăm triệu đồng ( Bằng chữ: Một trăm triệu đồng)'), 1e8);
  assert.equal(HSC.chuToSo('Hai nhăm triệu đồng'), 25e6);
  assert.equal(HSC.chuToSo('One million dong'), null);
  assert.deepEqual(['TT TIEN HANG THEO HD SO 01/2026/HDMB', 'TT HDMB SO 15/2026', 'TT theo PO SO 4500012', 'CK DEN TK SO 0123456789012 TT HD 123', 'TT TIEN HANG HD 1C26TMB.00001234, 123 VA 124'].map(HSC.invRefs), [[], [], [], ['123'], ['1234', '123', '124']]);
  const side = [['ỦY NHIỆM CHI'], ['THÔNG TIN TÀI KHOẢN GHI NỢ', '', '', 'THÔNG TIN TÀI KHOẢN GHI CÓ'], ['Tên bên trả tiền', 'CTY A MẪU', '', 'Tên bên thụ hưởng', 'CTY B MẪU'],
    ['Số tài khoản', '111', '', 'Số tài khoản', '222'], ['Tại ngân hàng', 'NH X', '', 'Tại ngân hàng', 'NH Y'], ['Số tiền bằng số', 1000000], ['Số tiền bằng chữ', 'Một triệu đồng'], ['Nội dung', 'TT HD 55']];
  const u1 = HSC.uncFromGrid(side).f; assert.deepEqual([u1.ben_tra, u1.tk_tra, u1.ben_ban, u1.tk_nhan, u1.ngan_hang], ['CTY A MẪU', '111', 'CTY B MẪU', '222', 'NH Y']);
  const vn = [['ỦY NHIỆM CHI'], ['Đơn vị trả tiền'], ['CTY A MẪU'], ['Số tài khoản: 111'], ['Đơn vị nhận tiền'], ['CTY B MẪU'], ['Số tài khoản: 222'], ['Số tiền: 2.000.000'], ['Bằng chữ: Hai triệu đồng'], ['Nội dung thanh toán'], ['TT HD 77']];
  const u2 = HSC.uncFromGrid(vn).f; assert.deepEqual([u2.ben_ban, u2.tk_nhan, u2.tien, u2.tien_chu, u2.noi_dung], ['CTY B MẪU', '222', '2000000', 'Hai triệu đồng', 'TT HD 77']);
  assert.equal(HSC.uncFromGrid([['BẢNG KÊ CHỨNG TỪ — thanh toán bằng ủy nhiệm chi'], ['STT', 'Tên NCC (đơn vị thụ hưởng)', 'Số hóa đơn', 'Ngày hóa đơn', 'Số tiền HĐ', 'Số tiền giải ngân'], [1, 'CTY B MẪU', '123', '01/11/2026', 1000, 1000]]), null, 'bảng kê có nhắc UNC vẫn là bảng kê');
  // một NCC nhiều UNC (tên ghi hơi khác) + cùng UNC đọc 2 lần → gộp, không báo sai
  const lines = [L('l1', 'Công ty TNHH Thép Mẫu', '55', '01/11/2026', 600, 600), L('l2', 'Công ty TNHH Thép Mẫu', '56', '01/11/2026', 400, 400)];
  const U = (id, src, tien, ben) => ({ id, fileId: 'f' + id, loai: 'unc', src, f: { ben_ban: ben, tien: String(tien), tk_nhan: '999', noi_dung: 'TT HD 55, 56' } });
  const cs = HSC.checks({ lines, docs: [U('a', 'excel', 600, 'CÔNG TY TNHH THÉP MẪU'), U('b', '', 600, 'Cty TNHH Thép Mẫu'), U('c', 'excel', 400, 'Thép Mẫu')], ngay_gn: '2026-11-26' }, { kh: KH });
  assert.deepEqual(cs.filter((x) => /^unc_(?!ok)/.test(x.key)).map((x) => x.title), [], 'UNC 600 (đọc 2 lần) + 400 = bảng kê 1.000');
  assert.ok(cs.some((x) => /^unc_ok_/.test(x.key)));
});

test('đáo hạn rơi vào cuối tuần / lễ: trả ngày làm việc kế tiếp vẫn đúng hạn (quy tắc chung DOCX.dueEff / dueLeft / lateBy)', () => {
  const hol = DOCX.parseHolidays(DOCX.HOL_DEF);
  // 31/10/2026 là T7 → hạn trả thực tế T2 02/11
  assert.equal(DOCX.dueEff('2026-10-31', hol), '2026-11-02');
  assert.equal(DOCX.dueEff('2026-10-30', hol), '2026-10-30');
  assert.deepEqual(['2026-10-29', '2026-11-01', '2026-11-02', '2026-11-03'].map((d) => DOCX.dueLeft('2026-10-31', d, hol)), [2, 1, 0, -1]);
  assert.deepEqual(['2026-10-31', '2026-11-02', '2026-11-04'].map((d) => DOCX.lateBy('2026-10-31', d, hol)), [0, 0, 2]);
  // 01/09/2026 nghỉ lễ (01–02/09) → trả 03/09 đúng hạn
  assert.equal(DOCX.dueEff('2026-09-01', hol), '2026-09-03');
  assert.equal(DOCX.lateBy('2026-09-01', '2026-09-03', hol), 0);
  // ghi chú thu nợ: trả T2 cho đáo hạn T7 → đúng hạn, không trễ
  const k = HSC.applyThuNote({ so: '1000001(1).26', ngay_gn: '2026-08-03', dao_han: '2026-10-31', goc: 1e9, con_lai: 1e9, note: 'thu 02/11/2026' }, '2026-11-20', undefined, hol);
  assert.deepEqual([k.thu_note.pays[0].tg, k.con_lai], ['dung', 0]);
  const k2 = HSC.applyThuNote({ so: '1000001(2).26', ngay_gn: '2026-08-03', dao_han: '2026-10-31', goc: 1e9, con_lai: 1e9, note: 'thu 04/11/2026' }, '2026-11-20', undefined, hol);
  assert.deepEqual([k2.thu_note.pays[0].tg, k2.thu_note.pays[0].n], ['tre', 2]);
  // việc hôm nay: CN 01/11 chưa là quá hạn
  const t = HSC.tasks([{ c: { id: 'a', name: 'An Bình' }, due: [{ so: '1000001(3).26', dao_han: '2026-10-31', con_lai: 1e9 }] }], '2026-11-01', hol);
  assert.ok(!t.some((x) => /quá hạn/.test(x.text)), 'đáo hạn T7, hôm nay CN → chưa quá hạn');
  assert.match(t[0].text, /đáo hạn 31\/10\/2026 \(ngày nghỉ → trả 02\/11\/2026\)/);
  const t2 = HSC.tasks([{ c: { id: 'a', name: 'An Bình' }, due: [{ so: '1000001(3).26', dao_han: '2026-10-31', con_lai: 1e9 }] }], '2026-11-03', hol);
  assert.match(t2[0].text, /quá hạn trả nợ 1 ngày/);
});

test('ngày nghỉ lễ: năm 2 số, nối bằng gạch ngang dài, báo dòng không đọc được', () => {
  const bad = [];
  const m = DOCX.parseHolidays('02/09/26 Quốc khánh\n30/4/2027–1/5/2027 Lễ\n31-12 sai\nghi chú', bad);
  assert.equal(m['2026-09-02'], 'Quốc khánh');
  assert.deepEqual([m['2027-04-30'], m['2027-05-01']], ['Lễ', 'Lễ']);
  assert.deepEqual(bad, ['31-12 sai', 'ghi chú']);
  assert.equal(DOCX.parseHolidays('14/02/2026 → 22/02/2026 Tết')['2026-02-20'], 'Tết');
});

test('sổ Excel: lãi suất dạng chữ “8,5%”, ghi chú gia hạn, “Thu 1 phần” không số tiền, Gốc còn lại = 0 chưa ghi Đã thu', () => {
  const cfg = { hr: 0, cols: { so: 0, ls: 1, goc: 2, con_lai: 3, dao_han: 4, note: 5 } };
  const g = [['Số KUNN', 'Lãi suất', 'Gốc', 'Còn lại', 'Đáo hạn', 'Ghi chú'],
    ['1000001(1).26', '8,5%', 1e9, 1e9, '30/12/2026', 'gia hạn đến 15/02/2027'],
    ['1000001(2).26', '8.25 %/năm', 1e9, 1e9, '30/12/2026', 'Thu 1 phần'],
    ['1000001(3).26', 0.081, 1e9, 1e9, '30/12/2026', 'Đã trả nợ'],
    ['1000001(4).26', 'thả nổi', 1e9, 1e9, '30/12/2026', '']];
  const L = HSC.readLedgerSheet(g, cfg, {});
  assert.deepEqual(L.kunns.map((k) => k.ls), [8.5, 8.25, 8.1, null]);
  assert.equal(L.kunns[0].dao_han_gh, '2027-02-15', 'gia hạn trong ghi chú → đáo hạn mới');
  assert.equal(L.kunns[0].thu_note.kind, 'gia_han');
  assert.deepEqual([L.kunns[1].thu_note.kind, L.kunns[1].thu_note.unk, L.kunns[1].con_lai], ['mot_phan', true, 1e9]);
  assert.deepEqual([L.kunns[2].thu_note.kind, L.kunns[2].thu_note.unk, L.kunns[2].con_lai], ['thu', true, 1e9], '“Đã trả nợ” không ngày / số tiền → chưa trừ dư nợ, đánh dấu cần kiểm tra');
  // sheet KHE_UOC: Gốc còn lại = 0 (số) mà chưa ghi Đã thu → vẫn còn nợ, báo dòng; LS không đọc được → báo dòng
  const ku = [['STT', 'Số KUNN', 'Lãi suất', 'Gốc vay', 'Đã thu nợ', 'Gốc còn lại'],
    ['', '1000001(1).26', '8,5%', 1e9, '', 0], ['', '1000001(2).26', 'thả nổi', 1e9, 1e9, 0]];
  const R = HSC.readLedger({ KHE_UOC: ku });
  assert.deepEqual(R.kunns.map((k) => [k.ls, k.con_lai]), [[8.5, 1e9], [null, 0]]);
  assert.deepEqual([R.clZero, R.lsBad], [[2], [3]]);
});

test('tên khách hàng: khóa so bỏ dấu, bỏ loại hình doanh nghiệp', () => {
  assert.equal(DOCX.custKey('CÔNG TY CỔ PHẦN MẪU A'), DOCX.custKey('CTCP Mẫu A'));
  assert.equal(DOCX.custKey('Công ty TNHH MTV Thử Nghiệm'), DOCX.custKey('CÔNG TY TRÁCH NHIỆM HỮU HẠN MỘT THÀNH VIÊN THỬ NGHIỆM'));
  assert.notEqual(DOCX.custKey('CTCP Mẫu A'), DOCX.custKey('CTCP Mẫu B'));
  assert.notEqual(DOCX.custKey('Công ty TNHH Mẫu A'), DOCX.custKey('Công ty CP Mẫu A'), 'khác loại hình = pháp nhân khác, không gộp');
});

test('gói: KUNN giải ngân ngoài thời gian hiệu lực của gói', () => {
  const g = { ma: 'G1', tu_ngay: '2026-01-01', den_ngay: '2026-06-30' };
  assert.equal(HSC.goiNgoai(g, '2026-03-15'), false);
  assert.equal(HSC.goiNgoai(g, '2026-06-30'), false, 'đúng ngày hết hiệu lực vẫn trong gói');
  assert.equal(HSC.goiNgoai(g, '2026-07-01'), true, 'GN sau ngày hết hiệu lực');
  assert.equal(HSC.goiNgoai(g, '2025-12-31'), true, 'GN trước ngày bắt đầu');
  assert.equal(HSC.goiNgoai({ ma: 'G2' }, '2026-07-01'), false, 'gói không ghi thời hạn');
  assert.equal(HSC.goiNgoai(g, ''), false, 'chưa có ngày GN');
});

test('gia hạn: bỏ ghi chú gia hạn ghi sau khi KH đã trả hết → giữ đáo hạn cũ (lịch sử trả trễ)', () => {
  const at = (iso) => new Date(iso + 'T10:00:00').getTime();
  const ns = [{ type: 'gia_han', ngay: '30/04/2026', at: at('2026-03-20') }, { type: 'ghi_chu', text: 'x', at: at('2026-04-01') }, { type: 'gia_han', ngay: '31/05/2026', at: at('2026-05-10') }];
  assert.equal(HSC.ghPick(ns).ngay, '31/05/2026', 'chưa trả: lấy gia hạn mới nhất');
  assert.equal(HSC.ghPick(ns, { closedAt: at('2026-05-01') }).ngay, '30/04/2026', 'gia hạn ghi sau khi đánh dấu tất toán: bỏ');
  assert.equal(HSC.ghPick(ns, { paidISO: '2026-05-02' }).ngay, '30/04/2026', 'gia hạn ghi sau ngày thu của file Excel: bỏ');
  assert.equal(HSC.ghPick(ns, { paidISO: '2026-03-01' }), null, 'mọi gia hạn đều ghi sau khi trả');
  assert.equal(HSC.ghPick([]), null);
});

test('nhắc hạn mức công ty: dư nợ ≥ 90% / vượt hạn mức; khóa ẩn tách trễ nộp / sắp hết hạn bản gốc, đáo hạn theo ngày', () => {
  const c = { id: 'c', name: 'Công ty Thử' };
  const s = (o) => HSC.creditAlerts(c, [], '2026-12-04', o).map((x) => `${x.sev}|${x.text}`).join('\n');
  assert.match(s({ duNo: 12e9, hm: 10e9 }), /3\|Dư nợ 12[.,]000 tr vượt hạn mức 10[.,]000 tr — vượt 2[.,]000 tr/);
  assert.match(s({ duNo: 9.5e9, hm: 10e9 }), /2\|Dư nợ 9[.,]500 tr đã dùng ≥ 90% hạn mức/);
  assert.equal(s({ duNo: 5e9, hm: 10e9 }), '');
  assert.equal(s({ duNo: 12e9 }), '', 'chưa có hạn mức → không nhắc');
  const k1 = HSC.creditAlerts(c, [], '2026-12-04', { duNo: 12e9, hm: 10e9 })[0].key, k2 = HSC.creditAlerts(c, [], '2026-12-04', { duNo: 13e9, hm: 10e9 })[0].key;
  assert.equal(k1, k2, 'khóa ổn định khi số tiền đổi');
  assert.notEqual(k1, HSC.creditAlerts(c, [], '2026-12-04', { duNo: 9.5e9, hm: 10e9 })[0].key, 'ẩn cảnh báo 90% không ẩn luôn cảnh báo vượt');
  // qua HSC.tasks
  const t = HSC.tasks([{ c, duNo: 12e9, hm: 10e9, due: [{ so: '7(1).26', dao_han: '2026-12-01', con_lai: 1e9 }] }], '2026-12-04');
  assert.ok(t.some((x) => /vượt hạn mức/.test(x.text) && x.sev === 3));
  const qh = t.find((x) => /quá hạn trả nợ/.test(x.text));
  assert.match(qh.key, /^qh:.*:2026-12-01$/, 'khóa quá hạn gồm ngày đáo hạn → gia hạn rồi lại quá hạn thì hiện lại');
  // hồ sơ gốc: sắp hết hạn và trễ nộp khác khóa
  const kunn = { id: 'k', so_kunn: '7(2).26', ngay_gn: '2026-11-01', lines: [{ id: 1, goc: 'chua', tien_gn: 5 }] };
  const sap = HSC.tasks([{ c, kunns: [kunn], hanNgay: 35 }], '2026-12-04').find((x) => /bản gốc|hồ sơ gốc/.test(x.text));
  const tre = HSC.tasks([{ c, kunns: [kunn], hanNgay: 30 }], '2026-12-04').find((x) => /hồ sơ gốc/.test(x.text));
  assert.ok(sap && tre, 'có cả nhắc sắp hết hạn và trễ nộp');
  assert.equal(sap.sev, 2); assert.equal(tre.sev, 3);
  assert.notEqual(sap.key, tre.key, 'ẩn “sắp hết hạn” không ẩn luôn “trễ nộp”');
});

test('UNC: NCC trên bảng kê không có UNC nào → cảnh báo; giải ngân vượt tiền hóa đơn ghi rõ số tiền, nhóm riêng', () => {
  const lines = [L('l1', 'Công ty TNHH Mẫu Một', '11', '2026-11-01', 600, 600), L('l2', 'Công ty TNHH Mẫu Hai', '12', '2026-11-01', 300, 300), L('l3', 'Công ty TNHH Mẫu Ba', '13', '2026-11-01', 100, 100)];
  const U = (id, tien, ben) => ({ id, fileId: 'f' + id, loai: 'unc', src: 'excel', f: { ben_ban: ben, tien: String(tien), tk_nhan: '9' + id } });
  const cs = HSC.checks({ lines, docs: [U('a', 600, 'Công ty TNHH Mẫu Một'), U('b', 300, 'Công ty TNHH Mẫu Hai')], ngay_gn: '2026-11-26' }, { kh: KH });
  const th = cs.filter((x) => /^unc_thieu_/.test(x.key));
  assert.equal(th.length, 1); assert.equal(th[0].sev, 2); assert.match(th[0].title, /Chưa có UNC cho Công ty TNHH Mẫu Ba — bảng kê giải ngân 100 đ/); assert.deepEqual(th[0].refs, ['l3']);
  assert.ok(!cs.some((x) => x.key === 'unc_tong'), 'đã báo theo NCC thì không báo thêm tổng');
  // vượt: lần trước đã GN 700 / HĐ 1.000 → lần này GN 500 > còn 300
  const old = [{ id: 'k0', so_kunn: '1(1).26', ngay_gn: '2026-10-01', lines: [L('o1', 'Công ty TNHH Mẫu Một', '21', '2026-09-01', 1000, 700)] }];
  const cv = HSC.checks({ lines: [L('n1', 'Công ty TNHH Mẫu Một', '21', '2026-09-01', 1000, 500)], docs: [], ngay_gn: '2026-11-26' }, { kh: KH, kunns: old });
  const v = cv.find((x) => /^vuot_/.test(x.key));
  assert.ok(v, 'key vuot_ (không lẫn với trùng)'); assert.equal(v.sev, 3);
  assert.match(v.detail, /Giải ngân 500 đ > còn được giải ngân 300 đ \(vượt 200 đ\); tiền hóa đơn 1,000 đ, đã giải ngân trước 700 đ/);
  const ack = HSC.checks({ lines: [L('n1', 'Công ty TNHH Mẫu Một', '21', '2026-09-01', 1000, 500)], docs: [], ngay_gn: '2026-11-26', ack: { dup_n1: 'đã duyệt' } }, { kh: KH, kunns: old });
  assert.equal(ack.find((x) => x.key === 'vuot_n1').sev, 1, 'lý do bỏ qua cũ (dup_) vẫn giữ');
});

test('chứng từ bổ sung chưa chọn → cần xem (sev 2)', () => {
  const cs = HSC.checks({ lines: [L('l', 'A', '1', '2026-11-01', 1e6, 1e6)], docs: [], ngay_gn: '2026-11-20', bo_sung: [] }, { kh: {}, kunns: [] });
  assert.equal(cs.find((c) => c.key === 'bs_chua').sev, 2);
});
