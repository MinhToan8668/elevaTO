// Giao diện: nạp file, bảng kết quả, khung xem trước & đặt tên, quản lý loại báo cáo, đổi tên / tách / ZIP.
'use strict';
const $ = (id) => document.getElementById(id);
const tao = (tag, thuoc = {}, ...con) => { const e = Object.assign(document.createElement(tag), thuoc); e.append(...con.filter((x) => x != null)); return e; };
const DUOI = /\.(pdf|jpe?g|png)$/i;

// ───────── Thiết lập (lưu trên trình duyệt) ─────────
const KHOA = 'tenfile_v2';
const banSao = (r) => ({ id: r.id, ma: r.ma, ten: r.ten, tuKhoa: [...r.tuKhoa], mau: r.mau, nhanSo: [...r.nhanSo], nhanNgay: [...r.nhanNgay], nhanTen: [...r.nhanTen], bat: r.bat !== false, ...(r.rieng ? { rieng: true } : {}) });
const macDinh = () => ({ v: 2, loai: MAU.LOAI.map(banSao), cuPhap: [...MAU.CU_PHAP], xoa: [], cach: 'uutien', chung: '' });
function chuan(d) {                              // kiểm dữ liệu nạp vào (localStorage hoặc file người khác gửi)
  if (!d || d.v !== 2 || !Array.isArray(d.loai)) throw new Error('không phải file thiết lập của tool này');
  const chu = (x, n = 200) => String(x ?? '').slice(0, n), ds = (x) => (Array.isArray(x) ? x : []).map((s) => chu(s)).filter(Boolean).slice(0, 60);
  const o = { v: 2, cuPhap: ds(d.cuPhap), xoa: ds(d.xoa), cach: ['uutien', 'tach', 'ghep'].includes(d.cach) ? d.cach : 'uutien', chung: chu(d.chung), loai: [] };
  for (const r of d.loai) if (r && r.id && !o.loai.some((x) => x.id === String(r.id))) o.loai.push(banSao({ id: chu(r.id, 40), ma: chu(r.ma, 40), ten: chu(r.ten), tuKhoa: ds(r.tuKhoa), mau: chu(r.mau), nhanSo: ds(r.nhanSo), nhanNgay: ds(r.nhanNgay), nhanTen: ds(r.nhanTen), bat: r.bat !== false, rieng: !!r.rieng }));
  for (const r of MAU.LOAI) if (!o.loai.some((x) => x.id === r.id) && !o.xoa.includes(r.id)) o.loai.push(banSao(r));   // loại mới thêm ở bản sau
  return o;
}
let TL;
try { TL = chuan(JSON.parse(localStorage.getItem(KHOA))); } catch (e) {
  TL = macDinh();
  try { const cu = localStorage.getItem('tenfile_mau'); if (cu) TL.loai[0].mau = cu.includes('{so}') ? cu : cu + ' {so}'; } catch (e2) {}
}
function luuTL() { try { localStorage.setItem(KHOA, JSON.stringify({ ...TL, loai: TL.loai.map(banSao) })); return true; } catch (e) { bao('Trình duyệt không cho lưu thiết lập. Bấm "Xuất thiết lập" để giữ lại.', true); return false; } }
const timLoai = (id) => TL.loai.find((r) => r.id === id);

// ───────── Trạng thái ─────────
let files = [], thuMuc = null, tenTM = new Set(), luot = 0, dangChay = false, dangGhi = false, locTT = '';
const NHAN = { cho: 'Chờ đọc', ok: 'Đã khớp', xem: 'Cần xem lại', khong: 'Chưa biết loại', loi: 'Lỗi', tay: 'Bạn đã đặt', xong: 'Đã đổi tên' };
function bao(t, loi) { $('bao').textContent = t; $('bao').className = 'bao' + (loi ? ' loi' : ''); $('bao').hidden = !t; }
const moiFile = (file) => ({ file, ten: file.name, laPdf: /\.pdf$/i.test(file.name), N: 0, pages: [], cat: new Set(), noi: new Set(), tay: new Map(), cach: '', docs: [{ khoa: 'cho', tt: 'cho', ly: '', gt: {}, chon: false, tu: 1, den: 1 }], tb: null, dang: '', du: false, loi: '' });

// ───────── Đọc file ─────────
let soDangDoc = 0;
async function docFile(may, r, lan) {
  let f; soDangDoc++;
  try {
    f = await moFile(r.file); r.N = f.soTrang;
    const nho = { goc: 0 }, dang = new Map(), dau = TL.loai.find((x) => x.bat)?.id;
    const lay = (n) => { if (r.pages[n]) return Promise.resolve(r.pages[n]); if (!dang.has(n)) { const h = docTrang(may, f, n, nho, TL.loai); h.catch(() => {}); dang.set(n, h); } return dang.get(n); };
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
    r.du = lan === luot && Array.from({ length: r.N }, (_, i) => r.pages[i + 1]).every(Boolean);
    r.xongDoc = lan === luot;
  } catch (e) { r.loi = e?.name === 'PasswordException' ? 'PDF có mật khẩu' : 'Không mở được file: ' + (e?.message || e); r.xongDoc = true; }
  finally { soDangDoc--; try { await f?.dong(); } catch (e) {} r.dang = ''; if (files.includes(r)) { chot(r); hen(); } }
}
let batDau = 0;
async function chay(ds) {
  const lan = ++luot; dangChay = true; batDau = performance.now(); capNhat();
  try {
    const may = await taoMay(); let i = 0;
    await Promise.all(Array.from({ length: SO_VIET + 1 }, async () => { while (i < ds.length && lan === luot) await docFile(may, ds[i++], lan); }));
  } catch (e) { bao('Không khởi động được máy đọc chữ: ' + (e?.message || e), true); }
  if (lan === luot) { dangChay = false; window.giay = (performance.now() - batDau) / 1000; capNhat(); }
}

