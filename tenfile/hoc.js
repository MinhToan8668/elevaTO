// Tự học từ tên người dùng đã duyệt. Tệp này chỉ suy luận, không đụng giao diện: app.js quyết định khi nào nhớ.
//  suyMau    : tên người dùng gõ + các giá trị đọc được → cú pháp ("VÍ DỤ_31.12.2026" → "{ten:ngan}_{ngay}")
//  docTheoMau: tên gõ vẫn theo cú pháp cũ, chỉ khác giá trị → người dùng sửa giá trị nào
//  hopTen    : tên công ty sửa lại có phải cùng công ty đó không (sửa lỗi đọc, viết tắt)
//  timNhan   : giá trị đúng nằm sau chữ nào trên trang
(function (root) {
  'use strict';
  const BC = typeof module !== 'undefined' && module.exports ? require('./loai.js') : root.BC;
  const boDau = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  const CHU = /[\p{L}\p{N}]/u, thoat = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const KIEU_NGAY = ['', ':dd-mm-yyyy', ':yyyy-mm-dd', ':yyyy.mm.dd', ':yyyymmdd', ':ddmmyyyy', ':dd.mm.yy', ':dd-mm-yy', ':ddmmyy', ':yymmdd', ':mm.yyyy', ':mm-yyyy', ':dd.mm'];
  const KIEU = {
    loai: ['', ':khongdau', ':hoa', ':thuong'], so: [''], lc: [''], mst: [''], ky: [''], goc: [''], tenloai: [''],
    ten: [':ngan', '', ':ngan,khongdau', ':khongdau', ':ngan,thuong', ':ngan,hoa'], tien: ['', ':sau', ':so', ':tron', ':sau,tron', ':so,tron'], ngay: KIEU_NGAY, nam: [''],
  };
  const NGAN = { loai: 2, so: 3, lc: 5, mst: 8, ky: 4, goc: 4, tenloai: 6, ten: 3, tien: 3, ngay: 5, nam: 4 };   // giá trị quá ngắn dễ trùng tình cờ
  const bienCua = (mau) => [...String(mau).matchAll(/\{\s*([a-z]+)/gi)].map((m) => m[1].toLowerCase());
  const chuThuong = (mau) => new Set(boDau(String(mau).replace(/\{[^}]*\}/g, ' ')).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));

  /** → { mau, ma, la: [chữ lạ chưa có trong cú pháp cũ] } hoặc null khi không chắc */
  function suyMau(ten, gt, mauCu, khongDau = false) {
    const doi = (t) => khongDau ? boDau(t) : t, coCu = bienCua(mauCu); ten = doi(String(ten).normalize('NFC').trim());
    if (!ten || coCu.includes('stt') || coCu.includes('trang')) return null;
    const uv = [];
    for (const [k, ks] of Object.entries(KIEU)) for (const f of ks) {
      if (k === 'nam' && !gt.ngay) continue;
      const x = BC.dungTen(`{${k}${f}}`, gt), v = x.thieu.some((t) => t === BC.BIEN[k] || /^biến lạ/.test(t)) ? '' : doi(x.ten); if (v.length < NGAN[k]) continue;
      const nguyen = new RegExp(`\\{${k}${f}\\}`).test(mauCu); uv.push({ v, tk: `{${k}${f}}`, k, d: v.length, u: nguyen ? 0 : coCu.includes(k) ? 1 : 2 });
    }
    uv.sort((a, b) => b.d - a.d || a.u - b.u);
    let ds = [{ t: ten }]; const da = new Set();
    for (const c of uv) {
      if (da.has(c.k)) continue;
      for (let i = 0; i < ds.length; i++) {
        const t = ds[i].t; if (t === undefined) continue; let p = -1;
        while ((p = t.indexOf(c.v, p + 1)) >= 0) if (!(p && CHU.test(t[p - 1])) && !CHU.test(t[p + c.v.length] || '')) break;
        if (p < 0) continue; ds.splice(i, 1, ...[{ t: t.slice(0, p) }, c, { t: t.slice(p + c.v.length) }].filter((x) => x.t !== '')); da.add(c.k); break;
      }
    }
    if (![...da].some((k) => !['loai', 'tenloai', 'goc', 'nam'].includes(k))) return null;                       // không còn giá trị nào của báo cáo
    if (ds.some((x) => x.t !== undefined && /[\d{}[\]]/.test(x.t))) return null;                                  // còn số lạ: chắc là giá trị riêng của file này
    // người dùng đổi luôn tên viết tắt của loại: chữ đứng đầu tên thay cho {loai}
    let ma = gt.loai || '';
    if (coCu.includes('loai') && !da.has('loai') && !da.has('tenloai') && ds[0].t !== undefined) {
      let dau = ds[0].t; const sau = doi((/\{loai[^}]*\}([^{[\]]*)/i.exec(mauCu) || ['', ''])[1]); let giu = '';
      if (sau.trim() && dau.endsWith(sau)) giu = sau; else giu = (/(\s+L\/?C(?:\s+số)?)?[\s_\-.,]*$/iu.exec(dau) || [''])[0];
      dau = dau.slice(0, dau.length - giu.length); if (dau.trim().length >= 2 && dau.length <= 60) { ma = dau.trim(); ds.splice(0, 1, { tk: '{loai}', k: 'loai' }, ...(giu ? [{ t: giu }] : [])); }
    }
    // phần trước đây là tùy chọn, hoặc mới thêm: thiếu giá trị thì tự bỏ
    const tuyChon = new Set([...String(mauCu).matchAll(/\[([^\]]*)\]/g)].flatMap((m) => bienCua(m[1]))); let mau = '';
    ds.forEach((x, i) => {
      if (x.t !== undefined) { mau += x.t; return; }
      const noi = i && /([\s_\-.,]+)$/.exec(mau); if (noi && x.k !== 'loai' && (tuyChon.has(x.k) || !coCu.includes(x.k)) && !mau.endsWith(']')) mau = mau.slice(0, mau.length - noi[1].length) + `[${noi[1]}${x.tk}]`; else mau += x.tk;
    });
    const thu = BC.dungTen(mau, { ...gt, loai: ma }); if (thu.thieu.length || doi(thu.ten) !== ten) return null;      // dựng lại phải ra đúng tên đã gõ
    const cu = chuThuong(mauCu), la = [...chuThuong(mau)].filter((w) => !cu.has(w) && w !== 'lc');
    return mau === mauCu && ma === gt.loai ? null : { mau, ma, la };
  }

  /** Tên gõ khớp cú pháp cũ nhưng khác giá trị → { so, lc, tien, ngay, ten, ky } đã sửa, hoặc null */
  function docTheoMau(ten, gt, mau, khongDau = false) {
    const doi = (t) => khongDau ? boDau(t) : t, o = [], NG = { yyyy: '\\d{4}', yy: '\\d{2}', mm: '\\d{2}', dd: '\\d{2}' };
    const bien = (s) => s.split(/(\{[^}]*\})/).map((p) => {
      const m = /^\{\s*([a-z]+)\s*(?::([^}]*))?\}$/i.exec(p); if (!m) return thoat(doi(p)).replace(/ /g, '\\s+'); const k = m[1].toLowerCase(), f = m[2] || '';
      if (k === 'stt') return '\\d+'; if (!['so', 'lc', 'tien', 'ngay', 'ten', 'ky'].includes(k)) { const x = doi(BC.dungTen(p, gt).ten); return x ? thoat(x) : '(?!)'; }
      o.push([k, f]);
      if (k === 'ngay') return '(' + (f || 'dd.mm.yyyy').replace(/[.]/g, '\\.').replace(/yyyy|yy|mm|dd/gi, (x) => NG[x.toLowerCase()]) + ')';
      return { so: '((?=\\S*\\d)[\\p{L}\\d][\\p{L}\\d./\\-]*)', lc: '((?=\\S*\\d)[A-Za-z0-9][A-Za-z0-9\\-]{4,})', tien: '((?:[A-Z]{3} )?\\d[\\d.,]*(?: [A-Z]{3})?)', ky: '([\\p{L}\\d.]*\\d{4})', ten: '(\\S.*?)' }[k];
    }).join('');
    const re = String(mau).split(/(\[[^\]]*\])/).map((s) => /^\[.*\]$/.test(s) ? `(?:${bien(s.slice(1, -1))})?` : bien(s)).join('');
    let m; try { m = new RegExp(`^\\s*${re}\\s*$`, 'u').exec(doi(String(ten).normalize('NFC').trim())); } catch (e) { return null; } if (!m) return null;
    const kq = {};
    for (const [i, [k, f]] of o.entries()) {
      const v = m[i + 1]; if (v === undefined) continue; const cu = doi(BC.dungTen(`{${k}${f ? ':' + f : ''}}`, gt).ten); if (v === cu) continue;
      if (cu && v.includes(cu)) return null;                                                                     // giá trị cũ còn nguyên, chỉ thêm chữ: không phải sửa giá trị
      if (k === 'ngay') { if (f && !/^dd.mm.yyyy$/i.test(f)) return null; const n = BC.docNgay(v.replace(/[.\-]/g, '/')); if (!n) return null; kq.ngay = n; }
      else if (k === 'tien') { const t = BC.docTien(v); if (!t) return null; kq.tien = t.tt ? t : { ...t, tt: gt.tien?.tt || '' }; }
      else if (/(^|,)\s*-?\d/.test(f)) return null; else kq[k] = v;
    }
    return kq;
  }

  /** Tên sửa lại vẫn là công ty đó? Đúng khi gần giống (sửa lỗi đọc), rút gọn, hoặc chữ cái đầu. Khác hẳn = máy đọc nhầm ô, không được nhớ */
  function hopTen(cu, moi) {
    const a = BC.gon(cu), b = BC.gon(moi); if (a.length < 6 || b.length < 2 || a === b) return a === b && cu !== moi && a.length >= 6;
    const n = BC.gon(BC.dungTen('{ten:ngan}', { ten: cu }).ten); if (b.length >= 6 && (a.includes(b) || n.includes(b))) return true;
    for (const x of [a, n]) if (x.length >= 8 && Math.abs(x.length - b.length) <= 3 && khac(x, b) <= Math.max(1, Math.floor(x.length * 0.15))) return true;
    const tu = (s) => boDau(s).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean), dau = (s) => tu(s).map((w) => w[0]).join('');
    if (b.length >= 2 && b.length <= 8 && [cu, BC.dungTen('{ten:ngan}', { ten: cu }).ten].some((s) => dau(s).startsWith(b) && b.length >= Math.min(3, dau(s).length))) return true;
    const w = tu(moi), W = tu(cu); return w.length >= 2 && w.every((x) => W.includes(x));
  }
  function khac(a, b) { let d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const e = [i]; for (let j = 1; j <= b.length; j++) e[j] = Math.min(d[j] + 1, e[j - 1] + 1, d[j - 1] + (a[i - 1] !== b[j - 1])); d = e; } return d[b.length]; }

  /** Chữ đứng ngay trước giá trị trên trang. Giá trị nằm ở nhiều chỗ với nhãn khác nhau → '' (không đoán) */
  function timNhan(lines, k, v) {
    const nhan = new Map(), them = (l, w) => { const n = BC.nhanTruoc(l, w).replace(/\b(USD|EUR|JPY|CNY|VND)$/i, '').replace(/[\s:]+$/, ''), g = BC.gon(n); if (g.length >= 2 && n.length <= 60 && !nhan.has(g)) nhan.set(g, n); };
    for (const l of lines || []) {
      if (k === 'tien') { for (const t of BC.tienTrong(l)) if (Math.abs(t.v.so - v.so) < 0.005 && (!t.v.tt || !v.tt || t.v.tt === v.tt)) them(l, t.ws[0]); continue; }
      for (let i = 0; i < l.ws.length; i++) {
        if (k === 'ngay') { if (!/^\D{0,2}\d/.test(l.ws[i].t)) continue; const n = BC.docNgay(l.ws.slice(i, i + 9).map((x) => x.t).join(' ')); if (n && n.d === v.d && n.m === v.m && n.y === v.y) { them(l, l.ws[i]); break; } }
        else if (k === 'ten') { if (BC.gon(l.ws.slice(i).map((x) => x.t).join('')).startsWith(BC.gon(v)) && BC.gon(l.ws[i].t)) { them(l, l.ws[i]); break; } }
        else if (BC.khoaSo(l.ws[i].t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')) === BC.khoaSo(String(v))) them(l, l.ws[i]);
      }
    }
    return nhan.size === 1 ? [...nhan.values()][0] : '';
  }
  const api = { suyMau, docTheoMau, hopTen, timNhan };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HOC = api;
})(this);
