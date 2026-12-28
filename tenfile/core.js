// Hàm thuần: tìm số tờ khai trong chữ OCR, chốt số cho cả file, đặt tên. Dùng chung cho trang và test.
(function (root) {
  'use strict';
  const boDau = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

  // OCR hay nhầm O→0, l/I/|→1, S→5, B→8. Chỉ sửa trong cụm đã có ít nhất 9 chữ số.
  const suaSo = (line) => line.replace(/[0-9OoQIl|SB]{10,13}/g, (t) =>
    (t.match(/\d/g) || []).length < 9 ? t
      : t.replace(/[OoQ]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5').replace(/B/g, '8'));

  // Số tờ khai: 12 chữ số, bắt đầu 1 (nhập) hoặc 3 (xuất). OCR có thể chèn khoảng trắng giữa các chữ số.
  function so12(line) {
    const out = [];
    for (const re of [/(?<!\d)[13]\d{11}(?!\d)/g, /(?<![\d/])[13](?: ?\d){11}(?![\d/])/g]) {
      for (const m of line.matchAll(re)) out.push({ so: m[0].replace(/ /g, ''), at: m.index });
      if (out.length) break;
    }
    return out;
  }

  // Dãy in to ở góc phải = số tờ khai bỏ chữ số đầu và chữ số cuối.
  const soGoc = (so) => so.slice(1, 11);

  /** Đọc phần đầu 1 trang. → { so, chac, tieuDe, lech }
   *  chac: số ở dòng "Số tờ khai" khớp dãy in to; lech: có dãy in to nhưng khác. */
  function docTrang(text) {
    const lines = String(text || '').split(/\n+/).map(suaSo);
    const all = lines.join('\n');
    const tieuDe = /<\s*(imp|exp)\b/i.test(all) || /kh\S{1,2}\s+h\S{1,3}g\s+h\S{1,2}a/.test(boDau(all));
    const goc = [...all.matchAll(/(?<!\d)\d{10}(?!\d)/g)].map((m) => m[0]);

    const ungVien = [];
    for (const line of lines) {
      for (const { so, at } of so12(line)) {
        const truoc = boDau(line.slice(0, at));
        // "Số tờ khai đầu tiên", "…tạm nhập tái xuất tương ứng" là số của tờ khai KHÁC
        const khac = /kh\S{1,2}\s+d\S{0,3}\s*t\S{2,4}\s*$/.test(truoc) || /t\S{1,2}m\s*nh/.test(truoc);
        ungVien.push({ so, khac, nhan: /kh\S{1,2}\s*[:.]?\s*$/.test(truoc) });
      }
    }
    const khop = ungVien.find((u) => goc.includes(soGoc(u.so)));
    if (khop) {
      // Dãy in to không có chữ số cuối (0 = khai lần đầu, 1–9 = khai sửa): các lần đọc phải giống nhau, khác 0 thì cần ≥ 2 lần đọc
      const cung = ungVien.filter((u) => soGoc(u.so) === soGoc(khop.so)), giong = cung.every((u) => u.so === khop.so);
      const chac = giong && (khop.so.endsWith('0') || cung.length > 1);
      return { so: khop.so, chac, tieuDe, lech: !giong };
    }
    const u = ungVien.find((x) => !x.khac && (tieuDe || x.nhan));
    if (!u) return { so: '', chac: false, tieuDe, lech: false };
    // MST 10 số cũng lọt vào `goc`; chỉ coi là lệch khi gần giống số tờ khai (OCR sai 1–3 chữ số)
    const g = soGoc(u.so);
    const lech = goc.some((x) => { let d = 0; for (let i = 0; i < 10; i++) if (x[i] !== g[i]) d++; return d > 0 && d <= 3; });
    return { so: u.so, chac: false, tieuDe, lech };
  }

  /** Chốt số cho cả file từ các trang đã đọc: [{ trang, so, chac, tieuDe, lech }].
   *  → { so: [..], trang, tt: 'ok' | 'xem' | 'khong', ly } */
  function chotFile(pages, docHet) {
    const co = pages.filter((p) => p.so);
    const chac = [];
    for (const p of co) {
      const laChac = p.chac || (!p.lech && p.tieuDe && co.some((q) => q !== p && q.so === p.so));
      if (laChac && !chac.some((c) => c.so === p.so)) chac.push(p);
    }
    if (chac.length) {
      const nghi = docHet ? co.filter((p) => p.tieuDe && !chac.some((c) => c.so === p.so)) : [];
      const ds = docHet ? chac : chac.slice(0, 1);
      if (nghi.length) return { so: ds.map((c) => c.so), trang: nghi[0].trang, tt: 'xem', ly: `Trang ${nghi[0].trang} có thể là tờ khai khác (${nghi[0].so}), kiểm tra lại` };
      return { so: ds.map((c) => c.so), trang: ds[0].trang, tt: 'ok', ly: ds[0].chac ? 'Khớp dãy số in to' : 'Khớp trên 2 trang' };
    }
    const p = co.find((x) => x.tieuDe) || co[0];
    if (p) return { so: [p.so], trang: p.trang, tt: 'xem', ly: p.lech ? 'Lệch dãy số in to, so lại với ảnh' : p.tieuDe ? 'Chỉ đọc được 1 chỗ, so lại với ảnh' : 'Số nằm ở chứng từ khác, không thấy trang tờ khai' };
    return { so: [], trang: 0, tt: 'khong', ly: 'Không tìm thấy số tờ khai, nhập tay' };
  }

  const tachDuoi = (name) => { const m = /^(.*?)(\.[^.]+)?$/.exec(name); return [m[1], m[2] || '']; };
  const sach = (s) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/\.+$/, '');

  /** Tên mới theo mẫu, thêm (2), (3)… nếu trùng. `daCo`: Set tên viết thường đã bị chiếm. */
  function tenMoi(mau, so, tenCu, daCo) {
    const duoi = tachDuoi(tenCu)[1].toLowerCase();
    const m = String(mau || '').includes('{so}') ? mau : `${mau || 'TKHQ'} {so}`;
    const goc = sach(m.replace(/\{so\}/g, so));
    let ten = goc + duoi;
    for (let i = 2; daCo.has(ten.toLowerCase()) && ten.toLowerCase() !== tenCu.toLowerCase(); i++) ten = `${goc} (${i})${duoi}`;
    return ten;
  }

  const api = { boDau, docTrang, chotFile, tenMoi };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TK = api;
})(this);