// ───────── Từ các trang đã đọc → danh sách báo cáo trong file ─────────
const tenSo = (g) => ({ so: g.so?.v, ngay: g.ngay?.v, ky: g.ky?.v, ten: g.ten?.v, mst: g.mst?.v });
function giaTri(r, d) {                          // giá trị đọc được + phần người dùng sửa tay
  const loai = d.loai, g = d.dau?.lines ? BC.layGiaTri(d.dau, loai || (d.tieuDe ? BC.goiY(d.tieuDe, null) : null)) : {}, t = r.tay.get(d.khoa) || {};
  const o = { ...tenSo(g) }; for (const k of ['so', 'ngay', 'ky', 'ten']) if (t[k] !== undefined) o[k] = t[k];
  return { g, o };
}
function chotDoan(r, s) {                        // 1 đoạn trang → loại, giá trị, tên gốc, độ chắc
  const t = r.tay.get(s.khoa) || {}, loai = t.loai ? timLoai(t.loai) : timLoai(s.id);
  const d = { ...s, loai, tt: 'ok', ly: '' }, { g, o } = giaTri(r, d);
  const y = !loai && s.tieuDe ? BC.goiY(s.tieuDe, g) : null, l = loai || y;
  d.goiY = y; d.gt = { ...o, loai: l?.ma, tenloai: l?.ten, goc: r.ten.replace(/\.[^.]+$/, ''), trang: s.tu === s.den ? String(s.tu) : `${s.tu}-${s.den}` };
  d.mau = t.mau || (loai && TL.chung) || l?.mau || ''; d.doc = g;
  if (!l) { d.tt = 'khong'; d.ly = 'Không thấy tiêu đề quen, mở xem để đặt tên'; return d; }
  if (y) { d.tt = 'khong'; d.ly = `Tiêu đề: ${s.tieuDe}`; return d; }
  if (t.loai || t.so !== undefined || t.mau) { d.tt = 'tay'; return d; }
  const dung = BC.dungTen(d.mau, { ...d.gt, stt: 1 }).dung, lo = [];
  if (loai.id === 'tkhq') {
    const k = TK.chotFile(r.pages.filter((p) => p && p.tk && p.n >= s.tu && p.n <= s.den).map((p) => ({ ...p.tk, trang: p.n })), false);
    if (k.so[0]) d.gt.so = k.so[0];
    if (k.tt === 'ok') d.ly = k.ly; else lo.push(k.ly);
  } else {
    if (s.khop < 0.88) lo.push('Tiêu đề đọc chưa rõ');
    if (dung.includes('so') && g.so && !g.so.ws.every((w) => w.kt || !/\d/.test(w.t))) lo.push('Số đọc 2 lần chưa khớp');
    d.ly = dung.includes('so') ? 'Số đọc 2 lần khớp nhau' : 'Đúng tiêu đề';
  }
  if (['ngay', 'thang', 'nam', 'ky'].some((k) => dung.includes(k))) { const n = dung.includes('ky') ? g.ky : g.ngay; if (n && !n.ws.every((w) => w.kt || !/\d/.test(w.t))) lo.push('Ngày đọc 2 lần chưa khớp'); }
  if (dung.includes('ten') && g.ten && g.ten.ws.reduce((a, w) => a + w.c, 0) / g.ten.ws.length < 82) lo.push('Tên công ty đọc chưa rõ');
  if (lo.length) { d.tt = 'xem'; d.ly = lo.join('. ').replace(/, so lại với ảnh/g, '') + ', so lại với ảnh'; }
  return d;
}
function chot(r) {
  if (r.docs.some((d) => d.tt === 'xong')) return;
  const cu = new Map(r.docs.map((d) => [d.khoa, d]));
  if (r.loi) { r.docs = [{ khoa: '1', tt: 'loi', ly: r.loi, gt: {}, tu: 1, den: 1, chon: false }]; r.doan = []; return; }
  if (!r.xongDoc) return;
  const ps = r.pages.filter(Boolean); if (!ps.length) return;
  const cach = r.cach || TL.cach;
  const doan = BC.chiaBaoCao(ps, TL.loai, r.cat, r.noi).map((s) => ({ ...s, khoa: String(s.tu) }));
  doan.at(-1).den = r.N; r.doan = doan;
  if (cach === 'tach' && r.laPdf && doan.length > 1) r.docs = doan.map((s) => chotDoan(r, s));
  else {
    // tờ khai chưa chắc thì vẫn hơn loại khác; còn lại theo thứ tự ưu tiên người dùng xếp
    const hang = (s) => { const i = TL.loai.findIndex((l) => l.id === (r.tay.get(s.khoa)?.loai || s.id)); return i < 0 ? (s.tieuDe ? 900 : 999) : i; };
    const ds = doan.map((s) => chotDoan(r, s)), chinh = [...ds].sort((a, b) => hang(a) - hang(b) || a.tu - b.tu)[0];
    const biet = ds.filter((d) => d.loai);
    if (cach === 'ghep' && biet.length > 1) {
      const m = new Map(); for (const d of biet) { const k = d.loai.id; if (!m.has(k)) m.set(k, []); m.get(k).push(d); }
      const xau = ds.find((d) => d.tt === 'khong') || biet.find((d) => d.tt === 'xem');
      r.docs = [{ ...chinh, ghep: [...m.values()], tt: xau ? 'xem' : 'ok', ly: xau ? `Trang ${xau.tu}: ${xau.ly}` : `Ghép ${biet.length} báo cáo` }];
    } else {
      const khac = [...new Set(ds.filter((d) => d !== chinh).map((d) => d.loai?.ma || 'chưa rõ'))].filter((x) => x !== 'chưa rõ');
      if (khac.length && r.du) chinh.ly += `. File còn có ${khac.join(', ')}`;
      r.docs = [chinh];
    }
    Object.assign(r.docs[0], { tu0: r.docs[0].tu, tu: 1, den: r.N });
  }
  for (const d of r.docs) {
    const t = r.tay.get(d.khoa) || {}; d.tenTay = t.tenMoi; if (t.tenMoi) { d.tt = 'tay'; d.ly = ''; }
    const c = cu.get(d.khoa); d.chon = c && c.tt === d.tt && c.khoa !== 'cho' ? c.chon : ['ok', 'tay'].includes(d.tt);
  }
}

