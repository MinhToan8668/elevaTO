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
      const m = /^([^\d:]*\p{L}[^\d:]*[:.]+)(\S*\d\S*)$/u.exec(w.t) || /^(\p{L}[\p{L}0/⁄.,]*:)(\S*\d\S*)$/u.exec(w.t);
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
  function xepDong(ws) {
    const o = [];
    for (const w of [...ws].sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1)) {
      const h = w.y1 - w.y0, m = (w.y0 + w.y1) / 2;
      const d = o.find((l) => Math.abs(l.m - m) < 0.45 * Math.min(h, l.h) && !l.ws.some((u) => Math.min(u.x1, w.x1) - Math.max(u.x0, w.x0) > 0.4 * Math.min(u.x1 - u.x0, w.x1 - w.x0)));
      if (d) { d.ws.push(w); d.m = (d.m * (d.ws.length - 1) + m) / d.ws.length; } else o.push({ m, h, ws: [w] });
    }
    return o.map((d) => taoDong(d.ws)).filter(Boolean).sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1);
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
    // thiếu quá nhiều chữ cái thì khỏi so từng ký tự
    const a = demChu(p), c0 = demChu(s); let hut = 0; for (let i = 0; i < 36; i++) if (a[i] > c0[i] && (hut += a[i] - c0[i]) > max) return null;
    const khoa = p + '|' + s, nho = NHO.get(khoa); if (nho !== undefined) return nho;
    const kq = soKyTu(p, s, m, n, max); if (NHO.size > 60000) NHO.clear(); NHO.set(khoa, kq); return kq;
  }
  // Nhớ kết quả: cùng một tiêu đề được so đi so lại mỗi lần tính lại bảng
  const NHO = new Map(), CHU = new Map();
  function demChu(t) {
    let d = CHU.get(t); if (d) return d;
    d = new Uint8Array(36); for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i), k = c >= 97 && c <= 122 ? c - 97 : c >= 48 && c <= 57 ? c - 22 : -1; if (k >= 0 && d[k] < 255) d[k]++; }
    if (CHU.size > 20000) CHU.clear(); CHU.set(t, d); return d;
  }
  function soKyTu(p, s, m, n, max) {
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
  const KHONG_PHAI = /^(conghoaxahoi|conghoaxa|doclap|socialistrepublic|independence|congty|tongcongty|ctytnhh|ctcp|nganhang|chinhanh|diachi|masothue|mauso|banhanh|dienthoai|tel|fax|email|website|kinhgui|khoanmuc|bena|benb|dieu\d|stt|add|address|toorder|shipper|consignee|original|copy$|page|date|total)|(coltd|companylimited|corporation|jsc|limited|company|bank)$/;
  const DANH = /(certificate|invoice|list|contract|report|statement|note|order|bill|letter|advice|schedule|application|agreement|policy|declaration|receipt|thongbao|bienban|giay|don|phieu|hopdong|xacnhan|baocao|bang|totrinh|denghi|phuongan|quyetdinh|nghiquyet|congvan|camket|bangke|chungthu|chungtu|dieule|lenh|sobo|kehoach|danhsach|uyquyen|thoathuan|pheduyet|thongtin|tomtat|kiemtra|hosso|bienlai|bangtinh)/;
  function cacCum(lines) {
    const hs = lines.map(cao).sort((a, b) => a - b), giua = hs[hs.length >> 1] || 0.012, o = [];
    const dong = lines.filter((l) => !l.sau).map((l) => cum(l).map((c) => {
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
  // OCR hay sai dấu ở chữ in đậm: "BIEN BẠN KIEM KẾ" → "BIÊN BẢN KIỂM KÊ". Sửa theo các cụm hay gặp trong tiêu đề
  const CUM = 'biên bản,kiểm kê,kiểm tra,tài sản,nghiệm thu,công trình,thanh lý,hợp đồng,giao nhận,bàn giao,đối chiếu,công nợ,xác nhận,giao dịch,chứng từ,bộ chứng từ,thông báo,đề nghị,giấy đề nghị,thanh toán,tạm ứng,quyết toán,hoàn ứng,giải ngân,khế ước,nhận nợ,tín dụng,thư tín dụng,bảo lãnh,thế chấp,cầm cố,bảo đảm,tài chính,kế toán,kiểm toán,báo cáo,kết quả,hoạt động,kinh doanh,sản xuất,lưu chuyển,tiền tệ,thuyết minh,cân đối,phát sinh,số dư,tài khoản,sao kê,hóa đơn,giá trị,gia tăng,bán hàng,mua bán,mua hàng,hàng hóa,đơn đặt hàng,phiếu,nhập kho,xuất kho,vận chuyển,nội bộ,tờ khai,hải quan,quyết định,nghị quyết,hội đồng,quản trị,thành viên,cổ đông,ủy quyền,giấy ủy quyền,ủy nhiệm chi,điều lệ,công ty,đăng ký,doanh nghiệp,giấy chứng nhận,chứng nhận,xuất xứ,chất lượng,số lượng,bảo hiểm,thẩm định,định giá,phương án,kế hoạch,dự án,đầu tư,tờ trình,cam kết,thỏa thuận,phụ lục,danh sách,tổng hợp,chi tiết,bảng kê,bảng lương,lao động,công văn,đại diện,pháp luật,quyền sử dụng,sử dụng đất,xe ô tô,vật tư,thiết bị,khối lượng,hoàn thành,thi công,xây dựng,bảo hành,bảo trì,thuê,cho thuê,vay vốn,dòng tiền,hợp lệ,bất hợp lệ,tiền gửi,mở tài khoản,thu nhập,cá nhân,ngân sách,nhà nước,nộp tiền'
    .split(',').sort((a, b) => b.length - a.length).map((c) => { const w = c.split(' '); return { w, k: w.map(gon) }; });
  function suaDau(t) {
    const ws = t.normalize('NFC').split(/\s+/);
    for (let i = 0; i < ws.length;) {
      const c = CUM.find(({ k }) => k.length > 1 && k.every((x, j) => ws[i + j] && gon(ws[i + j]) === x && /^\p{L}+$/u.test(ws[i + j])));
      if (!c) { i++; continue; }
      c.w.forEach((x, j) => { const w = ws[i + j]; ws[i + j] = w === w.toUpperCase() ? x.toUpperCase() : w[0] === w[0].toUpperCase() && !j ? x[0].toUpperCase() + x.slice(1) : x; }); i += c.w.length;
    }
    return ws.join(' ');
  }
  const gonTieuDe = (t) => suaDau(t.replace(/\s*(\(|\b(số|no|ngày|date)\b\s*[.:]?).*$/iu, '').replace(/[^\p{L}\p{N})]+$/u, '').replace(/^[^\p{L}\p{N}]+/u, '').trim());
  // Có từ chỉ loại văn bản, tính theo cả từ ("DONGGUAN…" không phải "đơn")
  const DANH_TRON = new RegExp('^' + DANH.source.replace(/\\b/g, '') + '$');
  const coDanh = (t) => { const w = boDau(t).split(/[^a-z0-9]+/).filter(Boolean); return w.some((_, i) => [1, 2, 3].some((n) => i + n <= w.length && DANH_TRON.test(w.slice(i, i + n).join('')))); };
  function tieuDeLa(cs, day = false) {                                                // dòng trông như tiêu đề dù chưa thuộc loại nào
    let tot = null;
    for (const c of cs) {
      // tiêu đề căn trái, chữ thường cỡ ("PHÊ DUYỆT THỰC HIỆN THƯ TÍN DỤNG (L/C)"): nhận nếu toàn chữ hoa, nằm gần đầu trang và có từ chỉ loại văn bản
      const trai = c.noi === 1 && c.hoa > 0.9 && c.l.y0 < 0.32 && c.ch >= 12 && coDanh(c.t);
      if (c.hoa < 0.7 || c.ch < 6 || (c.noi < 2 && !trai) || c.l.y0 > 0.6 || /:\s*\S|,/.test(c.t) || c.t.trim().split(/\s+/).length < 2 || c.g.length > 90 || KHONG_PHAI.test(c.g) || (c.g.match(/\d/g) || []).length > c.g.length / 4) continue;
      const d = c.noi * 10 + cao(c.l) * 900 + (c.ghep ? 1 : 0) + (DANH.test(c.g) ? 14 : 0);
      if (!tot || d > tot.d) tot = { d, t: gonTieuDe(c.t), y: c.l.y0, noi: c.noi };
    }
    if (day) return tot && tot.t.length >= 6 ? tot : null;
    return tot && tot.t.length >= 6 ? tot.t : '';
  }

  // "Sửa đổi thư tín dụng", "Biên bản thanh lý hợp đồng"… không phải chính chứng từ đó
  const KHAC_NGHIA = /suadoi|tuchinh|amendment|thanhly|phuluc|dieuchinh|huybo|cancel|chamdut|denghi|yeucau|application/;
  /** trang: { lines, tk } → { id, diem, tieuDe } */
  // Sai vài chữ mà mất hẳn một từ thì là văn bản khác: "Xác nhận giao dịch THANH TOÁN…" không phải "…KIỂM TRA…"
  const duTu = (k, s) => boDau(k).split(/[^a-z0-9]+/).filter((w) => w.length >= 4).every((w) => s.includes(w) || soKyTu(w, s, w.length, s.length, Math.floor(w.length * 0.4)));
  /** Chỉ có dòng tiêu đề (do AI chép) → id loại, '' nếu không loại nào có tiêu đề đó */
  function loaiTheoTieuDe(t, loai) {
    const ws = String(t || '').toUpperCase().split(/\s+/).filter(Boolean); if (!ws.length) return ''; const w = Math.min(0.06, 0.9 / ws.length), x = 0.5 - ws.length * w / 2;
    return phanLoai({ lines: [taoDong(ws.map((s, i) => ({ t: s, c: 95, x0: x + i * w, x1: x + i * w + w * 0.85, y0: 0.1, y1: 0.118 })))] }, loai).id;
  }
  /** Tiêu đề cùng họ với loại r nhưng khác việc ("Xác nhận giao dịch phát hành LC" với "Xác nhận giao dịch kiểm tra chứng từ") */
  function khacViec(t, r) {
    const tu = (s) => boDau(s).split(/[^a-z0-9]+/).filter(Boolean), T = new Set(tu(t)); let ho = false;
    for (const k of r.tuKhoa) { const w = tu(k), co = w.filter((x) => T.has(x)).length; if (co === w.length) return false; if (co >= 2) ho = true; }
    return ho;
  }
  function phanLoai(trang, loai) {
    const cs = trang._cs || (trang._cs = cacCum(trang.lines)), thay = new Map(); let tot = null;
    for (const r of loai) {
      if (!r.bat) continue;
      for (const k of r.tuKhoa) {
        const p = r._g?.[k] ?? ((r._g ||= {})[k] = gon(k));
        if (p.length < 4) continue;
        for (const c of cs) {
          if (!c.noi) continue;
          const m = timGan(p, c.g); if (!m) continue;
          // sai vài chữ mà rơi đúng vào "LC" / "thư tín dụng" thì là văn bản khác: "…phát hành bảo lãnh", "…phát hành thẻ tín dụng"
          if (m.sai && ((/lc$/.test(p) && !/[lu1i]c/.test(c.g.slice(m.tu + p.length - 4, m.tu + p.length + m.sai))) || (/thutindung/.test(p) && /thetindung/.test(c.g)))) continue;
          if (m.sai > 2 && !duTu(k, c.g)) continue;
          const phu = p.length / c.g.length, du = c.g.slice(0, m.tu) + '|' + c.g.slice(m.tu + p.length + m.sai), khacNghia = KHAC_NGHIA.test(du) && !KHAC_NGHIA.test(p);
          if (m.tu > 3 && phu < 0.5) continue;                           // nhắc tới giữa câu, không phải tiêu đề
          if (c.hoa < 0.6 && phu < 0.45 && r.id !== 'tkhq') continue;
          const d = Math.min(p.length, 40) * (1 - m.sai / p.length) + c.noi * 4 + (1 - Math.min(1, c.l.y0)) * 4 + phu * 4 + (r.rieng ? 6 : 0) - (khacNghia ? 9 : 0);
          if (phu > 0.6 && ['inv', 'pl', 'bl', 'awb', 'co', 'cq', 'bh', 'hp', 'cnh'].includes(r.id) && !c.ghep) thay.set(r.id, c.l.y0);
          if (!tot || d > tot.diem) tot = { id: r.id, diem: d, khop: khacNghia ? 0.7 : 1 - m.sai / p.length, tieuDe: gonTieuDe(c.t) || k, noi: c.noi, y: c.l.y0 };
        }
      }
    }
    const co = (id) => loai.some((r) => r.id === id && r.bat);
    if (trang.tk && (trang.tk.chac || (trang.tk.so && trang.tk.tieuDe)) && co('tkhq')) return { id: 'tkhq', diem: 99, khop: 1, tieuDe: 'Tờ khai hàng hóa' };
    // Trang liệt kê chứng từ (thư gửi bộ chứng từ của ngân hàng), không phải chính các chứng từ đó
    if (tot && thay.has(tot.id) && thay.size >= 3 && tot.noi < 3) return co('thubct') ? { id: 'thubct', diem: 10, khop: 0.8, tieuDe: tieuDeLa(cs) || 'Danh sách chứng từ' } : { id: '', diem: 0, khop: 0, tieuDe: tieuDeLa(cs) };
    // Phía trên còn một tiêu đề rõ hơn: chữ khớp chỉ là một dòng trong bảng ("ISSUE LETTER OF CREDIT" trong báo cáo hạn mức)
    if (tot && tot.id !== 'tkhq') { const la = tieuDeLa(cs, true); if (la && la.y < tot.y - 0.02 && coDanh(la.t) && la.noi > tot.noi && !loai.some((r) => r.id === tot.id && r.tuKhoa.some((k) => timGan(gon(k), gon(la.t))))) return { id: '', diem: 0, khop: 0, tieuDe: la.t }; }
    if (tot) return tot;
    // Mẫu của từng hãng, tiêu đề không đọc được: nhận theo các ô đặc trưng (Shipper, Consignee, Port of loading…)
    const dg = trang._dg || (trang._dg = trang.lines.map((l) => gon(chuDong(l))));
    for (const r of loai) {
      if (!r.bat || !r.dauHieu) continue;
      const n = r.dauHieu.filter((k) => { const p = gon(k); return dg.some((g) => timGan(p, g)); }).length;
      if (n >= 4 && (!tot || n > tot.n)) tot = { id: r.id, diem: 10 + n, khop: 0.9, tieuDe: '', n };
    }
    const la = tieuDeLa(cs, true); return tot || { id: '', diem: 0, khop: 0, tieuDe: la?.t || '', trai: la?.noi === 1 };   // trai: tiêu đề căn trái, có thể chỉ là đề mục
  }

  // ───────── Giá trị ─────────
  const hop = (d, m, y) => { d = +d; m = +m; y = +y; if (y < 100) y += 2000; if (m > 12 && d <= 12) [d, m] = [m, d]; return d >= 1 && d <= 31 && m >= 1 && m <= 12 && y >= 1990 && y <= 2099 ? { d, m, y } : null; };
  const THANG = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  function docNgay(t) {
    const s = boDau(t); let m;
    if ((m = /(\d{1,2})\D{0,8}thang\D{0,12}?(\d{1,2})\D{0,8}nam\D{0,12}?(\d{4})/.exec(s))) return hop(m[1], m[2], m[3]);
    if ((m = /(?<!\d)(20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(s))) return hop(m[3], m[2], m[1]);
    if ((m = /(?<![\d/.-])(\d{1,2})\s?[-/.]\s?(\d{1,2})\s?[-/.]\s?(20\d\d|\d\d)(?![\d/])/.exec(s))) return hop(m[1], m[2], m[3]);
    if ((m = /(\d{1,2})(?:st|nd|rd|th)?[\s.,-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s.,-]*(20\d\d|\d\d)\b/.exec(s))) return hop(m[1], THANG.indexOf(m[2]) + 1, m[3]);
    if ((m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s.]*(\d{1,2})(?:st|nd|rd|th)?[\s,.]+(20\d\d)/.exec(s))) return hop(m[2], THANG.indexOf(m[1]) + 1, m[3]);
    return null;
  }
  // → { v, ngo }: ngo = suy từ một ngày không rõ là ngày gì
  function docKyCt(t, ngay) {
    const s = boDau(t); let m;
    if ((m = /\bquy\s*:?\s*(iv|i{1,3}|[1-4])\b\D{0,12}(20\d\d)/.exec(s))) return { v: `Q${{ i: 1, ii: 2, iii: 3, iv: 4 }[m[1]] || m[1]}.${m[2]}` };
    if ((m = /(?<!\d\s*)\bthang\s*:?\s*(\d{1,2})\s*(?:\/|nam|-)\s*(20\d\d)/.exec(s)) && !/\d\s*$/.test(s.slice(0, m.index))) return { v: `T${m[1].padStart(2, '0')}.${m[2]}` };
    const theo = (g) => [3, 6, 9].includes(g.m) && g.d >= 30 ? `Q${g.m / 3}.${g.y}` : String(g.y);
    // "Từ ngày 01/09 đến ngày 30/09": trọn tháng, quý, năm; khoảng khác thì để người dùng xem
    if ((m = /(?:\btu|\bfrom)(?: ngay)?[\s:]*([^\n]{4,45}?)\s*(?:-|den|to)\s*(?:het )?(?:ngay)?\s*([^\n]{4,45})/.exec(s))) {
      const a = docNgay(m[1]), b = docNgay(m[2]);
      if (a && b) { const cuoi = b.d >= new Date(b.y, b.m, 0).getDate(), th = (b.y - a.y) * 12 + b.m - a.m; if (th === 0) return { v: `T${p2(b.m)}.${b.y}`, ngo: !(a.d === 1 && cuoi) }; if (a.d === 1 && cuoi && th === 2 && b.m % 3 === 0) return { v: `Q${b.m / 3}.${b.y}` }; if (a.d === 1 && cuoi && th === 11 && b.m === 12) return { v: String(b.y) }; return { v: theo(b), ngo: true }; }
    }
    let g = null; for (const x of s.matchAll(/(?:tai ngay|den ngay|den het ngay|ket thuc|as at|as of|ended)[\s:]*([^\n]{0,45})/g)) g = docNgay(x[1]) || g;
    if (g) return { v: theo(g) };
    if ((m = /\bnam\s*(?:tai chinh)?\s*:?\s*(20\d\d)/.exec(s)) && !/thang\s*\d{1,2}\s*$/.test(s.slice(0, m.index))) return { v: m[1] };
    g = docNgay(t) || ngay; return g ? { v: theo(g), ngo: !(g.m === 12 && g.d === 31) } : { v: '' };
  }
  const docKy = (t, ngay) => docKyCt(t, ngay).v;
  const p2 = (n) => String(n).padStart(2, '0');
  const bien = (t) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

  // Vị trí từ ngay sau nhãn trong dòng, -1 nếu không có. Nhãn 1 từ ("Số", "No") phải đứng đầu cụm để khỏi dính "Mã số", "Tài khoản số".
  const gonNhan = (t) => gon(t).replace(/0/g, 'o').replace(/1/g, 'l');     // "N0." → "no"
  function sauNhan(l, nhan) {
    const p = gonNhan(nhan); if (!p) return -1;
    const mot = p.length < 5 && !p.includes('lc'), h = cao(l);
    for (let i = 0; i < l.ws.length; i++) {
      if (mot && i && l.ws[i].x0 - l.ws[i - 1].x1 < 1.5 * h) continue;
      let s = '';
      for (let j = i; j < l.ws.length && s.length < p.length + 2; j++) {
        s += gonNhan(l.ws[j].t);
        if (p.length <= 3) { if (s === p) return j + 1; continue; }         // "31C" không phải "L/C"
        const m = s.length >= p.length - 1 && Math.abs(s.length - p.length) <= (mot ? 0 : 2) && timGan(p, s);
        // sai 1–2 chữ thì có thể là chữ khác hẳn: "Số hợp đồng" ≠ "Số hóa đơn", "Contact No" ≠ "Contract No"
        const lech = m && m.sai > 0 && ((/^so/.test(p) && !/^[s5]/.test(s)) || (/hopdon/.test(s) && !/hopdon/.test(p)) || (/contact/.test(s) && !/contact/.test(p)) || (/lc$/.test(p) && !/[lui]c/.test(s.slice(-4))));
        if (m && !lech && m.tu <= 1) return j + 1;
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
  const CTY = /(tổng công ty|công ty|cty|doanh nghiệp tư nhân|hợp tác xã)/iu, CTY_ANH = /\b(company limited|co\.?\s?,?\s?ltd|corporation|joint stock company|jsc|llc|gmbh|inc)\b/i;

  // Bỏ cụm chữ dẫn luật, thông tư ("Căn cứ Luật… số 36/2005/QH11 ngày 14/06/2005", "Ban hành theo TT 200/2014/TT-BTC"): số và ngày trong đó không phải của báo cáo
  const DAN_LUAT = /can cu|ban hanh|thong tu|tt-?\s?btc|bo tai chinh|nd-?\s?cp|\/qh\d|bo luat|luat (?!su)|nghi dinh/;
  function boDanLuat(L, giuHd = false) {
    let noi = null; const o = [];
    for (const l of L) {
      const giu = []; let moi = null;
      for (const c of cum(l)) {
        const t = boDau(chuDong(c)), tiep = noi && c.x0 < noi.x1 && c.x1 > noi.x0 && c.y0 - noi.y1 < 2 * cao(c) && /^\W*(so|ngay|cua|va|theo|nam|quoc hoi|\d)\b/.test(t) && !/^\W*(so|ngay)\s*:/.test(t);
        if ((DAN_LUAT.test(t) && !(giuHd && /can cu/.test(t) && !/luat|nghi dinh|thong tu|\/qh/.test(t))) || tiep) { if (!/[;.)]\s*$/.test(t)) moi = c; } else giu.push(...c.ws);
      }
      noi = moi; const d = giu.length === l.ws.length ? l : taoDong(giu); if (d) o.push(d);
    }
    return o;
  }
  const NHAN_LC = ['Documentary credit number', 'Documentary credit no', 'Letter of credit no', 'Letter of credit number', 'L/C number', 'L/C no', 'LC no', 'Credit number', 'Credit no', 'Số thư tín dụng', 'Thư tín dụng số', 'Số L/C', 'LC số', 'L/C số', 'Số LG', 'LG No', 'L/C', 'UC No', 'LUC No', 'LIC No', 'UC number'];   // mấy nhãn cuối: OCR hay đọc "L/C" thành "UC"
  const NHAN_TIEN = ['Trị giá đòi tiền', 'Tổng cộng tiền thanh toán', 'Tổng tiền thanh toán', 'Tổng thanh toán', 'Tổng giá trị', 'Số tiền', 'Grand total', 'Total amount', 'Amount', 'Tổng cộng', 'Total'];
  const DVT = { 'us$': 'USD', $: 'USD', usd: 'USD', eur: 'EUR', '€': 'EUR', jpy: 'JPY', '¥': 'JPY', cny: 'CNY', rmb: 'CNY', vnd: 'VND', vnđ: 'VND', đồng: 'VND', gbp: 'GBP', '£': 'GBP', aud: 'AUD', sgd: 'SGD', krw: 'KRW', thb: 'THB', hkd: 'HKD', chf: 'CHF', cad: 'CAD' };
  const RE_DVT = '(US\\$|USD|EUR|JPY|CNY|RMB|VND|VNĐ|đồng|GBP|AUD|SGD|KRW|THB|HKD|CHF|CAD|[$€¥£])', RE_SO = '(\\d{1,3}(?:[.,]\\d{3})+[.,]\\d{2}(?!\\d)|\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+[.,]\\d{2})';
  const RE_TIEN = new RegExp(`(?:${RE_DVT}\\s*:?\\s*)?(?<![\\d.,/-])${RE_SO}(?![\\d/-]|[.,]\\d)(?!\\s*(?:kgs?|cbm|m3|pcs|sets?|mts?|pkgs|packages|ctns|%))(?:\\s*${RE_DVT})?`, 'giu');
  /** Các số tiền trong dòng, từ vị trí từ thứ k: [{ v: { tt, so, le }, ws }] */
  function tienTrong(l, k = 0) {
    let s = ''; const vt = [];
    for (let i = k; i < l.ws.length; i++) {                              // "123,456 .78" → dính lại
      const t = l.ws[i].t; if (s && !(/[.,]$/.test(s) && /^\d/.test(t)) && !(/\d$/.test(s) && /^[.,]\d/.test(t))) s += ' ';
      vt.push([s.length, s.length + t.length, l.ws[i]]); s += t;
    }
    return [...s.matchAll(RE_TIEN)].map((m) => {
      const n = m[2], cuoi = Math.max(n.lastIndexOf('.'), n.lastIndexOf(',')), le = n.length - cuoi - 1 <= 2 ? n.length - cuoi - 1 : 0, chan = (le ? n.slice(0, cuoi) : n).replace(/\D/g, '');
      const a = m.index + m[0].indexOf(n), dv = (m[1] || m[3] || '').toLowerCase(), ds = vt.filter(([x, y]) => x < a + n.length && y > a);
      // chữ OCR còn thừa chữ số sau số tiền ("75,619⁄35") → số đọc ra chưa trọn
      const sot = ds.some(([x, y, w]) => /\d/.test(w.t.slice(Math.max(0, a + n.length - x))));
      return { v: { tt: DVT[dv] || '', so: +(chan + (le ? '.' + n.slice(cuoi + 1) : '')), le }, ws: ds.map((x) => x[2]), ngo: sot ? 'Số tiền đọc chưa trọn' : '' };
    }).filter((x) => x.v.so >= 1);
  }
  const laTong = (n) => /total|tong/.test(gon(n || ''));
  // Chữ kề nhãn cho biết đây không phải số tiền của chứng từ: "Total net weight", "Số tiền phí", "L/C amount", "Tổng giá trị hạn mức"
  function nhanKhac(l, k, dai) {
    const sau = []; for (let i = k; i < l.ws.length && sau.length < 3 && !/\d/.test(l.ws[i].t); i++) sau.push(boDau(l.ws[i].t).replace(/[^a-z/]/g, ''));
    const truoc = l.ws.slice(Math.max(0, k - dai - 2), Math.max(0, k - dai)).map((w) => boDau(w.t).replace(/[^a-z/]/g, ''));
    const s = sau.join(' ').trim(), t = truoc.join(' ').trim();
    return /^(quantity|qty|weight|net w|gross w|net weight|gross weight|n\/?w|g\/?w|cartons?|ctns?|packages?|pkgs|packed|packing|pcs|pieces|number|pages|volume|cbm|measurement|so luong|trong luong|khoi luong|so kien)/.test(s) || /(^| )(phi|le phi|fees?|charges?|freight|han muc|limit|hop dong|contract|thue)( |$)/.test(s) || /(^| )(phi|fees?|charges?|l\/?c|credit|contract|unit|insured|han muc|hop dong)$/.test(t);
  }
  /** → { v, ws, nhan, ngo } ; ngo = lý do chưa chắc đây là số tiền của chứng từ */
  function layTien(L, r) {
    const all = L.map((l) => chuDong(l)).join('\n'), dem = {}; for (const m of all.matchAll(new RegExp(RE_DVT, 'giu'))) { const d = DVT[m[1].toLowerCase()]; dem[d] = (dem[d] || 0) + 1; }
    const chung = Object.keys(dem).sort((a, b) => dem[b] - dem[a])[0] || '', moi = L.flatMap((l) => tienTrong(l)), rieng = r?.nhanTien || [];
    const thu = (n) => {
      const tong = laTong(n), ds = L.map((_, i) => i); if (tong) ds.reverse();   // dòng tổng nằm dưới cùng
      for (const i of ds) {
        const k = sauNhan(L[i], n); if (k < 0 || nhanKhac(L[i], k, n.split(/\s+/).length)) continue;
        let g = tienTrong(L[i], k); if (!g.length && L[i + 1] && L[i + 1].y0 - L[i].y1 < 2.5 * cao(L[i])) { const x = L[i].ws[k - 1].x0; g = tienTrong(L[i + 1]).filter((t) => t.ws[0].x1 > x - 0.05 && t.ws[0].x0 < x + 0.3); }
        if (!g.length) continue;
        const co = g.filter((t) => t.v.tt), so = new Set(g.map((t) => t.v.so)); let x = tong ? co.at(-1) || g.at(-1) : g[0], ngo = x.ngo;
        if (tong && !co.length && so.size > 1) { x = [...g].sort((a, b) => b.v.so - a.v.so)[0]; ngo = 'Dòng tổng có nhiều số'; }
        return { v: { ...x.v, tt: x.v.tt || chung }, ws: x.ws, nhan: n, ngo, dong: i };
      }
      return null;
    };
    let o = null; for (const n of [...rieng, ...NHAN_TIEN]) if ((o = thu(n))) break;
    if (!o) return null;
    const khac = moi.filter((t) => Math.abs(t.v.so - o.v.so) > 0.005);
    if (r?.id === 'inv') {
      if (!laTong(o.nhan)) { o.ngo = 'Chưa thấy dòng tổng cộng của invoice'; o.sai = true; }   // sai: đừng điền vào tên
      if (khac.some((t) => t.v.so > o.v.so)) o.ngo ||= 'Trang có số tiền lớn hơn';
      const d = (i) => boDau(chuDong(L[i]));
      if (/sub.?total|carried|brought|\b[cb]\/f\b|total (of )?(this )?page|page total|cong trang|mang sang/.test(d(o.dong))) o.ngo ||= 'Mới là số cộng của một trang';
      if (L.some((l, i) => i > o.dong && /discount|deposit|advance|\bless\b|deduct|payable|balance|net amount|amount due|giam gia|chiet khau|dat coc|tam ung/.test(d(i)) && tienTrong(l).length)) o.ngo ||= 'Dưới dòng tổng còn giảm giá, đặt cọc hoặc số phải trả';
      if (new Set([o, ...khac].map((t) => t.v.tt).filter(Boolean)).size > 1) o.ngo ||= 'Trang có nhiều loại tiền';
    } else if (!rieng.includes(o.nhan) && (rieng.length || khac.some((t) => t.v.tt))) { o.ngo = 'Không thấy đúng ô số tiền của loại này'; o.sai = true; }
    return o;
  }
  const laNgay6 = (t) => { const m = /^(\d\d)(\d\d)(\d\d)$/.exec(t); return !!m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31; };
  const dangLc = (v) => /^[A-Z0-9/-]{6,24}$/i.test(v) && (v.match(/\d/g) || []).length >= 5 && !docNgay(v) && !laNgay6(v);
  /** → { v, ws, nhan } | { mat: true } khi có nhãn mà không đọc được số | null */
  function layLc(L, r) {
    let mat = false;
    if (r?.id === 'lc' || r?.id === 'sdlc') for (const l of L) { const m = /^\W*20\s*:\s*([A-Z0-9/-]{6,24})\s*$/i.exec(chuDong(l)); if (m && dangLc(m[1])) return { v: m[1], ws: l.ws.slice(-1), nhan: '20' }; }
    for (const n of [...(r?.nhanLc || []), ...NHAN_LC]) for (let i = 0; i < L.length; i++) {
      const k = sauNhan(L[i], n); if (k < 0) continue;
      const tran = gon(n) === 'lc'; let g = docSo(L[i], k, true); if (tran && g && L[i].ws.indexOf(g.ws[0]) !== k) g = null;   // chỉ chữ "LC" trơn (hay có trong tiêu đề): số phải đứng ngay sau
      if (!g && !tran && L[i + 1]) { const d = duoiO(L, i, L[i].ws[k - 1].x0); if (d) g = docSo(d[0], d[1], true); if (!(g && dangLc(g.v)) && L[i + 1].ws.length === 1) g = docSo(L[i + 1], 0, true); }
      if (g && dangLc(g.v)) return { ...g, nhan: n };
      if (/no|number|so/.test(gon(n)) && !/^(ucno|lucno|licno)$/.test(gon(n))) mat = true;
    }
    // nhãn "L/C No." đọc méo thành "LƯỢ No", "L1C NO": vẫn nhận nếu sau đó là dãy ≥ 10 chữ số
    for (const l of L) for (let k = 1; k <= Math.min(3, l.ws.length - 1); k++) if (/^l[a-z]{0,3}(no|number)$/.test(gonNhan(l.ws.slice(0, k).map((w) => w.t).join(''))) && !/^(lo|lot|line)/.test(gon(l.ws[0].t))) { const g = docSo(l, k, true); if (g && /^\d{10,20}$/.test(g.v)) return { ...g, nhan: 'L/C No' }; }
    // nhãn ngắn méo mó kiểu "L/Ô No." theo sau là một mã: có ô số LC nhưng không chắc
    if (!mat) mat = L.some((l) => { const t = chuDong(l).normalize('NFC'), m = /^\W*[l1it|]\s?[/⁄l1]?\p{L}{0,2}\s*(?:n[o0g]|number)\W+(\S+)/iu.exec(t); return !!m && !/^\W*(lot|ln|ltd|tel|tk|tax|tin|inv|iec|item|line)/i.test(t) && (m[1].match(/\d/g) || []).length >= 6; });
    return mat ? { mat } : null;
  }
  /** → { so, ngay, ky, ten, mst, lc, tien }: mỗi giá trị { v, ws, nhan } hoặc null (ngay.v = {d,m,y}) */
  function layGiaTri(trang, r) {
    const G = trang.lines, L = boDanLuat(G, !!r?.giuHd), lc = layLc(L, r), o = { so: null, ngay: null, ky: null, ten: null, mst: null, lc: lc?.mat ? null : lc, lcMat: !!lc?.mat || (!lc && L.some((l) => l.y0 < 0.45 && l.ws.some((w) => /^\D{0,2}\d{12,16}\D{0,2}$/.test(w.t)))), tien: layTien(L, r) };
    if (r?.id === 'tkhq') { if (trang.tk?.so) o.so = { v: trang.tk.so, ws: [], nhan: 'Số tờ khai', tk: true }; }
    // Lượt 1: nhãn dài, hoặc "Số:" có dấu hai chấm. Lượt 2: "Số 01/HĐ" không có dấu, tránh số nhà
    else tim: for (const luot of [1, 2]) for (const n of [...(r?.nhanSo || []), ...(r?.dangSo ? [] : NHAN_SO)]) for (let i = 0; i < L.length; i++) {
      const l = L[i], k = sauNhan(l, n), ngan = gon(n).length < 5; if (k < 0 || (luot === 2 && !ngan)) continue;
      let g = docSo(l, k, ngan); const cham = l.ws[k - 1].t.endsWith(':') || (g && l.ws.slice(k, l.ws.indexOf(g.ws[0])).some((w) => /:$/.test(w.t)));
      if (!g && (k >= l.ws.length || l.ws[k].x0 - l.ws[k - 1].x1 > 2 * cao(l))) { const d = duoiO(L, i, l.ws[k - 1].x0); if (d) g = docSo(d[0], d[1], true); }
      if (!g && gon(n) === 'so') {                                        // "Số biên bản: KK-01": nhãn dài hơn nhưng có dấu hai chấm
        const c = l.ws.findIndex((w, j) => j >= k && j < k + 4 && /:$/.test(w.t)), dai = c < 0 ? '' : l.ws.slice(k - 1, c + 1).map((w) => w.t).join(' ');
        if (dai && !/^so(taikhoan|tk|dienthoai|dt|luong|tien|thue|cccd|cmnd|fax|nha|trang|bang)/.test(gon(dai)) && !(/^so(hopdong|hd|tokhai|baogia|donhang|po|hoadon|congchung|thamchieu)/.test(gon(dai)) && !(r?.tuKhoa || []).some((x) => gon(x).startsWith(gon(dai).slice(2))))) { g = docSo(l, c + 1, true); if (g) { o.so = { ...g, nhan: bien(dai) }; break tim; } }
      }
      if (!g || (/^(19|20)\d\d$/.test(g.v) && !(/^\d/.test(g.ws[0].t) && /:$/.test(l.ws[l.ws.indexOf(g.ws[0]) - 1]?.t || ''))) || !/\d/.test(g.v) || /[.]{2}/.test(g.v) || (docNgay(g.v) && /^[\d/.-]+$/.test(g.v)) || (ngan && luot === 1 && !cham)) continue;
      if (ngan && !cham) {
        const j = l.ws.indexOf(g.ws.at(-1)), sau = j < 0 ? '' : boDau(l.ws.slice(j + 1, j + 3).map((w) => w.t).join(' '));
        if (/^(duong|pho|ngo|ngach|hem|phuong|quan|khu|lo|to|ap|thon|xa|street|road|ward|district|floor|building|st\b|rd\b)/.test(sau) || /^\W*(dia chi|add)/.test(boDau(chuDong(l)))) continue;
        if (/^\d+$/.test(g.v)) g.ngo = 'Số không có dấu hai chấm đứng trước để chắc';
      }
      o.so = { ...g, nhan: n }; break tim;
    }
    if (!o.so && r?.dangSo) {                                              // không thấy nhãn: tìm theo dạng số, bỏ số container
      const re = new RegExp(r.dangSo);
      const thay = [];
      for (const w of L.filter((l) => l.y0 < 0.45).flatMap((l) => l.ws)) { const m = re.exec(TK.boDau(w.t).toUpperCase()); if (m && !/^[A-Z]{4}\d{7}$/.test(m[0]) && m[0] !== o.lc?.v) thay.push({ v: m[0], ws: [w], nhan: '' }); }
      if (thay.length) o.so = { ...thay[0], doan: thay.some((x) => x.v !== thay[0].v), ngo: thay.some((x) => x.v !== thay[0].v) ? 'Trang có nhiều số giống số vận đơn' : '' };
    }
    if (o.so && !o.so.tk && /\d[OISZGQ]|[OISZGQ]\d/.test(o.so.v)) o.so.ngo ||= 'Mã có chữ dễ lẫn với số (S/5, O/0, I/1)';
    if (r?.id === 'lc' && !o.so) o.so = o.lc;
    if (o.so && /\p{Lu}/u.test(o.so.v) && /\p{Ll}/u.test(o.so.v)) o.so.v = o.so.v.toUpperCase();   // mã số "kK-01" → "KK-01"
    if (o.lc && /\d1M\d|^[1I]C\d|\d[OSZQ]\d/.test(o.lc.v)) o.lc.ngo = 'Số LC có chữ dễ lẫn với số';
    if (o.so && /[đĐ]/.test(o.so.v) && !/[/-]/.test(o.so.v)) o.so.v = o.so.v.replace(/Đ/g, 'D').replace(/đ/g, 'd');   // mã liền như 26HD85: "Đ" là đọc nhầm
    if (o.so && o.lc && o.so.v === o.lc.v && r?.id !== 'lc') o.so = null;   // số LC không phải số của chứng từ
    const tuNgay = (l, k, chat) => {
      let ws = l.ws.slice(k); const i = ws.findIndex((w) => /\d/.test(w.t)); if (i < 0) return null;
      if (chat && /dao han|het han|sinh|cap|hieu luc|giao hang|thanh toan|chap nhan|hop dong|bat dau|ket thuc|den ngay|in\b/.test(boDau(ws.slice(0, i).map((w) => w.t).join(' ')))) return null;
      ws = ws.slice(i > 2 ? i - 1 : 0); const v = docNgay(ws.map((w) => w.t).join(' ')); return v ? { v, ws: ws.filter((w) => /\d/.test(w.t)).slice(0, 3) } : null;
    };
    ngay: for (const n of [...(r?.nhanNgay || []), ...(r?.ngayRieng ? [] : ['Hôm nay, ngày', ...NHAN_NGAY])]) for (let i = 0; i < L.length; i++) {
      const k = sauNhan(L[i], n); if (k < 0) continue;
      if (r?.ngayRieng && /hop dong|hoa don|contract|invoice/.test(boDau(L[i].ws.slice(0, k).map((w) => w.t).join(' ')))) continue;   // ngày của hợp đồng căn cứ
      const g = tuNgay(L[i], k, true) || (k >= L[i].ws.length && L[i + 1] ? tuNgay(L[i + 1], 0) : null);
      if (g) { o.ngay = { ...g, nhan: n }; break ngay; }
      if (r?.ngayRieng) break;                                            // ô ngày của mẫu để trống hoặc viết tay: không đi lấy ngày khác
    }
    // "TP.HCM, ngày 05 tháng 07 năm 2024": chữ "ngày" giữa dòng, ngay trước ngày
    if (!o.ngay && !r?.ngayRieng) for (const l of L) { const k = l.ws.findIndex((w, i) => gon(w.t) === 'ngay' && /\d/.test(l.ws[i + 1]?.t || '')); const g = k < 0 ? null : tuNgay(l, k + 1); if (!g) continue;
      const truoc = boDau(l.ws.slice(0, k).map((w) => w.t).join(' '));   // "Theo hợp đồng số 12/2026 ngày 01/10": ngày của văn bản khác
      o.ngay = { ...g, nhan: 'Ngày', ngo: /\d|hop dong|theo|\bso\b|thong qua|can cu|hoa don|quyet dinh|to khai|luat/.test(truoc) ? 'Ngày nằm giữa câu, có thể của văn bản khác' : '' }; break; }
    if (!o.ngay && !r?.ngayRieng) for (const l of L) { const g = tuNgay(l, 0); if (g) { o.ngay = { ...g, nhan: '', ngo: 'Ngày không có chữ đứng trước để chắc' }; break; } }
    const ky = docKyCt(L.map(chuDong).join('\n'), o.ngay?.v);
    if (ky.v) { const y = ky.v.slice(-4); o.ky = { v: ky.v, ws: L.flatMap((l) => l.ws).filter((w) => w.t.includes(y)).slice(0, 1), nhan: '', ngo: ky.ngo ? 'Kỳ báo cáo suy từ một ngày trên trang' : '' }; }
    ten: for (const n of [...(r?.nhanTen || []), '']) for (const [i, l] of G.entries()) for (const c of n ? [l] : cum(l)) {
      let ws = c.ws;
      if (n) { const k = sauNhan(c, n), sau = k < 0 ? null : taoDong(c.ws.slice(k)); if (!sau) continue; ws = cum(sau)[0].ws; }
      // tên tiếng Anh xuống dòng: "VI DU MANUFACTURING" / "COMPANY LIMITED"
      const duoi = G[i + 1] && cum(G[i + 1]).find((d) => Math.abs(d.x0 - ws[0].x0) < 0.03 && /^(company|co)\b.*(limited|ltd)|^(corporation|joint stock)/i.test(chuDong(d)));
      if (duoi && ws.length && !CTY_ANH.test(ws.map((w) => w.t).join(' ')) && !CTY.test(ws.map((w) => w.t).join(' '))) ws = [...ws, ...duoi.ws];
      const t = ws.map((w) => w.t).join(' ').normalize('NFC'), m = CTY.exec(t);
      if (n ? !t : (!m || m.index > 25) && !(CTY_ANH.test(t) && t.length < 70)) continue;
      const v = bien((m ? t.slice(m.index) : t).replace(/\s+(?:địa chỉ|tên kh|mã kh|mst|add)(?!\p{L}).*$/iu, '').replace(/\s*(?:[-–(;:]|,(?!\s?ltd)).*$/iu, '')).toUpperCase();
      if (v.length >= 6 && !/^(companylimited|coltd|corporation|limited)$/.test(gon(v))) { o.ten = { v, ws, nhan: n }; break ten; }
    }
    for (const l of G) for (const n of ['Mã số thuế', 'MST', 'Tax code', 'Mã số doanh nghiệp', 'Mã']) {
      if (o.mst) break;
      const k = sauNhan(l, n), g = k < 0 ? null : docSo(l, k, true);
      if (g && /^\d{10}(-?\d{3})?$/.test(g.v)) o.mst = { ...g, nhan: n };
    }
    return o;
  }

  // Khóa so sánh giữa 2 lần đọc: giữ dấu / - giữa các chữ số ("INV-6786/26" khác "INV-678626"); số thuần thì . và , coi như nhau
  function khoaSo(t) {
    let x = boDau(t).replace(/[⁄∕]/g, '/').replace(/[–—−‐‑]/g, '-').replace(/[^a-z0-9/.,-]/g, '').replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
    return /[a-z]/.test(x) ? x.replace(/[.,]/g, '') : x.replace(/,/g, '.');
  }
  // ───────── Gộp 2 bộ đọc: chữ lấy bản tiếng Việt, số đối chiếu bản tiếng Anh ─────────
  function gopDoc(viet, anh) {
    const ws = anh.flatMap((l) => l.ws);
    for (const l of viet) for (const w of l.ws) {
      if (!/\d/.test(w.t)) continue;
      const h = w.y1 - w.y0, hop = ws.filter((e) => e.y1 - e.y0 > h * 0.55 && e.y1 - e.y0 < h * 1.7 && Math.abs((e.y0 + e.y1 - w.y0 - w.y1) / 2) < h * 0.4 && Math.min(e.x1, w.x1) - Math.max(e.x0, w.x0) > 0.5 * Math.min(e.x1 - e.x0, w.x1 - w.x0));
      // điểm tin cậy thấp vẫn tính nếu hai bên đọc giống hệt nhau; khác nhau thì chỉ nghe chữ đọc rõ, mỗi chỗ lấy một bản
      const ghep = (es) => { const o = []; for (const e of [...es].sort((a, b) => b.c - a.c)) if (!o.some((x) => Math.min(e.x1, x.x1) - Math.max(e.x0, x.x0) > 0.4 * Math.min(e.x1 - e.x0, x.x1 - x.x0))) o.push(e); return o.sort((a, b) => a.x0 - b.x0).map((e) => e.t).join(''); };
      const t = hop.map((e) => e.t).find((x) => khoaSo(x) === khoaSo(w.t)) || (khoaSo(ghep(hop)) === khoaSo(w.t) ? ghep(hop) : ghep(hop.filter((e) => e.c > 25)));
      if (!t) continue;
      if (khoaSo(t) === khoaSo(w.t)) { w.kt = true; if (!/[^\x00-\x7f]/.test(w.t + t)) w.t = t; continue; }
      w.t2 = t;
      if (gon(t) === gon(w.t) && /[a-z]/i.test(w.t)) continue;               // chỉ khác dấu phân cách: giữ bản tiếng Việt, chờ đọc lần 3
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
      else if (kq.tieuDe && !kq.trai && p.n > het) tach = gon(kq.tieuDe) !== gon(c.tieuDe || '');
      // trang đầu file chưa rõ là gì mà trang sau có tiêu đề thì cũng tách ra
      if (tach) moi(kq); else c.den = p.n;
    }
    return o;
  }

  // ───────── Cú pháp ─────────
  const sach = (s) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().replace(/^[\s\-_.]+|[\s\-_.]+$/g, '');
  /** kiểu: '' "USD 123,456.78" | 'sau' "123,456.78 USD" | 'so' "123,456.78" ; thêm 'tron' để bỏ số lẻ */
  function chuTien(v, kieu = []) {
    if (!v || !(v.so > 0)) return '';
    const le = kieu.includes('tron') ? 0 : v.le ? 2 : 0, n = v.so.toLocaleString('en-US', { minimumFractionDigits: le, maximumFractionDigits: le });
    return kieu.includes('so') || !v.tt ? n : kieu.includes('sau') ? `${n} ${v.tt}` : `${v.tt} ${n}`;
  }
  const docTien = (t) => { const g = tienTrong({ ws: [{ t: String(t || '').trim().replace(/^([^\d]*)(\d{4,})$/, '$1$2.00') }] })[0]; return g ? g.v : null; };
  const tenNgan = (t) => t.replace(/^(TỔNG\s+)?(CÔNG TY|CTY)\s*/iu, '').replace(/^(TRÁCH NHIỆM HỮU HẠN|TNHH|CỔ PHẦN|CP|MTV|MỘT THÀNH VIÊN|HAI THÀNH VIÊN|TƯ NHÂN)\s*/iu, '').replace(/^(MTV|MỘT THÀNH VIÊN)\s*/iu, '').trim() || t;
  const BIEN = { so: 'số', ngay: 'ngày', thang: 'tháng', nam: 'năm', ky: 'kỳ báo cáo', ten: 'tên công ty', mst: 'mã số thuế', lc: 'số LC', tien: 'số tiền', loai: 'viết tắt', tenloai: 'tên loại', goc: 'tên file cũ', stt: 'số thứ tự', trang: 'trang' };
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
        if (k === 'tien') v = chuTien(v, fs);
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
  const RUT = [['xác nhận giao dịch', 'XNGD'], ['thông báo', 'TB'], ['bộ chứng từ', 'BCT'], ['biên bản', 'BB'], ['hợp đồng', 'HĐ'], ['giấy đề nghị', 'ĐN'], ['đề nghị', 'ĐN'], ['báo cáo', 'BC'], ['giấy chứng nhận', 'GCN'], ['chứng nhận', 'CN'], ['chứng từ', 'CT'], ['thư tín dụng', 'LC'], ['ủy nhiệm chi', 'UNC'], ['công ty', 'CTY'], ['certificate', 'Cert'], ['letter of credit', 'LC']];
  const thuong = (t) => { const x = t.normalize('NFC').toLowerCase(); return (x.charAt(0).toUpperCase() + x.slice(1)).replace(/(?<![\p{L}\d])(lc|upas|vat|gtgt|cic|vib)(?![\p{L}\d])/giu, (w) => w.toUpperCase()); };
  function tenGon(tieuDe) {                                              // "XÁC NHẬN GIAO DỊCH KIỂM TRA CHỨNG TỪ" → "XNGD kiểm tra CT"
    let t = tieuDe.normalize('NFC').toLowerCase();
    for (const [a, b] of RUT) t = t.replace(a, b);
    t = t.replace(/\blc\b/g, 'LC').replace(/[\\/:*?"<>|[\]{}]/g, ' ').replace(/\s+/g, ' ').trim();
    const o = []; for (const w of t.split(' ')) { if ([...o, w].join(' ').length > 40) break; o.push(w); }
    t = o.join(' ') || 'Báo cáo'; return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function goiY(tieuDe, gt) {
    return { id: '', ma: tieuDe ? tenGon(tieuDe) : 'Báo cáo', ten: thuong(tieuDe), tuKhoa: [tieuDe], mau: '{loai}' + (gt?.so ? ' {so}' : '') + (gt?.lc ? ' LC {lc}' + (gt.tien ? ' {tien}' : '') : gt?.ngay ? '[ {ngay}]' : ''), nhanSo: gt?.so?.nhan ? [gt.so.nhan] : [], nhanNgay: [], nhanTen: [], nhanLc: [], nhanTien: [], bat: true, rieng: true };
  }
  /** Bộ chứng từ LC: ds = các báo cáo trong file { id, lc, tien, so }, r = loại có `gom`. → null hoặc { lc, tien, lo } ; lo = những chỗ cần người dùng xem */
  function timBo(ds, r) {
    if (!r?.gom || !r.bat) return null;
    const inv = ds.filter((d) => d.id === r.gom.can), them = new Set(ds.filter((d) => r.gom.them.includes(d.id)).map((d) => d.id));
    const lcs = ds.map((d) => d.lc).filter(Boolean); if (!inv.length || them.size < r.gom.it || !lcs.length) return null;
    const dem = {}; for (const x of lcs) dem[x] = (dem[x] || 0) + 1;
    const lc = Object.keys(dem).sort((a, b) => dem[b] - dem[a])[0], lo = [], bang = (a, b) => a && b && a.tt === b.tt && Math.abs(a.so - b.so) < 0.005;
    if (Object.keys(dem).length > 1) lo.push('Số LC trên các chứng từ không giống nhau');
    const theoSo = new Map(); for (const d of inv) if (d.tien) theoSo.set(d.so || 'trang' + d.tu, d.tien);
    const ts = [...theoSo.values()], doi = ds.filter((d) => ['thubct', 'hp', 'tbbct'].includes(d.id) && d.tien).map((d) => d.tien);
    let tien = ts.length && ts.every((t) => t.tt === ts[0].tt) ? { tt: ts[0].tt, le: 2, so: Math.round(ts.reduce((a, t) => a + t.so, 0) * 100) / 100 } : null;
    if (doi.length) { if (!tien) tien = doi[0]; else if (!doi.some((t) => bang(t, tien))) lo.push('Tổng invoice khác số tiền đòi trên hối phiếu hoặc thư gửi chứng từ'); }
    else if (theoSo.size > 1) lo.push(`Cộng từ ${theoSo.size} invoice`);
    if (inv.some((d) => !d.tien)) lo.push('Có invoice chưa đọc được số tiền');
    return { lc, tien, lo, khopDoi: !!(tien && ts.length && doi.some((t) => bang(t, tien))) };
  }
  // Nhãn đứng trước 1 từ trong dòng, để nhớ chỗ lấy số
  function nhanTruoc(l, w) {
    const i = l.ws.indexOf(w), h = cao(l), o = [];
    for (let j = i - 1; j >= 0 && l.ws[j + 1].x0 - l.ws[j].x1 < 2.2 * h && o.length < 5 && !/\d/.test(l.ws[j].t); j--) o.unshift(l.ws[j].t);
    return bien(o.join(' '));
  }

  const laTieuDe = (t) => !!t && DANH.test(gon(t));
  const maTien = (t) => DVT[t.toLowerCase().replace(/^[^a-z$€¥£đ]+|[^a-z$€¥£đ]+$/g, '')] || '';
  const api = { loaiTheoTieuDe, khacViec, maTien, timGan, khoaSo, laTong, boDanLuat, gon, suaDau, laTieuDe, chuDong, taoDong, xepDong, tienTrong, chuTien, docTien, tenGon, timBo, cum, cacCum, phanLoai, layGiaTri, gopDoc, soTrang, chiaBaoCao, docNgay, docKy, dungTen, tranhTrung, goiY, nhanTruoc, gonTieuDe, BIEN };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BC = api;
})(this);
