// Hàm thuần: nhận loại báo cáo theo tiêu đề, lấy số / ngày / tên, chia file thành từng báo cáo, dựng tên theo cú pháp.
// Dòng: { ws: [từ], x0, x1, y0, y1 } ; từ: { t, x0, x1, y0, y1, c, kt } – tọa độ chia theo bề ngang trang, kt = 2 lần đọc khớp nhau.
(function (root) {
  'use strict';
  const TK = typeof module !== 'undefined' && module.exports ? require('./core.js') : root.TK;
  const { boDau } = TK;
  const gon = (s) => boDau(s).replace(/[^a-z0-9]/g, '');                 // bỏ dấu, bỏ khoảng trắng: OCR hay dính chữ
  const chuDong = (l) => l.ws.map((w) => w.t).join(' ');

  // ───────── Dòng và cụm ─────────
  function tachTu(ws) {                                                  // "Số:01/2024" → "Số:" + "01/2024"
    const o = [];
    for (const w of ws) {
      const m = /^([^\d:]*\p{L}[^\d:]*[:.]+)(\S*\d\S*)$/u.exec(w.t);
      if (!m) { o.push(w); continue; }
      const x = w.x0 + (w.x1 - w.x0) * m[1].length / w.t.length;
      o.push({ ...w, t: m[1], x1: x }, { ...w, t: m[2], x0: x });
    }
    return o;
  }
  function taoDong(ws) {
    ws = tachTu(ws.filter((w) => w.t && w.t.trim()).sort((a, b) => a.x0 - b.x0));
    if (!ws.length) return null;
    return { ws, x0: ws[0].x0, x1: Math.max(...ws.map((w) => w.x1)), y0: Math.min(...ws.map((w) => w.y0)), y1: Math.max(...ws.map((w) => w.y1)) };
  }
  const cao = (l) => { const h = l.ws.map((w) => w.y1 - w.y0).sort((a, b) => a - b); return h[h.length >> 1]; };
  function cum(l) {                                                      // tách dòng ở khoảng trống lớn (2 cột bị gộp 1 dòng)
    const h = cao(l), o = [[]];
    l.ws.forEach((w, i) => { if (i && w.x0 - l.ws[i - 1].x1 > 2.2 * h) o.push([]); o.at(-1).push(w); });
    return o.map(taoDong).filter(Boolean);
  }

  // ───────── So khớp gần đúng ─────────
  // Tìm cụm p trong s (cho phép sai vài ký tự). → { sai, tu } với tu = vị trí bắt đầu
  function timGan(p, s) {
    const m = p.length, n = s.length;
    if (!m || n < m * 0.8) return null;
    const max = m < 7 ? 0 : Math.floor(m * 0.16);
    const at = s.indexOf(p); if (at >= 0) return { sai: 0, tu: at };
    if (!max) return null;
    let d = new Uint16Array(n + 1), b = Uint16Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
      const e = new Uint16Array(n + 1), c = new Uint16Array(n + 1); e[0] = i; let min = i;
      for (let j = 1; j <= n; j++) {
        const x = d[j - 1] + (p[i - 1] === s[j - 1] ? 0 : 1), y = d[j] + 1, z = e[j - 1] + 1;
        if (x <= y && x <= z) { e[j] = x; c[j] = b[j - 1]; } else if (y <= z) { e[j] = y; c[j] = b[j]; } else { e[j] = z; c[j] = c[j - 1]; }
        if (e[j] < min) min = e[j];
      }
      if (min > max) return null;
      d = e; b = c;
    }
    let k = 0; for (let j = 1; j <= n; j++) if (d[j] < d[k]) k = j;
    return d[k] <= max ? { sai: d[k], tu: b[k] } : null;
  }

  // ───────── Tiêu đề ─────────
  const KHONG_PHAI = /^(conghoaxahoi|conghoaxa|doclap|socialistrepublic|independence|congty|tongcongty|ctytnhh|ctcp|nganhang|chinhanh|diachi|masothue|mauso|banhanh|dienthoai|tel|fax|email|website|kinhgui|khoanmuc|bena|benb|dieu\d|stt)|(coltd|companylimited|corporation|jsc|limited)$/;
  function cacCum(lines) {
    const hs = lines.map(cao).sort((a, b) => a - b), giua = hs[hs.length >> 1] || 0.012, o = [];
    const dong = lines.map((l) => cum(l).map((c) => {
      const t = chuDong(c), ch = t.match(/\p{L}/gu) || [], hoa = ch.length ? ch.filter((x) => x === x.toUpperCase() && x !== x.toLowerCase()).length / ch.length : 0;
      return { t, l: c, g: gon(t), ch: ch.length, hoa, noi: (hoa >= 0.6 ? 1 : 0) + (cao(c) >= 1.15 * giua ? 1 : 0) + (Math.abs((c.x0 + c.x1) / 2 - 0.5) < 0.13 && c.x0 > 0.13 ? 1 : 0) };
    }));
    dong.forEach((cs, i) => cs.forEach((c) => {
      o.push(c);
      const duoi = (dong[i + 1] || []).find((d) => d.l.y0 - c.l.y1 < 2.2 * cao(c.l) && Math.abs((d.l.x0 + d.l.x1 - c.l.x0 - c.l.x1) / 2) < 0.1);
      if (duoi && c.ch && duoi.ch) o.push({ ...c, t: c.t + ' ' + duoi.t, g: c.g + duoi.g, ch: c.ch + duoi.ch, hoa: Math.min(c.hoa, duoi.hoa), noi: Math.min(c.noi, duoi.noi), ghep: true });
    }));
    return o;
  }
  const gonTieuDe = (t) => t.replace(/\s*(\(|\b(số|no|ngày|date)\b\s*[.:]?).*$/iu, '').replace(/[^\p{L}\p{N})]+$/u, '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
  function tieuDeLa(cs) {                                                // dòng trông như tiêu đề dù chưa thuộc loại nào
    let tot = null;
    for (const c of cs) {
      if (c.hoa < 0.7 || c.ch < 6 || c.noi < 2 || c.t.trim().split(/\s+/).length < 2 || c.g.length > 90 || KHONG_PHAI.test(c.g) || (c.g.match(/\d/g) || []).length > c.g.length / 4) continue;
      const d = c.noi * 10 + cao(c.l) * 900 + (c.ghep ? 1 : 0);
      if (!tot || d > tot.d) tot = { d, t: gonTieuDe(c.t) };
    }
    return tot && tot.t.length >= 6 ? tot.t : '';
  }

  /** trang: { lines, tk } → { id, diem, tieuDe } */
  function phanLoai(trang, loai) {
    const cs = trang._cs || (trang._cs = cacCum(trang.lines)); let tot = null;
    for (const r of loai) {
      if (!r.bat) continue;
      for (const k of r.tuKhoa) {
        const p = r._g?.[k] ?? ((r._g ||= {})[k] = gon(k));
        if (p.length < 4) continue;
        for (const c of cs) {
          if (!c.noi) continue;
          const m = timGan(p, c.g); if (!m) continue;
          const phu = p.length / c.g.length;
          if (m.tu > 3 && phu < 0.5) continue;                           // nhắc tới giữa câu, không phải tiêu đề
          if (c.hoa < 0.6 && phu < 0.45 && r.id !== 'tkhq') continue;
          const d = Math.min(p.length, 40) * (1 - m.sai / p.length) + c.noi * 4 + (1 - Math.min(1, c.l.y0)) * 4 + phu * 4 + (r.rieng ? 6 : 0);
          if (!tot || d > tot.diem) tot = { id: r.id, diem: d, khop: 1 - m.sai / p.length, tieuDe: gonTieuDe(c.t) || k };
        }
      }
    }
    if (trang.tk && (trang.tk.chac || (trang.tk.so && trang.tk.tieuDe)) && loai.some((r) => r.id === 'tkhq' && r.bat)) return { id: 'tkhq', diem: 99, khop: 1, tieuDe: 'Tờ khai hàng hóa' };
    return tot || { id: '', diem: 0, khop: 0, tieuDe: tieuDeLa(cs) };
  }

  // ───────── Giá trị ─────────
  const hop = (d, m, y) => { d = +d; m = +m; y = +y; if (y < 100) y += 2000; if (m > 12 && d <= 12) [d, m] = [m, d]; return d >= 1 && d <= 31 && m >= 1 && m <= 12 && y >= 1990 && y <= 2099 ? { d, m, y } : null; };
  const THANG = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  function docNgay(t) {
    const s = boDau(t); let m;
    if ((m = /(\d{1,2})\D{0,8}thang\D{0,8}?(\d{1,2})\D{0,6}nam\D{0,8}?(\d{4})/.exec(s))) return hop(m[1], m[2], m[3]);
    if ((m = /(?<!\d)(20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(s))) return hop(m[3], m[2], m[1]);
    if ((m = /(?<![\d/.-])(\d{1,2})\s?[-/.]\s?(\d{1,2})\s?[-/.]\s?(20\d\d|\d\d)(?![\d/])/.exec(s))) return hop(m[1], m[2], m[3]);
    if ((m = /(\d{1,2})(?:st|nd|rd|th)?[\s.,-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s.,-]*(20\d\d|\d\d)\b/.exec(s))) return hop(m[1], THANG.indexOf(m[2]) + 1, m[3]);
    if ((m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s.]*(\d{1,2})(?:st|nd|rd|th)?[\s,.]+(20\d\d)/.exec(s))) return hop(m[2], THANG.indexOf(m[1]) + 1, m[3]);
    return null;
  }
  function docKy(t, ngay) {
    const s = boDau(t); let m;
    if ((m = /\bquy\s*:?\s*(iv|i{1,3}|[1-4])\b\D{0,12}(20\d\d)/.exec(s))) return `Q${{ i: 1, ii: 2, iii: 3, iv: 4 }[m[1]] || m[1]}.${m[2]}`;
    if ((m = /(?<!\d\s*)\bthang\s*:?\s*(\d{1,2})\s*(?:\/|nam|-)\s*(20\d\d)/.exec(s)) && !/\d\s*$/.test(s.slice(0, m.index))) return `T${m[1].padStart(2, '0')}.${m[2]}`;
    const g = docNgay(t) || ngay;
    if (g && [3, 6, 9].includes(g.m) && g.d >= 30) return `Q${g.m / 3}.${g.y}`;
    if (g && g.m === 12 && g.d === 31) return String(g.y);
    if ((m = /\bnam\s*(?:tai chinh)?\s*:?\s*(20\d\d)/.exec(s))) return m[1];
    return g ? String(g.y) : '';
  }
  const bien = (t) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

  // Vị trí từ ngay sau nhãn trong dòng, -1 nếu không có. Nhãn 1 từ ("Số", "No") phải đứng đầu cụm để khỏi dính "Mã số", "Tài khoản số".
  function sauNhan(l, nhan) {
    const p = gon(nhan); if (!p) return -1;
    const mot = p.length < 5, h = cao(l);
    for (let i = 0; i < l.ws.length; i++) {
      if (mot && i && l.ws[i].x0 - l.ws[i - 1].x1 < 1.5 * h) continue;
      let s = '';
      for (let j = i; j < l.ws.length && s.length < p.length + 2; j++) {
        s += gon(l.ws[j].t);
        const m = s.length >= p.length - 1 && Math.abs(s.length - p.length) <= (mot ? 0 : 2) && timGan(p, s);
        if (m && m.tu <= 1) return j + 1;
      }
    }
    return -1;
  }
  function docSo(l, i, ngan) {
    while (i < l.ws.length && !/\d/.test(l.ws[i].t)) {                   // bỏ ":", "(No.)", "No."
      if (/\p{L}{3,}/u.test(l.ws[i].t) || i > 40) { if (ngan || !/[-/]$/.test(l.ws[i].t)) return null; break; }
      i++;
    }
    if (i >= l.ws.length) return null;
    const ws = [l.ws[i]], h = cao(l);
    for (let j = i + 1; j < l.ws.length; j++) {                          // số bị tách vì khoảng trắng quanh "/" "-"
      const a = ws.at(-1), b = l.ws[j];
      if (b.x0 - a.x1 < 1.2 * h && (/[-/]$/.test(a.t) || /^[-/]/.test(b.t))) ws.push(b); else break;
    }
    const v = bien(ws.map((w) => w.t).join(''));
    return /\d/.test(v) && v.length >= 2 && v.length <= 45 ? { v, ws } : null;
  }
  const duoiO = (lines, i, x) => { const d = lines[i + 1]; if (!d) return null; const k = d.ws.findIndex((w) => w.x1 > x - 0.02 && w.x0 < x + 0.25); return k < 0 ? null : [d, k]; };
  const NHAN_SO = ['Số hiệu', 'Số', 'No', 'Ref no', 'Number'], NHAN_NGAY = ['Ngày lập', 'Ngày ký', 'Ngày', 'Date', 'Dated'];
  const CTY = /(tổng công ty|công ty|cty|doanh nghiệp tư nhân|hợp tác xã)/iu;

  /** → { so, ngay, ky, ten, mst }: mỗi giá trị { v, ws, nhan } hoặc null (ngay.v = {d,m,y}) */
  function layGiaTri(trang, r) {
    const L = trang.lines, all = L.map(chuDong).join('\n'), o = { so: null, ngay: null, ky: null, ten: null, mst: null };
    if (r?.id === 'tkhq') { if (trang.tk?.so) o.so = { v: trang.tk.so, ws: [], nhan: 'Số tờ khai', tk: true }; }
    else tim: for (const n of [...(r?.nhanSo || []), ...NHAN_SO]) for (let i = 0; i < L.length; i++) {
      const k = sauNhan(L[i], n); if (k < 0) continue;
      let g = docSo(L[i], k, gon(n).length < 5);
      if (!g && (k >= L[i].ws.length || L[i].ws[k].x0 - L[i].ws[k - 1].x1 > 2 * cao(L[i]))) { const d = duoiO(L, i, L[i].ws[k - 1].x0); if (d) g = docSo(d[0], d[1], true); }
      if (!g && gon(n) === 'so') {                                        // "Số biên bản: KK-01": nhãn dài hơn nhưng có dấu hai chấm
        const c = L[i].ws.findIndex((w, j) => j >= k && j < k + 4 && /:$/.test(w.t)), dai = c < 0 ? '' : L[i].ws.slice(k - 1, c + 1).map((w) => w.t).join(' ');
        if (dai && !/^so(taikhoan|tk|dienthoai|dt|luong|tien|thue|cccd|cmnd|fax|nha|trang|bang)/.test(gon(dai))) { g = docSo(L[i], c + 1, true); if (g) { o.so = { ...g, nhan: bien(dai) }; break tim; } }
      }
      if (g && !(docNgay(g.v) && /^[\d/.-]+$/.test(g.v))) { o.so = { ...g, nhan: n }; break tim; }
    }
    const tuNgay = (l, k) => { const ws = l.ws.slice(k), v = docNgay(ws.map((w) => w.t).join(' ')); return v ? { v, ws: ws.filter((w) => /\d/.test(w.t)).slice(0, 3) } : null; };
    ngay: for (const n of [...(r?.nhanNgay || []), ...NHAN_NGAY]) for (let i = 0; i < L.length; i++) {
      const k = sauNhan(L[i], n); if (k < 0) continue;
      const g = tuNgay(L[i], k) || (k >= L[i].ws.length && L[i + 1] ? tuNgay(L[i + 1], 0) : null);
      if (g) { o.ngay = { ...g, nhan: n }; break ngay; }
    }
    if (!o.ngay) for (const l of L) { const g = tuNgay(l, 0); if (g) { o.ngay = { ...g, nhan: '' }; break; } }
    const ky = docKy(all, o.ngay?.v);
    if (ky) { const y = ky.slice(-4); o.ky = { v: ky, ws: L.flatMap((l) => l.ws).filter((w) => w.t.includes(y)).slice(0, 1), nhan: '' }; }
    ten: for (const n of [...(r?.nhanTen || []), '']) for (const l of L) for (const c of cum(l)) {
      let ws = c.ws;
      if (n) { const k = sauNhan(c, n); if (k < 0) continue; ws = ws.slice(k); }
      const t = ws.map((w) => w.t).join(' ').normalize('NFC'), m = CTY.exec(t);
      if (n ? !t : !m || m.index > 25) continue;
      const v = bien((m ? t.slice(m.index) : t).replace(/\s*[-–(,;:].*$/u, '')).toUpperCase();
      if (v.length >= 6) { o.ten = { v, ws, nhan: n }; break ten; }
    }
    for (const l of L) for (const n of ['Mã số thuế', 'MST', 'Tax code', 'Mã số doanh nghiệp', 'Mã']) {
      if (o.mst) break;
      const k = sauNhan(l, n), g = k < 0 ? null : docSo(l, k, true);
      if (g && /^\d{10}(-?\d{3})?$/.test(g.v)) o.mst = { ...g, nhan: n };
    }
    return o;
  }

  // ───────── Gộp 2 bộ đọc: chữ lấy bản tiếng Việt, số đối chiếu bản tiếng Anh ─────────
  function gopDoc(viet, anh) {
    const ws = anh.flatMap((l) => l.ws);
    for (const l of viet) for (const w of l.ws) {
      if (!/\d/.test(w.t)) continue;
      const h = w.y1 - w.y0, cung = ws.filter((e) => Math.abs((e.y0 + e.y1 - w.y0 - w.y1) / 2) < h * 0.6 && Math.min(e.x1, w.x1) - Math.max(e.x0, w.x0) > 0.5 * Math.min(e.x1 - e.x0, w.x1 - w.x0));
      const t = cung.map((e) => e.t).join('');
      if (!t) continue;
      if (gon(t) === gon(w.t)) { w.kt = true; continue; }
      w.t2 = t;
if (/^\W*[\d.,/:-]+\W*$/.test(t) || (/\d/.test(t) && !/[^\x00-\x7f]/.test(w.t))) { w.t1 = w.t; w.t = t; }   // số và mã không dấu: bộ tiếng Anh đọc tốt hơn hẳn
    }
    return viet;
  }

  // ───────── Chia file thành từng báo cáo ─────────
  // "1/52" ở góc phải trên, hoặc "Trang 1/3", "Page 1 of 3"
  function soTrang(lines) {
    for (const l of lines) {
      const t = chuDong(l).replace(/[⁄∕]/g, '/'), m = /(?:trang|page)\s*:?\s*(\d{1,3})\s*(?:\/|of|trên)\s*(\d{1,3})/i.exec(t);
      if (m && +m[1] >= 1 && +m[1] <= +m[2]) return { k: +m[1], n: +m[2] };
    }
    for (const l of lines.slice(0, 3)) {
      const w = l.ws.at(-1), m = w && w.x0 > 0.75 && /^(\d{1,3})\/(\d{1,3})$/.exec(w.t.replace(/[⁄∕]/g, '/'));
      if (m && +m[1] >= 1 && +m[1] <= +m[2] && +m[2] > 1) return { k: +m[1], n: +m[2] };
    }
    return null;
  }

  /** pages: mảng theo thứ tự trang { n, lines, tk, st, bo?, trong? } → [{ tu, den, dau, id, khop, tieuDe }]; cat: Set trang người dùng ép tách, noi: Set trang ép nối */
  function chiaBaoCao(pages, loai, cat = new Set(), noi = new Set()) {
    const o = []; let c = null, het = 0;
    for (const p of pages) {
      const moi = (kq) => { c = { tu: p.n, den: p.n, dau: p, id: kq.id, khop: kq.khop, tieuDe: kq.tieuDe, so: kq.so }; o.push(c); het = p.st && p.st.k === 1 ? p.n + p.st.n - 1 : 0; };
      if (p.bo || p.trong) { if (c) c.den = p.n; else moi({ id: '', khop: 0, tieuDe: '' }); continue; }
      const kq = phanLoai(p, loai), r = loai.find((x) => x.id === kq.id);
      kq.so = r ? layGiaTri(p, r).so?.v || '' : '';
      if (cat.has(p.n) || !c) { moi(kq); continue; }
      let tach = false;
      if (noi.has(p.n)) tach = false;
      else if (p.st && p.st.k > 1 && (!kq.id || kq.id === c.id) && (!kq.so || !c.so || kq.so === c.so)) tach = false;
      else if (kq.id && kq.id !== c.id) tach = true;
      else if (kq.id) tach = kq.so && c.so ? kq.so !== c.so : /\{so/.test(r.mau.replace(/\[[^\]]*\]/g, '')) && p.n > het;
      else if (kq.tieuDe && p.n > het) tach = gon(kq.tieuDe) !== gon(c.tieuDe || '');
      // trang đầu file chưa rõ là gì mà trang sau có tiêu đề thì cũng tách ra
      if (tach) moi(kq); else c.den = p.n;
    }
    return o;
  }

  // ───────── Cú pháp ─────────
  const sach = (s) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().replace(/^[\s\-_.]+|[\s\-_.]+$/g, '');
  const p2 = (n) => String(n).padStart(2, '0');
  const tenNgan = (t) => t.replace(/^(TỔNG\s+)?(CÔNG TY|CTY)\s*/iu, '').replace(/^(TRÁCH NHIỆM HỮU HẠN|TNHH|CỔ PHẦN|CP|MTV|MỘT THÀNH VIÊN|HAI THÀNH VIÊN|TƯ NHÂN)\s*/iu, '').replace(/^(MTV|MỘT THÀNH VIÊN)\s*/iu, '').trim() || t;
  const BIEN = { so: 'số', ngay: 'ngày', thang: 'tháng', nam: 'năm', ky: 'kỳ báo cáo', ten: 'tên công ty', mst: 'mã số thuế', loai: 'viết tắt', tenloai: 'tên loại', goc: 'tên file cũ', stt: 'số thứ tự', trang: 'trang' };
  /** gt: { so, ngay:{d,m,y}, ky, ten, mst, loai, tenloai, goc, stt, trang } → { ten, thieu: [], dung: [] }.
   *  "[...]" là phần tùy chọn: thiếu giá trị bên trong thì bỏ cả cụm. */
  function dungTen(mau, gt) {
    const thieu = [], dung = []; let coGiaTri = false, bienChinh = 0;
    const thay = (s, tuyChon) => {
      let hut = false;
      const t = s.replace(/\{\s*([a-z]+)\s*(?::([^}]*))?\}/gi, (all, k, f = '') => {
        k = k.toLowerCase(); if (!(k in BIEN)) { thieu.push(`biến lạ ${all}`); return ''; }
        let v = gt[k];
        if (k === 'thang') v = gt.ngay && p2(gt.ngay.m); if (k === 'nam') v = gt.ngay ? gt.ngay.y : (gt.ky || '').slice(-4);
        const co = v !== undefined && v !== null && v !== '';
        if (!['loai', 'tenloai', 'goc', 'stt', 'trang'].includes(k)) { bienChinh++; if (co) coGiaTri = true; }
        if (!co) { hut = true; if (!tuyChon) thieu.push(BIEN[k]); return ''; }
        dung.push(k);
        const fs = f.split(',').map((x) => x.trim()).filter(Boolean);
        if (k === 'ngay') { const kieu = fs.find((x) => /[dmy]/i.test(x) && !/khongdau|thuong/i.test(x)) || 'dd.mm.yyyy'; v = kieu.replace(/yyyy/i, v.y).replace(/yy/i, p2(v.y % 100)).replace(/mm/i, p2(v.m)).replace(/dd/i, p2(v.d)); }
        v = String(v);
        for (const x of fs) {
          if (x === 'ngan') v = tenNgan(v); else if (x === 'khongdau') v = v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
          else if (x === 'hoa') v = v.toUpperCase(); else if (x === 'thuong') v = v.toLowerCase();
          else if (/^\d+$/.test(x)) v = v.padStart(+x, '0'); else if (/^-\d+$/.test(x)) v = v.slice(+x);
        }
        return v;
      });
      return tuyChon && hut ? '' : t;
    };
    const ten = String(mau || '').split(/(\[[^\]]*\])/).map((s) => /^\[.*\]$/.test(s) ? thay(s.slice(1, -1), true) : thay(s, false)).join('');
    if (bienChinh && !coGiaTri && !thieu.length) thieu.push('số, ngày');
    return { ten: sach(ten).slice(0, 170).trim(), thieu: [...new Set(thieu)], dung };
  }
  /** Thêm (2), (3)… nếu trùng. daCo: Set tên viết thường đã bị chiếm */
  function tranhTrung(goc, tenCu, daCo) {
    const duoi = (/\.[^.]+$/.exec(tenCu) || [''])[0].toLowerCase(); let t = goc + duoi;
    for (let i = 2; daCo.has(t.toLowerCase()) && t.toLowerCase() !== tenCu.toLowerCase(); i++) t = `${goc} (${i})${duoi}`;
    return t;
  }

  // Gợi ý cho báo cáo chưa có loại: viết tắt chữ đầu, cú pháp theo những gì đọc được
  function goiY(tieuDe, gt) {
    const ma = boDau(tieuDe).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w && !['va', 'cua', 'cho', 'the', 'of', 'and', 've', 'viec'].includes(w)).map((w) => w[0]).join('').toUpperCase().slice(0, 7);
    const t = tieuDe.toLowerCase();
    return { id: '', ma: ma || 'BC', ten: t.charAt(0).toUpperCase() + t.slice(1), tuKhoa: [tieuDe], mau: '{loai}' + (gt?.so ? ' {so}' : '') + (gt?.ngay ? '[ {ngay}]' : ''), nhanSo: gt?.so?.nhan ? [gt.so.nhan] : [], nhanNgay: [], nhanTen: [], bat: true, rieng: true };
  }
  // Nhãn đứng trước 1 từ trong dòng, để nhớ chỗ lấy số
  function nhanTruoc(l, w) {
    const i = l.ws.indexOf(w), h = cao(l), o = [];
    for (let j = i - 1; j >= 0 && l.ws[j + 1].x0 - l.ws[j].x1 < 2.2 * h && o.length < 5 && !/\d/.test(l.ws[j].t); j--) o.unshift(l.ws[j].t);
    return bien(o.join(' '));
  }

  const api = { gon, chuDong, taoDong, cum, cacCum, phanLoai, layGiaTri, gopDoc, soTrang, chiaBaoCao, docNgay, docKy, dungTen, tranhTrung, goiY, nhanTruoc, gonTieuDe, BIEN };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BC = api;
})(this);