// ───────── Tên mới ─────────
const hetDocs = () => files.flatMap((r) => r.docs.map((d) => [r, d]));
function tenCua(d, stt) {
  if (d.tenTay) return { ten: d.tenTay, thieu: [] };
  if (!d.mau) return { ten: '', thieu: [] };
  if (!d.ghep) return BC.dungTen(d.mau, { ...d.gt, stt });
  const thieu = [], ten = d.ghep.map((ds) => { const sos = [...new Set(ds.map((x) => x.gt.so).filter(Boolean))], x = BC.dungTen(ds[0].mau, { ...ds[0].gt, so: sos.join(', '), stt }); thieu.push(...x.thieu); return x.ten; });
  return { ten: ten.join(' + ').slice(0, 170), thieu };
}
function tinhTen() {
  const daCo = new Set(tenTM); let stt = 0;
  for (const [r, d] of hetDocs()) {
    if (d.tt === 'xong') { daCo.add(d.moi.toLowerCase()); continue; }
    if (['cho', 'loi'].includes(d.tt)) { d.moi = d.tenTay ? BC.tranhTrung(d.tenTay, r.ten, daCo) : ''; if (d.moi) daCo.add(d.moi.toLowerCase()); continue; }
    const x = tenCua(d, ++stt); d.thieu = x.thieu;
    d.moi = x.ten && !x.thieu.length ? BC.tranhTrung(x.ten, r.docs.length > 1 ? '.pdf' : r.ten, daCo) : '';
    if (d.moi) daCo.add(d.moi.toLowerCase()); else if (d.tt === 'ok' || d.tt === 'tay') { d.tt = 'xem'; d.chon = false; }
    if (!d.moi) d.ly = x.thieu.length ? 'Chưa đọc được ' + x.thieu.join(', ') : d.ly;
  }
}
const duocDoi = (d) => d.chon && d.moi && !['xong', 'cho', 'loi'].includes(d.tt) || (d.tt === 'loi' && d.chon && d.moi);

