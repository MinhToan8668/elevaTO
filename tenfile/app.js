// Giao diện: nạp file, bảng kết quả, khung xem trước & đặt tên, quản lý loại báo cáo, đổi tên / tách / ZIP.
'use strict';
const $ = (id) => document.getElementById(id);
const tao = (tag, thuoc = {}, ...con) => { const e = Object.assign(document.createElement(tag), thuoc); e.append(...con.filter((x) => x != null)); return e; };
const DUOI = /\.(pdf|jpe?g|png)$/i;

// ───────── Thiết lập (lưu trên trình duyệt) ─────────
const KHOA = 'tenfile_v3';
const banSao = (r) => ({ id: r.id, ma: r.ma, ten: r.ten, tuKhoa: [...r.tuKhoa], mau: r.mau, nhanSo: [...r.nhanSo], nhanNgay: [...r.nhanNgay], nhanTen: [...r.nhanTen], nhanLc: [...(r.nhanLc || [])], nhanTien: [...(r.nhanTien || [])], bat: r.bat !== false, ...(r.dauHieu ? { dauHieu: r.dauHieu, dangSo: r.dangSo } : {}), ...(r.giuHd ? { giuHd: true } : {}), ...(r.ngayRieng ? { ngayRieng: true } : {}), ...(r.gom ? { gom: r.gom } : {}), ...(r.rieng ? { rieng: true } : {}) });
const macDinh = () => ({ v: 3, loai: MAU.LOAI.map(banSao), cuPhap: [...MAU.CU_PHAP], xoa: [], cach: 'uutien', chung: '', khongDau: false, aiTuDong: false, tuHoc: true, hoc: [], choHoc: [], ban: MAU.BAN });
// Tên viết tắt bản trước tự sinh ("BIÊN BẢN KIỂM KÊ" → BBKK): ai chưa sửa thì đổi sang tên dễ đọc
const tatCu = (t) => TK.boDau(t).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w && !['va', 'cua', 'cho', 'the', 'of', 'and', 've', 'viec'].includes(w)).map((w) => w[0]).join('').toUpperCase().slice(0, 7);
function chuan(d) {                              // kiểm dữ liệu nạp vào (localStorage hoặc file người khác gửi)
  if (!d || ![2, 3].includes(d.v) || !Array.isArray(d.loai)) throw new Error('không phải file thiết lập của tool này');
  const chu = (x, n = 200) => String(x ?? '').slice(0, n), ds = (x) => (Array.isArray(x) ? x : []).map((s) => chu(s)).filter(Boolean).slice(0, 60);
  const o = { v: 3, cuPhap: ds(d.cuPhap), xoa: ds(d.xoa), cach: ['uutien', 'tach', 'ghep'].includes(d.cach) ? d.cach : 'uutien', chung: chu(d.chung), khongDau: !!d.khongDau, aiTuDong: !!d.aiTuDong, tuHoc: d.tuHoc !== false, ban: MAU.BAN, loai: [],
    hoc: (Array.isArray(d.hoc) ? d.hoc : []).filter((h) => h && ['mau', 'nhan', 'tieude', 'loai', 'ten'].includes(h.k) && typeof h.den === 'string').slice(-200).map((h) => ({ k: h.k, id: chu(h.id, 40), o: chu(h.o, 10), tu: chu(h.tu), den: chu(h.den), maTu: chu(h.maTu, 60), maDen: chu(h.maDen, 60) })),
    choHoc: (Array.isArray(d.choHoc) ? d.choHoc : []).filter((h) => h && h.id && h.mau).slice(-50).map((h) => ({ id: chu(h.id, 40), mau: chu(h.mau), ma: chu(h.ma, 60) })) };
  for (const r of d.loai) {
    if (!r || !r.id || o.loai.some((x) => x.id === String(r.id))) continue;
    const g = MAU.LOAI.find((x) => x.id === r.id), m = banSao({ id: chu(r.id, 40), ma: chu(r.ma, 60), ten: chu(r.ten), tuKhoa: ds(r.tuKhoa), mau: chu(r.mau), nhanSo: ds(r.nhanSo), nhanNgay: ds(r.nhanNgay), nhanTen: ds(r.nhanTen), nhanLc: ds(r.nhanLc), nhanTien: ds(r.nhanTien), bat: r.bat !== false, rieng: !g, dauHieu: g?.dauHieu, dangSo: g?.dangSo, gom: g?.gom, giuHd: g?.giuHd, ngayRieng: g?.ngayRieng });
    if (d.v === 2 && g) {                        // nâng cấp loại có sẵn, giữ những gì người dùng đã sửa
      const cu = MAU.CU[g.id]; if (cu && m.ma === cu[0]) m.ma = g.ma; if (cu && m.mau === cu[1]) m.mau = g.mau;
      for (const k of ['tuKhoa', 'nhanSo', 'nhanNgay', 'nhanTen', 'nhanLc', 'nhanTien']) m[k] = [...new Set([...m[k], ...g[k]])];
    } else if (d.v === 2 && m.tuKhoa[0] && m.ma === tatCu(m.tuKhoa[0]) && /^\{loai\}( \{so\})?(\[ \{ngay\}\])?$/.test(m.mau)) {
      if (MAU.LOAI.some((x) => x.tuKhoa.some((k) => BC.gon(k) === BC.gon(m.tuKhoa[0]) || (BC.gon(k).length > 14 && BC.gon(m.tuKhoa[0]).includes(BC.gon(k)))))) continue;   // giờ đã có loại sẵn tốt hơn
      m.ma = BC.tenGon(m.tuKhoa[0]);
    }
    if (d.v === 3 && g && !(d.ban >= MAU.BAN)) for (const k of ['tuKhoa', 'nhanSo', 'nhanNgay', 'nhanTen', 'nhanLc', 'nhanTien']) m[k] = [...new Set([...m[k], ...g[k]])];
    o.loai.push(m);
  }
  if (d.v === 2) for (const c of MAU.CU_PHAP) if (/\{(lc|tien)/.test(c) && !o.cuPhap.includes(c)) o.cuPhap.push(c);
  MAU.LOAI.forEach((r, i) => {                   // loại mới của bản sau: chèn ngay sau loại đứng trước nó trong thư viện
    if (o.loai.some((x) => x.id === r.id) || o.xoa.includes(r.id)) return;
    const t = o.loai.findIndex((x) => x.id === MAU.LOAI[i - 1]?.id); o.loai.splice(t < 0 ? o.loai.length : t + 1, 0, banSao(r));
  });
  return o;
}
let TL;
try { TL = chuan(JSON.parse(localStorage.getItem('tenfile_v3') || localStorage.getItem('tenfile_v2'))); } catch (e) {
  TL = macDinh();
  try { const cu = localStorage.getItem('tenfile_mau'); if (cu) TL.loai[0].mau = cu.includes('{so}') ? cu : cu + ' {so}'; } catch (e2) {}
}
function luuTL() { try { localStorage.setItem(KHOA, JSON.stringify({ ...TL, loai: TL.loai.map(banSao) })); return true; } catch (e) { bao('Trình duyệt không cho lưu thiết lập. Bấm "Xuất thiết lập" để giữ lại.', true); return false; } }
const timLoai = (id) => TL.loai.find((r) => r.id === id);

// ───────── Trạng thái ─────────
let neo = null, muon = false;                    // neo: file đã chọn, để mở đúng thư mục chứa nó ; muon: thư mục chỉ mượn để đổi tên các file chọn lẻ
let files = [], thuMuc = null, tenTM = new Set(), luot = 0, dangChay = false, dangGhi = false, locTT = '';
const NHAN = { cho: 'Chờ đọc', ok: 'Đã khớp', xem: 'Cần xem lại', khong: 'Chưa biết loại', loi: 'Lỗi', tay: 'Bạn đã đặt', xong: 'Đã đổi tên' };
function bao(t, loi) { $('bao').textContent = t; $('bao').className = 'bao' + (loi ? ' loi' : ''); $('bao').hidden = !t; }
$('bao').onclick = () => bao(''); $('bao').title = 'Bấm để đóng';
const moiFile = (file) => ({ file, ten: file.name, laPdf: /\.pdf$/i.test(file.name), N: 0, pages: [], cat: new Set(), noi: new Set(), tay: new Map(), ai: new Map(), cach: '', docs: [{ khoa: 'cho', tt: 'cho', ly: '', gt: {}, chon: false, tu: 1, den: 1 }], tb: null, dang: '', du: false, loi: '' });

// ───────── Đọc file ─────────
let soDangDoc = 0;
async function docFile(may, r, lan) {
  let f; soDangDoc++; r.dungGiua = false;
  try {
    f = await moFile(r.file); r.N = f.soTrang;
    const nho = { goc: 0 }, dang = new Map(), dau = TL.loai.find((x) => x.bat)?.id;
    const lay = (n) => { if (r.pages[n] && !r.pages[n].chiAI) return Promise.resolve(r.pages[n]); if (!dang.has(n)) { const h = docTrang(may, f, n, nho, TL.loai, { nhanh: r.N > 2 && !hetTrang() }); h.catch(() => {}); dang.set(n, h); } return dang.get(n); };
    const hetTrang = () => (r.cach || TL.cach) !== 'uutien';
    for (let n = 1; n <= r.N; n++) {
      if (lan !== luot) break;
      r.dang = `Đang đọc trang ${n}/${r.N}`; hen();
      // máy còn rảnh thì đọc trước vài trang
      const xa = Math.min(5, Math.max(1, Math.ceil((SO_VIET + 1) / Math.max(1, soDangDoc))));
      for (let j = 1; j < xa && n + j <= r.N; j++) lay(n + j);
      const p = await lay(n); r.pages[n] = p;
      if (p.tk?.chac && !hetTrang() && dau === 'tkhq') break;
      // Tờ khai in "1/52": đọc trang cuối, đúng số tờ khai đó thì bỏ qua các trang giữa
      if (p.tk?.chac && p.st && p.st.n - p.st.k >= 2) {
        const cuoi = Math.min(r.N, n + p.st.n - p.st.k);
        if (cuoi - n >= 2) {
          const q = await lay(cuoi), kn = q.st && q.st.n === p.st.n && q.st.k === p.st.k + cuoi - n;
          if (kn && (!q.tk?.so || q.tk.so === p.tk.so)) { for (let j = n + 1; j < cuoi; j++) r.pages[j] ||= { n: j, bo: true, goc: nho.goc, lines: [] }; r.pages[cuoi] = q; n = cuoi; }
        }
      }
    }
    await Promise.allSettled(dang.values());
    if (lan === luot) { r.dang = 'Đang đọc số, ngày, số tiền'; hen(); await Promise.all(canDocSau(r).map((p) => docSau(may, f, p, TL.loai))); await docTongFile(may, f, r); }
    if (lan === luot) r.du = Array.from({ length: r.N }, (_, i) => r.pages[i + 1]).every((p) => p && !p.chiAI);
    if (lan === luot) r.xongDoc = true;
  } catch (e) { r.loi = e?.name === 'PasswordException' ? 'PDF có mật khẩu' : 'Không mở được file: ' + (e?.message || e); r.xongDoc = true; }
  finally { soDangDoc--; try { await f?.dong(); } catch (e) {} r.dang = ''; if (files.includes(r)) { chot(r); hen(); } }
}
const thuTu = (r, s) => { const i = TL.loai.findIndex((l) => l.id === (r.tay.get(s.khoa || String(s.tu))?.loai || (timLoai(r.ai.get(s.khoa || String(s.tu))?.loai)?.bat ? r.ai.get(s.khoa || String(s.tu)).loai : s.id))); return i < 0 ? (s.tieuDe ? (s.tu === 1 && BC.laTieuDe(s.tieuDe) ? Math.max(TL.loai.findIndex((l) => l.id === 'tkhq'), TL.loai.findIndex((l) => l.gom && l.bat)) + 0.5 : 900) : 999) : i; };   // trang 1 có tiêu đề rõ mà chưa thuộc loại nào: vẫn là báo cáo chính, chỉ thua tờ khai và bộ chứng từ
// Trong file nhiều chứng từ, chỉ những trang này cần đọc sâu để đặt tên
function canDocSau(r) {
  const ps = r.pages.filter(Boolean); if (!ps.length) return [];
  const ds = BC.chiaBaoCao(ps, TL.loai, r.cat, r.noi); let can = ds;
  if ((r.cach || TL.cach) === 'uutien' && ds.length) {
    const chinh = [...ds].sort((a, b) => thuTu(r, a) - thuTu(r, b) || a.tu - b.tu)[0], g = TL.loai.find((l) => l.gom && l.bat), them = g && new Set(ds.filter((d) => g.gom.them.includes(d.id)).map((d) => d.id));
    can = g && TL.loai.indexOf(g) < thuTu(r, chinh) + (chinh.id === g.gom.can ? 1 : 0) && ds.some((d) => d.id === g.gom.can) && them.size >= g.gom.it ? ds.filter((d) => d.id === g.gom.can || g.gom.them.includes(d.id)) : [chinh];
  }
  return can.map((d) => d.dau).filter((p) => p?.chua);
}
// Invoice nhiều trang mà trang đầu không có dòng tổng: dò từ trang cuối của invoice ngược lên
async function docTongFile(may, f, r) {
  const ps = r.pages.filter(Boolean); if (!ps.length) return; const loai = timLoai('inv'); if (!loai) return;
  await Promise.all(BC.chiaBaoCao(ps, TL.loai, r.cat, r.noi).filter((d) => d.id === 'inv' && d.den > d.tu && !d.dau.chua).map(async (d) => {
    for (let n = d.den, i = 0; n > d.tu && i < 5; n--, i++) { const p = r.pages[n]; if (p?.lines && !p.bo && !p.trong && await docTong(may, f, p, TL.loai)) break; }
  }));
}
// Sau khi đổi loại / cú pháp: báo cáo nào còn thiếu giá trị mà trang chưa đọc hết thì đọc nốt
async function docNot() {
  const ds = files.filter((r) => !r.loi && r.xongDoc && r.docs.some((d) => d.loai && !d.bo && !['xong', 'tay'].includes(d.tt) && d.dau?.lines?.length && (d.dau.chua || (d.dau.toi < 1 && BC.dungTen(d.mau, { ...d.gt, stt: 1 }).thieu.length))));
  if (!ds.length || dangChay) return; const lan = luot, may = await taoMay();
  await Promise.all(ds.map(async (r) => { let f; try { f = await moFile(r.file); for (const d of r.docs) if (d.dau?.lines?.length) await docSau(may, f, d.dau, TL.loai); } catch (e) { /* giữ kết quả cũ */ } finally { try { await f?.dong(); } catch (e) {} } }));
  if (lan === luot) tinhLai();
}
let batDau = 0;
async function chay(ds) {
  const lan = ++luot; dangChay = true; batDau = performance.now(); capNhat();
  try {
    const may = await taoMay(); let i = 0;
    await Promise.all(Array.from({ length: SO_VIET + 1 }, async () => { while (i < ds.length && lan === luot) await docFile(may, ds[i++], lan); }));
  } catch (e) { bao('Không khởi động được máy đọc chữ: ' + (e?.message || e), true); }
  if (lan === luot) { dangChay = false; window.giay = (performance.now() - batDau) / 1000; capNhat(); if (TL.aiTuDong && AI.keys().length) nhoAI(canAI()); }
}

// ───────── Từ các trang đã đọc → danh sách báo cáo trong file ─────────
const tenSo = (g) => ({ so: g.so?.v, ngay: g.ngay?.v, ky: g.ky?.v, ten: g.ten?.v, mst: g.mst?.v, lc: g.lc?.v, tien: g.tien?.v });
const COT = ['so', 'ngay', 'ky', 'ten', 'lc', 'tien'];
// Số tiền, số LC trong tên file cũ. Chỉ dùng khi tìm được đúng một số tiền rõ ràng, tránh lấy nhầm ngày "05.12"
function tuTenCu(ten) {
  const t = ten.replace(DUOI, ''), D = '(USD|EUR|JPY|CNY|RMB|VND|GBP)', SO = '(\\d{1,3}(?:[.,]\\d{3})+(?:[.,]\\d{1,2})?|\\d{4,9}[.,]\\d{2})(?![\\d])', m = new Map();
  for (const re of [new RegExp(D + '\\s?' + SO, 'gi'), new RegExp('(?<![\\d.,])' + SO + '\\s?' + D, 'gi')]) for (const x of t.matchAll(re)) { const v = BC.docTien(x[0]); if (v && v.tt) m.set(v.tt + v.so, v); }
  return { tien: m.size === 1 ? [...m.values()][0] : null, lc: (/\bL\/?C\s*(?:số|so|no\.?)?\s*([0-9][0-9A-Z]{7,})/iu.exec(t) || [])[1] };
}
const bangTien = (a, b) => !!a && !!b && (a.tt === b.tt || !a.tt || !b.tt) && Math.abs(a.so - b.so) < 0.005;
const daKiem = (x) => !!x && x.ws.every((w) => w.kt || !/\d/.test(w.t));
function giaTri(r, d) {                          // giá trị đọc được + phần người dùng sửa tay
  const loai = d.loai, g = d.dau?.lines ? BC.layGiaTri(d.dau, loai || (d.tieuDe ? BC.goiY(d.tieuDe, null) : null)) : {}, t = r.tay.get(d.khoa) || {};
  if (loai?.id === 'inv') {                       // invoice nhiều trang: tổng ở trang sau; trang đầu ghi khác thì để người dùng xem
    const p = r.pages.filter((x) => x && x.n > d.tu && x.n <= d.den && x.tong).at(-1);
    if (p && (!g.tien || g.tien.ngo)) g.tien = p.tong; else if (p && Math.abs(p.tong.v.so - g.tien.v.so) > 0.005) g.tien = { ...p.tong, ngo: 'Dòng tổng các trang khác nhau' };
  }
  const o = { ...tenSo(g) }; if (g.tien?.sai) o.tien = undefined; for (const k of COT) if (t[k] !== undefined) o[k] = t[k];
  return { g, o };
}
const tenDaSua = (v) => { const g = v && BC.gon(v); return g ? TL.hoc.findLast((h) => h.k === 'ten' && BC.gon(h.tu) === g)?.den : ''; };   // chỉ khi đọc ra y hệt lần trước
const suaTayCo = (t) => COT.some((k) => t[k] !== undefined);
// ───────── Kết quả AI: giá trị nào máy cũng đọc thấy trên trang thì mới coi là chắc ─────────
const dongCua = (r, s) => r.pages.filter((p) => p && p.n >= s.tu && p.n <= s.den).flatMap((p) => [...(p.lines || []), ...(p.het || [])]);
function khopAI(r, s, k, v) {
  const L = dongCua(r, s);
  if (k === 'tien') { const ds = L.flatMap((l) => BC.tienTrong(l)); return ds.some((t) => bangTien(t.v, v) && !t.ngo) && (!v.tt || ds.some((t) => t.v.tt === v.tt) || L.some((l) => l.ws.some((w) => BC.maTien(w.t) === v.tt))); }   // loại tiền cũng phải có trên trang
  if (k === 'ngay') return L.some((l) => l.ws.some((w, i) => /\d/.test(w.t) && (() => { const n = BC.docNgay(l.ws.slice(Math.max(0, i - 1), i + 9).map((x) => x.t).join(' ')); return n && ngayChu(n) === ngayChu(v); })()));
  if (k === 'ky') return BC.docKy(L.map(BC.chuDong).join('\n')) === v;
  if (k === 'ten') { const g = BC.gon(v); return L.some((l, i) => BC.timGan(g, BC.gon(BC.chuDong(l) + ' ' + (L[i + 1] ? BC.chuDong(L[i + 1]) : '')))); }
  const m = BC.khoaSo(v); return L.some((l) => l.ws.some((w, i) => { let t = ''; for (let j = i; j < l.ws.length && j < i + 5; j++) { t += l.ws[j].t; if (BC.khoaSo(t) === m || BC.khoaSo(t.replace(/^[^:]*:/, '')) === m) return true; } return false; }));
}
function chotDoan(r, s) {                        // 1 đoạn trang → loại, giá trị, tên gốc, độ chắc
  const t = r.tay.get(s.khoa) || {}, ai = r.ai.get(s.khoa);
  // Tiêu đề in trên trang quyết định loại. AI chọn loại mà tiêu đề nó chép lại là loại khác thì theo tiêu đề
  const theo = !t.loai && ai?.tieuDe && ai.loai !== s.id ? BC.loaiTheoTieuDe(ai.tieuDe, TL.loai) : '', chonAI = !t.loai && timLoai(theo || ai?.loai), khacTD = !!chonAI && !theo && chonAI.id !== s.id && !!ai.tieuDe && BC.khacViec(ai.tieuDe, chonAI);
  const laAI = chonAI && chonAI.bat && !khacTD ? chonAI : null, loai = t.loai ? timLoai(t.loai) : laAI || timLoai(s.id);
  const d = { ...s, tieuDe: !loai && ai?.tieuDe || s.tieuDe, loai, tt: 'ok', ly: '' }, { g, o } = giaTri(r, d), coAI = (k) => ai?.[k] !== undefined && t[k] === undefined;
  if (ai) for (const k of COT) if (coAI(k)) o[k] = ai[k];
  const tenSua = t.ten === undefined && tenDaSua(o.ten); if (tenSua) o.ten = tenSua;
  const y = loai ? null : ai && (ai.tieuDe || ai.tenLoai) ? { ...BC.goiY(ai.tieuDe || ai.tenLoai, { so: o.so && (g.so || {}), lc: o.lc, tien: o.tien, ngay: o.ngay }), ...(ai.tenLoai && !khacTD ? { ten: ai.tenLoai } : {}), ...(ai.vietTat && !khacTD ? { ma: ai.vietTat } : {}) } : s.tieuDe ? BC.goiY(s.tieuDe, g) : null, l = loai || y;
  d.goiY = y; d.gt = { ...o, loai: l?.ma, tenloai: l?.ten, goc: r.ten.replace(/\.[^.]+$/, ''), trang: s.tu === s.den ? String(s.tu) : `${s.tu}-${s.den}` };
  d.mau = t.mau || (loai && TL.chung) || l?.mau || ''; d.doc = g; d.them = [];
  if (!l) { d.tt = 'khong'; d.ly = 'Không thấy tiêu đề quen, mở xem để đặt tên'; return d; }
  if (y) { d.tt = 'khong'; d.ly = ai ? `AI đọc: ${khacTD ? ai.tieuDe : ai.tenLoai || ai.tieuDe}. Mở xem và bấm Lưu để tool nhớ loại này` : `Tiêu đề: ${s.tieuDe}`; return d; }
  if (t.xacNhan) { d.tt = 'tay'; return d; }      // đã bấm Lưu trong khung xem
  const dung = BC.dungTen(d.mau, { ...d.gt, stt: 1 }).dung, co = (k) => dung.includes(k) && t[k] === undefined, lo = [];   // ô nào người dùng đã sửa thì không nghi nữa
  const chuGT = (k, v) => (k === 'tien' ? BC.chuTien(v) : k === 'ngay' ? ngayChu(v) : v), giong = (k, a, b) => (k === 'tien' ? bangTien(a, b) : k === 'ngay' ? ngayChu(a) === ngayChu(b) : BC.khoaSo(String(a)) === BC.khoaSo(String(b)));
  const chuaDoi = (k, ten) => {
    const x = g[k], chac = x && !x.ngo && !x.sai && (k === 'ten' || daKiem(x));
    if (k === 'ngay' && loai.ngayRieng && !g.ngay) lo.push('Ngày do AI đọc, có thể là chữ viết tay');
    else if (k === 'ten' && g.ten && !BC.timGan(BC.gon(g.ten.v), BC.gon(ai.ten)) && !BC.timGan(BC.gon(ai.ten), BC.gon(g.ten.v))) lo.push(`Tên công ty: AI đọc ${ai.ten}, máy đọc ${g.ten.v}`);
    else if (k !== 'ten' && chac && !giong(k, x.v, ai[k])) lo.push(`${ten}: AI đọc ${chuGT(k, ai[k])}, máy đọc ${chuGT(k, x.v)}`);       // đúng chữ số nhưng khác ô: không đoán hộ
    else if (k === 'so' && g.mst && BC.khoaSo(ai.so) === BC.khoaSo(g.mst.v)) lo.push('Số AI đọc trùng mã số thuế');
    else if (!khopAI(r, s, k, ai[k])) lo.push(`${ten} do AI đọc, máy chưa đối chiếu được`);
  };
  const xet = (k, ten, x) => { if (co(k) && coAI(k)) { chuaDoi(k, ten); return; } if (!co(k) || !x) return; if (!daKiem(x)) lo.push(`${ten} đọc 2 lần chưa khớp`); else if (x.ngo) lo.push(x.ngo); };
  if (loai.id === 'tkhq' && t.so === undefined) {
    const k = TK.chotFile(r.pages.filter((p) => p && p.tk && p.n >= s.tu && p.n <= s.den).map((p) => ({ ...p.tk, trang: p.n })), false);
    if (k.so[0]) d.gt.so = k.so[0];
    if (k.tt === 'ok') d.ly = k.ly; else if (!(ai?.so && k.so[0] === ai.so)) { if (coAI('so') && /^[13]\d{11}$/.test(ai.so)) { d.gt.so = ai.so; chuaDoi('so', 'Số'); } else lo.push(k.ly); }
  } else if (loai.id !== 'tkhq') {
    if (laAI && laAI.id !== s.id && s.id && s.khop >= 0.88) lo.push(`AI nhận là ${laAI.ten}, máy đọc tiêu đề ra ${timLoai(s.id)?.ten}`);
    else if (laAI) { if (laAI.id !== s.id && !theo) lo.push(ai.tieuDe ? `Tiêu đề in là "${ai.tieuDe}", xem có đúng loại ${laAI.ma} không` : 'Loại do AI nhận, trang không có tiêu đề'); else if (laAI.id !== s.id && !dongCua(r, s).some((x) => BC.timGan(BC.gon(ai.tieuDe).slice(0, 60), BC.gon(BC.chuDong(x))))) lo.push('Loại do AI nhận, máy không thấy tiêu đề này'); }
    else if (s.khop < 0.88 && !t.loai && !suaTayCo(t)) lo.push('Tiêu đề đọc chưa rõ');
    xet('so', 'Số', g.so);
    d.ly = ['so', 'lc', 'tien'].some((k) => dung.includes(k)) ? 'Số đọc 2 lần khớp nhau' : 'Đúng tiêu đề';
  }
  xet('lc', 'Số LC', g.lc); xet('tien', 'Số tiền', g.tien); if (co('tien') && d.gt.tien && !d.gt.tien.tt) lo.push('Không rõ loại tiền');
  if (['ngay', 'thang', 'nam'].some((k) => dung.includes(k)) && t.ngay === undefined && coAI('ngay')) chuaDoi('ngay', 'Ngày');
  else if (['ngay', 'thang', 'nam'].some((k) => dung.includes(k)) && t.ngay === undefined && g.ngay) { if (!daKiem(g.ngay)) lo.push('Ngày đọc 2 lần chưa khớp'); else if (g.ngay.ngo) lo.push(g.ngay.ngo); }
  xet('ky', 'Kỳ báo cáo', g.ky);
  if (co('ten') && coAI('ten')) chuaDoi('ten', 'Tên công ty'); else if (co('ten') && !tenSua && g.ten && g.ten.ws.reduce((a, w) => a + w.c, 0) / g.ten.ws.length < 82) lo.push('Tên công ty đọc chưa rõ');
  if (/\{tien/.test(d.mau) && !d.gt.tien) { if ((loai.id === 'inv' || g.tien?.sai) && t.tien === undefined) lo.push(g.tien?.ngo || 'Không thấy số tiền'); else d.them.push('Không thấy số tiền'); }   // invoice luôn có số tiền
  if (/\{lc/.test(d.mau) && !d.gt.lc) { if (g.lcMat) lo.push('Có ô số LC nhưng chưa đọc được'); else d.them.push('Không thấy số LC'); }
  if (loai.ngayRieng && /\{ngay/.test(d.mau) && !d.gt.ngay && !t.xacNhan) lo.push('Chưa đọc được ngày, có thể là chữ viết tay');
  if (ai && !lo.length) d.ly = 'AI và máy đọc khớp nhau';
  d.lo = lo.map((x) => x.replace(/, so lại với ảnh/g, ''));
  if (lo.length) { d.tt = 'xem'; d.ly = d.lo.join('. ') + ', so lại với ảnh'; } else if (t.loai || suaTayCo(t) || t.mau) { d.tt = 'tay'; d.ly = ''; }
  return d;
}
// Tên file cũ do người dùng đặt thường đã có số tiền, số LC: dùng để điền chỗ trống và đối chiếu
function theoTenCu(r, d) {
  if (!d.loai || r.tay.get(d.khoa)?.xacNhan || !/\{(tien|lc)/.test(d.mau)) return;
  const c = tuTenCu(r.ten), t = r.tay.get(d.khoa) || {}; if (t.tien !== undefined) c.tien = null; if (t.lc !== undefined) c.lc = '';
  if (c.tien && /\{tien/.test(d.mau)) {
    if (!d.gt.tien) { d.gt.tien = c.tien; d.them = d.them.filter((x) => x !== 'Không thấy số tiền'); d.them.push('Số tiền lấy từ tên file cũ'); if (d.lo?.some((x) => /^(Không|Chưa) thấy .*(số tiền|dòng tổng)/.test(x))) { d.lo = d.lo.filter((x) => !/^(Không|Chưa) thấy .*(số tiền|dòng tổng)/.test(x)); if (d.lo.length) d.ly = d.lo.join('. ') + ', so lại với ảnh'; else { d.tt = 'ok'; d.ly = 'Số đọc 2 lần khớp nhau'; } } }
    else if (!bangTien(c.tien, d.gt.tien)) { (d.lo ||= []).push(`Tên file cũ ghi ${BC.chuTien(c.tien)}, trên trang đọc ra ${BC.chuTien(d.gt.tien)}`); d.tt = 'xem'; d.ly = d.lo.join('. '); }
  }
  if (c.lc && !d.gt.lc && /\{lc/.test(d.mau)) { d.gt.lc = c.lc; d.them = d.them.filter((x) => x !== 'Không thấy số LC'); d.them.push('Số LC lấy từ tên file cũ'); if (d.lo?.includes('Có ô số LC nhưng chưa đọc được')) { d.lo = d.lo.filter((x) => x !== 'Có ô số LC nhưng chưa đọc được'); if (d.lo.length) d.ly = d.lo.join('. ') + ', so lại với ảnh'; else { d.tt = 'ok'; d.ly = 'Số đọc 2 lần khớp nhau'; } } }
}
function lapBo(r, ds) {                          // file là bộ chứng từ LC → 1 báo cáo "bộ" thay cho từng chứng từ lẻ
  const loai = TL.loai.find((l) => l.gom && l.bat); if (r.tay.get('bo')?.boBo) return null; const b = loai && (() => { const chac = (d) => d.gt.lc && d.doc?.lc?.v === d.gt.lc && d.doc.lc.ws.every((w) => w.kt), co = ds.some(chac); return BC.timBo(ds.map((d) => ({ id: d.loai?.id, tu: d.tu, so: d.gt.so, lc: !co || chac(d) ? d.gt.lc : '', tien: d.gt.tien })), loai); })(); if (!b) return null;
  const t = r.tay.get('bo') || {}, inv = ds.find((d) => d.loai?.id === loai.gom.can), g = inv.doc || {}, o = { lc: b.lc, tien: b.tien, ngay: g.ngay?.v, ten: tenDaSua(g.ten?.v) || g.ten?.v, so: g.so?.v, ky: g.ky?.v }; const ai = r.ai.get('bo') || {}, khopBo = (k) => ai[k] !== undefined && t[k] === undefined && khopAI(r, { tu: 1, den: r.N }, k, ai[k]);
  for (const k of ['lc', 'tien', 'so', 'ngay']) if (ai[k] !== undefined) o[k] = ai[k];
  for (const k of COT) if (t[k] !== undefined) o[k] = t[k];
  const d = { ...inv, khoa: 'bo', bo: true, id: loai.id, loai, tieuDe: '', doc: g, them: [], gt: { ...o, loai: loai.ma, tenloai: loai.ten, goc: r.ten.replace(/\.[^.]+$/, ''), trang: `1-${r.N}` }, mau: t.mau || TL.chung || loai.mau };
  const dung = BC.dungTen(d.mau, { ...d.gt, stt: 1 }).dung, co = (k) => dung.includes(k) && t[k] === undefined && ai[k] === undefined, lo = [], invs = ds.filter((x) => x.loai?.id === loai.gom.can);
  if (co('lc') || co('tien')) lo.push(...b.lo.filter((x) => /LC/.test(x) ? co('lc') : co('tien')));
  if (co('lc') && !ds.some((x) => x.gt.lc === b.lc && x.doc?.lc?.v === b.lc && daKiem(x.doc.lc))) lo.push('Số LC đọc 2 lần chưa khớp'); else if (co('lc')) { const n = ds.filter((x) => x.gt.lc === b.lc && x.doc?.lc).every((x) => x.doc.lc.ngo) && ds.find((x) => x.doc?.lc?.ngo)?.doc.lc.ngo; if (n) lo.push(n); }
  if (co('tien') && b.tien && !b.khopDoi) {       // hối phiếu / thư gửi chứng từ cùng số tiền thì khỏi nghi
    if (invs.some((x) => x.doc?.tien && !daKiem(x.doc.tien))) lo.push('Số tiền đọc 2 lần chưa khớp');
    const n = invs.map((x) => (r.tay.get(x.khoa)?.tien === undefined ? x.doc?.tien?.ngo : '')).find(Boolean); if (n) lo.push(n);
  }
  if (co('tien') && b.tien && !b.tien.tt) lo.push('Không rõ loại tiền');
  if (co('tien') && invs.some((x) => r.ai.get(x.khoa)?.tien && r.tay.get(x.khoa)?.tien === undefined && x.tt === 'xem')) lo.push('Số tiền của một invoice do AI đọc còn chờ xem');
  if (/\{tien/.test(d.mau) && !d.gt.tien) d.them.push('Không thấy số tiền');
  for (const [k, ten] of [['so', 'Số invoice'], ['ngay', 'Ngày'], ['ky', 'Kỳ báo cáo']]) if (co(k) && g[k]) { if (!daKiem(g[k])) lo.push(`${ten} đọc 2 lần chưa khớp`); else if (g[k].ngo) lo.push(g[k].ngo); }
  for (const [k, ten] of [['lc', 'Số LC'], ['tien', 'Số tiền'], ['so', 'Số invoice'], ['ngay', 'Ngày']]) if (dung.includes(k) && t[k] === undefined && ai[k] !== undefined && !khopBo(k)) lo.push(`${ten} do AI đọc, máy chưa đối chiếu được`);
  if (dung.includes('tien') && t.tien === undefined && ai.tien && b.tien && !bangTien(ai.tien, b.tien)) lo.push(`AI đọc ${BC.chuTien(ai.tien)}, tổng các invoice là ${BC.chuTien(b.tien)}`);
  d.lo = lo;
  if (t.xacNhan) { d.tt = 'tay'; d.ly = ''; } else if (lo.length) { d.tt = 'xem'; d.ly = lo.join('. '); } else if (suaTayCo(t) || t.mau) { d.tt = 'tay'; d.ly = ''; } else { d.tt = 'ok'; d.ly = b.khopDoi ? 'Số tiền invoice khớp với số tiền đòi' : 'Số LC và số tiền đọc 2 lần khớp nhau'; }
  return d;
}
function chot(r) {
  if (dangGhi) { r.hoan = true; return; }          // đang ghi file: không được đổi cách chia, tính lại sau khi ghi xong
  r.moiChot = true;
  if (r.docs.some((d) => d.tt === 'xong')) {      // đã ghi một phần: giữ nguyên cách chia, chỉ tính lại phần còn lại
    if (r.docs.length > 1) r.docs = r.docs.map((d) => { if (d.tt === 'xong') return d; const m = chotDoan(r, { tu: d.tu, den: d.den, dau: d.dau, id: d.dau ? BC.phanLoai(d.dau, TL.loai).id : '', khop: d.khop ?? 1, tieuDe: d.tieuDe, khoa: d.khoa }); ganTay(r, m, d);
      if (r.dungGiua && !m.tenTay) { const ly = `Đã dừng, mới đọc ${r.pages.filter(Boolean).at(-1).n}/${r.N} trang`; m.tt = 'xem'; m.chon = d.tt === 'xem' && d.chon; m.ly = ly; (m.lo ||= []).push(ly); }
      return m; });
    return;
  }
  const cu = new Map(r.docs.map((d) => [d.khoa, d]));
  if (r.loi) { const c = r.docs[0], t = r.tay.get('1')?.tenMoi; r.docs = [{ khoa: '1', tt: 'loi', ly: r.loi, gt: {}, tu: 1, den: 1, tenTay: t, chon: !!t && (c?.tt === 'loi' ? c.chon : true) }]; r.doan = []; return; }
  if (!r.xongDoc) return;
  const ps = r.pages.filter(Boolean); if (!ps.length) return;
  const cach = r.cach || TL.cach;
  const doan = BC.chiaBaoCao(ps, TL.loai, r.cat, r.noi).map((s) => ({ ...s, khoa: String(s.tu) }));
  const docToi = ps.at(-1).n; doan.at(-1).den = r.dungGiua ? docToi : r.N; r.doan = doan;
  if (cach === 'tach' && r.laPdf && doan.length > 1) r.docs = doan.map((s) => chotDoan(r, s));
  else {
    // tờ khai chưa chắc thì vẫn hơn loại khác; còn lại theo thứ tự ưu tiên người dùng xếp
    const hang = (s) => thuTu(r, s);
    const ds = doan.map((s) => chotDoan(r, s)), bo = cach === 'uutien' && r.du ? lapBo(r, ds) : null, chinh = [...ds, ...(bo ? [bo] : [])].sort((a, b) => (a.bo ? TL.loai.indexOf(a.loai) : hang(a)) - (b.bo ? TL.loai.indexOf(b.loai) : hang(b)) || a.tu - b.tu)[0];
    const biet = ds.filter((d) => d.loai);
    if (cach === 'ghep' && biet.length > 1) {
      const m = new Map(); for (const d of biet) { const k = d.loai.id; if (!m.has(k)) m.set(k, []); m.get(k).push(d); }
      const lap = [...m.values()].find((x) => x.length > 1 && ['tien', 'lc', 'ngay', 'ky'].some((k) => new RegExp(`\\{${k}`).test(x[0].mau) && new Set(x.map((d) => JSON.stringify(d.gt[k] ?? ''))).size > 1));
      const xau = ds.find((d) => d.tt === 'khong') || biet.find((d) => d.tt === 'xem') || (lap && { tu: lap[0].tu, ly: `có ${lap.length} ${lap[0].loai.ma} khác số tiền hoặc ngày, tên chỉ lấy của bản đầu` });
      r.docs = [{ ...chinh, ghep: [...m.values()], lo: xau ? [`Trang ${xau.tu}: ${xau.ly.replace(', so lại với ảnh', '')}`] : [], tt: xau ? 'xem' : 'ok', ly: xau ? `Trang ${xau.tu}: ${xau.ly}` : `Ghép ${biet.length} báo cáo` }];
    } else {
      const khac = [...new Set(ds.filter((d) => d !== chinh).map((d) => d.loai?.ma || 'chưa rõ'))].filter((x) => x !== 'chưa rõ');
      if (khac.length && r.du) chinh.them.push(chinh.bo ? `Gồm ${khac.join(', ')}` : `File còn có ${khac.join(', ')}`);
      r.docs = [chinh];
    }
    theoTenCu(r, r.docs[0]);
    Object.assign(r.docs[0], { tu0: r.docs[0].bo ? 0 : r.docs[0].tu, tu: 1, den: r.N });
  }
  for (const d of r.docs) { ganTay(r, d, cu.get(d.khoa)); if (r.dungGiua && !d.tenTay && !r.tay.get(d.khoa)?.xacNhan) { d.tt = 'xem'; d.chon = false; d.ly = `Đã dừng, mới đọc ${docToi}/${r.N} trang`; (d.lo ||= []).push(d.ly); } }
}
function ganTay(r, d, c) {                       // tên gõ tay + giữ lựa chọn tích / bỏ tích
  const t = r.tay.get(d.khoa) || {}; d.tenTay = t.tenMoi; if (t.tenMoi) { d.tt = 'tay'; d.ly = ''; }
  d.chon = c && c.tt === d.tt && c.khoa !== 'cho' ? c.chon : ['ok', 'tay'].includes(d.tt); if (c && c.khoa !== 'cho') { d.chonCu = c.chon; d.ttCu = c.tt; } return d;
}

// ───────── Tên mới ─────────
const hetDocs = () => files.flatMap((r) => r.docs.map((d) => [r, d]));
const boDauTen = (t) => TL.khongDau ? t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D') : t;
function tenCua(d, stt) { const x = tenGoc(d, stt); return d.tenTay ? x : { ...x, ten: boDauTen(x.ten) }; }
function tenGoc(d, stt) {
  if (d.tenTay) return { ten: d.tenTay, thieu: [] };
  if (!d.mau) return { ten: '', thieu: [] };
  if (!d.ghep) return BC.dungTen(d.mau, { ...d.gt, stt });
  const thieu = [], ten = d.ghep.map((ds) => { const sos = [...new Set(ds.map((x) => x.gt.so).filter(Boolean))], x = BC.dungTen(ds[0].mau, { ...ds[0].gt, so: sos.join(', '), stt }); thieu.push(...x.thieu); return x.ten; });
  return { ten: ten.join(' + ').slice(0, 170), thieu };
}
// Vận đơn nộp bổ sung: cùng số vận đơn với một bộ chứng từ / invoice trong lô thì lấy số tiền (vận đơn không ghi giá trị) và số LC của bộ đó.
// Chạy lại từ đầu mỗi lần (vận đơn được chốt lại trước), nên sửa bên bộ thì vận đơn đổi theo. Bộ chưa chắc thì vận đơn cũng "Cần xem lại".
function theoBill() {
  for (const r of files) if (r.docs.some((d) => d.loai?.id === 'bl' && d.muon && d.tt !== 'xong')) { const cu = new Map(r.docs.map((d) => [d.khoa, d.chon])); const giu = new Map(r.docs.map((d) => [d.khoa, d.tt])); chot(r); r.moiChot = false; for (const d of r.docs) { d.chonCu = cu.get(d.khoa); d.ttCu = giu.get(d.khoa); } }
  const m = new Map();
  for (const r of files) {
    const ds = (r.doan || []).map((s) => chotDoan(r, s)), bo = r.docs.find((d) => d.bo), inv = ds.filter((d) => d.loai?.id === 'inv'), i = inv.length === 1 ? inv[0] : null; if (!bo && !i) continue;
    const tuBo = bo && ['ok', 'tay'].includes(bo.tt), tien = bo ? bo.gt.tien : i.gt.tien, lc = bo ? bo.gt.lc : i.gt.lc;
    const tienChac = bo ? tuBo : i.tt === 'tay' || (daKiem(i.doc?.tien) && !i.doc.tien.ngo && !!i.gt.tien?.tt && bangTien(i.gt.tien, i.doc.tien.v)), lcChac = bo ? tuBo : i.tt === 'tay' || (daKiem(i.doc?.lc) && i.doc.lc.v === i.gt.lc);
    for (const d of ds) if (d.loai?.id === 'bl' && d.gt.so) { const k = BC.khoaSo(d.gt.so), c = m.get(k); m.set(k, c && c.r !== r && !(bangTien(c.tien, tien) && c.lc === lc) ? { lech: true } : { r, tien, lc, tienChac, lcChac }); }
  }
  for (const [r, d] of hetDocs()) {
    if (d.loai?.id !== 'bl' || !d.gt.so || d.tt === 'xong' || d.tenTay) continue;
    const x = m.get(BC.khoaSo(d.gt.so)), t = r.tay.get(d.khoa) || {}; if (!x || x.lech) continue; const lay = [], bo = (re) => { d.lo = (d.lo || []).filter((y) => !re.test(y)); d.them = d.them.filter((y) => !re.test(y)); };
    if (/\{tien/.test(d.mau) && !d.gt.tien && t.tien === undefined && x.tien) { d.gt.tien = x.tien; bo(/^Không thấy số tiền/); lay.push('Số tiền'); if (!x.tienChac) (d.lo ||= []).push('Số tiền của bộ cùng số vận đơn chưa chắc'); }
    if (/\{lc/.test(d.mau) && x.lc && x.lcChac && t.lc === undefined && !daKiem(d.doc?.lc)) { d.gt.lc = x.lc; bo(/^(Có ô |Không thấy )?số LC/i); lay.push('Số LC'); }
    if (!lay.length) continue;
    d.muon = true; if (x.r !== r) d.them.push(`${lay.join(' và ')} lấy từ bộ có cùng số vận đơn: ${x.r.ten}`);
    if (d.tt !== 'tay' || d.lo.length) { d.tt = d.lo.length ? 'xem' : 'ok'; d.ly = d.lo.length ? d.lo.join('. ') + ', so lại với ảnh' : 'Số vận đơn đọc 2 lần khớp nhau'; }
    d.chon = d.ttCu === d.tt && d.chonCu !== undefined ? d.chonCu : ['ok', 'tay'].includes(d.tt);
  }
}
function tinhTen() {
  if (dangGhi) return;                             // đang ghi file: tên đã hiện trên bảng thế nào thì ghi đúng vậy
  if (files.some((r) => r.moiChot)) { files.forEach((r) => { r.moiChot = false; }); theoBill(); }
  // tên đã có trong thư mục (hoặc của các file đang nạp) thì tránh; tên đã cấp cho dòng trước thì không ai được dùng lại
  const daCo = new Set(thuMuc ? tenTM : files.map((r) => r.ten.toLowerCase())), cap = new Set(); let stt = 0;
  for (const [, d] of hetDocs()) if (d.tt === 'xong') cap.add(d.moi.toLowerCase());
  const dat = (goc, ten) => { let t = BC.tranhTrung(goc, ten, daCo); if (cap.has(t.toLowerCase())) t = BC.tranhTrung(goc, '\u0000' + (/\.[^.]+$/.exec(ten) || [''])[0], new Set([...daCo, ...cap])); cap.add(t.toLowerCase()); return t; };
  for (const [r, d] of hetDocs()) {
    if (d.tt === 'xong') { ++stt; continue; }
    if (['cho', 'loi'].includes(d.tt)) { d.moi = d.tenTay ? dat(d.tenTay, r.ten) : ''; continue; }
    const x = tenCua(d, ++stt); d.thieu = x.thieu;
    d.moi = x.ten && !x.thieu.length ? dat(x.ten, r.docs.length > 1 ? '.pdf' : r.ten) : '';
    if (!d.moi && (d.tt === 'ok' || d.tt === 'tay')) { d.tt = 'xem'; d.chon = false; }
    if (!d.moi) d.ly = x.thieu.length ? 'Chưa đọc được ' + x.thieu.join(', ') : d.ly;
  }
}
const duocDoi = (d) => d.chon && d.moi && !['xong', 'cho', 'loi'].includes(d.tt) || (d.tt === 'loi' && d.chon && d.moi);

// ───────── Bảng ─────────
function sua(r, d, them) { r.tay.set(d.khoa, { ...(r.tay.get(d.khoa) || {}), ...them }); if (d.tt === 'loi') { d.tenTay = r.tay.get(d.khoa).tenMoi; d.chon = !!d.tenTay; } else { const k = d.khoa; chot(r); const m = r.docs.find((x) => x.khoa === k); if (m && m.tt === 'tay') m.chon = true; } capNhat(); }
// Số gõ trong bảng: chờ ngừng gõ mới tính lại cả bảng. Đang nhấn chuột thì hoãn tới khi nhả, kẻo nút dịch chỗ làm trượt cú bấm
let choSo = null, _henSo = 0, dangNhan = false; const sauNha = [];
const nhanSo = () => { clearTimeout(_henSo); const f = choSo; choSo = null; f?.(); };
const henSo = (f) => { choSo = f; clearTimeout(_henSo); _henSo = setTimeout(() => sauNhan(nhanSo), 180); };
const sauNhan = (f) => { if (dangNhan) sauNha.push(f); else f(); };
addEventListener('pointerdown', () => { dangNhan = true; }, true);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { dangNhan = false; setTimeout(() => sauNha.splice(0).forEach((f) => f()), 0); }, true);
function dongMoi(r, khoa) {
  const e = { ck: tao('input', { type: 'checkbox' }), anh: tao('button', { type: 'button', className: 'anh', title: 'Xem và đặt tên' }), cu: tao('td', { className: 'cu' }), loai: tao('span', { className: 'tag loai' }), so: tao('input', { type: 'text', className: 'so', spellcheck: false, autocomplete: 'off' }), gt: tao('small', { className: 'gt' }), ten: tao('textarea', { rows: 1, className: 'ten', spellcheck: false }), tag: tao('span'), ly: tao('small'), xem: tao('button', { type: 'button', className: 'btn sm', textContent: 'Xem và đặt tên' }) };
  const d = () => r.docs.find((x) => x.khoa === khoa);
  e.ck.onchange = () => { d().chon = e.ck.checked; capNhat(); };
  e.so.oninput = () => henSo(() => { if (d()) sua(r, d(), { so: e.so.value.trim(), tenMoi: undefined }); });
  e.ten.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); e.ten.blur(); } };
  e.ten.onchange = () => { const v = e.ten.value.trim().replace(DUOI, '').replace(/[\\/:*?"<>|]/g, '-'); sua(r, d(), { tenMoi: v || undefined, khongHoc: undefined }); hieuTenMoi(r, khoa); };
  e.so.onblur = e.ten.onblur = () => sauNhan(() => { nhanSo(); hen(); });
  e.anh.onclick = e.xem.onclick = () => moXem(r, khoa);
  e.ck.setAttribute('aria-label', 'Chọn ' + r.ten); e.so.setAttribute('aria-label', 'Số của ' + r.ten); e.ten.setAttribute('aria-label', 'Tên mới của ' + r.ten);
  e.tr = tao('tr', {}, tao('td', {}, e.ck), tao('td', {}, e.anh), e.cu, tao('td', {}, e.loai), tao('td', {}, e.so, e.gt), tao('td', {}, e.ten), tao('td', {}, e.tag, e.ly, e.xem));
  return e;
}
const khopLoc = (d) => !locTT || (locTT === 'xem' ? ['xem', 'khong', 'loi'].includes(d.tt) : d.tt === locTT);
function veFile(r) {
  if (!r.tb) { r.tb = tao('tbody'); r.els = new Map(); $('bang').append(r.tb); }
  const khoa = r.docs.map((d) => d.khoa).join();
  if (r.khoa !== khoa) {
    r.khoa = khoa; r.els = new Map(r.docs.map((d) => [d.khoa, dongMoi(r, d.khoa)]));
    r.nhom = tao('td', { colSpan: 7 }); r.tb.replaceChildren(...(r.docs.length > 1 ? [tao('tr', { className: 'nhom' }, r.nhom)] : []), ...[...r.els.values()].map((e) => e.tr));
  }
  if (r.docs.length > 1) r.nhom.textContent = `${r.ten}: ${r.N} trang, tách thành ${r.docs.length} file (giữ nguyên file gốc)`;
  let hien = 0;
  for (const d of r.docs) {
    const e = r.els.get(d.khoa), xong = d.tt === 'xong', dat = (o, v) => { if (document.activeElement !== o && o.value !== v) o.value = v; };
    e.tr.hidden = !khopLoc(d) && !e.tr.contains(document.activeElement); if (!e.tr.hidden) hien++;
    e.ck.checked = !!d.chon; e.ck.disabled = !d.moi || xong;
    e.cu.textContent = r.docs.length > 1 ? (d.tu === d.den ? `Trang ${d.tu}` : `Trang ${d.tu}–${d.den}`) : r.ten;
    e.loai.textContent = d.ghep ? d.ghep.map((x) => x[0].loai.ma).join(' + ') : d.loai?.ten || (d.goiY ? 'Gợi ý: ' + d.goiY.ma : ''); e.loai.hidden = !e.loai.textContent;
    dat(e.so, d.ghep ? '' : d.gt.so || ''); e.so.hidden = !!d.bo || (!d.gt.so && !!d.loai && !/\{so/.test(d.mau) && document.activeElement !== e.so); e.so.disabled = xong || dangGhi || !!d.ghep || ['cho', 'loi'].includes(d.tt);
    e.gt.textContent = [d.gt.lc && d.loai?.id !== 'lc' ? 'LC ' + d.gt.lc : '', d.gt.tien && (!d.loai || /\{tien/.test(d.mau)) ? BC.chuTien(d.gt.tien) : ''].filter(Boolean).join('\n'); e.gt.style.whiteSpace = 'pre-line';
    dat(e.ten, d.moi || ''); e.ten.disabled = xong || dangGhi || d.tt === 'cho';
    const a = d.dau?.anh || '';
    if (e.a !== a) { e.a = a; e.anh.replaceChildren(a ? tao('img', { src: a, alt: 'Đầu trang ' + (d.tu0 || d.tu), loading: 'lazy' }) : 'Mở xem'); } e.anh.hidden = d.tt === 'cho';
    e.tag.className = 'tag ' + d.tt; e.tag.textContent = r.dang || NHAN[d.tt];
    e.ly.textContent = r.dang ? '' : [d.tu0 > 1 && !xong ? 'Trang ' + d.tu0 : '', d.ly, ...(xong ? [] : d.them || [])].filter(Boolean).join('. '); e.xem.hidden = xong || d.tt === 'cho';
  }
  r.tb.hidden = !hien;
}
let _hen = 0; const hen = () => { if (!_hen) _hen = setTimeout(() => { _hen = 0; capNhat(); }, 120); };
function capNhat() {
  tinhTen(); files.forEach(veFile);
  const ds = hetDocs().map((x) => x[1]), dem = (...t) => ds.filter((d) => t.includes(d.tt)).length, xong = files.filter((r) => r.xongDoc).length, chon = ds.filter(duocDoi).length;
  $('kq').hidden = !files.length;
  const dd = files.filter((r) => r.dungGiua).length;
  $('tien').textContent = `Đã đọc ${xong - dd}/${files.length} file` + (dd ? `, dừng giữa chừng ${dd}` : '');
  $('pg').value = files.length ? xong / files.length : 0; $('pg').hidden = $('dung').hidden = !dangChay;
  $('loc').replaceChildren(...[['', 'Tất cả', ds.length], ['ok', 'Đã khớp', dem('ok')], ['xem', 'Cần xem', dem('xem', 'khong', 'loi')], ['tay', 'Bạn đã đặt', dem('tay')], ['xong', 'Đã đổi tên', dem('xong')]].filter((x) => !x[0] || x[2] || x[0] === locTT)
    .map(([k, t, n]) => { const b = tao('button', { type: 'button', textContent: `${t} ${n}`, onclick: () => { locTT = k; capNhat(); } }); b.setAttribute('aria-pressed', locTT === k); return b; }));
  $('drop').classList.toggle('gon', files.length > 0); document.body.classList.toggle('co', files.length > 0); $('docLai').hidden = !thuMuc || muon; $('moi').disabled = $('docLai').disabled = dangGhi;
  const doiDuoc = !!thuMuc || !!window.showDirectoryPicker; $('doi').hidden = !doiDuoc; $('doi').textContent = `Đổi tên ${chon} file trên máy`; $('zip').textContent = `Tải ZIP ${chon} file`; const nAI = canAI().length; $('ai').hidden = !files.length || dangChay || (!nAI && !dangAI); $('ai').textContent = dangAI ? 'Dừng AI' : `Nhờ AI đọc ${nAI} báo cáo`; $('ai').disabled = dangGhi;
  $('zip').classList.toggle('pri', !doiDuoc);
  $('doi').disabled = $('zip').disabled = !chon || dangChay || dangGhi || dangAI; $('chonTM').disabled = $('chonFile').disabled = $('cach').disabled = dangGhi;
  const mo = ds.filter((d) => d.moi && d.tt !== 'xong' && khopLoc(d)); $('all').checked = mo.length > 0 && mo.every((d) => d.chon);
  if ($('dlg').open && !X.ban) veNutTiep();
}
function tinhLai() { files.forEach(chot); capNhat(); }

// ───────── Nhờ AI ─────────
let dangAI = false, luotAI = 0, tatAI = null; const dungAI = () => { luotAI++; dangAI = false; tatAI?.abort(); };   // dừng: hủy cả lượt đang gửi
const canAI = () => hetDocs().filter(([, d]) => ['xem', 'khong'].includes(d.tt) && !d.ghep);
function dongYAI() {                             // hỏi một lần cho rõ: hồ sơ sẽ rời khỏi máy
  try { if (localStorage.getItem('tenfile_ai_dongy') === '1') return true; } catch (e) { /* hỏi lại */ }
  if (!confirm('Ảnh các trang cần đọc (tối đa 3 trang mỗi báo cáo) sẽ được gửi sang Google Gemini.\n\nKey MIỄN PHÍ: Google được dùng nội dung gửi lên để cải thiện sản phẩm và có thể cho người duyệt đọc, Google khuyên không gửi tài liệu mật. Key TRẢ PHÍ (đã bật thanh toán): Google không dùng cho việc đó.\n\nĐồng ý gửi?')) return false;
  try { localStorage.setItem('tenfile_ai_dongy', '1'); } catch (e) { /* bỏ qua */ } return true;
}
async function anhTrang(f, r, n) { const c = await f.ve(n, 1150), g = r.pages[n]?.goc || 0; return (g ? xoay(c, g) : c).toDataURL('image/jpeg', 0.82); }
async function nhoAI(ds) {
  if (dangAI || dangGhi || !ds.length) return;
  if (!AI.keys().length) { if ($('dlg').open) dongXem(); $('tab2').click(); $('aiKey').focus(); bao('Dán Gemini API key vào ô bên dưới rồi bấm Lưu, sau đó quay lại bấm "Nhờ AI đọc".', true); return; }
  if (!dongYAI()) return;
  const lan = ++luotAI, viec = ds.map(([r, d]) => ({ r, khoa: d.khoa, tu: d.dau?.n || d.tu, den: d.den, bo: !!d.bo, truoc: d.tt })), loi = []; let i = 0, xong = 0, dung = ''; const tat = tatAI = new AbortController(); dangAI = true; bao(''); capNhat();
  const mot = async () => {
    while (i < viec.length && lan === luotAI && !dung) {
      const v = viec[i++], { r } = v; let f; r.dang = 'AI đang đọc'; hen();
      try {
        f = await moFile(r.file); const tr = [...new Set([r.docs.length > 1 ? v.tu : 1, v.tu, v.tu + 1, v.tu + 2])].filter((n) => n >= 1 && n <= (r.docs.length > 1 ? v.den : f.soTrang)).slice(0, 3);
        const anh = []; for (const n of tr) anh.push(await anhTrang(f, r, n));
        if (lan !== luotAI || !files.includes(r)) return;
        const kq = await AI.docBaoCao(anh, TL.loai, tat.signal); if (lan !== luotAI || !files.includes(r)) return;
        // máy đọc hết các trang đó để đối chiếu với AI
        const may = await taoMay(); for (const n of tr) { const p = r.pages[n] ||= { n, goc: 0, lines: [], bo: true, chiAI: true }; if (!p.het && !p.lines[0]?.ws[0]?.san) { const c = await f.ve(n), s = await lamSach(p.goc ? xoay(c, p.goc) : c), [a, b] = await Promise.all([ocr(may.viet, s, {}), ocr(may.anh, s, {})]); p.het = [...a.lines, ...b.lines]; } }
        if (lan !== luotAI || !files.includes(r)) return;
        r.ai.set(v.khoa, kq); xong++;
      } catch (e) { if (lan !== luotAI) return; if (e?.dung) dung = e.message; else loi.push(`${r.ten}: ${e?.message || e}`); }
      finally { r.dang = ''; try { await f?.dong(); } catch (e) { /* bỏ qua */ } if (files.includes(r)) { chot(r); hen(); } }
    }
  };
  await Promise.all([mot(), mot(), mot()]);
  if (lan !== luotAI) return; dangAI = false; capNhat();
  const con = viec.filter((v) => ['xem', 'khong'].includes(v.r.docs.find((d) => d.khoa === v.khoa)?.tt)).length;
  bao((dung ? dung + '\n' : '') + `AI đã đọc ${xong}/${viec.length} báo cáo` + (xong ? `, còn ${con} báo cáo cần bạn xem.` : '.') + (loi.length ? '\n' + loi.join('\n') : ''), !!dung || loi.length > 0);
  if ($('dlg').open && X.r && !Object.keys(X.suaTay || {}).length) moXem(X.r, X.r.docs.some((d) => d.khoa === X.khoa) || X.r.doan?.some((s) => s.khoa === X.khoa) ? X.khoa : X.r.docs[0].khoa, X.trang);
}
$('ai').onclick = () => { nhanSo(); if (dangAI) { dungAI(); files.forEach((r) => { if (r.dang === 'AI đang đọc') r.dang = ''; }); capNhat(); bao('Đã dừng AI.'); } else nhoAI(canAI()); };
$('aiMot').onclick = async () => { const r = X.r, d = r?.docs.find((x) => x.khoa === X.khoa) || (r && chotDoan(r, doanXem())); if (!d) return; $('aiMot').disabled = true; $('aiMot').textContent = 'AI đang đọc…'; X.suaTay = {}; await nhoAI([[r, d]]); $('aiMot').disabled = false; $('aiMot').textContent = 'Nhờ AI đọc'; };

// ───────── Tự học từ tên người dùng đã duyệt ─────────
// Học lúc bấm Đổi tên / Tải ZIP (= đã đồng ý với tên). Chỉ học điều kiểm lại được, và luôn bỏ được ở tab Loại báo cáo.
const NHAN_CUA = { so: 'nhanSo', lc: 'nhanLc', tien: 'nhanTien', ngay: 'nhanNgay', ten: 'nhanTen' };
const doiLoai = (id, them) => { TL.loai = TL.loai.map((l) => l.id === id ? { ...banSao(l), ...them } : l); };
const moTaMau = (m, ma) => m.replace(/\{loai[^}]*\}/, ma).replace(/\{([a-z]+)[^}]*\}/g, (x, k) => `<${BC.BIEN[k] || k}>`).replace(/[[\]]/g, '');
function hieuTen(r, d) {                         // tên gõ tay → { mau, ma, la } (cách đặt tên mới) hoặc { gt } (chỉ sửa giá trị)
  const l = d.loai || d.goiY; if (!d.tenTay || d.ghep || !l) return null; const mau = d.mau || l.mau, kq = TL.chung && d.loai ? null : HOC.suyMau(d.tenTay, d.gt, mau, TL.khongDau);
  if (kq && !kq.la.length) return kq; const gt = HOC.docTheoMau(d.tenTay, d.gt, mau, TL.khongDau);
  if (gt && Object.keys(gt).length && (!gt.ten || !kq || HOC.hopTen(d.gt.ten || '', gt.ten))) return { gt }; return kq;
}
function tbHoc(t, nut = []) { $('hocTB').hidden = !t; $('hocTB').replaceChildren(...(t ? [tao('span', { textContent: t }), ...nut.map(([n, fn]) => tao('button', { type: 'button', className: 'btn sm', textContent: n, onclick: fn })), tao('button', { type: 'button', className: 'btn sm', textContent: 'Đóng', onclick: () => tbHoc('') })] : [])); }
/** Vừa gõ tên trong bảng: nói rõ tool hiểu gì, cho áp ngay sang các báo cáo cùng loại */
function hieuTenMoi(r, khoa) {
  const d = r.docs.find((x) => x.khoa === khoa); if (!TL.tuHoc || !d?.loai) { tbHoc(''); return; } const k = hieuTen(r, d); if (!k?.mau) { tbHoc(''); return; }
  const id = d.loai.id, con = hetDocs().filter(([q, x]) => !(q === r && x.khoa === khoa) && x.loai?.id === id && !x.tenTay && x.tt !== 'xong').length;
  tbHoc(`${d.loai.ten}: hiểu cách đặt tên mới là ${moTaMau(k.mau, k.ma)}. ` + (k.la.length ? 'Tên có thêm chữ riêng, bấm áp nếu loại này lúc nào cũng vậy.' : 'Bấm đổi tên là tool nhớ cho lần sau.'), [
    [con ? `Áp luôn cho ${con} báo cáo cùng loại` : 'Áp cho loại này', () => { const ds = [nhoMau(id, k)]; xongHoc(ds, true); }],
    ['Chỉ file này', () => { r.tay.set(khoa, { ...r.tay.get(khoa), khongHoc: true }); tbHoc(''); }]]);
}
function ghiHoc(h) { TL.hoc.push(h); if (TL.hoc.length > 200) TL.hoc.shift(); return h; }
function nhoMau(id, k) { const l = timLoai(id), h = { k: 'mau', id, tu: l.mau, den: k.mau, maTu: l.ma, maDen: k.ma }; doiLoai(id, { mau: k.mau, ma: k.ma }); TL.choHoc = TL.choHoc.filter((x) => x.id !== id); return ghiHoc(h); }
function moTaHoc(h) {
  const l = timLoai(h.id), ten = l?.ten || h.id;
  return h.k === 'mau' ? `${ten}: đặt tên theo ${moTaMau(h.den, h.maDen)}` : h.k === 'nhan' ? `${ten}: ${BC.BIEN[h.o]} lấy sau chữ "${h.den}"` : h.k === 'tieude' ? `Tiêu đề "${h.den}" là ${ten}` : h.k === 'loai' ? `Loại mới: ${h.den}` : `"${h.tu}" ghi là "${h.den}"`;
}
function boHoc(h) {                              // bỏ một điều đã học, không đụng những gì người dùng tự sửa sau đó
  const l = timLoai(h.id); TL.hoc = TL.hoc.filter((x) => x !== h);
  if (h.k === 'mau' && l && l.mau === h.den && l.ma === h.maDen) doiLoai(h.id, { mau: h.tu, ma: h.maTu });
  if (h.k === 'nhan' && l && NHAN_CUA[h.o]) doiLoai(h.id, { [NHAN_CUA[h.o]]: l[NHAN_CUA[h.o]].filter((x) => x !== h.den) });
  if (h.k === 'tieude' && l) doiLoai(h.id, { tuKhoa: l.tuKhoa.filter((x) => x !== h.den) });
  if (h.k === 'loai') TL.loai = TL.loai.filter((x) => x.id !== h.id);
}
const DA_DUYET = new WeakSet();                  // báo cáo đã duyệt tên: học rồi thì tên đang hiện không được tự đổi theo
function xongHoc(ds, caLo) {
  ds = ds.filter(Boolean); if (!ds.length) return; luuTL(); veCaiDat(); files.forEach((r) => { if (caLo || !r.docs.some((d) => DA_DUYET.has(d))) chot(r); }); capNhat();
  tbHoc('Đã nhớ cho lần sau:\n' + ds.map((h) => '• ' + moTaHoc(h)).join('\n'), [['Bỏ nhớ', () => { [...ds].reverse().forEach(boHoc); luuTL(); veCaiDat(); tinhLai(); tbHoc(''); bao('Đã bỏ, tool đặt tên như trước.'); }]]);
}
function hocTu(duyet) {
  duyet = duyet.filter(([, d]) => !DA_DUYET.has(d)); duyet.forEach(([, d]) => DA_DUYET.add(d)); if (!TL.tuHoc) return; const moi = [];
  const ds = duyet.filter(([r, d]) => !d.ghep && !d.muon && (d.loai || d.goiY) && !r.tay.get(d.khoa)?.khongHoc).map(([r, d]) => ({ r, d, t: r.tay.get(d.khoa) || {}, ai: r.ai.get(d.khoa) || {}, id: d.loai?.id || '', k: hieuTen(r, d) }));
  const trangCua = (x) => x.d.dau?.lines?.length ? x.d.dau : null;
  // 1. Loại lạ mà người dùng gõ tên rồi duyệt: nhớ luôn thành loại mới, nhận theo tiêu đề in trên trang
  for (const x of ds) {
    const td = x.d.goiY?.tuKhoa?.[0], p = trangCua(x); if (x.id || !x.k?.mau || x.k.la.length || !td || BC.gon(td).length < 8 || !BC.laTieuDe(td) || !p || !p.lines.some((l) => BC.timGan(BC.gon(td), BC.gon(BC.chuDong(l))))) continue;
    if (BC.phanLoai(p, TL.loai).id) continue; const id = 'r' + Date.now().toString(36) + moi.length, m = { ...banSao({ ...x.d.goiY, id, ma: x.k.ma, mau: x.k.mau }), rieng: true }, thu = [m, ...TL.loai];
    if (BC.phanLoai(p, thu).id !== id || files.some((r) => (r.doan || []).some((s) => s.id && s.dau?.lines?.length && BC.phanLoai(s.dau, thu).id === id))) continue;   // không được giành báo cáo của loại khác
    TL.loai.splice(TL.loai[0]?.id === 'tkhq' ? 1 : 0, 0, m); moi.push(ghiHoc({ k: 'loai', id, den: m.ten })); x.id = id; x.k = null;
  }
  // 2. Cách đặt tên: theo số đông trong lô vừa duyệt. Tên có chữ riêng, hoặc chỉ là số ít, thì gặp lần thứ hai mới nhớ
  for (const id of new Set(ds.filter((x) => x.id && x.k?.mau).map((x) => x.id))) {
    const l = timLoai(id); if (!l) continue; const phieu = new Map(); let cu = 0;
    for (const x of ds) if (x.id === id) { if (x.k?.mau) { const g = x.k.mau + '\n' + x.k.ma, p = phieu.get(g) || { n: 0, k: x.k }; p.n++; phieu.set(g, p); } else if (!x.d.tenTay) cu++; }
    const xep = [...phieu.values()].sort((a, b) => b.n - a.n), p = xep[0]; if (l.mau === p.k.mau && l.ma === p.k.ma) continue;
    const truoc = TL.choHoc.some((c) => c.id === id && c.mau === p.k.mau && c.ma === p.k.ma);
    if (xep[1]?.n === p.n) continue; if (truoc || (!p.k.la.length && p.n > cu) || (p.n > 1 && p.n > cu)) moi.push(nhoMau(id, p.k)); else TL.choHoc = [...TL.choHoc.filter((c) => c.id !== id), { id, mau: p.k.mau, ma: p.k.ma }];
  }
  // 3. Tiêu đề mới do AI nhận ra và người dùng đã duyệt
  for (const x of ds) {
    const td = BC.gonTieuDe(x.ai.tieuDe || ''), l = timLoai(x.id), p = trangCua(x); if (!l || l.gom || !td || BC.gon(td).length < 8 || !BC.laTieuDe(td) || !p || BC.phanLoai(p, TL.loai).id === x.id) continue;
    if (!p.lines.some((q) => BC.timGan(BC.gon(td), BC.gon(BC.chuDong(q))))) continue; const thu = TL.loai.map((q) => q.id === x.id ? { ...banSao(q), tuKhoa: [...q.tuKhoa, td] } : q);
    if (BC.phanLoai(p, thu).id !== x.id || files.some((r) => (r.doan || []).some((s) => s.id && s.id !== x.id && s.dau?.lines?.length && BC.phanLoai(s.dau, thu).id !== BC.phanLoai(s.dau, TL.loai).id))) continue;
    TL.loai = thu; moi.push(ghiHoc({ k: 'tieude', id: x.id, den: td }));
  }
  // 4. Giá trị máy đọc sai hoặc bỏ sót: nhớ chữ đứng trước giá trị đúng, với điều kiện đọc lại mọi báo cáo cùng loại vừa duyệt đều ra đúng
  for (const x of ds) {
    const l0 = timLoai(x.id), p = trangCua(x); if (!l0 || x.d.bo) continue; const dung = BC.dungTen(l0.mau, { ...x.d.gt, stt: 1 }).dung, sua = { ...x.ai, ...x.t, ...x.k?.gt };
    for (const k of ['so', 'lc', 'tien', 'ngay', 'ten']) {
      const v = sua[k], bang = (a, b) => !!a && !!b && (k === 'tien' ? bangTien(a, b) : k === 'ngay' ? ngayChu(a) === ngayChu(b) : k === 'ten' ? BC.gon(a) === BC.gon(b) : BC.khoaSo(String(a)) === BC.khoaSo(String(b))), may = x.d.doc?.[k]?.v; if (!v || !dung.includes(k) || bang(may, v)) continue;
      const docRa = x.k?.gt?.ten || x.t.ten ? x.ai.ten || may : '';
      if (k === 'ten' && docRa && HOC.hopTen(docRa, v)) { if (tenDaSua(docRa) !== v) { TL.hoc = TL.hoc.filter((h) => !(h.k === 'ten' && BC.gon(h.tu) === BC.gon(docRa))); moi.push(ghiHoc({ k: 'ten', id: '', tu: docRa, den: v })); } continue; }
      if (x.id === 'tkhq' || !p) continue; const l = timLoai(x.id), nhan = HOC.timNhan(p.lines, k, v), N = NHAN_CUA[k]; if (!nhan || BC.gon(l[N][0] || '') === BC.gon(nhan)) continue;
      const thu = { ...banSao(l), [N]: [nhan, ...l[N].filter((q) => BC.gon(q) !== BC.gon(nhan))] }; if (!bang(BC.layGiaTri(p, thu)[k]?.v, v)) continue;
      if (ds.some((y) => y !== x && y.id === x.id && trangCua(y) && (() => { const dungLa = y.k?.gt?.[k] ?? y.d.gt[k], a = BC.layGiaTri(y.d.dau, l)[k]?.v, b = BC.layGiaTri(y.d.dau, thu)[k]?.v; return bang(a, dungLa) && !bang(b, dungLa); })())) continue;
      if (l[N].some((q) => BC.gon(q) === BC.gon(nhan))) continue;   // nhãn đã có sẵn, chỉ khác thứ tự: không đụng
      doiLoai(x.id, { [N]: thu[N] }); moi.push(ghiHoc({ k: 'nhan', id: x.id, o: k, den: nhan }));
    }
  }
  if (moi.length) xongHoc(moi); else luuTL();
}
function veHoc() {
  $('tuHoc').checked = TL.tuHoc; $('dsHoc').replaceChildren(...(TL.hoc.length ? [...TL.hoc].reverse().map((h) => { const b = tao('button', { type: 'button', className: 'btn sm', textContent: 'Bỏ', onclick: () => { boHoc(h); luuTL(); veCaiDat(); tinhLai(); } }); b.setAttribute('aria-label', 'Bỏ: ' + moTaHoc(h)); return tao('div', { className: 'hoc' }, tao('span', { textContent: moTaHoc(h) }), b); }) : [tao('p', { className: 'nho', textContent: 'Chưa học gì. Sửa tên trong bảng rồi bấm đổi tên, tool sẽ nhớ.' })]));
}

// ───────── Khung xem trước và đặt tên ─────────
const X = { r: null, khoa: '', trang: 1, f: null, form: null, gt: null, ban: false, dich: 'so' };
const ngayChu = (n) => n ? `${String(n.d).padStart(2, '0')}/${String(n.m).padStart(2, '0')}/${n.y}` : '';
const doanXem = () => X.r.doan?.find((s) => s.khoa === X.khoa) || X.r.doan?.[0] || { khoa: X.khoa || '1', tu: 1, den: X.r.N || 1, id: '', tieuDe: '' };
async function moXem(r, khoa, trang) {
  nhanSo();
  const moi = X.r !== r || X.khoa !== khoa;
  if (X.r !== r) { try { await X.f?.dong(); } catch (e) {} X.f = null; }
  X.r = r; X.khoa = khoa; const bo = khoa === 'bo' && r.docs.find((d) => d.bo), s = bo || doanXem(); X.khoa = s.khoa; X.trang = trang || s.dau?.n || s.tu; X.dich = 'so';
  if (!$('dlg').open) $('dlg').showModal(); if (moi) for (const c of ['.khung', '.dat']) $('dlg').querySelector(c).scrollTo(0, 0);
  veNutTiep(); napForm(bo || r.docs.find((d) => d.khoa === s.khoa && !d.ghep && d.loai && !['cho', 'loi'].includes(d.tt)) || chotDoan(r, s)); vePhan(); await veTrang();
  const p = s.dau, ff = X.f; if (X.r === r && p?.chua && ff) { const may = await taoMay(); if (X.r !== r) return; await docSau(may, ff, p, TL.loai).catch(() => {}); if (X.r === r && X.khoa === s.khoa && !Object.keys(X.suaTay).length && !X.suaMau && X.form.ten === (X.d.loai || X.d.goiY || X.form).ten && X.form.ma === (X.d.loai || X.d.goiY || X.form).ma) { chot(r); capNhat(); napForm(chotDoan(r, doanXem())); } }
}
function dongXem() { $('dlg').close(); }
$('dlg').addEventListener('close', async () => { try { await X.f?.dong(); } catch (e) {} X.f = null; X.r = null; X.tuBo = null; });
let _ve = 0;
async function veTrang() {
  const lan = ++_ve, r = X.r; $('kqv').hidden = $('vung').hidden = true; $('trSo').textContent = `Trang ${X.trang}/${r.N || 1}`; $('trTruoc').disabled = X.trang <= 1; $('trSau').disabled = X.trang >= r.N;
  try {
    if (!X.f) { const f = await moFile(r.file); if (X.r !== r || X.f) await f.dong(); else X.f = f; }
    if (X.r !== r) return; const ff = X.f; r.N ||= ff.soTrang; const c = await ff.ve(X.trang, 1400), g = r.pages[X.trang]?.goc || 0; if (lan !== _ve) return;
    $('trAnh').src = (g ? xoay(c, g) : c).toDataURL('image/jpeg', 0.8);
  } catch (e) { if (lan === _ve) { $('trAnh').removeAttribute('src'); $('trSo').textContent = 'Không mở được trang'; } }
}
function napForm(d) {
  const r = X.r; X.d = d; X.suaMau = false; X.demKhoa = ''; X.form = banSao(d.loai || d.goiY || { ...BC.goiY('', d.doc), ma: '', ten: '', tuKhoa: [''] }); X.gt = { ...d.gt }; X.nhan = '';
  if (d.loai) X.form.mau = r.tay.get(d.khoa)?.mau || d.loai.mau;
  $('fTieuDe').textContent = r.ten;
  $('fLoai').replaceChildren(tao('option', { value: '', textContent: '+ Loại mới' }), ...TL.loai.map((l) => tao('option', { value: l.id, textContent: `${l.ma}: ${l.ten}` })));
  veForm(); veChip();
}
function veForm() {
  const m = X.form, g = X.gt, dat = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v ?? ''; };
  $('fLoai').value = m.id; dat('fTen', m.ten); dat('fMa', m.ma); dat('fMau', m.mau); if (X.dong === undefined || X.dongCua !== X.d) { X.dong = X.d.loai && m.id === X.d.loai.id ? '' : X.d.tieuDe || ''; X.dongCua = X.d; } dat('fDong', X.dong);
  $('oDong').hidden = !!X.d.bo; $('fDong').disabled = $('fLoai').disabled = !!X.d.bo; $('fChung').hidden = !TL.chung || !!X.suaMau; $('fChung').textContent = `Đang áp cú pháp chung ${TL.chung}. Sửa ô trên thì chỉ báo cáo này theo cú pháp đó.`; dat('fLc', g.lc); dat('fTien', X.tienGo ?? BC.chuTien(g.tien));
  dat('fSo', g.so); dat('fNgay', X.ngayGo ?? ngayChu(g.ngay)); dat('fKy', g.ky); dat('fCty', g.ten);
  const mauDung = X.r.tay.get(X.khoa)?.mau || (X.suaMau ? m.mau : TL.chung) || m.mau, x = BC.dungTen(mauDung, { ...g, loai: m.ma, tenloai: m.ten, goc: X.r.ten.replace(DUOI, ''), trang: X.d.gt.trang, stt: 1 }); x.ten = boDauTen(x.ten);
  $('fKq').textContent = x.thieu.length ? 'Còn thiếu: ' + x.thieu.join(', ') : x.ten ? x.ten + (X.r.laPdf ? '.pdf' : '') : 'Chưa có cú pháp'; $('fKq').className = 'kq' + (x.thieu.length || !x.ten ? ' thieu' : '');
  X.ten = x.thieu.length ? '' : x.ten; $('fRieng').disabled = !X.ten;
  $('fNhan').textContent = `Bấm giá trị đúng bên dưới, hoặc khoanh vùng trên trang. Lần sau tool lấy đúng chỗ đó.`;
  demCungLoai(); $('fLuu').disabled = !m.ten || !m.ma || !m.mau;
  $('cDong').querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', BC.gon(c.textContent) === BC.gon(X.dong || '')));
}
const formLuu = () => { const m = banSao(X.form), d = (X.dong || '').trim(); m.tuKhoa = m.tuKhoa.filter(Boolean); if (d && !m.tuKhoa.some((k) => BC.gon(k) === BC.gon(d))) m.tuKhoa.push(d); return m; };
// Đếm này phải soi mọi báo cáo trong lô: chỉ làm khi đổi tiêu đề nhận diện hoặc đổi loại, và đợi ngừng gõ
let _dem = 0;
function demCungLoai() {
  const khoa = X.khoa + '|' + X.r.ten + '|' + X.form.id + '|' + (X.dong || '');
  const ve = (n) => { $('fLuu').textContent = n > 1 ? `Lưu và áp dụng cho ${n} báo cáo` : 'Lưu loại này'; };
  if (X.demKhoa === khoa) return; clearTimeout(_dem);
  const lam = () => { if (!X.r) return; X.demKhoa = khoa; ve(cungLoai()); };
  if ($('dlg').contains(document.activeElement) && document.activeElement.id === 'fDong') _dem = setTimeout(lam, 300); else lam();
}
function cungLoai() {                            // bao nhiêu báo cáo sẽ nhận loại này
  if (X.d.bo) return files.flatMap((r) => r.docs).filter((d) => d.bo).length;
  const m = { ...formLuu(), bat: true }, ds = m.id ? TL.loai.map((l) => l.id === m.id ? m : l) : [{ ...m, id: '_moi' }, ...TL.loai], id = m.id || '_moi'; let n = 0;
  for (const r of files) for (const s of r.doan || []) { if (r === X.r && s.khoa === X.khoa) { n++; continue; } if (s.dau?.lines?.length && !r.tay.get(s.khoa)?.loai && BC.phanLoai(s.dau, ds).id === id) n++; }
  return n;
}
function veChip() {
  const p = X.d.dau, L = p?.lines || [], bam = (t, fn) => tao('button', { type: 'button', className: 'chip', textContent: t, onclick: fn }), da = new Set();
  $('cDong').replaceChildren(...L.flatMap((l) => BC.cum(l)).filter((c) => { const t = BC.chuDong(c); return t.length <= 45 || t === t.toUpperCase(); }).map((c) => BC.gonTieuDe(BC.chuDong(c))).filter((t) => { const g = BC.gon(t); if (g.length < 6 || g.length > 90 || da.has(g) || (g.match(/\d/g) || []).length > g.length / 4) return false; da.add(g); return true; }).slice(0, 8)
    .map((t) => bam(t, () => { X.dong = t; if (!X.form.id) { const y = BC.goiY(t, X.d.doc); X.form.ten = y.ten; X.form.ma = y.ma; } veForm(); })));
  if (!$('cDong').children.length) $('cDong').append(tao('span', { className: 'nho', textContent: 'Trang này không đọc ra chữ, bạn tự gõ tên vào ô trên.' }));
  const so = []; da.clear(); const NH = { so: 'nhanSo', lc: 'nhanLc', tien: 'nhanTien', ngay: 'nhanNgay' };
  const dien = (k, v, nhan) => { X.gt[k] = v; if (k === 'ngay') X.ngayGo = undefined; if (k === 'tien') X.tienGo = undefined; X.suaTay = { ...X.suaTay, [k]: v }; if (nhan) X.form[NH[k]] = [nhan, ...X.form[NH[k]].filter((x) => x !== nhan)]; veForm(); };
  X.dien = dien;
  for (const l of L) {
    const n = BC.docNgay(BC.chuDong(l)); if (n && !da.has('n' + ngayChu(n))) { da.add('n' + ngayChu(n)); so.push([1, bam('Ngày ' + ngayChu(n), () => dien('ngay', n))]); }
    const boQua = new Set();
    for (const t of BC.tienTrong(l)) { t.ws.forEach((w) => boQua.add(w)); const c = BC.chuTien(t.v); if (!t.v.tt && t.v.so < 1000 || da.has(c)) continue; da.add(c); const nhan = BC.nhanTruoc(l, t.ws[0]).replace(/\b(USD|EUR|JPY|CNY|VND)$/i, '').replace(/[\s:]+$/, ''); so.push([t.v.tt ? 0 : 3, bam((nhan ? nhan + ' ' : '') + c, () => dien('tien', t.v, nhan))]); }
    for (const w of l.ws) { const v = w.t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''); if (boQua.has(w) || !/\d/.test(v) || v.length < 4 || w.c < 45 || da.has(v) || (/^[\d/.-]+$/.test(v) && BC.docNgay(v))) continue; da.add(v); const nhan = BC.nhanTruoc(l, w), laLc = /(^|[^a-z])l\/?c([^a-z]|$)|tín dụng|credit/i.test(nhan); so.push([laLc ? 0 : nhan ? 1 : 2, bam((nhan ? nhan + ' ' : '') + v, () => dien(laLc ? 'lc' : X.dich === 'lc' ? 'lc' : 'so', v, nhan))]); }
  }
  so.sort((a, b) => a[0] - b[0]);
  X.suaTay = {}; X.ngayGo = X.tienGo = undefined; $('cSo').replaceChildren(...so.slice(0, 16).map((x) => x[1]));
  $('cBien').replaceChildren(...['loai', 'so', 'lc', 'tien', 'ngay', 'ky', 'ten:ngan', 'mst', 'stt:3', 'goc'].map((k) => bam(`+ ${BC.BIEN[k.split(':')[0]]}`, () => { const o = $('fMau'), i = o.selectionStart ?? o.value.length, c = o.value.slice(0, i), s = c && !/[\s_\-[(]$/.test(c) ? ' ' : ''; X.suaMau = true; X.form.mau = c + s + `{${k}}` + o.value.slice(o.selectionEnd ?? i); o.value = X.form.mau; veForm(); o.focus(); })));
  $('cMau').replaceChildren(...TL.cuPhap.map((c) => bam(c, () => { X.suaMau = true; X.form.mau = c; $('fMau').value = c; veForm(); })));
}
function vePhan() {                              // file nhiều báo cáo: chọn đoạn, tách / gộp
  const r = X.r, ds = r.doan || []; $('fPhan').replaceChildren(); if (!r.laPdf || r.N < 2 || r.loi) return;
  const boD = r.docs.find((d) => d.bo);
  const k = tao('div', { className: 'chips' }, boD ? tao('button', { type: 'button', className: 'chip' + (X.khoa === 'bo' ? ' on' : ''), textContent: `Cả bộ ${boD.loai.ma}`, onclick: () => moXem(r, 'bo') }) : null, ...ds.map((s) => { const l = timLoai(r.tay.get(s.khoa)?.loai || s.id); return tao('button', { type: 'button', className: 'chip' + (s.khoa === X.khoa ? ' on' : ''), textContent: `${l?.ma || 'Chưa rõ'}, trang ${s.tu === s.den ? s.tu : s.tu + '–' + s.den}`, onclick: () => { X.tuBo = null; moXem(r, s.khoa); } }); }));
  const b = tao('div', { className: 'chips', style: 'margin-top:7px' });
  const nut = (t, fn, ti) => b.append(tao('button', { type: 'button', className: 'btn sm', textContent: t, onclick: fn, title: ti || '' })), cach = r.cach || TL.cach;
  if (cach !== 'tach') nut('Tách file này thành từng báo cáo', () => doiCach(r, 'tach')); else nut('Không tách file này', () => doiCach(r, 'uutien'));
  if (r.du && cach === 'tach') {
    const s = doanXem();
    if (X.trang > 1 && !ds.some((x) => x.tu === X.trang)) nut(`Tách từ trang ${X.trang}`, () => { r.noi.delete(X.trang); r.cat.add(X.trang); chot(r); capNhat(); moXem(r, String(X.trang)); });
    if (s.tu > 1) nut('Gộp với phần trước', () => { r.cat.delete(s.tu); r.noi.add(s.tu); const i = ds.indexOf(s); chot(r); capNhat(); moXem(r, ds[i - 1].khoa); });
  }
  $('fPhan').append(tao('h3', { textContent: r.du ? `File này có ${ds.length} báo cáo` : 'Các báo cáo đã đọc tới' }), k, b);
}
async function doiCach(r, c) {
  r.cach = c;
  if (c === 'tach' && (!r.du || r.doan?.some((s) => s.dau?.chua))) { $('fPhan').replaceChildren(tao('p', { className: 'nho', textContent: 'Đang đọc nốt các trang còn lại…' })); X.ban = true; try { await docFile(await taoMay(), r, luot); } catch (e) { bao('Không đọc tiếp được: ' + (e?.message || e), true); } X.ban = false; }
  chot(r); capNhat(); if (X.r === r) moXem(r, X.khoa);
}
const canXem = () => hetDocs().filter(([, d]) => ['xem', 'khong', 'loi'].includes(d.tt));
function veNutTiep() { const n = canXem().filter(([r, d]) => r !== X.r || d.khoa !== X.khoa).length; $('fTiep').disabled = !n; $('fTiep').textContent = n ? `Báo cáo cần xem tiếp theo (${n})` : 'Không còn báo cáo cần xem'; }
function tiepTheo() {
  const ds = hetDocs(), i = ds.findIndex(([r, d]) => r === X.r && d.khoa === X.khoa), sau = [...ds.slice(i + 1), ...ds.slice(0, Math.max(0, i))].find(([, d]) => ['xem', 'khong', 'loi'].includes(d.tt));
  if (sau) moXem(sau[0], sau[1].khoa); else dongXem();
}
const tayForm = () => ({ ...Object.fromEntries(COT.filter((k) => X.gt[k]).map((k) => [k, X.gt[k]])), ...X.suaTay });   // giữ đúng những gì đang hiện trên khung
$('fLuu').onclick = () => {
  const m = formLuu(), khoa = X.khoa, r = X.r;
  if (!m.id) { m.id = 'r' + Date.now().toString(36); m.rieng = true; TL.loai.splice(0, 0, m); if (TL.loai[1]?.id === 'tkhq') TL.loai.splice(0, 2, TL.loai[1], m); }
  else TL.loai = TL.loai.map((l) => l.id === m.id ? m : l);
  const cu = r.tay.get(khoa) || {}; r.tay.set(khoa, { ...cu, mau: TL.chung && X.suaMau ? m.mau : undefined, tenMoi: undefined, khongHoc: undefined, xacNhan: true, ...tayForm(), ...(X.d.bo ? {} : { loai: m.id }) });
  luuTL(); veCaiDat(); tinhLai(); docNot(); tiepTheo();
};
$('fRieng').onclick = () => {
  const r = X.r, d = r.docs.find((x) => x.khoa === X.khoa) || r.docs[0], ten = X.ten; if (!ten) return;
  sua(r, d, { ...(d.khoa === X.khoa ? X.suaTay : {}), tenMoi: ten, khongHoc: true }); tiepTheo();
};
$('fTiep').onclick = tiepTheo; $('dong').onclick = dongXem;
$('trTruoc').onclick = () => { X.trang--; vePhan(); veTrang(); }; $('trSau').onclick = () => { X.trang++; vePhan(); veTrang(); };
$('phong').onclick = () => { const i = $('giay'), to = i.style.width !== '190%'; i.style.width = to ? '190%' : ''; $('phong').textContent = to ? 'Thu nhỏ' : 'Phóng to'; };
$('fLoai').onchange = () => { const l = timLoai($('fLoai').value); X.form = l ? banSao(l) : banSao(BC.goiY(X.d.tieuDe || '', X.d.doc)); const g = X.d.dau?.lines ? tenSo(BC.layGiaTri(X.d.dau, X.form)) : {}; X.gt = { ...X.gt, ...g, ...X.suaTay }; X.dong = l && X.d.tieuDe && l.tuKhoa.some((k) => BC.gon(k) === BC.gon(X.d.tieuDe)) ? '' : X.d.tieuDe || ''; veForm(); };
$('fTen').oninput = (e) => { X.form.ten = e.target.value.trim(); veForm(); }; $('fMa').oninput = (e) => { X.form.ma = e.target.value.trim(); veForm(); };
$('fDong').oninput = (e) => { X.dong = e.target.value; veForm(); }; $('fMau').oninput = (e) => { X.suaMau = true; X.form.mau = e.target.value; veForm(); };
for (const [id, k] of [['fSo', 'so'], ['fLc', 'lc'], ['fTien', 'tien'], ['fNgay', 'ngay']]) $(id).addEventListener('focus', () => { X.dich = k; });
$('fTien').oninput = (e) => { X.tienGo = e.target.value; X.gt.tien = BC.docTien(X.tienGo); X.suaTay = { ...X.suaTay, tien: X.gt.tien }; veForm(); };
for (const [id, k] of [['fSo', 'so'], ['fLc', 'lc'], ['fKy', 'ky'], ['fCty', 'ten']]) $(id).oninput = (e) => { X.gt[k] = e.target.value.trim(); X.suaTay = { ...X.suaTay, [k]: X.gt[k] }; veForm(); };
$('fNgay').oninput = (e) => { X.ngayGo = e.target.value; X.gt.ngay = BC.docNgay(X.ngayGo); X.suaTay = { ...X.suaTay, ngay: X.gt.ngay }; veForm(); };

$('docKy').onclick = () => docLaiTrang(null); $('xoay').onclick = () => docLaiTrang(((X.r.pages[X.trang]?.goc || 0) + 90) % 360);
async function docLaiTrang(xoayThem) {           // đọc cả trang, nét hơn, kiểu chữ rải rác; xoayThem: ép chiều giấy
  const r = X.r, n = X.trang, khoa = X.khoa, ff = X.f; if (!ff) return; if (khoa === 'bo') X.tuBo = r; $('docKy').disabled = $('xoay').disabled = true; $('docKy').textContent = 'Đang đọc…';
  try { const p = await docTrang(await taoMay(), ff, n, { goc: r.pages[n]?.goc || 0 }, TL.loai, { ky: true, goc: xoayThem === null ? null : xoayThem }); p.anh ||= r.pages[n]?.anh; r.pages[n] = p; chot(r); capNhat(); if (X.r === r) moXem(r, X.tuBo === r && r.docs.some((d) => d.bo) ? 'bo' : r.docs.some((d) => d.khoa === khoa) || r.doan?.some((s) => s.khoa === khoa) ? khoa : r.docs[0].khoa, n); }
  catch (e) { bao('Không đọc lại được trang: ' + (e?.message || e), true); }
  $('docKy').disabled = $('xoay').disabled = false; $('docKy').textContent = 'Đọc kỹ lại trang này';
}
// Khoanh vùng trên trang → đọc riêng → chọn điền vào ô nào
{ let a = null; const G = $('giay'), V2 = $('vung');
  const diem = (e) => { const b = $('trAnh').getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), Math.min(1, Math.max(0, (e.clientY - b.top) / b.height))]; };
  const ve = (p, q) => Object.assign(V2.style, { left: Math.min(p[0], q[0]) * 100 + '%', top: Math.min(p[1], q[1]) * 100 + '%', width: Math.abs(p[0] - q[0]) * 100 + '%', height: Math.abs(p[1] - q[1]) * 100 + '%' });
  G.addEventListener('pointerdown', (e) => { if (e.button || e.target.closest('.kqv') || !$('trAnh').src) return; a = diem(e); G.setPointerCapture(e.pointerId); $('kqv').hidden = true; ve(a, a); V2.hidden = false; });
  G.addEventListener('pointermove', (e) => { if (a) ve(a, diem(e)); });
  G.addEventListener('pointercancel', () => { a = null; V2.hidden = true; });
  G.addEventListener('pointerup', async (e) => {
    if (!a) return; const p = a, q = diem(e); a = null; const [x0, x1] = [p[0], q[0]].sort((m, n) => m - n), [y0, y1] = [p[1], q[1]].sort((m, n) => m - n);
    if (x1 - x0 < 0.012 || y1 - y0 < 0.005) { V2.hidden = true; return; }
    const K = $('kqv'), r = X.r, n = X.trang, ff = X.f; if (!ff) { V2.hidden = true; return; } const hien = () => K.scrollIntoView({ block: 'nearest', inline: 'nearest' }); K.style.left = Math.min(55, x0 * 100) + '%'; K.style.top = `calc(${y1 * 100}% + 8px)`; K.replaceChildren('Đang đọc…'); K.hidden = false; hien();
    try {
      const ls = await docVung(await taoMay(), ff, n, r.pages[n]?.goc || 0, x0, y0, x1, y1); if (X.r !== r || X.trang !== n) return;
      const t = ls.map(BC.chuDong).join(' ').replace(/\s+/g, ' ').trim(); if (!t) { K.replaceChildren('Không đọc ra chữ, thử khoanh rộng hơn một chút.'); hien(); return; }
      const dv = t.replace(/^[^\d]*?[:.]\s*(?=\S*\d)/, '').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''), ngay = BC.docNgay(t), tien = ls.flatMap((l) => BC.tienTrong(l))[0]?.v || BC.docTien(t);
      const nut = (ten, fn) => tao('button', { type: 'button', className: 'btn sm', textContent: ten, onclick: () => { fn(); K.hidden = V2.hidden = true; veForm(); } });
      K.replaceChildren(tao('b', { textContent: t }), tao('div', { className: 'chips' }, ...[/\d/.test(dv) && nut('Là số', () => X.dien('so', dv.replace(/\s+/g, ''))), /\d/.test(dv) && nut('Là số LC', () => X.dien('lc', dv.replace(/\s+/g, ''))), tien && nut('Là số tiền', () => X.dien('tien', tien)), ngay && nut('Là ngày', () => X.dien('ngay', ngay)),
        !X.d.bo && nut('Là tiêu đề', () => { X.dong = BC.gonTieuDe(t); if (!X.form.id) { const y = BC.goiY(X.dong, null); X.form.ten = y.ten; X.form.ma = y.ma; } }), nut('Là tên công ty', () => X.dien('ten', t.toUpperCase()))].filter(Boolean))); hien();
    } catch (err) { K.replaceChildren('Không đọc được: ' + (err?.message || err)); }
  });
}

// ───────── Trang loại báo cáo và cú pháp ─────────
const THU = { so: '0001234', ngay: { d: 5, m: 7, y: 2024 }, ky: 'Q2.2024', ten: 'CÔNG TY TNHH VÍ DỤ', mst: '0300000001', lc: '9990011500143', tien: { tt: 'USD', so: 111222.33, le: 2 }, loai: 'HD', tenloai: 'Hóa đơn', goc: 'scan01', stt: 1, trang: '1-3' };
const thu = (mau, r) => { const x = BC.dungTen(mau, { ...THU, ...(r ? { loai: r.ma, tenloai: r.ten } : {}) }); return x.thieu.length ? 'Lỗi: ' + x.thieu.join(', ') : x.ten + '.pdf'; };
function veCaiDat() { veHoc();
  $('chung').replaceChildren(tao('option', { value: '', textContent: 'Theo từng loại báo cáo' }), ...TL.cuPhap.map((c) => tao('option', { value: c, textContent: c }))); if (TL.chung && !TL.cuPhap.includes(TL.chung)) TL.chung = ''; $('chung').value = TL.chung; $('cach').value = TL.cach; $('khongDau').checked = TL.khongDau;
  $('cpl').replaceChildren(...TL.cuPhap.map((c, i) => tao('span', { title: thu(c) }, tao('code', { textContent: c }), ' ', tao('button', { className: 'btn sm', textContent: 'Xóa', onclick: () => { TL.cuPhap.splice(i, 1); luuTL(); veCaiDat(); tinhLai(); } }))));
  const tim = BC.gon($('tim').value), mo = new Set([...$('dsLoai').querySelectorAll('details[open]')].map((e) => e.dataset.id));
  $('dsLoai').replaceChildren(...TL.loai.map((r, i) => {
    if (tim && !BC.gon(r.ma + r.ten + r.tuKhoa.join('')).includes(tim)) return null;
    const luu = () => { luuTL(); tinhLai(); docNot(); }, ck = tao('input', { type: 'checkbox', checked: r.bat, onclick: (e) => { e.stopPropagation(); r.bat = e.target.checked; the.classList.toggle('tat', !r.bat); luu(); } }); ck.setAttribute('aria-label', 'Dùng loại ' + r.ten);
    const mau = tao('code', { textContent: r.mau }), ma = tao('span', { className: 'tag loai', textContent: r.ma }), ten = tao('span', { textContent: r.ten }), vd = tao('span', { className: 'nho', textContent: thu(r.mau, r) });
    const doi = (h) => (e) => { e.preventDefault(); e.stopPropagation(); const k = i + h; if (k < 0 || k >= TL.loai.length) return; [TL.loai[i], TL.loai[k]] = [TL.loai[k], TL.loai[i]]; luu(); veCaiDat(); };
    const nut = (t, l, fn) => { const b = tao('button', { type: 'button', className: 'btn sm', textContent: t, onclick: fn }); b.setAttribute('aria-label', `${l} ${r.ten}`); return b; };
    const the = tao('details', { className: 'the' + (r.bat ? '' : ' tat') }, tao('summary', {}, ck, ma, ten, mau, tao('span', {}, nut('Lên', 'Tăng ưu tiên', doi(-1)), ' ', nut('Xuống', 'Giảm ưu tiên', doi(1)))));
    the.dataset.id = r.id; the.open = mo.has(r.id);
    the.addEventListener('toggle', () => {
      if (!the.open || the.children.length > 1) return;
      const f = tao('div', { className: 'f' }), o = (nhan, gt, fn, vung) => { const x = tao(vung ? 'textarea' : 'input', vung ? { rows: Math.min(6, Math.max(2, r.tuKhoa.length)), value: gt, spellcheck: false } : { type: 'text', value: gt, spellcheck: false }); x.setAttribute('aria-label', nhan); x.onchange = () => { fn(x.value); r._g = null; delete r._g; ma.textContent = r.ma; ten.textContent = r.ten; mau.textContent = r.mau; vd.textContent = thu(r.mau, r); luu(); }; f.append(tao('span', { textContent: nhan }), x); };
      const ds = (v, t = /[,\n]/) => v.split(t).map((x) => x.trim()).filter(Boolean);
      o('Tên loại', r.ten, (v) => { r.ten = v.trim() || r.ten; }); o('Viết tắt', r.ma, (v) => { r.ma = v.trim() || r.ma; }); o('Cú pháp', r.mau, (v) => { r.mau = v.trim() || r.mau; });
      if (r.gom) f.append(tao('span', { textContent: 'Cách nhận' }), tao('span', { className: 'nho', textContent: 'File có invoice, có số LC và ít nhất 2 loại chứng từ khác (packing list, vận đơn, CO, CQ, bảo hiểm, hối phiếu…)' })); else o('Tiêu đề, mỗi dòng một kiểu', r.tuKhoa.join('\n'), (v) => { r.tuKhoa = ds(v, /\n/); }, true);
      o('Số nằm sau chữ', r.nhanSo.join(', '), (v) => { r.nhanSo = ds(v); }); o('Ngày nằm sau chữ', r.nhanNgay.join(', '), (v) => { r.nhanNgay = ds(v); });
      if (!r.gom) { o('Số LC nằm sau chữ', r.nhanLc.join(', '), (v) => { r.nhanLc = ds(v); }); o('Số tiền nằm sau chữ', r.nhanTien.join(', '), (v) => { r.nhanTien = ds(v); }); }
      f.append(tao('span', { textContent: 'Ví dụ' }), vd, tao('span'), tao('span', {}, tao('button', { type: 'button', className: 'btn sm', textContent: 'Xóa loại này', onclick: () => { if (!confirm(`Xóa loại "${r.ten}"?`)) return; TL.loai.splice(TL.loai.indexOf(r), 1); if (!r.rieng) TL.xoa.push(r.id); luu(); veCaiDat(); } })));
      the.append(f);
    });
    return the;
  }).filter(Boolean));
}
$('bienTb').append(...[['{so}', 'Số tờ khai, hóa đơn, hợp đồng', '{so:-6} lấy 6 ký tự cuối'], ['{lc}', 'Số LC (thư tín dụng)', ''], ['{tien}', 'Số tiền kèm loại tiền: USD 123,456.78', '{tien:sau} ra 123,456.78 USD, {tien:so} chỉ lấy số'], ['{ngay}', 'Ngày trên báo cáo, 05.07.2024', '{ngay:yyyymmdd}, {ngay:dd-mm-yy}'], ['{ky}', 'Kỳ báo cáo: Q2.2024, T06.2024, 2024', ''], ['{ten}', 'Tên công ty', '{ten:ngan} bỏ "CÔNG TY TNHH", {ten:khongdau} bỏ dấu'], ['{mst}', 'Mã số thuế', ''], ['{loai}, {tenloai}', 'Viết tắt, tên đầy đủ của loại', ''], ['{stt}', 'Số thứ tự', '{stt:3} ra 001'], ['{goc}', 'Tên file cũ', ''], ['{trang}', 'Trang trong file gốc', ''], ['{thang}, {nam}', 'Tháng, năm của ngày', '']].map((x) => tao('tr', {}, tao('td', {}, tao('code', { textContent: x[0] })), tao('td', { textContent: x[1] }), tao('td', { textContent: x[2] }))));
$('tim').oninput = veCaiDat;
$('cpMoi').oninput = () => { const v = $('cpMoi').value.trim(); $('cpThu').textContent = v ? thu(v) : ''; };
$('cpThem').onclick = () => { const v = $('cpMoi').value.trim(); if (!v) return; if (/^Lỗi/.test(thu(v)) || !/\{/.test(v)) { bao('Cú pháp chưa đúng: ' + (/\{/.test(v) ? thu(v) : 'cần ít nhất một biến như {so}'), true); return; } bao(''); if (!TL.cuPhap.includes(v)) TL.cuPhap.push(v); $('cpMoi').value = $('cpThu').textContent = ''; luuTL(); veCaiDat(); };
$('themLoai').onclick = () => { const m = { id: 'r' + Date.now().toString(36), ma: 'MOI', ten: 'Loại mới', tuKhoa: [], mau: '{loai} {so}', nhanSo: [], nhanNgay: [], nhanTen: [], nhanLc: [], nhanTien: [], bat: true, rieng: true }; TL.loai.unshift(m); $('tim').value = ''; luuTL(); veCaiDat(); $('dsLoai').firstChild.open = true; };
const taiVe = (blob, ten) => { const a = tao('a', { href: URL.createObjectURL(blob), download: ten }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
$('xuat').onclick = () => taiVe(new Blob([JSON.stringify({ ...TL, hoc: TL.hoc.filter((h) => h.k !== 'ten'), loai: TL.loai.map(banSao) }, null, 1)], { type: 'application/json' }), 'thiet-lap-dat-ten.json');
$('nhap').onclick = () => $('inTL').click();
// nhập thiết lập của người khác không được tự bật chế độ gửi cho AI
$('inTL').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const m = chuan(JSON.parse(await f.text())); if (!confirm('Thay toàn bộ thiết lập hiện tại bằng file này?')) return; m.aiTuDong = TL.aiTuDong; m.hoc.push(...TL.hoc.filter((h) => h.k === 'ten')); TL = m; luuTL(); veCaiDat(); veAI(); tinhLai(); bao('Đã nhập thiết lập.'); } catch (err) { bao('Không nhập được: ' + (err?.message || err), true); } };
$('goc').onclick = () => { if (!confirm('Xóa mọi loại và cú pháp bạn đã thêm, về bộ có sẵn?')) return; TL = macDinh(); luuTL(); veCaiDat(); veAI(); tinhLai(); };
for (const [a, b] of [[1, 2], [2, 1]]) $('tab' + a).onclick = () => { $('p' + a).hidden = false; $('p' + b).hidden = true; $('tab' + a).setAttribute('aria-selected', true); $('tab' + b).setAttribute('aria-selected', false); };
function veAI(t, loi) {
  const o = AI.doc(), n = AI.keys().length, md = AI.model(); $('aiTT').textContent = t || (n ? `Đang có ${n} key trong trình duyệt này.` : 'Chưa có key.'); $('aiTT').style.color = loi ? 'var(--err)' : ''; $('aiTuDong').checked = TL.aiTuDong; $('aiXoa').disabled = $('aiThu').disabled = !o.keys.length;
  $('aiModel').replaceChildren(...[...new Set([md, ...AI.MODELS])].map((m) => tao('option', { value: m, textContent: m }))); $('aiModel').value = md;
}
$('aiLuu').onclick = () => { const k = $('aiKey').value.split(/[\s,;]+/).filter((x) => x.length > 15), o = AI.doc(); if (!k.length) { veAI('Chưa dán key đúng dạng.', true); return; } for (const x of k) if (!o.keys.some((y) => y.key === x)) o.keys.unshift({ key: x, name: '', on: true }); o.active = 0; o.model ||= AI.MODELS[0]; if (!AI.luu(o)) { veAI('Trình duyệt không cho lưu key.', true); return; } $('aiKey').value = ''; bao(''); veAI('Đã lưu key. Quay lại tab Đặt tên rồi bấm "Nhờ AI đọc".'); };
$('aiXoa').onclick = () => { if (!confirm('Xóa hết Gemini key trong trình duyệt này? Các tool khác dùng chung key (FinLens, e-Invoice) cũng sẽ mất key.')) return; const o = AI.doc(); o.keys = []; o.active = 0; AI.luu(o); veAI('Đã xóa key.'); };
$('aiThu').onclick = async () => { $('aiThu').disabled = true; veAI('Đang thử…'); try { await AI.thu(); veAI(`Key chạy được với ${AI.model()}.`); } catch (e) { veAI(e.message, true); } $('aiThu').disabled = false; };
$('aiModel').onchange = () => { const o = AI.doc(); o.model = $('aiModel').value; AI.luu(o); veAI(); };
$('tuHoc').onchange = () => { TL.tuHoc = $('tuHoc').checked; luuTL(); };
$('aiTuDong').onchange = () => { if ($('aiTuDong').checked && !dongYAI()) $('aiTuDong').checked = false; TL.aiTuDong = $('aiTuDong').checked; luuTL(); };
veAI();
$('khongDau').onchange = () => { TL.khongDau = $('khongDau').checked; luuTL(); capNhat(); };
$('nen').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('tenfile_theme', t); } catch (e) {} };
$('chung').onchange = () => { TL.chung = $('chung').value; luuTL(); tinhLai(); docNot(); };
$('cach').onchange = () => { TL.cach = $('cach').value; luuTL(); const thieu = files.filter((r) => !r.loi && (!r.du || r.doan?.some((s) => s.dau?.chua)) && !r.docs.some((d) => d.tt === 'xong')); if (TL.cach !== 'uutien' && thieu.length) { thieu.forEach((r) => { r.xongDoc = false; }); chay(thieu).then(tinhLai); } else tinhLai(); };

// ───────── Nạp file ─────────
function donBang() { tbHoc(''); choSo = null; neo = null; muon = false; luot++; dungAI(); dangChay = false; for (const r of files) { r.tb?.remove(); for (const p of r.pages) if (p?.anh) URL.revokeObjectURL(p.anh); } files = []; tenTM = new Set(); locTT = ''; bao(''); }
$('moi').onclick = () => {
  if (dangGhi) return; const n = hetDocs().filter(([, d]) => duocDoi(d)).length;
  if (n && !confirm(`Còn ${n} file đã có tên mới nhưng chưa đổi. Bỏ danh sách này để làm bộ mới? File trong máy vẫn giữ nguyên.`)) return;
  donBang(); thuMuc = null; capNhat(); scrollTo(0, 0); $('chonTM').focus();
};
$('docLai').onclick = async () => { if (!thuMuc || dangGhi) return; const n = hetDocs().filter(([r, d]) => d.tt === 'tay' || (d.tt === 'loi' && d.tenTay)).length; if (n && !confirm(`Bạn đã tự đặt ${n} file nhưng chưa đổi tên. Đọc lại thư mục sẽ mất phần đó, tiếp tục?`)) return; try { await napThuMuc(thuMuc); } catch (e) { bao('Không đọc lại được thư mục: ' + (e?.message || e), true); } };
function nap(ds, dir, ten, moc = null) {
  if (dangGhi) return; bao('');
  ds = ds.filter((f) => DUOI.test(f.name)).sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }));
  if (!ds.length) { bao('Không thấy file PDF, JPG hay PNG nào.', true); return; }
  donBang(); neo = moc; thuMuc = dir || null; tenTM = ten || new Set(); files = ds.map(moiFile); chay(files);
}
async function napThuMuc(dir) {
  const hs = [], ten = new Set();
  for await (const h of dir.values()) { ten.add(h.name.toLowerCase()); if (h.kind === 'file' && DUOI.test(h.name)) hs.push(h); }
  nap(await Promise.all(hs.map((h) => h.getFile())), dir, ten);
}
$('chonTM').onclick = async () => {
  if (!window.showDirectoryPicker) { bao('Trình duyệt này không cho sửa thư mục. Bấm "Chọn file" rồi tải ZIP, hoặc mở bằng Edge/Chrome.', true); return; }
  try { await napThuMuc(await showDirectoryPicker({ mode: 'readwrite' })); }
  catch (e) { if (e?.name !== 'AbortError') bao('Không mở được thư mục: ' + (e?.message || e) + '\n' + CHAN, true); }
};
$('chonFile').onclick = async () => {
  if (!window.showOpenFilePicker) { $('inFile').click(); return; }
  try { const hs = await showOpenFilePicker({ multiple: true, types: [{ description: 'PDF, ảnh', accept: { 'application/pdf': ['.pdf'], 'image/*': ['.jpg', '.jpeg', '.png'] } }] }); nap(await Promise.all(hs.map((h) => h.getFile())), null, null, hs[0]); }
  catch (e) { if (e?.name !== 'AbortError') $('inFile').click(); }
};
$('inFile').onchange = (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) nap(fs); };
addEventListener('dragover', (e) => { e.preventDefault(); $('drop').classList.add('over'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('drop').classList.remove('over'); });
addEventListener('drop', async (e) => {
  e.preventDefault(); $('drop').classList.remove('over');
  const fs = [...e.dataTransfer.files], it = [...e.dataTransfer.items].filter((i) => i.kind === 'file');
  try {
    const hs = it[0]?.getAsFileSystemHandle ? await Promise.all(it.map((i) => i.getAsFileSystemHandle().catch(() => null))) : [];
    if (hs.length === 1) {
      const h = hs[0];
      if (h?.kind === 'directory') { if (await h.requestPermission({ mode: 'readwrite' }) !== 'granted') { bao('Chưa được cấp quyền sửa thư mục.', true); return; } await napThuMuc(h); return; }
    }
    if (fs.length) nap(fs, null, null, hs.find((h) => h?.kind === 'file') || null);
  } catch (err) { bao('Không đọc được phần vừa thả: ' + (err?.message || err), true); }
});

// ───────── Đổi tên, tách, ZIP ─────────
async function giongNhau(a, b) {
  if (a.size !== b.size) return false;
  const [x, y] = (await Promise.all([a.arrayBuffer(), b.arrayBuffer()])).map((v) => new Uint8Array(v));
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
}
async function coFile(dir, ten) { try { await dir.getFileHandle(ten); return true; } catch (e) { if (e?.name === 'NotFoundError') return false; throw e; } }
async function ghiMoi(dir, ten, blob) {          // không ghi đè; ghi xong đọc lại so từng byte
  if (await coFile(dir, ten)) throw new Error('đã có file tên này');
  const h = await dir.getFileHandle(ten, { create: true });
  try { const w = await h.createWritable(); await w.write(blob); await w.close(); if (!await giongNhau(blob, await h.getFile())) throw new Error('bản mới không giống bản gốc'); }
  catch (e) { await dir.removeEntry(ten).catch(() => {}); throw e; }
  return h.getFile();
}
async function catPdf(src, d) {
  const o = await PDFLib.PDFDocument.create(), n = d.den - d.tu + 1;
  for (const p of await o.copyPages(src, Array.from({ length: n }, (_, i) => d.tu - 1 + i))) o.addPage(p);
  if (o.getPageCount() !== n) throw new Error('tách thiếu trang');
  return new File([await o.save()], d.moi, { type: 'application/pdf' });
}
const moPdfLib = async (r) => PDFLib.PDFDocument.load(await r.file.arrayBuffer());
function xongGhi() { dangGhi = false; for (const r of files) if (r.hoan) { r.hoan = false; chot(r); } capNhat(); }
/** File chọn lẻ thì trình duyệt không cho đổi tên, chỉ cho sửa trong thư mục: xin đúng thư mục đang chứa các file đó, một lần cho cả lô.
 *  Chỉ nhận file trùng tên và giống từng byte với file đang mở. → true nếu đổi được ít nhất 1 file */
const CHAN = 'Trình duyệt không cho sửa thẳng trong Downloads, Desktop, Documents. Chuyển các file vào một thư mục con rồi chọn thư mục đó, hoặc bấm Tải ZIP.';
async function muonThuMuc() {
  bao('Chọn thư mục đang chứa các file này rồi cho phép sửa, tool sẽ đổi tên ngay tại đó.');
  let dir; try { dir = await showDirectoryPicker({ mode: 'readwrite', ...(neo ? { startIn: neo } : {}) }); } catch (e) { bao(e?.name === 'AbortError' ? 'Chưa đổi tên file nào. ' + CHAN : 'Không mở được thư mục: ' + (e?.message || e) + '\n' + CHAN, true); return false; }
  dangGhi = true; capNhat(); const ten = new Set(); let co = 0;
  try {
    for await (const h of dir.values()) ten.add(h.name.toLowerCase());
    for (const r of files) { if (r.docs.every((d) => !duocDoi(d))) continue; r.vang = true; try { if (await giongNhau(r.file, await (await dir.getFileHandle(r.ten)).getFile())) { r.vang = false; co++; } } catch (e) { /* không có trong thư mục này */ } }
  } catch (e) { co = 0; } finally { xongGhi(); }
  if (!co) { files.forEach((r) => { r.vang = false; }); bao('Thư mục vừa chọn không chứa các file đang mở. Bấm lại và chọn đúng thư mục.', true); return false; }
  thuMuc = dir; muon = true; tenTM = ten; capNhat(); return true;
}
$('doi').onclick = async () => {
  nhanSo(); if (dangGhi) return;
  if (!thuMuc && !await muonThuMuc()) return;
  const loi = [], duyet = []; let n = 0, tong = 0, tach = 0; dangGhi = true; capNhat();
  for (const r of files) {
    const ds = r.vang ? [] : r.docs.filter(duocDoi); if (!ds.length) continue; tong += ds.length; let src = null;
    for (const d of ds) {
      try {
        if (r.docs.length > 1) { src ||= await moPdfLib(r); await ghiMoi(thuMuc, d.moi, await catPdf(src, d)); tach++; d.ly = 'Đã tách ra file riêng'; }
        else if (d.moi !== r.ten) {
          if (d.moi.toLowerCase() === r.ten.toLowerCase()) throw new Error('chỉ khác chữ hoa/thường, giữ nguyên tên cũ');
          r.file = await ghiMoi(thuMuc, d.moi, r.file); d.ly = '';   // có bản mới giống hệt rồi mới xóa bản tên cũ
          try { await thuMuc.removeEntry(r.ten); tenTM.delete(r.ten.toLowerCase()); } catch (e) { d.ly = 'Đã tạo bản tên mới, chưa xóa được bản cũ (file đang mở?)'; loi.push(`${r.ten}: ${d.ly}`); }
        }
        tenTM.add(d.moi.toLowerCase()); duyet.push([r, d]); d.tt = 'xong'; d.chon = false; n++;
      } catch (e) { loi.push(`${r.docs.length > 1 ? `${r.ten} trang ${d.tu}` : r.ten}: ${e?.message || e}`); }
    }
    hen();
  }
  const vang = files.filter((r) => r.vang).length; files.forEach((r) => { r.vang = false; }); if (muon) { thuMuc = null; muon = false; tenTM = new Set(); }   // file ở thư mục khác: lần bấm sau hỏi lại
  xongGhi(); hocTu(duyet);
  bao(`Đã đổi tên ${n}/${tong} file.` + (vang ? ` Còn ${vang} file nằm ở thư mục khác, bấm "Đổi tên" lần nữa và chọn thư mục đó.` : '') + (tach ? ` Có ${tach} file tách ra, file gốc vẫn còn trong thư mục.` : '') + (n ? ' Bấm "Làm bộ mới" để làm hồ sơ khác.' : '') + (loi.length ? '\n' + loi.join('\n') : ''), loi.length > 0);
};
$('zip').onclick = async () => {
  nhanSo();
  dangGhi = true; capNhat();
  try {
    const z = new JSZip(), daCo = new Set(), duyet = [];
    for (const r of files) { const ds = r.docs.filter(duocDoi); if (!ds.length) continue; const src = r.docs.length > 1 ? await moPdfLib(r) : null; for (const d of ds) { const k = d.moi.toLowerCase(); if (daCo.has(k)) throw new Error(`hai file cùng tên ${d.moi}`); daCo.add(k); z.file(d.moi, src ? await catPdf(src, d) : r.file); duyet.push([r, d]); } }
    taiVe(await z.generateAsync({ type: 'blob' }), 'ho-so-da-dat-ten.zip'); xongGhi(); hocTu(duyet);
  } catch (e) { bao('Không tạo được ZIP: ' + (e?.message || e), true); }
  xongGhi();
};
$('copy').onclick = async () => {
  nhanSo();
  const t = [['File cũ', 'Trang', 'Loại', 'Số', 'Số LC', 'Loại tiền', 'Số tiền', 'Ngày', 'Tên mới', 'Kết quả'], ...hetDocs().map(([r, d]) => [r.ten, `${d.tu}-${d.den}`, d.loai?.ten || '', d.bo ? '' : d.gt.so || '', d.gt.lc || '', d.gt.tien?.tt || '', d.gt.tien?.so || '', ngayChu(d.gt.ngay), d.moi || '', NHAN[d.tt]])].map((x) => x.join('\t')).join('\n');
  try { await navigator.clipboard.writeText(t); bao('Đã copy danh sách, dán thẳng vào Excel được. Cột Số và Số LC nên để định dạng Text.'); } catch (e) { bao('Trình duyệt không cho copy.', true); }
};
$('dung').onclick = () => { luot++; dangChay = false; for (const r of files) if (!r.xongDoc) { r.xongDoc = r.dungGiua = true; r.du = false; r.dang = ''; if (r.pages.some(Boolean)) chot(r); else r.docs = [{ khoa: '1', tt: 'loi', ly: 'Đã dừng, chưa đọc', gt: {}, tu: 1, den: 1, chon: false }]; } capNhat(); };
$('all').onchange = (e) => { hetDocs().forEach(([, d]) => { if (d.moi && d.tt !== 'xong' && khopLoc(d)) d.chon = e.target.checked; }); capNhat(); };
addEventListener('beforeunload', (e) => { if (dangGhi) e.preventDefault(); });
veCaiDat();
setTimeout(() => taoMay().catch(() => {}), 50);  // nạp sẵn máy đọc, chọn file là chạy ngay