// ───────── Bảng ─────────
function sua(r, d, them) { r.tay.set(d.khoa, { ...(r.tay.get(d.khoa) || {}), ...them }); if (d.tt === 'loi') { d.tenTay = r.tay.get(d.khoa).tenMoi; d.chon = !!d.tenTay; } else { const k = d.khoa; chot(r); const m = r.docs.find((x) => x.khoa === k); if (m && m.tt === 'tay') m.chon = true; } capNhat(); }
function dongMoi(r, khoa) {
  const e = { ck: tao('input', { type: 'checkbox' }), anh: tao('button', { type: 'button', className: 'anh', title: 'Xem và đặt tên' }), cu: tao('td', { className: 'cu' }), loai: tao('span', { className: 'tag loai' }), so: tao('input', { type: 'text', className: 'so', spellcheck: false, autocomplete: 'off' }), ten: tao('input', { type: 'text', className: 'ten', spellcheck: false, autocomplete: 'off' }), tag: tao('span'), ly: tao('small'), xem: tao('button', { type: 'button', className: 'btn sm', textContent: 'Xem và đặt tên' }) };
  const d = () => r.docs.find((x) => x.khoa === khoa);
  e.ck.onchange = () => { d().chon = e.ck.checked; capNhat(); };
  e.so.oninput = () => sua(r, d(), { so: e.so.value.trim(), tenMoi: undefined });
  e.ten.onchange = () => { const v = e.ten.value.trim().replace(DUOI, '').replace(/[\\/:*?"<>|]/g, '-'); sua(r, d(), { tenMoi: v || undefined }); };
  e.anh.onclick = e.xem.onclick = () => moXem(r, khoa);
  e.ck.setAttribute('aria-label', 'Chọn ' + r.ten); e.so.setAttribute('aria-label', 'Số của ' + r.ten); e.ten.setAttribute('aria-label', 'Tên mới của ' + r.ten);
  e.tr = tao('tr', {}, tao('td', {}, e.ck), tao('td', {}, e.anh), e.cu, tao('td', {}, e.loai), tao('td', {}, e.so), tao('td', {}, e.ten), tao('td', {}, e.tag, e.ly, e.xem));
  return e;
}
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
    e.tr.hidden = !!locTT && !(locTT === 'xem' ? ['xem', 'khong', 'loi'].includes(d.tt) : d.tt === locTT); if (!e.tr.hidden) hien++;
    e.ck.checked = !!d.chon; e.ck.disabled = !d.moi || xong;
    e.cu.textContent = r.docs.length > 1 ? (d.tu === d.den ? `Trang ${d.tu}` : `Trang ${d.tu}–${d.den}`) : r.ten;
    e.loai.textContent = d.ghep ? d.ghep.map((x) => x[0].loai.ma).join(' + ') : d.loai?.ten || (d.goiY ? 'Mới: ' + d.goiY.ma : ''); e.loai.hidden = !e.loai.textContent;
    dat(e.so, d.ghep ? '' : d.gt.so || ''); e.so.disabled = xong || !!d.ghep || ['cho', 'loi'].includes(d.tt);
    dat(e.ten, d.moi || ''); e.ten.disabled = xong || d.tt === 'cho';
    const a = d.dau?.anh || '';
    if (e.a !== a) { e.a = a; e.anh.replaceChildren(a ? tao('img', { src: a, alt: 'Đầu trang ' + (d.tu0 || d.tu), loading: 'lazy' }) : 'Mở xem'); } e.anh.hidden = d.tt === 'cho';
    e.tag.className = 'tag ' + d.tt; e.tag.textContent = r.dang || NHAN[d.tt];
    e.ly.textContent = r.dang ? '' : [d.tu0 > 1 && !xong ? 'Trang ' + d.tu0 : '', d.ly].filter(Boolean).join('. '); e.xem.hidden = xong || d.tt === 'cho';
  }
  r.tb.hidden = !hien;
}
let _hen = 0; const hen = () => { if (!_hen) _hen = setTimeout(() => { _hen = 0; capNhat(); }, 120); };
function capNhat() {
  tinhTen(); files.forEach(veFile);
  const ds = hetDocs().map((x) => x[1]), dem = (...t) => ds.filter((d) => t.includes(d.tt)).length, xong = files.filter((r) => r.xongDoc).length, chon = ds.filter(duocDoi).length;
  $('kq').hidden = !files.length;
  $('tien').textContent = `Đã đọc ${xong}/${files.length} file`;
  $('pg').value = files.length ? xong / files.length : 0; $('pg').hidden = $('dung').hidden = !dangChay;
  $('loc').replaceChildren(...[['', 'Tất cả', ds.length], ['ok', 'Đã khớp', dem('ok')], ['xem', 'Cần xem', dem('xem', 'khong', 'loi')], ['tay', 'Bạn đã đặt', dem('tay')], ['xong', 'Đã đổi tên', dem('xong')]].filter((x) => !x[0] || x[2] || x[0] === locTT)
    .map(([k, t, n]) => { const b = tao('button', { type: 'button', textContent: `${t} ${n}`, onclick: () => { locTT = k; capNhat(); } }); b.setAttribute('aria-pressed', locTT === k); return b; }));
  $('doi').hidden = !thuMuc; $('doi').textContent = `Đổi tên ${chon} file`; $('zip').textContent = `Tải ZIP ${chon} file`;
  $('doi').disabled = $('zip').disabled = !chon || dangChay || dangGhi; $('chonTM').disabled = $('chonFile').disabled = $('cach').disabled = dangGhi;
  const mo = ds.filter((d) => d.moi && d.tt !== 'xong'); $('all').checked = mo.length > 0 && mo.every((d) => d.chon);
  if ($('dlg').open && !X.ban) veNutTiep();
}
function tinhLai() { files.forEach(chot); capNhat(); }

// ───────── Khung xem trước và đặt tên ─────────
const X = { r: null, khoa: '', trang: 1, f: null, form: null, gt: null, ban: false };
const ngayChu = (n) => n ? `${String(n.d).padStart(2, '0')}/${String(n.m).padStart(2, '0')}/${n.y}` : '';
const doanXem = () => X.r.doan?.find((s) => s.khoa === X.khoa) || X.r.doan?.[0] || { khoa: X.khoa || '1', tu: 1, den: X.r.N || 1, id: '', tieuDe: '' };
async function moXem(r, khoa, trang) {
  if (X.r !== r) { try { await X.f?.dong(); } catch (e) {} X.f = null; }
  X.r = r; X.khoa = khoa; const s = doanXem(); X.khoa = s.khoa; X.trang = trang || s.tu;
  if (!$('dlg').open) $('dlg').showModal();
  napForm(chotDoan(r, s)); vePhan(); await veTrang();
}
function dongXem() { $('dlg').close(); }
$('dlg').addEventListener('close', async () => { try { await X.f?.dong(); } catch (e) {} X.f = null; X.r = null; });
let _ve = 0;
async function veTrang() {
  const lan = ++_ve, r = X.r; $('trSo').textContent = `Trang ${X.trang}/${r.N || 1}`; $('trTruoc').disabled = X.trang <= 1; $('trSau').disabled = X.trang >= r.N;
  try {
    X.f ||= await moFile(r.file); r.N ||= X.f.soTrang; const c = await X.f.ve(X.trang, 1400), g = r.pages[X.trang]?.goc || 0; if (lan !== _ve) return;
    $('trAnh').src = (g ? xoay(c, g) : c).toDataURL('image/jpeg', 0.8);
  } catch (e) { if (lan === _ve) { $('trAnh').removeAttribute('src'); $('trSo').textContent = 'Không mở được trang'; } }
}
function napForm(d) {
  const r = X.r; X.d = d; X.form = banSao(d.loai || d.goiY || { ...BC.goiY('', d.doc), ma: '', ten: '', tuKhoa: [''] }); X.gt = { ...d.gt }; X.nhan = '';
  if (d.loai) X.form.mau = r.tay.get(d.khoa)?.mau || d.loai.mau;
  $('fTieuDe').textContent = r.ten;
  $('fLoai').replaceChildren(tao('option', { value: '', textContent: '+ Loại mới' }), ...TL.loai.map((l) => tao('option', { value: l.id, textContent: `${l.ma}: ${l.ten}` })));
  veForm(); veChip();
}
function veForm() {
  const m = X.form, g = X.gt, dat = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v ?? ''; };
  $('fLoai').value = m.id; dat('fTen', m.ten); dat('fMa', m.ma); dat('fMau', m.mau); if (X.dong === undefined || X.dongCua !== X.d) { X.dong = X.d.loai && m.id === X.d.loai.id ? '' : X.d.tieuDe || ''; X.dongCua = X.d; } dat('fDong', X.dong);
  dat('fSo', g.so); dat('fNgay', X.ngayGo ?? ngayChu(g.ngay)); dat('fKy', g.ky); dat('fCty', g.ten);
  const x = BC.dungTen(m.mau, { ...g, loai: m.ma, tenloai: m.ten, stt: 1 });
  $('fKq').textContent = x.thieu.length ? 'Còn thiếu: ' + x.thieu.join(', ') : x.ten ? x.ten + (X.r.laPdf ? '.pdf' : '') : 'Chưa có cú pháp'; $('fKq').className = 'kq' + (x.thieu.length || !x.ten ? ' thieu' : '');
  X.ten = x.thieu.length ? '' : x.ten; $('fRieng').disabled = !X.ten;
  const nhan = m.nhanSo[0]; $('fNhan').textContent = nhan ? `Số lấy ở sau chữ "${nhan}". Bấm số khác bên dưới để đổi, lần sau tool lấy đúng chỗ đó:` : 'Bấm số đúng bên dưới, lần sau tool lấy đúng chỗ đó:';
  const n = cungLoai(); $('fLuu').textContent = n > 1 ? `Lưu và áp dụng cho ${n} báo cáo` : 'Lưu loại này'; $('fLuu').disabled = !m.ten || !m.ma || !m.mau;
  $('cDong').querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', BC.gon(c.textContent) === BC.gon(X.dong || '')));
}
const formLuu = () => { const m = banSao(X.form), d = (X.dong || '').trim(); m.tuKhoa = m.tuKhoa.filter(Boolean); if (d && !m.tuKhoa.some((k) => BC.gon(k) === BC.gon(d))) m.tuKhoa.push(d); return m; };
function cungLoai() {                            // bao nhiêu báo cáo sẽ nhận loại này
  const m = { ...formLuu(), bat: true }, ds = m.id ? TL.loai.map((l) => l.id === m.id ? m : l) : [{ ...m, id: '_moi' }, ...TL.loai], id = m.id || '_moi'; let n = 0;
  for (const r of files) for (const s of r.doan || []) { if (r === X.r && s.khoa === X.khoa) { n++; continue; } if (s.dau?.lines?.length && !r.tay.get(s.khoa)?.loai && BC.phanLoai(s.dau, ds).id === id) n++; }
  return n;
}
function veChip() {
  const p = X.d.dau, L = p?.lines || [], bam = (t, fn) => tao('button', { type: 'button', className: 'chip', textContent: t, onclick: fn }), da = new Set();
  $('cDong').replaceChildren(...L.flatMap((l) => BC.cum(l)).filter((c) => { const t = BC.chuDong(c); return t.length <= 45 || t === t.toUpperCase(); }).map((c) => BC.gonTieuDe(BC.chuDong(c))).filter((t) => { const g = BC.gon(t); if (g.length < 6 || g.length > 90 || da.has(g) || (g.match(/\d/g) || []).length > g.length / 4) return false; da.add(g); return true; }).slice(0, 8)
    .map((t) => bam(t, () => { X.dong = t; if (!X.form.id) { const y = BC.goiY(t, X.d.doc); X.form.ten = y.ten; X.form.ma = y.ma; } veForm(); })));
  if (!$('cDong').children.length) $('cDong').append(tao('span', { className: 'nho', textContent: 'Trang này không đọc ra chữ, bạn tự gõ tên vào ô trên.' }));
  const so = []; da.clear();
  for (const l of L) { const n = BC.docNgay(BC.chuDong(l)); if (n && !da.has('n' + ngayChu(n))) { da.add('n' + ngayChu(n)); so.push(bam('Ngày ' + ngayChu(n), () => { X.gt.ngay = n; X.ngayGo = undefined; X.suaTay = { ...X.suaTay, ngay: n }; veForm(); })); }
    for (const w of l.ws) { const v = w.t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''); if (!/\d/.test(v) || v.length < 3 || da.has(v) || (/^[\d/.-]+$/.test(v) && BC.docNgay(v))) continue; da.add(v); const nhan = BC.nhanTruoc(l, w); so.push(bam((nhan ? nhan + ' ' : '') + v, () => { X.gt.so = v; X.suaTay = { ...X.suaTay, so: v }; if (nhan) X.form.nhanSo = [nhan, ...X.form.nhanSo.filter((x) => x !== nhan)]; veForm(); })); } }
  X.suaTay = {}; X.ngayGo = undefined; $('cSo').replaceChildren(...so.slice(0, 16));
  $('cBien').replaceChildren(...['so', 'ngay', 'ky', 'ten:ngan', 'mst', 'loai', 'stt:3', 'goc'].map((k) => bam(`+ ${BC.BIEN[k.split(':')[0]]}`, () => { const o = $('fMau'), i = o.selectionStart ?? o.value.length, c = o.value.slice(0, i), s = c && !/[\s_\-[(]$/.test(c) ? ' ' : ''; X.form.mau = c + s + `{${k}}` + o.value.slice(o.selectionEnd ?? i); o.value = X.form.mau; veForm(); o.focus(); })));
  $('cMau').replaceChildren(...TL.cuPhap.map((c) => bam(c, () => { X.form.mau = c; $('fMau').value = c; veForm(); })));
}
function vePhan() {                              // file nhiều báo cáo: chọn đoạn, tách / gộp
  const r = X.r, ds = r.doan || []; $('fPhan').replaceChildren(); if (!r.laPdf || r.N < 2 || r.loi) return;
  const k = tao('div', { className: 'chips' }, ...ds.map((s) => { const l = timLoai(r.tay.get(s.khoa)?.loai || s.id); return tao('button', { type: 'button', className: 'chip' + (s.khoa === X.khoa ? ' on' : ''), textContent: `${l?.ma || 'Chưa rõ'}, trang ${s.tu === s.den ? s.tu : s.tu + '–' + s.den}`, onclick: () => moXem(r, s.khoa) }); }));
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
  if (c === 'tach' && !r.du) { $('fPhan').replaceChildren(tao('p', { className: 'nho', textContent: 'Đang đọc nốt các trang còn lại…' })); X.ban = true; try { await docFile(await taoMay(), r, luot); } catch (e) { bao('Không đọc tiếp được: ' + (e?.message || e), true); } X.ban = false; }
  chot(r); capNhat(); if (X.r === r) moXem(r, X.khoa);
}
const canXem = () => hetDocs().filter(([, d]) => ['xem', 'khong', 'loi'].includes(d.tt));
function veNutTiep() { const n = canXem().filter(([r, d]) => r !== X.r || d.khoa !== X.khoa).length; $('fTiep').disabled = !n; $('fTiep').textContent = n ? `Báo cáo cần xem tiếp theo (${n})` : 'Không còn báo cáo cần xem'; }
function tiepTheo() {
  const ds = hetDocs(), i = ds.findIndex(([r, d]) => r === X.r && d.khoa === X.khoa), sau = [...ds.slice(i + 1), ...ds.slice(0, Math.max(0, i))].find(([, d]) => ['xem', 'khong', 'loi'].includes(d.tt));
  if (sau) moXem(sau[0], sau[1].khoa); else dongXem();
}
const tayForm = () => ({ ...X.suaTay });
$('fLuu').onclick = () => {
  const m = formLuu(), khoa = X.khoa, r = X.r;
  if (!m.id) { m.id = 'r' + Date.now().toString(36); m.rieng = true; TL.loai.splice(0, 0, m); if (TL.loai[1]?.id === 'tkhq') TL.loai.splice(0, 2, TL.loai[1], m); }
  else TL.loai = TL.loai.map((l) => l.id === m.id ? m : l);
  const cu = r.tay.get(khoa) || {}; r.tay.set(khoa, { ...cu, mau: undefined, tenMoi: undefined, ...tayForm(), loai: m.id });
  luuTL(); veCaiDat(); tinhLai(); tiepTheo();
};
$('fRieng').onclick = () => {
  const r = X.r, d = r.docs.find((x) => x.khoa === X.khoa) || r.docs[0], ten = X.ten; if (!ten) return;
  sua(r, d, { tenMoi: ten }); tiepTheo();
};
$('fTiep').onclick = tiepTheo; $('dong').onclick = dongXem;
$('trTruoc').onclick = () => { X.trang--; vePhan(); veTrang(); }; $('trSau').onclick = () => { X.trang++; vePhan(); veTrang(); };
$('phong').onclick = () => { const i = $('trAnh'), to = i.style.width !== '190%'; i.style.width = to ? '190%' : ''; $('phong').textContent = to ? 'Thu nhỏ' : 'Phóng to'; };
$('fLoai').onchange = () => { const l = timLoai($('fLoai').value); X.form = l ? banSao(l) : banSao(BC.goiY(X.d.tieuDe || '', X.d.doc)); const g = X.d.dau?.lines ? tenSo(BC.layGiaTri(X.d.dau, X.form)) : {}; X.gt = { ...X.gt, ...g, ...X.suaTay }; X.dong = l && X.d.tieuDe && l.tuKhoa.some((k) => BC.gon(k) === BC.gon(X.d.tieuDe)) ? '' : X.d.tieuDe || ''; veForm(); };
$('fTen').oninput = (e) => { X.form.ten = e.target.value.trim(); veForm(); }; $('fMa').oninput = (e) => { X.form.ma = e.target.value.trim(); veForm(); };
$('fDong').oninput = (e) => { X.dong = e.target.value; veForm(); }; $('fMau').oninput = (e) => { X.form.mau = e.target.value; veForm(); };
for (const [id, k] of [['fSo', 'so'], ['fKy', 'ky'], ['fCty', 'ten']]) $(id).oninput = (e) => { X.gt[k] = e.target.value.trim(); X.suaTay = { ...X.suaTay, [k]: X.gt[k] }; veForm(); };
$('fNgay').oninput = (e) => { X.ngayGo = e.target.value; X.gt.ngay = BC.docNgay(X.ngayGo); X.suaTay = { ...X.suaTay, ngay: X.gt.ngay }; veForm(); };

// ───────── Trang loại báo cáo và cú pháp ─────────
const THU = { so: '0001234', ngay: { d: 5, m: 7, y: 2024 }, ky: 'Q2.2024', ten: 'CÔNG TY TNHH VÍ DỤ', mst: '0300000001', loai: 'HD', tenloai: 'Hóa đơn', goc: 'scan01', stt: 1, trang: '1-3' };
const thu = (mau, r) => { const x = BC.dungTen(mau, { ...THU, ...(r ? { loai: r.ma, tenloai: r.ten } : {}) }); return x.thieu.length ? 'Lỗi: ' + x.thieu.join(', ') : x.ten + '.pdf'; };
function veCaiDat() {
  $('chung').replaceChildren(tao('option', { value: '', textContent: 'Theo từng loại báo cáo' }), ...TL.cuPhap.map((c) => tao('option', { value: c, textContent: c }))); if (TL.chung && !TL.cuPhap.includes(TL.chung)) TL.chung = ''; $('chung').value = TL.chung; $('cach').value = TL.cach;
  $('cpl').replaceChildren(...TL.cuPhap.map((c, i) => tao('span', { title: thu(c) }, tao('code', { textContent: c }), ' ', tao('button', { className: 'btn sm', textContent: 'Xóa', onclick: () => { TL.cuPhap.splice(i, 1); luuTL(); veCaiDat(); tinhLai(); } }))));
  const tim = BC.gon($('tim').value), mo = new Set([...$('dsLoai').querySelectorAll('details[open]')].map((e) => e.dataset.id));
  $('dsLoai').replaceChildren(...TL.loai.map((r, i) => {
    if (tim && !BC.gon(r.ma + r.ten + r.tuKhoa.join('')).includes(tim)) return null;
    const luu = () => { luuTL(); tinhLai(); }, ck = tao('input', { type: 'checkbox', checked: r.bat, onclick: (e) => { e.stopPropagation(); r.bat = e.target.checked; the.classList.toggle('tat', !r.bat); luu(); } }); ck.setAttribute('aria-label', 'Dùng loại ' + r.ten);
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
      o('Tiêu đề, mỗi dòng một kiểu', r.tuKhoa.join('\n'), (v) => { r.tuKhoa = ds(v, /\n/); }, true);
      o('Số nằm sau chữ', r.nhanSo.join(', '), (v) => { r.nhanSo = ds(v); }); o('Ngày nằm sau chữ', r.nhanNgay.join(', '), (v) => { r.nhanNgay = ds(v); });
      f.append(tao('span', { textContent: 'Ví dụ' }), vd, tao('span'), tao('span', {}, tao('button', { type: 'button', className: 'btn sm', textContent: 'Xóa loại này', onclick: () => { if (!confirm(`Xóa loại "${r.ten}"?`)) return; TL.loai.splice(TL.loai.indexOf(r), 1); if (!r.rieng) TL.xoa.push(r.id); luu(); veCaiDat(); } })));
      the.append(f);
    });
    return the;
  }).filter(Boolean));
}
$('bienTb').append(...[['{so}', 'Số tờ khai, hóa đơn, hợp đồng', '{so:-6} lấy 6 ký tự cuối'], ['{ngay}', 'Ngày trên báo cáo, 05.07.2024', '{ngay:yyyymmdd}, {ngay:dd-mm-yy}'], ['{ky}', 'Kỳ báo cáo: Q2.2024, T06.2024, 2024', ''], ['{ten}', 'Tên công ty', '{ten:ngan} bỏ "CÔNG TY TNHH", {ten:khongdau} bỏ dấu'], ['{mst}', 'Mã số thuế', ''], ['{loai}, {tenloai}', 'Viết tắt, tên đầy đủ của loại', ''], ['{stt}', 'Số thứ tự', '{stt:3} ra 001'], ['{goc}', 'Tên file cũ', ''], ['{trang}', 'Trang trong file gốc', ''], ['{thang}, {nam}', 'Tháng, năm của ngày', '']].map((x) => tao('tr', {}, tao('td', {}, tao('code', { textContent: x[0] })), tao('td', { textContent: x[1] }), tao('td', { textContent: x[2] }))));
$('tim').oninput = veCaiDat;
$('cpMoi').oninput = () => { const v = $('cpMoi').value.trim(); $('cpThu').textContent = v ? thu(v) : ''; };
$('cpThem').onclick = () => { const v = $('cpMoi').value.trim(); if (!v) return; if (/^Lỗi/.test(thu(v)) || !/\{/.test(v)) { bao('Cú pháp chưa đúng: ' + (/\{/.test(v) ? thu(v) : 'cần ít nhất một biến như {so}'), true); return; } bao(''); if (!TL.cuPhap.includes(v)) TL.cuPhap.push(v); $('cpMoi').value = $('cpThu').textContent = ''; luuTL(); veCaiDat(); };
$('themLoai').onclick = () => { const m = { id: 'r' + Date.now().toString(36), ma: 'MOI', ten: 'Loại mới', tuKhoa: [], mau: '{loai} {so}', nhanSo: [], nhanNgay: [], nhanTen: [], bat: true, rieng: true }; TL.loai.unshift(m); $('tim').value = ''; luuTL(); veCaiDat(); $('dsLoai').firstChild.open = true; };
const taiVe = (blob, ten) => { const a = tao('a', { href: URL.createObjectURL(blob), download: ten }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
$('xuat').onclick = () => taiVe(new Blob([JSON.stringify({ ...TL, loai: TL.loai.map(banSao) }, null, 1)], { type: 'application/json' }), 'thiet-lap-dat-ten.json');
$('nhap').onclick = () => $('inTL').click();
$('inTL').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const m = chuan(JSON.parse(await f.text())); if (!confirm('Thay toàn bộ thiết lập hiện tại bằng file này?')) return; TL = m; luuTL(); veCaiDat(); tinhLai(); bao('Đã nhập thiết lập.'); } catch (err) { bao('Không nhập được: ' + (err?.message || err), true); } };
$('goc').onclick = () => { if (!confirm('Xóa mọi loại và cú pháp bạn đã thêm, về bộ có sẵn?')) return; TL = macDinh(); luuTL(); veCaiDat(); tinhLai(); };
for (const [a, b] of [[1, 2], [2, 1]]) $('tab' + a).onclick = () => { $('p' + a).hidden = false; $('p' + b).hidden = true; $('tab' + a).setAttribute('aria-selected', true); $('tab' + b).setAttribute('aria-selected', false); };
$('chung').onchange = () => { TL.chung = $('chung').value; luuTL(); tinhLai(); };
$('cach').onchange = () => { TL.cach = $('cach').value; luuTL(); const thieu = files.filter((r) => !r.loi && !r.du && !r.docs.some((d) => d.tt === 'xong')); if (TL.cach !== 'uutien' && thieu.length) { thieu.forEach((r) => { r.xongDoc = false; }); chay(thieu).then(tinhLai); } else tinhLai(); };

// ───────── Nạp file ─────────
function nap(ds, dir, ten) {
  if (dangGhi) return; bao('');
  ds = ds.filter((f) => DUOI.test(f.name)).sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }));
  if (!ds.length) { bao('Không thấy file PDF, JPG hay PNG nào.', true); return; }
  for (const r of files) { r.tb?.remove(); for (const p of r.pages) if (p?.anh) URL.revokeObjectURL(p.anh); }
  thuMuc = dir || null; tenTM = ten || new Set(); locTT = ''; files = ds.map(moiFile); chay(files);
}
async function napThuMuc(dir) {
  const hs = [], ten = new Set();
  for await (const h of dir.values()) { ten.add(h.name.toLowerCase()); if (h.kind === 'file' && DUOI.test(h.name)) hs.push(h); }
  nap(await Promise.all(hs.map((h) => h.getFile())), dir, ten);
}
$('chonTM').onclick = async () => {
  if (!window.showDirectoryPicker) { bao('Trình duyệt này không cho sửa thư mục. Bấm "Chọn file" rồi tải ZIP, hoặc mở bằng Edge/Chrome.', true); return; }
  try { await napThuMuc(await showDirectoryPicker({ mode: 'readwrite' })); }
  catch (e) { if (e?.name !== 'AbortError') bao('Không mở được thư mục: ' + (e?.message || e) + '\nThử một thư mục con, hoặc bấm "Chọn file" rồi tải ZIP.', true); }
};
$('chonFile').onclick = () => $('inFile').click();
$('inFile').onchange = (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) nap(fs); };
addEventListener('dragover', (e) => { e.preventDefault(); $('drop').classList.add('over'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('drop').classList.remove('over'); });
addEventListener('drop', async (e) => {
  e.preventDefault(); $('drop').classList.remove('over');
  const fs = [...e.dataTransfer.files], it = [...e.dataTransfer.items].filter((i) => i.kind === 'file');
  try {
    if (it.length === 1 && it[0].getAsFileSystemHandle) {
      const h = await it[0].getAsFileSystemHandle();
      if (h?.kind === 'directory') { if (await h.requestPermission({ mode: 'readwrite' }) !== 'granted') { bao('Chưa được cấp quyền sửa thư mục.', true); return; } await napThuMuc(h); return; }
    }
    if (fs.length) nap(fs);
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
$('doi').onclick = async () => {
  const loi = []; let n = 0, tong = 0, tach = 0; dangGhi = true; capNhat();
  for (const r of files) {
    const ds = r.docs.filter(duocDoi); if (!ds.length) continue; tong += ds.length; let src = null;
    for (const d of ds) {
      try {
        if (r.docs.length > 1) { src ||= await moPdfLib(r); await ghiMoi(thuMuc, d.moi, await catPdf(src, d)); tach++; d.ly = 'Đã tách ra file riêng'; }
        else if (d.moi !== r.ten) {
          if (d.moi.toLowerCase() === r.ten.toLowerCase()) throw new Error('chỉ khác chữ hoa/thường, giữ nguyên tên cũ');
          r.file = await ghiMoi(thuMuc, d.moi, r.file); d.ly = '';   // có bản mới giống hệt rồi mới xóa bản tên cũ
          try { await thuMuc.removeEntry(r.ten); tenTM.delete(r.ten.toLowerCase()); } catch (e) { d.ly = 'Đã tạo bản tên mới, chưa xóa được bản cũ (file đang mở?)'; loi.push(`${r.ten}: ${d.ly}`); }
        }
        tenTM.add(d.moi.toLowerCase()); d.tt = 'xong'; d.chon = false; n++;
      } catch (e) { loi.push(`${r.docs.length > 1 ? `${r.ten} trang ${d.tu}` : r.ten}: ${e?.message || e}`); }
    }
    hen();
  }
  dangGhi = false; capNhat();
  bao(`Đã đổi tên ${n}/${tong} file.` + (tach ? ` Có ${tach} file tách ra, file gốc vẫn còn trong thư mục.` : '') + (loi.length ? '\n' + loi.join('\n') : ''), loi.length > 0);
};
$('zip').onclick = async () => {
  dangGhi = true; capNhat();
  try {
    const z = new JSZip();
    for (const r of files) { const ds = r.docs.filter(duocDoi); if (!ds.length) continue; const src = r.docs.length > 1 ? await moPdfLib(r) : null; for (const d of ds) z.file(d.moi, src ? await catPdf(src, d) : r.file); }
    taiVe(await z.generateAsync({ type: 'blob' }), 'ho-so-da-dat-ten.zip');
  } catch (e) { bao('Không tạo được ZIP: ' + (e?.message || e), true); }
  dangGhi = false; capNhat();
};
$('copy').onclick = async () => {
  const t = [['File cũ', 'Trang', 'Loại', 'Số', 'Tên mới', 'Kết quả'], ...hetDocs().map(([r, d]) => [r.ten, `${d.tu}-${d.den}`, d.loai?.ten || '', d.gt.so || '', d.moi || '', NHAN[d.tt]])].map((x) => x.join('\t')).join('\n');
  try { await navigator.clipboard.writeText(t); bao('Đã copy danh sách, dán thẳng vào Excel được. Cột Số nên để định dạng Text.'); } catch (e) { bao('Trình duyệt không cho copy.', true); }
};
$('dung').onclick = () => { luot++; dangChay = false; for (const r of files) if (!r.xongDoc) { r.xongDoc = true; r.dang = ''; if (r.pages.some(Boolean)) chot(r); else r.docs = [{ khoa: '1', tt: 'loi', ly: 'Đã dừng, chưa đọc', gt: {}, tu: 1, den: 1, chon: false }]; } capNhat(); };
$('all').onchange = (e) => { hetDocs().forEach(([, d]) => { if (d.moi && d.tt !== 'xong') d.chon = e.target.checked; }); capNhat(); };
addEventListener('beforeunload', (e) => { if (dangGhi) e.preventDefault(); });
veCaiDat();
setTimeout(() => taoMay().catch(() => {}), 50);  // nạp sẵn máy đọc, chọn file là chạy ngay
