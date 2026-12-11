/* Tool tra cứu tờ khai Hải quan — chạy dưới dạng bookmarklet trên trang customs.gov.vn (giống Tool CIC).
 * index.html biến hàm này thành:  javascript:(HQ_TOOL)("<địa chỉ thư mục tool>")
 * Bấm dấu trang trên trang "Tra cứu thông tin tờ khai hải quan" → bảng điều khiển ở góc phải dưới.
 * Trang tra cứu được mở trong khung phủ kín màn hình (cùng domain) để trang có tải lại sau khi bấm cũng không mất;
 * trang chặn khung thì tool chạy thẳng trên trang và nhớ tiến độ (tải lại thì bấm dấu trang lần nữa là chạy tiếp).
 * Dữ liệu (danh sách, kết quả, ảnh, Gemini key) chỉ lưu trong trình duyệt máy này. Ra ngoài chỉ có: ảnh captcha → Gemini.
 * HQ_TOOL(base, true) trả các hàm thuần để test trên Node. */
function HQ_TOOL(BASE, TEST) {
  'use strict';

  // ==================================================================== hàm thuần
  var NGAY = /\d{1,2}[-/.]\d{1,2}[-/.]\d{4}/;
  var NHAN = {
    ma_hai_quan: 'Mã hải quan', ten_hai_quan: 'Tên hải quan', ma_loai_hinh: 'Mã loại hình', ten_loai_hinh: 'Tên loại hình',
    so_to_khai: 'Số tờ khai', ngay_dang_ky: 'Ngày đăng ký', ma_don_vi: 'Mã đơn vị', ngay_thong_quan: 'Ngày thông quan',
    ngay_qua_kvgs: 'Ngày qua khu vực giám sát', ten_luong: 'Tên luồng'
  };
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function soTien(s) { var t = String(s || '').replace(/[,.\s]/g, ''); return /^-?\d+$/.test(t) ? Number(t) : null; }
  function giaTri(text, nhan) {
    var re = new RegExp('^[ \\t]*' + esc(nhan) + '[ \\t]*:?[ \\t]*([^\\n]*)$', 'gim'), m, gt = null;
    while ((m = re.exec(text))) { var v = m[1].trim(); if (v) gt = v; else if (gt == null) gt = ''; }
    return gt || '';
  }
  /** Chữ trên trang kết quả → các trường + cảnh báo. */
  function phanTich(text, tk, dn) {
    text = String(text || '').replace(/\r/g, '').replace(/ /g, ' ');
    var d = {};
    Object.keys(NHAN).forEach(function (k) { d[k] = giaTri(text, NHAN[k]); });
    var g = function (re) { var m = re.exec(text); return m ? m[1].trim() : ''; };
    d.trang_thai = g(/Trạng thái xử lý\s*:\s*([^\n]*)/i);
    d.cong_chuc_ho_so = g(/Công chức kiểm tra hồ sơ\s*:\s*([^\n]*)/i);
    d.thoi_gian_hien_thi = g(/Thời gian hiển thị\s*:\s*([^\n]*)/i);
    d.thue = [];
    text.split('\n').forEach(function (ln) {
      var o = ln.split(/\t+/).map(function (x) { return x.trim(); }).filter(Boolean), n = o.length;
      if (n >= 4 && o.slice(-3).every(function (x) { return soTien(x) != null; }) && !/\d/.test(o[n - 4]))
        d.thue.push({ sac_thue: o[n - 4], phai_nop: soTien(o[n - 3]), da_nop: soTien(o[n - 2]), con_lai: soTien(o[n - 1]) });
    });
    return danhGia(d, tk, dn);
  }
  function danhGia(d, tk, dn) {
    d.con_lai = (d.thue || []).reduce(function (a, t) { return a + (t.con_lai || 0); }, 0);
    d.thong_quan = NGAY.test(d.ngay_thong_quan || '');
    var cb = [], so = function (s) { return String(s || '').replace(/\D/g, ''); };
    if (!d.thong_quan) cb.push('CHƯA THÔNG QUAN (Ngày thông quan trống)');
    if (d.thong_quan && !NGAY.test(d.ngay_qua_kvgs || '')) cb.push('Chưa qua khu vực giám sát');
    if (d.con_lai > 0) cb.push('Còn nợ thuế ' + d.con_lai.toLocaleString('en-US') + ' đ');
    if (tk && d.so_to_khai && so(d.so_to_khai) !== so(tk)) cb.push('Số tờ khai trên kết quả (' + d.so_to_khai + ') khác số đã nhập');
    if (dn && d.ma_don_vi && d.ma_don_vi.trim() !== String(dn).trim()) cb.push('Mã đơn vị trên kết quả (' + d.ma_don_vi + ') khác MST đã nhập');
    if (/luồng đỏ/i.test(d.ten_luong || '')) cb.push('Luồng Đỏ');
    d.canh_bao = cb;
    return d;
  }
  /** Dán từ Excel/Word: mỗi dòng có số tờ khai 12 chữ số (không bắt đầu bằng 0). Cột khác tự nhận:
   *  MST 10 số (hoặc 10-3), CCCD 12 số bắt đầu bằng 0 (Excel mất số 0 → 11 số), chữ (đối tác, HĐ, invoice) → ghi chú.
   *  Ô gộp (dòng trống) bỏ qua; tờ khai lặp lại gộp ghi chú. */
  function docDan(text, mst, cccd) {
    var out = {}, thuTu = [];
    String(text || '').split(/\r?\n/).forEach(function (ln) {
      var o = ln.split('\t').map(function (x) { return x.trim(); }).filter(Boolean);
      var tk = '', dn = '', cmt = '', notes = [];
      o.forEach(function (t) {
        var c = t.replace(/[\s.]/g, '');
        if (!tk && /^[1-9]\d{11}$/.test(c)) { tk = c; return; }
        if (!dn && /^\d{10}(-\d{3})?$/.test(c)) { dn = c; return; }
        if (!cmt && /^0\d{11}$/.test(c)) { cmt = c; return; }
        if (!cmt && /^\d{11}$/.test(c)) { cmt = '0' + c; return; }
        if (/[A-Za-zÀ-ỹ]/.test(t) && !/^(stt|số|tờ khai)\b/i.test(t) && t.length < 120) notes.push(t);
      });
      if (!tk) { var m = ln.match(/(^|\D)([1-9]\d{11})(?!\d)/); if (!m) return; tk = m[2]; }
      if (out[tk]) { notes.forEach(function (n) { if (out[tk].notes.indexOf(n) < 0) out[tk].notes.push(n); }); return; }
      out[tk] = { tk: tk, dn: dn, cmt: cmt, notes: notes }; thuTu.push(tk);
    });
    return thuTu.map(function (k) { var x = out[k]; return { tk: x.tk, dn: x.dn || mst || '', cmt: x.cmt || cccd || '', ghichu: x.notes.join(' · ') }; });
  }
  /** Lấy mã captcha từ câu trả lời của AI (có khi kèm chữ "The captcha is …"). */
  function layMa(s) {
    s = String(s || '').trim();
    var t = sachCaptcha(s); if (t) return t;
    var lines = s.split(/\n/).map(function (l) { return l.replace(/[`'"*\s.:]/g, ''); }).filter(function (l) { return /^[0-9a-zA-Z]{4,6}$/.test(l); });
    if (lines.length) return lines[lines.length - 1].toLowerCase();
    var BO = /^(the|this|that|code|text|image|captcha|reads|answer|characters?|letters?|here|says|is|are|cannot|read|sorry|unable|clear|with|from|what|your|there|which|seems|looks|appears)$/i;
    var m = (s.match(/\b[0-9a-zA-Z]{4,6}\b/g) || []).filter(function (x) { return !BO.test(x); });
    return m.length ? m[m.length - 1].toLowerCase() : '';
  }
  function sachCaptcha(s) { var t = String(s || '').replace(/[^0-9a-zA-Z]/g, '').toLowerCase(); return t.length >= 4 && t.length <= 6 ? t : ''; }
  function textGemini(j) { try { return j.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join(''); } catch (e) { return ''; } }

  // ---- zip (không nén) + Word .docx
  var CRC = (function () { var t = [], c; for (var n = 0; n < 256; n++) { c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { var c = 0xffffffff; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function utf8(s) { return new TextEncoder().encode(s); }
  function b64(s) { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function zip(files) { // [{name, data:Uint8Array}]
    var parts = [], cen = [], off = 0;
    var u16 = function (v) { return [v & 255, (v >>> 8) & 255]; }, u32 = function (v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; };
    files.forEach(function (f) {
      var nm = utf8(f.name), crc = crc32(f.data), sz = f.data.length;
      var lh = new Uint8Array([].concat([0x50, 0x4b, 3, 4], u16(20), u16(0x800), u16(0), u16(0), u16(0x21), u32(crc), u32(sz), u32(sz), u16(nm.length), u16(0)));
      parts.push(lh, nm, f.data);
      cen.push(new Uint8Array([].concat([0x50, 0x4b, 1, 2], u16(20), u16(20), u16(0x800), u16(0), u16(0), u16(0x21), u32(crc), u32(sz), u32(sz), u16(nm.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off))), nm);
      off += lh.length + nm.length + sz;
    });
    var cl = cen.reduce(function (a, b) { return a + b.length; }, 0);
    var end = new Uint8Array([].concat([0x50, 0x4b, 5, 6], u16(0), u16(0), u16(files.length), u16(files.length), u32(cl), u32(off), u16(0)));
    var all = parts.concat(cen, [end]), n = all.reduce(function (a, b) { return a + b.length; }, 0), out = new Uint8Array(n), p = 0;
    all.forEach(function (b) { out.set(b, p); p += b.length; });
    return out;
  }
  function xml(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  var RED = 'C00000', GREEN = '00703C';
  function run(t, o) { o = o || {}; return '<w:r><w:rPr>' + (o.b ? '<w:b/>' : '') + (o.color ? '<w:color w:val="' + o.color + '"/>' : '') + (o.sz ? '<w:sz w:val="' + o.sz * 2 + '"/><w:szCs w:val="' + o.sz * 2 + '"/>' : '') + '</w:rPr><w:t xml:space="preserve">' + xml(t) + '</w:t></w:r>'; }
  function para(r, o) { o = o || {}; return '<w:p><w:pPr>' + (o.pb ? '<w:pageBreakBefore/>' : '') + (o.tight ? '<w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto"/>' : '') + (o.jc ? '<w:jc w:val="' + o.jc + '"/>' : '') + '</w:pPr>' + r + '</w:p>'; }
  function cell(t, w, o) { o = o || {}; return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (o.fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.fill + '"/>' : '') + '<w:vAlign w:val="center"/></w:tcPr>' + para(run(t, { sz: 11, b: o.b, color: o.color }), { tight: true, jc: o.jc || 'center' }) + '</w:tc>'; }
  function pic(id, cx, cy) {
    return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:docPr id="' + id + '" name="Anh' + id + '"/>' +
      '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      '<pic:nvPicPr><pic:cNvPr id="' + id + '" name="Anh' + id + '"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rImg' + id + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
      '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  }
  /** ds: [{item:{tk,dn,ghichu}, res:{status,fields,msg}, img:{data(dataURL),w,h}|null}] → Uint8Array .docx
   *  Times New Roman 13, căn đều, lề trên/dưới 0,7" trái/phải 0,8", đoạn 6pt/6pt, dòng 1,2. */
  function buildDocx(ds, now) {
    now = now || new Date();
    var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    var ngay = p2(now.getDate()) + '/' + p2(now.getMonth() + 1) + '/' + now.getFullYear() + ' ' + p2(now.getHours()) + ':' + p2(now.getMinutes());
    var body = para(run('KẾT QUẢ TRA CỨU TỜ KHAI HẢI QUAN', { b: true, sz: 14 }), { jc: 'center' }) +
      para(run('Nguồn: customs.gov.vn — Tra cứu thông tin tờ khai hải quan. Thời điểm lập: ' + ngay), { jc: 'center' });
    var bad = ds.filter(function (x) { return !(x.res && x.res.fields && x.res.fields.thong_quan); });
    if (bad.length) body += para(run('LƯU Ý: ' + bad.length + '/' + ds.length + ' tờ khai CHƯA THÔNG QUAN hoặc không tra được: ' + bad.map(function (x) { return x.item.tk; }).join(', '), { b: true, color: RED }));
    var W = [600, 1700, 1300, 1300, 1750, 1100, 1852], H = ['STT', 'Số tờ khai', 'Mã DN', 'Ngày đăng ký', 'Ngày thông quan', 'Luồng', 'Ghi chú'];
    var t = '<w:tbl><w:tblPr><w:tblW w:w="9602" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>' +
      ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (b) { return '<w:' + b + ' w:val="single" w:sz="4" w:space="0" w:color="808080"/>'; }).join('') +
      '</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' + W.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>' +
      '<w:tr><w:trPr><w:tblHeader/></w:trPr>' + H.map(function (h, i) { return cell(h, W[i], { b: true, fill: 'D9E2F3' }); }).join('') + '</w:tr>';
    ds.forEach(function (x, i) {
      var r = x.res || {}, f = r.fields || {}, ok = r.status === 'ok', xau = !f.thong_quan;
      var note = ok ? (f.canh_bao || []).join('; ') || 'Đã thông quan' : r.status === 'khong_thay' ? 'Không tìm thấy' : (r.msg || 'Chưa tra');
      var v = [String(i + 1), x.item.tk, x.item.dn || '', f.ngay_dang_ky || '', ok ? (f.ngay_thong_quan || 'CHƯA THÔNG QUAN') : '—', f.ten_luong || '', note];
      t += '<w:tr>' + v.map(function (s, j) { var hi = xau && (j === 4 || j === 6); return cell(s, W[j], { fill: xau ? 'FDE9E7' : '', b: hi, color: hi ? RED : '', jc: j === 6 ? 'left' : 'center' }); }).join('') + '</w:tr>';
    });
    body += t + '</w:tbl>';
    var files = [], rels = [], id = 0, EW = 6097270, EH = 8580000; // ảnh: rộng hết trang, cao tối đa ~9,4"
    ds.forEach(function (x, i) {
      var r = x.res || {}, f = r.fields || {};
      body += para(run((i + 1) + '. Tờ khai số ' + x.item.tk + (x.item.ghichu ? ' — ' + x.item.ghichu : ''), { b: true }), { pb: true });
      if (r.status !== 'ok') body += para(run((r.status === 'khong_thay' ? 'KHÔNG TÌM THẤY TỜ KHAI: ' : 'CHƯA TRA ĐƯỢC: ') + (r.msg || ''), { b: true, color: RED }));
      else if (f.thong_quan) body += para(run('Đã thông quan ngày ' + f.ngay_thong_quan + (f.ten_luong ? ' — ' + f.ten_luong : ''), { b: true, color: GREEN }));
      else body += para(run('CHƯA THÔNG QUAN — ô Ngày thông quan trống. Cần kiểm tra lại với khách hàng.', { b: true, color: RED }));
      (f.canh_bao || []).forEach(function (c) { if (!/^CHƯA THÔNG QUAN/.test(c)) body += para(run('Lưu ý: ' + c, { color: RED })); });
      var m = x.img && /^data:image\/(png|jpe?g);base64,(.*)$/.exec(x.img.data || '');
      if (m && x.img.w && x.img.h) {
        id++;
        var ext = m[1] === 'png' ? 'png' : 'jpeg';
        files.push({ name: 'word/media/image' + id + '.' + ext, data: b64(m[2]) });
        rels.push('<Relationship Id="rImg' + id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image' + id + '.' + ext + '"/>');
        var cx = EW, cy = Math.round(EW * x.img.h / x.img.w);
        if (cy > EH) { cx = Math.round(cx * EH / cy); cy = EH; }
        body += para(pic(id, cx, cy), { jc: 'center', tight: true });
      } else if (r.status === 'ok') body += para(run('(Chưa có ảnh chụp)', { color: RED }));
    });
    var X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
    var doc = X + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>' + body +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1008" w:right="1152" w:bottom="1008" w:left="1152" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>';
    var styles = X + '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault>' +
      '<w:pPrDefault><w:pPr><w:spacing w:before="120" w:after="120" w:line="288" w:lineRule="auto"/><w:jc w:val="both"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>';
    return zip([
      { name: '[Content_Types].xml', data: utf8(X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>') },
      { name: '_rels/.rels', data: utf8(X + '<Relationships xmlns="' + REL + '"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>') },
      { name: 'word/_rels/document.xml.rels', data: utf8(X + '<Relationships xmlns="' + REL + '"><Relationship Id="rSt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' + rels.join('') + '</Relationships>') },
      { name: 'word/document.xml', data: utf8(doc) },
      { name: 'word/styles.xml', data: utf8(styles) }
    ].concat(files));
  }

  // Model Gemini đề xuất cho đọc captcha (nhẹ, nhanh, rẻ trước). Google hay ngừng model cũ, nên tool còn
  // lấy danh sách thật theo key (nút ↻) và tự đổi khi model đang chọn bị báo 404.
  var MODELS = [
    ['gemini-3.5-flash-lite', 'khuyên dùng — nhanh, rẻ'],
    ['gemini-flash-lite-latest', 'luôn bản Flash-Lite mới nhất'],
    ['gemini-3.5-flash', 'chính xác hơn, chậm hơn chút'],
    ['gemini-flash-latest', 'luôn bản Flash mới nhất'],
    ['gemini-2.5-flash-lite', 'đời cũ — key cũ còn dùng được'],
    ['gemini-2.5-flash', 'đời cũ — key mới bị chặn']
  ];
  // Xếp model từ danh sách Google trả về: chỉ model sinh văn bản, Flash-Lite > Flash > Pro, đời mới trước, bản ổn định trước preview.
  function xepModel(list) {
    return (list || []).filter(function (m) {
      var n = String(m.name || m).replace(/^models\//, '');
      var ok = !m.supportedGenerationMethods || m.supportedGenerationMethods.indexOf('generateContent') >= 0;
      return ok && /^gemini-/.test(n) && !/embed|tts|image|live|audio|native|thinking|computer|robotics|veo|imagen|aqa/.test(n);
    }).map(function (m) {
      var n = String(m.name || m).replace(/^models\//, ''), v = parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [0, 0])[1]);
      var loai = /flash-lite/.test(n) ? 0 : /flash/.test(n) ? 1 : /pro/.test(n) ? 3 : 2;
      var phu = (/preview|exp/.test(n) ? 2 : 0) + (/-\d{3}$|-\d{2}-\d{4}|\d{4}$/.test(n) ? 1 : 0) + (/latest/.test(n) ? 0.5 : 0);
      return { n: n, k: [loai, -v, phu, n] };
    }).sort(function (a, b) {
      for (var i = 0; i < 4; i++) if (a.k[i] !== b.k[i]) return a.k[i] < b.k[i] ? -1 : 1;
      return 0;
    }).map(function (x) { return x.n; }).filter(function (n, i, a) { return a.indexOf(n) === i; });
  }

  var CORE = { MODELS: MODELS, xepModel: xepModel, layMa: layMa, phanTich: phanTich, danhGia: danhGia, docDan: docDan, sachCaptcha: sachCaptcha, textGemini: textGemini, buildDocx: buildDocx, zip: zip, crc32: crc32 };
  if (TEST) return CORE;

  // ==================================================================== chạy trên trang HQ
  var VERSION = '2026.12.11-7';
  if (window.__hqTool) {
    if (window.__hqTool.v === VERSION) { window.__hqTool.show(); return; }
    // bảng của bản cũ còn mở trên trang: gỡ đi rồi mở bản này
    try { if (window.__hqTool.destroy) window.__hqTool.destroy(); } catch (e) {}
    Array.prototype.forEach.call(document.querySelectorAll('body > div, body > iframe'), function (el) {
      var st = el.style || {};
      if (st.zIndex === '2147483647' && el.shadowRoot && /Tool tờ khai HQ/.test(el.shadowRoot.textContent || '')) el.remove();
      if (el.tagName === 'IFRAME' && st.zIndex === '2147483646' && st.position === 'fixed') el.remove();
    });
    document.documentElement.style.overflow = '';
    window.__hqTool = null;
  }
  BASE = BASE || 'https://minhtoan8668.github.io/elevaTO/haiquan/';
  var LOOKUP = '/index.jsp?pageId=136&cid=93';
  var KEY = 'hq_tool_v1';
  var S = (function () { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
  S.cfg = S.cfg || { mst: '', cccd: '', key: '', model: MODELS[0][0], gemini: true };
  if (S.cfg.model === 'gemini-2.5-flash' && !S.cfg.modelChon) S.cfg.model = MODELS[0][0]; // mặc định cũ: Google đã chặn với key mới
  S.list = S.list || []; S.res = S.res || {}; S.idx = S.idx || 0;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { msg('Không lưu được tiến độ: ' + e.message, 'r'); } }

  // ---- ảnh lưu IndexedDB (localStorage không đủ chỗ)
  var dbp = new Promise(function (res) {
    try { var rq = indexedDB.open('hq_tool_img', 1); rq.onupgradeneeded = function () { rq.result.createObjectStore('img'); }; rq.onsuccess = function () { res(rq.result); }; rq.onerror = function () { res(null); }; } catch (e) { res(null); }
  });
  function imgPut(k, v) { return dbp.then(function (db) { if (db) db.transaction('img', 'readwrite').objectStore('img').put(v, k); }); }
  function imgGet(k) { return dbp.then(function (db) { return db ? new Promise(function (r) { var q = db.transaction('img').objectStore('img').get(k); q.onsuccess = function () { r(q.result || null); }; q.onerror = function () { r(null); }; }) : null; }); }
  function imgClear() { return dbp.then(function (db) { if (db) db.transaction('img', 'readwrite').objectStore('img').clear(); }); }

  // ---- giao diện (shadow DOM để không đụng CSS trang)
  var host = document.createElement('div');
  host.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483647;';
  document.body.appendChild(host);
  var root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<style>' +
    '*{box-sizing:border-box;font-family:Segoe UI,Arial,sans-serif;font-size:13px}' +
    '.p{width:400px;background:#fff;border:1px solid #c9d3e0;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.25);color:#1d2939}' +
    '.h{display:flex;align-items:center;justify-content:space-between;background:#0b5cad;color:#fff;padding:8px 12px;border-radius:10px 10px 0 0;font-weight:600}' +
    '.h button{background:none;border:0;color:#fff;cursor:pointer;font-size:16px;padding:0 4px}' +
    '.b{padding:10px 12px;max-height:72vh;overflow:auto}' +
    'textarea{width:100%;height:76px;border:1px solid #c9d3e0;border-radius:6px;padding:6px;resize:vertical;font-family:Consolas,monospace;font-size:12px}' +
    'input[type=text],input[type=password]{width:100%;border:1px solid #c9d3e0;border-radius:6px;padding:5px 7px}' +
    'label{display:block;color:#667085;font-size:12px;margin:5px 0 2px}.g{display:flex;gap:6px}.g>*{flex:1}' +
    'button.x{background:#0b5cad;color:#fff;border:0;border-radius:6px;padding:6px 10px;cursor:pointer;font-weight:600;margin:6px 4px 0 0}' +
    'button.s{background:#eef2f7;color:#1d2939}button.r{background:#c00000}button:disabled{opacity:.5}' +
    '.m{margin-top:8px;padding:6px 8px;border-radius:6px;background:#f2f6fc}.m.r{background:#fde9e7;color:#c00000;font-weight:600}.m.y{background:#fff6dc;color:#7a4b00;font-weight:600}' +
    '.al{display:none;margin-top:8px;padding:7px 9px;border-radius:6px;background:#c00000;color:#fff;font-weight:600}' +
    'table{width:100%;border-collapse:collapse;margin-top:8px}td{border-bottom:1px solid #eef2f7;padding:3px 4px;vertical-align:top}' +
    'tr.cur td{background:#eaf2ff}td a{color:#0b5cad;cursor:pointer;text-decoration:none}' +
    '.t{display:inline-block;padding:0 6px;border-radius:9px;font-size:11.5px;font-weight:600;white-space:nowrap}' +
    '.ok{background:#dcfce7;color:#047857}.bad{background:#fde9e7;color:#c00000}.w{background:#eef2f7;color:#667085}.y{background:#fff6dc;color:#7a4b00}' +
    'details{margin-top:6px}summary{cursor:pointer;color:#0b5cad;font-weight:600}.n{color:#667085;font-size:11.5px}' +
    '</style><div class="p"><div class="h"><span>⚡ Tool tờ khai HQ <span style="font-weight:400;opacity:.75;font-size:11px">v' + VERSION + '</span></span><span><button id="gear" title="Cài đặt (Gemini key)">⚙</button><button id="min" title="Thu nhỏ">–</button><button id="cls" title="Đóng">×</button></span></div><div class="b" id="body">' +
    '<div id="cfg" style="display:none;margin-bottom:8px;padding:8px 10px;border:1px solid #c9d3e0;border-radius:8px;background:#f8fafc">' +
    '<b>⚙ Cài đặt</b><label>Gemini API key (đọc captcha)</label><div class="g" style="align-items:center"><input type="password" id="key" autocomplete="new-password" placeholder="AIza…" style="flex:1"><button class="x s" id="eye" title="Hiện/ẩn key" style="flex:0;margin:0">👁</button></div>' +
    '<label>Model Gemini</label><div class="g" style="align-items:center"><select id="msel" style="flex:1;width:100%;padding:5px 6px;border:1px solid #c9d3e0;border-radius:6px;font:inherit"></select><button class="x s" id="mref" title="Lấy danh sách model key này dùng được (từ Google)" style="flex:0;margin:0">↻</button></div>' +
    '<div class="n" id="mnote"></div><label style="color:#1d2939"><input type="checkbox" id="gem"> Tự đọc captcha bằng Gemini</label>' +
    '<div class="n">Key lưu trong trình duyệt máy này, chỉ gửi tới Google Gemini. Để trống thì tự gõ captcha.</div><button class="x" id="cfgOk">Xong</button><button class="x s" id="cfgDel">Xoá key</button></div>' +
    '<details id="setup"><summary>Thông tin chung (MST, CCCD)</summary>' +
    '<div class="g"><div><label>MST / Mã doanh nghiệp</label><input type="text" id="mst"></div><div><label>Số CCCD / CMT</label><input type="text" id="cccd"></div></div></details>' +
    '<div class="n" id="gstat" style="margin-top:4px"></div>' +
    '<details id="nap"><summary>Nạp danh sách tờ khai</summary><label>Copy cột Tờ khai (kèm các cột khác cũng được) từ Excel/Word rồi dán vào đây</label>' +
    '<textarea id="ta" placeholder="108000000001&#10;108000000002"></textarea><button class="x" id="load">Nạp danh sách</button><button class="x s" id="clr">Xoá danh sách</button></details>' +
    '<div><button class="x" id="go">▶ Bắt đầu</button><button class="x s" id="stop">⏸ Dừng</button><button class="x s" id="skip">⏭ Bỏ qua</button></div>' +
    '<div class="m" id="msg">Nạp danh sách rồi bấm Bắt đầu.</div><div id="log" class="n" style="max-height:66px;overflow:auto;margin-top:4px;white-space:pre-wrap"></div><div class="al" id="al"></div>' +
    '<div id="tbl"></div>' +
    '<div><button class="x" id="word">⬇ Tải Word</button><button class="x s" id="copy">Copy kết quả</button><button class="x s" id="reset">Xoá kết quả</button></div>' +
    '<div class="n" style="margin-top:6px">Ảnh tự chụp: bấm 📷 ở dòng tờ khai rồi Ctrl+V ảnh (Win+Shift+S). Captcha không chạy: bấm <a id="diag" style="color:#0b5cad;cursor:pointer">🔍 Chẩn đoán</a> rồi dán gửi người hỗ trợ.</div>' +
    '</div></div>';
  var $ = function (id) { return root.getElementById(id); };
  var ui = $('body');
  var diag = {};
  function log(t) { var l = $('log'); if (!l) return; var d0 = new Date(); l.textContent = (l.textContent ? l.textContent + '\n' : '') + d0.toTimeString().slice(0, 8) + ' ' + t; l.scrollTop = 1e9; }
  function msg(t, c) { var m = $('msg'); m.textContent = t; m.className = 'm' + (c ? ' ' + c : ''); }
  window.__hqTool = { v: VERSION, show: function () { host.style.display = 'block'; },
    destroy: function () { stopFlag = true; host.remove(); if (fr) fr.remove(); document.documentElement.style.overflow = ''; } };
  $('cls').onclick = function () { if (running && !confirm('Đang chạy. Đóng bảng sẽ dừng tool?')) return; stopFlag = true; host.style.display = 'none'; };
  $('min').onclick = function () { ui.style.display = ui.style.display === 'none' ? 'block' : 'none'; };

  [['mst', 'mst'], ['cccd', 'cccd'], ['key', 'key']].forEach(function (a) {
    var el = $(a[0]); el.value = S.cfg[a[1]] || '';
    el.onchange = function () {
      S.cfg[a[1]] = el.value.trim();
      if (a[1] === 'mst' || a[1] === 'cccd') S.list.forEach(function (it) { if (a[1] === 'mst' && !it.dnRieng) it.dn = S.cfg.mst; if (a[1] === 'cccd' && !it.cmtRieng) it.cmt = S.cfg.cccd; });
      save(); render(); if (a[1] === 'key') gstat();
    };
  });
  if (!S.cfg.model) S.cfg.model = MODELS[0][0];
  var mGoogle = null; // danh sách model lấy từ Google theo key (nút ↻)
  function veModel() {
    var sel = $('msel'), cur = S.cfg.model, h = '', co = false;
    function opt(v, t) { co = co || v === cur; return '<option value="' + esc2(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc2(t) + '</option>'; }
    h += '<optgroup label="Đề xuất">' + MODELS.map(function (m) { return opt(m[0], m[0] + ' — ' + m[1]); }).join('') + '</optgroup>';
    if (mGoogle && mGoogle.length) h += '<optgroup label="Key này dùng được (Google)">' + mGoogle.map(function (n) { return opt(n, n); }).join('') + '</optgroup>';
    if (!co) h = opt(cur, cur + ' (đang dùng)') + h;
    sel.innerHTML = h + '<option value="__khac">Khác… (tự gõ tên model)</option>';
  }
  veModel();
  $('msel').onchange = function () {
    var v = $('msel').value;
    if (v === '__khac') { v = (prompt('Tên model Gemini (vd gemini-3.5-flash-lite):', S.cfg.model) || '').trim(); if (!v) { veModel(); return; } }
    S.cfg.model = v; S.cfg.modelChon = true; save(); veModel(); $('mnote').textContent = 'Đã chọn ' + v + '.';
  };
  async function layDsModel() {
    if (!S.cfg.key) throw new Error('chưa có Gemini key');
    var r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', { headers: { 'x-goog-api-key': S.cfg.key } });
    if (!r.ok) throw new Error('Google ' + r.status + ': ' + (await r.text()).slice(0, 150));
    var j = await r.json();
    return xepModel(j.models || []);
  }
  $('mref').onclick = async function () {
    $('mnote').textContent = 'Đang hỏi Google…';
    try { mGoogle = await layDsModel(); veModel(); $('mnote').textContent = 'Key này dùng được ' + mGoogle.length + ' model (đã xếp: nhẹ, mới trước). Chọn trong ô trên.'; }
    catch (e) { $('mnote').textContent = 'Không lấy được danh sách: ' + e.message; }
  };
  $('gem').checked = S.cfg.gemini !== false;
  $('gem').onchange = function () { S.cfg.gemini = $('gem').checked; save(); gstat(); };
  function gstat() {
    $('gstat').innerHTML = S.cfg.key && S.cfg.gemini !== false ? 'Captcha: Gemini đọc tự động ✓ <a id="g2" style="color:#0b5cad;cursor:pointer">đổi</a>'
      : 'Captcha: tự gõ — <a id="g2" style="color:#0b5cad;cursor:pointer">⚙ thêm Gemini API key</a> để tool tự đọc';
    $('g2').onclick = openCfg;
  }
  function openCfg() { var c = $('cfg'); c.style.display = c.style.display === 'none' ? 'block' : 'none'; $('key').type = 'password'; }
  $('gear').onclick = openCfg;
  $('eye').onclick = function () { $('key').type = $('key').type === 'password' ? 'text' : 'password'; };
  $('cfgOk').onclick = function () { $('key').onchange(); $('key').type = 'password'; $('cfg').style.display = 'none'; };
  $('cfgDel').onclick = function () { $('key').value = ''; $('key').onchange(); };
  gstat();
  if (!S.cfg.mst) $('setup').open = true;
  if (!S.list.length) $('nap').open = true;

  $('load').onclick = function () {
    var ds = docDan($('ta').value, S.cfg.mst, S.cfg.cccd);
    if (!ds.length) return msg('Không thấy số tờ khai nào (12 chữ số).', 'r');
    var co = {}; S.list.forEach(function (x) { co[x.tk] = 1; });
    var them = 0;
    ds.forEach(function (it) { it.dnRieng = !!it.dn && it.dn !== S.cfg.mst; it.cmtRieng = !!it.cmt && it.cmt !== S.cfg.cccd; if (!co[it.tk]) { S.list.push(it); them++; } });
    save(); $('ta').value = ''; $('nap').open = false; render();
    msg('Đã nạp ' + them + ' tờ khai' + (ds.length - them ? ' (' + (ds.length - them) + ' đã có)' : '') + '. Bấm ▶ Bắt đầu.');
  };
  $('clr').onclick = function () { if (confirm('Xoá danh sách tờ khai (giữ kết quả đã tra)?')) { S.list = []; S.idx = 0; save(); render(); } };
  $('reset').onclick = function () { if (confirm('Xoá toàn bộ kết quả và ảnh?')) { S.res = {}; S.idx = 0; save(); imgClear(); render(); } };

  var running = false, stopFlag = false, skipFlag = false, pasteFor = null;
  function tag(r) {
    if (!r) return '<span class="t w">Chưa tra</span>';
    if (r.status === 'ok' && r.fields.thong_quan) return '<span class="t ok">' + esc2(r.fields.ngay_thong_quan.split(' ')[0]) + '</span>' + (r.fields.canh_bao.length ? ' <span class="t y" title="' + esc2(r.fields.canh_bao.join('; ')) + '">!</span>' : '') + (r.noImg ? ' <span class="t y">chưa có ảnh</span>' : '');
    if (r.status === 'ok') return '<span class="t bad">CHƯA THÔNG QUAN</span>' + (r.noImg ? ' <span class="t y">chưa có ảnh</span>' : '');
    if (r.status === 'khong_thay') return '<span class="t bad">Không tìm thấy</span>';
    return '<span class="t y" title="' + esc2(r.msg || '') + '">Lỗi</span>';
  }
  function esc2(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function render() {
    var bad = S.list.filter(function (it) { var r = S.res[it.tk]; return r && !(r.status === 'ok' && r.fields.thong_quan); });
    $('al').style.display = bad.length ? 'block' : 'none';
    $('al').textContent = bad.length ? '⚠ CẦN NOTE ' + bad.length + ' tờ khai: ' + bad.map(function (x) { var r = S.res[x.tk]; return x.tk + (r.status === 'ok' ? ' (chưa thông quan)' : r.status === 'khong_thay' ? ' (không tìm thấy)' : ' (lỗi)'); }).join(', ') : '';
    $('tbl').innerHTML = S.list.length ? '<table>' + S.list.map(function (it, i) {
      return '<tr class="' + (running && i === S.idx ? 'cur' : '') + '"><td>' + (i + 1) + '</td><td><a data-i="' + i + '" title="Bấm để tra lại tờ này">' + it.tk + '</a>' +
        (it.ghichu ? '<div class="n">' + esc2(it.ghichu.slice(0, 80)) + '</div>' : '') + '</td><td>' + tag(S.res[it.tk]) + '</td><td><a data-p="' + i + '" title="Dán ảnh tự chụp">📷</a></td></tr>';
    }).join('') + '</table>' : '';
    $('go').textContent = S.idx > 0 && S.idx < S.list.length ? '▶ Tiếp tục' : '▶ Bắt đầu';
    Array.prototype.forEach.call($('tbl').querySelectorAll('a[data-i]'), function (a) {
      a.onclick = function () { if (running) return; var i = +a.dataset.i; delete S.res[S.list[i].tk]; S.idx = i; save(); render(); msg('Sẽ tra lại từ tờ khai ' + S.list[i].tk + '. Bấm ▶ Tiếp tục.'); };
    });
    Array.prototype.forEach.call($('tbl').querySelectorAll('a[data-p]'), function (a) {
      a.onclick = function () { pasteFor = S.list[+a.dataset.p]; msg('Ctrl+V ảnh chụp cho tờ khai ' + pasteFor.tk + ' (bấm vào trang trước nếu cần).', 'y'); };
    });
  }

  // ---- khung chạy trang tra cứu (cùng domain)
  var fr = null, direct = false, alerts = [], loads = 0;
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function W() { if (direct) return window; try { return fr.contentWindow; } catch (e) { return null; } }
  function D() { if (direct) return document; try { var d = fr.contentDocument; return d && d.body ? d : null; } catch (e) { return null; } }
  function hook() { try { var w = W(); if (!w || w.__hqHook) return; w.__hqHook = 1; w.alert = function (m) { alerts.push(String(m)); }; } catch (e) {} }
  setInterval(hook, 30);
  function lookupUrl() {
    var here = location.href.replace(/[?&]_hq=\d+/, '');
    return /pageId=136/.test(here) || findInput(document, /số tờ khai/i) ? here : location.origin + LOOKUP;
  }
  function makeFrame() {
    fr = document.createElement('iframe');
    fr.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483646;background:#fff';
    fr.addEventListener('load', function () { loads++; hook(); });
    document.body.appendChild(fr);
    document.documentElement.style.overflow = 'hidden';
  }
  function loadFresh() {
    if (direct) return Promise.resolve(!!findInput(document, /số tờ khai/i));
    return new Promise(function (res) {
      var n = loads, t0 = Date.now(), u = lookupUrl();
      fr.src = u + (u.indexOf('?') < 0 ? '?' : '&') + '_hq=' + Date.now();
      (function chk() {
        var d = D();
        if (loads > n && d && findInput(d, /số tờ khai/i)) return res(true);
        if (Date.now() - t0 > 30000) return res(false);
        setTimeout(chk, 150);
      })();
    });
  }
  function hienThi(el) { // đang hiện trên trang (không display:none / ẩn / kích thước 0)
    try {
      var r = el.getBoundingClientRect(), cs = el.ownerDocument.defaultView.getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !!el.getClientRects().length;
    } catch (e) { return false; }
  }
  // Ô nhập khớp tên. Trang thật có thể có nhiều ô "captcha" (form khác, popup ẩn): ưu tiên ô đang hiện,
  // cùng form / gần ô Số tờ khai nhất — tránh điền mã vào ô ẩn còn ô người dùng thấy vẫn trống.
  function findInput(d, re, ganVoi) {
    var ins = Array.prototype.filter.call(d.querySelectorAll('input'), function (x) {
      return x.type !== 'hidden' && re.test((x.placeholder || '') + ' ' + (x.name || '') + ' ' + (x.id || ''));
    });
    if (!ins.length) return null;
    var hien = ins.filter(hienThi); if (hien.length) ins = hien;
    if (ganVoi && ins.length > 1) {
      var f = ganVoi.form || ganVoi.closest('form');
      var cung = ins.filter(function (x) { return f && (x.form || x.closest('form')) === f; }); if (cung.length) ins = cung;
      var r0 = ganVoi.getBoundingClientRect();
      ins.sort(function (a, b) { var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return Math.abs(ra.top - r0.top) + Math.abs(ra.left - r0.left) / 4 - Math.abs(rb.top - r0.top) - Math.abs(rb.left - r0.left) / 4; });
    }
    return ins[0];
  }
  function moTaO(x) { return x ? x.tagName.toLowerCase() + (x.id ? '#' + x.id : '') + (x.name ? '[name=' + x.name + ']' : '') + (x.placeholder ? '[placeholder=' + x.placeholder + ']' : '') : 'không có'; }
  function setVal(el, v) {
    if (!el) return;
    el.focus(); el.value = v || '';
    var w = el.ownerDocument.defaultView;
    ['input', 'change', 'keyup', 'blur'].forEach(function (t) { el.dispatchEvent(new w.Event(t, { bubbles: true })); });
  }
  function findButton(d) {
    var bs = Array.prototype.filter.call(d.querySelectorAll('button, a, input[type=button], input[type=submit]'), function (b) { return /lấy thông tin/i.test(b.innerText || b.value || b.textContent || ''); });
    return bs.filter(hienThi)[0] || bs[0] || null;
  }
  // ---- captcha: tìm phần tử hiển thị mã (ảnh / canvas / chữ HTML / ảnh nền) cạnh ô "Nhập mã Captcha"
  function captchaEl(d, inp) {
    var el = inp, found = null;
    for (var k = 0; k < 4 && el && !found; k++) {
      el = el.parentElement; if (!el) break;
      found = el.querySelector('img, canvas, svg');
      if (!found) Array.prototype.some.call(el.querySelectorAll('*'), function (x) { // mã viết bằng chữ
        if (x.querySelector('input,button,select') || !textCaptcha(x)) return false;
        found = x; return true;
      });
      if (!found) Array.prototype.some.call(el.querySelectorAll('*'), function (x) {
        if (x === inp || x.contains(inp) || x.querySelector('input,button')) return false;
        var bg = (x.ownerDocument.defaultView.getComputedStyle(x).backgroundImage || '');
        if (/url\(/.test(bg) || /captcha/i.test(x.id + ' ' + x.className)) { found = x; return true; }
        return false;
      });
    }
    if (!found) Array.prototype.some.call(d.querySelectorAll('img, canvas, [id*=aptcha], [class*=aptcha]'), function (x) {
      if (x !== inp && x.tagName !== 'INPUT' && /captcha/i.test((x.src || '') + x.id + x.className)) { found = x; return true; } return false;
    });
    return found;
  }
  function textCaptcha(el) { // mã viết bằng chữ HTML (không phải ảnh): đọc thẳng
    if (!el || /^(IMG|CANVAS|SVG|svg)$/.test(el.tagName)) return '';
    var t = (el.innerText || el.textContent || '').replace(/\s+/g, '');
    return /^[0-9a-zA-Z]{4,6}$/.test(t) ? t : '';
  }
  function toPng(src, k) {
    var c = document.createElement('canvas');
    c.width = (src.naturalWidth || src.width) * k; c.height = (src.naturalHeight || src.height) * k;
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL('image/png'); // ném lỗi nếu ảnh khác domain (canvas bị "bẩn")
  }
  /** → { code } nếu đọc thẳng được, { png } để gửi Gemini, hoặc { why } khi không lấy được. Ghi cách đã dùng vào diag. */
  async function layCaptcha(d, inp) {
    var el = captchaEl(d, inp);
    diag.captchaTag = el ? el.tagName + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className : '') : 'không thấy';
    if (!el) return { why: 'Không tìm thấy ảnh captcha cạnh ô nhập' };
    var t = textCaptcha(el); if (t) { diag.captchaCach = 'chữ HTML'; return { code: t }; }
    if (el.tagName === 'CANVAS') { try { diag.captchaCach = 'canvas'; return { png: el.toDataURL('image/png') }; } catch (e) {} }
    if (el.tagName === 'IMG') {
      for (var i = 0; i < 50 && !(el.complete && el.naturalWidth); i++) await sleep(100);
      try { diag.captchaCach = 'ảnh'; return { png: toPng(el, 3) }; } catch (e) { diag.captchaLoi = 'canvas bẩn: ' + e.message; }
      // ảnh không vẽ lại được: tự tải một mã mới (cùng phiên đăng nhập), hiện lên trang và gửi đúng ảnh đó
      try {
        var r = await fetch(el.src.replace(/([?&])_hq=\d+/, '$1') + (el.src.indexOf('?') < 0 ? '?' : '&') + '_hq=' + Date.now(), { credentials: 'include', cache: 'no-store' });
        var blob = await r.blob(), url = URL.createObjectURL(blob), im = new Image();
        await new Promise(function (res, rej) { im.onload = res; im.onerror = rej; im.src = url; });
        el.src = url; diag.captchaCach = 'tải lại ảnh';
        return { png: toPng(im, 3) };
      } catch (e) { diag.captchaLoi = (diag.captchaLoi || '') + ' | tải lại: ' + e.message; }
    }
    // cách cuối: chụp đúng vùng captcha
    try {
      var w = el.ownerDocument.defaultView;
      if (await ensureLib(w)) {
        var cv = await w.html2canvas(el, { scale: 3, backgroundColor: '#ffffff', logging: false, useCORS: true });
        diag.captchaCach = 'chụp vùng'; return { png: cv.toDataURL('image/png') };
      }
    } catch (e) { diag.captchaLoi = (diag.captchaLoi || '') + ' | chụp: ' + e.message; }
    return { why: 'Không lấy được ảnh captcha (' + (diag.captchaLoi || el.tagName) + ')' };
  }
  async function gemini(png, daDoi, manh) {
    var model = manh || S.cfg.model || MODELS[0][0], gc = { temperature: 0 };
    if (/2\.5-flash/.test(model)) gc.thinkingConfig = { thinkingBudget: 0 }; // trả lời ngay, không "nghĩ"
    var r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': S.cfg.key },
      body: JSON.stringify({ contents: [{ parts: [{ text: 'This image is a website captcha: usually 5 characters, each a lowercase letter a-z or a digit 0-9, drawn slanted/italic with noise. Read every character carefully from left to right (do not confuse similar shapes like g/q/9, l/1/i, o/0, s/5, u/v, w/vv). Reply with only those characters, no spaces, no explanation.' }, { inline_data: { mime_type: 'image/png', data: png.split(',')[1] } }] }], generationConfig: gc })
    });
    if (r.status === 404 && manh) return gemini(png, daDoi); // model mạnh không có: đọc bằng model thường
    if (r.status === 404 && !daDoi) {
      // model bị Google ngừng / không mở cho key này: tự đổi sang model tốt nhất key dùng được rồi thử lại
      var loi404 = (await r.text()).slice(0, 200), moi = '';
      try { mGoogle = await layDsModel(); moi = mGoogle.filter(function (n) { return n !== model; })[0] || ''; } catch (e) { loi404 += ' | danh sách model: ' + e.message; }
      if (!moi) throw new Error('Gemini 404: ' + loi404);
      S.cfg.model = moi; save(); veModel();
      log('Model ' + model + ' không dùng được → tự đổi sang ' + moi);
      return gemini(png, true);
    }
    if (!r.ok) throw new Error('Gemini ' + r.status + ': ' + (await r.text()).slice(0, 200));
    var raw = textGemini(await r.json());
    diag.geminiTraLoi = raw;
    var c = layMa(raw);
    if (!c) throw new Error('Gemini trả lời "' + raw.slice(0, 60) + '" — không ra mã 4–6 ký tự');
    return c;
  }
  function bodyText(d) { try { return d.body.innerText || ''; } catch (e) { return ''; } }
  function kind(m) {
    var t = String(m || '').toLowerCase();
    if (/captcha|mã xác (nhận|thực)|mã kiểm tra|mã bảo mật|mã an toàn/.test(t)) return 'captcha';
    if (/không tìm thấy|không có (dữ liệu|thông tin|kết quả)|không tồn tại|chưa có thông tin/.test(t)) return 'khong_thay';
    return '';
  }
  function resultFor(text, tk) {
    if (!/Ngày thông quan|Mã hải quan/i.test(text) || !/Thời gian hiển thị|Tên luồng/i.test(text)) return false;
    var m, last = '', re = /^[ \t]*Số tờ khai[ \t]*:?[ \t]*(\S[^\n]*)$/gim;
    while ((m = re.exec(text))) last = m[1];
    return !last || last.replace(/\D/g, '') === tk;
  }
  // html2canvas: nạp từ thư mục tool (GitHub Pages) vào đúng cửa sổ trang tra cứu
  async function ensureLib(w) {
    if (w.html2canvas) return true;
    var url = BASE + 'vendor/html2canvas.min.js';
    try {
      await new Promise(function (res, rej) { var s = w.document.createElement('script'); s.src = url; s.onload = res; s.onerror = rej; w.document.head.appendChild(s); setTimeout(rej, 15000); });
      if (w.html2canvas) return true;
    } catch (e) {}
    try { w.eval(await (await fetch(url)).text()); } catch (e) {}
    return !!w.html2canvas;
  }
  /** Ảnh = NGUYÊN TRANG (băng header → hết footer), bề ngang = khung nội dung (menu trái + phần tra cứu) ± 18px. */
  async function snap() {
    var w = W(), d = D();
    if (!(await ensureLib(w))) return null;
    var sx = w.scrollX, sy = w.scrollY;
    w.scrollTo(0, 0); await sleep(250);
    var de = d.documentElement, W0 = Math.max(de.scrollWidth, d.body.scrollWidth), H0 = Math.max(de.scrollHeight, d.body.scrollHeight);
    var findEl = function (re, last) {
      var tw = d.createTreeWalker(d.body, 4), n, k = null;
      while ((n = tw.nextNode())) if (re.test(n.nodeValue) && n.parentElement && !host.contains(n.parentElement) && n.parentElement.getClientRects().length) { k = n.parentElement; if (!last) return k; }
      return k;
    };
    var a = findEl(/Hệ thống DVCTT/i) || findEl(/Tra cứu thông tin tờ khai/i);
    var b = findEl(/Thời gian hiển thị|THÔNG TIN NGƯỜI KIỂM TRA|Tên luồng/i, true) || findButton(d);
    var x = 0, width = W0;
    if (a && b) {
      var anc = []; for (var e = a; e; e = e.parentElement) anc.push(e);
      var c = b; while (c && anc.indexOf(c) < 0) c = c.parentElement;
      if (c && c !== d.body && c !== de) {
        var r0 = c.getBoundingClientRect();
        if (r0.width < W0 - 40) { x = Math.max(0, Math.floor(r0.left - 18)); width = Math.min(W0 - x, Math.ceil(r0.width + 36)); }
      }
    }
    var an = host.style.visibility; host.style.visibility = 'hidden'; // chắc chắn ảnh không dính bảng tool
    try {
    var cv = await w.html2canvas(de, { x: x, y: 0, width: width, height: H0, scrollX: 0, scrollY: 0, windowWidth: w.innerWidth, windowHeight: w.innerHeight,
      scale: 1.5, useCORS: true, backgroundColor: '#ffffff', logging: false, ignoreElements: function (el) { return el === host || el === fr; } });
    } finally { host.style.visibility = an; w.scrollTo(sx, sy); }
    return { data: cv.toDataURL('image/jpeg', 0.9), w: cv.width, h: cv.height };
  }

  async function ghiNhan(it, out, m2) {
    var text = bodyText(D()), shot = null;
    try { shot = await snap(); if (!shot) log('⚠ Không nạp được thư viện chụp — tự chụp và bấm 📷'); } catch (e) { shot = null; log('⚠ Chụp lỗi: ' + e.message); }
    var r = out === 'ok' ? { status: 'ok', fields: phanTich(text, it.tk, it.dn || S.cfg.mst) } : { status: 'khong_thay', fields: {}, msg: m2 };
    if (shot) await imgPut(it.tk, shot); else r.noImg = true;
    return r;
  }

  // ---- tra 1 tờ khai
  async function one(it) {
    var manual = !(S.cfg.gemini && S.cfg.key), wrong = 0, last = '';
    for (var lan = 0; lan < 8; lan++) {
      if (stopFlag) return null;
      if (!(await loadFresh())) return { status: 'loi', msg: 'Không mở được trang tra cứu' };
      var d = D();
      var tkIn = findInput(d, /số tờ khai/i);
      setVal(tkIn, it.tk);
      setVal(findInput(d, /mã doanh nghiệp|ma ?dn/i), it.dn || S.cfg.mst);
      setVal(findInput(d, /chứng minh|cccd|cmnd/i), it.cmt || S.cfg.cccd);
      var ci = findInput(d, /captcha|mã xác/i, tkIn), btn = findButton(d);
      diag.oCaptcha = moTaO(ci) + (hienThi(ci) ? '' : ' (ẨN)');
      if (!ci || !btn) return { status: 'loi', msg: 'Không thấy ô captcha / nút Lấy thông tin' };
      var code = '';
      var why = '';
      try {
        var cap = await layCaptcha(d, ci);
        if (cap.code) code = cap.code;
        else if (!manual && cap.png) { // sai 2 lần với bản Lite: thử đọc bằng bản Flash thường (chính xác hơn)
          var manh = wrong >= 2 && /-lite/.test(S.cfg.model || '') ? S.cfg.model.replace('-lite', '') : null;
          code = await gemini(cap.png, false, manh);
          if (manh) diag.captchaCach = (diag.captchaCach || '') + ', ' + manh;
        }
        else if (cap.why) why = cap.why;
      } catch (e) { why = e.message; }
      if (why) log('⚠ ' + why);
      if (why && /Gemini (400|401|403|404)/.test(why)) manual = true; // key/model sai: hỏi lại mỗi tờ cũng vô ích
      var before = bodyText(d), n0 = loads, t0 = Date.now(), out = '', m2 = '', relAt = 0;
      alerts.length = 0; skipFlag = false;
      if (direct) { S.wait = { tk: it.tk }; save(); } // trang tải lại thì lần bấm ⚡ sau đọc kết quả ngay
      if (code) {
        setVal(ci, code);
        if (ci.value !== code) log('⚠ ô captcha không nhận mã (giá trị "' + ci.value + '") — ' + diag.oCaptcha);
        btn.click(); log(it.tk + ': captcha "' + code + '" (' + (diag.captchaCach || '') + ') → ' + diag.oCaptcha); msg('Tờ khai ' + it.tk + ' — captcha "' + code + '", đang chờ kết quả…'); }
      else {
        ci.style.outline = '3px solid #f59e0b'; ci.focus();
        ci.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); btn.click(); } };
        msg('Tờ khai ' + it.tk + ': GÕ CAPTCHA trên trang rồi Enter (hoặc bấm Lấy thông tin).' + (why ? ' Lý do: ' + why : manual && !S.cfg.key ? ' (chưa có Gemini key — bấm ⚙)' : ''), 'y');
      }
      while (!out) {
        await sleep(300);
        if (stopFlag) return null;
        if (skipFlag) return { status: 'loi', msg: 'Bỏ qua' };
        if (Date.now() - t0 > (code ? 25000 : 900000)) { out = 'het'; break; }
        if (alerts.length) { m2 = alerts.join(' '); out = kind(m2) || 'khac'; break; }
        var d2 = D(); if (!d2) continue;
        var tx = bodyText(d2);
        if (tx !== before && resultFor(tx, it.tk)) { await sleep(700); out = 'ok'; break; }
        var ls = tx.split('\n');
        for (var i = 0; i < ls.length && !out; i++) { var k = kind(ls[i]); if (k && before.indexOf(ls[i]) < 0 && !host.contains(d2.activeElement)) { out = k; m2 = ls[i].trim(); } }
        if (!out && loads > n0) { relAt = relAt || Date.now(); if (Date.now() - relAt > 2500) { out = 'captcha'; m2 = 'Trang tải lại, không có kết quả'; } }
      }
      if (direct) { delete S.wait; save(); }
      if (out === 'ok' || out === 'khong_thay') return ghiNhan(it, out, m2);
      last = m2 || (out === 'het' ? 'Không thấy kết quả' : out);
      if (out !== 'captcha') log(it.tk + ': trang báo "' + String(last).slice(0, 120) + '"');
      if (out === 'captcha') { wrong++; log(it.tk + ': trang báo sai captcha' + (m2 ? ' ("' + m2.slice(0, 80) + '")' : '')); msg('Sai captcha (' + wrong + '), thử lại…', 'y'); if (wrong >= 4 && !manual) manual = true; }
      else msg(last + ' — thử lại', 'y');
    }
    return { status: 'loi', msg: last || 'Hết số lần thử' };
  }

  async function start() {
    if (running) return;
    if (!S.list.length) return msg('Chưa có danh sách tờ khai.', 'r');
    running = true; stopFlag = false; S.running = true; save();
    if (S.wait && S.list[S.idx] && S.list[S.idx].tk === S.wait.tk) { // chạy thẳng trên trang, trang vừa tải lại sau khi bấm
      var it0 = S.list[S.idx], tx0 = bodyText(document), k0 = '';
      delete S.wait;
      if (resultFor(tx0, it0.tk)) k0 = 'ok';
      else tx0.split('\n').forEach(function (l) { if (!k0 && kind(l) === 'khong_thay') k0 = 'khong_thay'; });
      direct = true;
      if (k0) { var r0 = await ghiNhan(it0, k0, ''); r0.at = Date.now(); S.res[it0.tk] = r0; S.idx++; save(); render(); }
    }
    if (!fr && !direct) {
      makeFrame();
      if (!(await loadFresh())) {
        fr.remove(); fr = null; direct = true; document.documentElement.style.overflow = '';
        msg('Trang không cho mở trong khung — chạy thẳng trên trang (trang tải lại thì bấm ⚡ lần nữa).', 'y');
      }
    }
    while (S.idx < S.list.length && !stopFlag) {
      var it = S.list[S.idx];
      if (S.res[it.tk] && S.res[it.tk].status === 'ok') { S.idx++; continue; }
      render();
      msg('Đang tra ' + (S.idx + 1) + '/' + S.list.length + ': ' + it.tk);
      var r;
      try { r = await one(it); } catch (e) { r = { status: 'loi', msg: String(e && e.message || e) }; }
      if (!r) break;
      r.at = Date.now();
      S.res[it.tk] = r; S.idx++; save(); render();
      if (r.status === 'ok' && !r.fields.thong_quan) msg('⚠ ' + it.tk + ': CHƯA THÔNG QUAN — đã note lại.', 'r');
    }
    running = false; S.running = false; save(); render();
    if (!stopFlag) {
      var bad = S.list.filter(function (x) { var r = S.res[x.tk]; return r && !(r.status === 'ok' && r.fields.thong_quan); }).length;
      msg('Xong ' + S.list.length + ' tờ khai' + (bad ? ' — ' + bad + ' cần note (xem khung đỏ).' : ', tất cả đã thông quan.') + ' Bấm ⬇ Tải Word.', bad ? 'r' : '');
    } else msg('Đã dừng. Bấm ▶ Tiếp tục để chạy tiếp.');
  }
  $('go').onclick = start;
  $('stop').onclick = function () { stopFlag = true; msg('Đang dừng…'); };
  $('skip').onclick = function () { skipFlag = true; };

  // ---- ảnh tự chụp (Ctrl+V)
  document.addEventListener('paste', function (e) {
    if (!pasteFor) return;
    var f = Array.prototype.find.call((e.clipboardData && e.clipboardData.items) || [], function (x) { return /^image\//.test(x.type); });
    if (!f) return;
    e.preventDefault();
    var it = pasteFor; pasteFor = null;
    var fr2 = new FileReader();
    fr2.onload = function () {
      var im = new Image();
      im.onload = function () {
        imgPut(it.tk, { data: fr2.result, w: im.naturalWidth, h: im.naturalHeight });
        var r = S.res[it.tk];
        if (!r || r.status !== 'ok') {
          var tq = prompt('Ngày thông quan của tờ khai ' + it.tk + ' (để trống nếu CHƯA THÔNG QUAN):', '');
          r = { status: 'ok', fields: danhGia({ ngay_thong_quan: (tq || '').trim(), so_to_khai: it.tk }, it.tk), at: Date.now() };
        }
        delete r.noImg; S.res[it.tk] = r; save(); render(); msg('Đã gắn ảnh cho tờ khai ' + it.tk + '.');
      };
      im.src = fr2.result;
    };
    fr2.readAsDataURL(f.getAsFile());
  }, true);

  // ---- xuất
  function stamp() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()); }
  $('word').onclick = async function () {
    var ds = [];
    for (var i = 0; i < S.list.length; i++) { var it = S.list[i]; if (S.res[it.tk]) ds.push({ item: it, res: S.res[it.tk], img: await imgGet(it.tk) }); }
    if (!ds.length) return msg('Chưa có kết quả để xuất.', 'r');
    var blob = new Blob([buildDocx(ds)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'KetQua_ToKhaiHQ_' + stamp() + '.docx';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
  };
  $('copy').onclick = function () {
    var rows = [['Số tờ khai', 'MST', 'Ngày đăng ký', 'Ngày thông quan', 'Luồng', 'Kết quả', 'Cảnh báo', 'Ghi chú']];
    S.list.forEach(function (it) {
      var r = S.res[it.tk], f = (r && r.fields) || {};
      rows.push([it.tk, it.dn || '', f.ngay_dang_ky || '', f.ngay_thong_quan || '', f.ten_luong || '',
        !r ? 'Chưa tra' : r.status === 'ok' ? (f.thong_quan ? 'Đã thông quan' : 'CHƯA THÔNG QUAN') : r.status === 'khong_thay' ? 'Không tìm thấy' : 'Lỗi',
        (f.canh_bao || []).join('; ') || (r && r.msg) || '', it.ghichu || '']);
    });
    var t = rows.map(function (r) { return r.join('\t'); }).join('\n');
    var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); msg('Đã copy — dán vào Excel.'); } catch (e) { msg('Không copy được', 'r'); }
    ta.remove();
  };

  $('diag').onclick = async function () {
    var d = D() || document, ci = findInput(d, /captcha|mã xác/i, findInput(d, /số tờ khai/i)), out = {
      oCaptcha: Array.prototype.filter.call(d.querySelectorAll('input'), function (x) { return x.type !== 'hidden' && /captcha|mã xác/i.test((x.placeholder || '') + ' ' + (x.name || '') + ' ' + (x.id || '')); })
        .map(function (x) { return moTaO(x) + (hienThi(x) ? '' : ' (ẨN)') + (x === ci ? ' ← tool dùng' : ''); }), url: location.href, khung: fr ? 'iframe' : direct ? 'thẳng trên trang' : 'chưa chạy', model: S.cfg.model, coKey: !!S.cfg.key, gemini: S.cfg.gemini };
    try {
      if (ci) {
        var el = ci; for (var k = 0; k < 3 && el.parentElement; k++) el = el.parentElement;
        out.htmlQuanhCaptcha = el.outerHTML.replace(/\s+/g, ' ').slice(0, 3000);
        var cap = await layCaptcha(d, ci); out.layCaptcha = cap.code ? { code: cap.code } : cap.png ? { png: cap.png.length + ' ký tự' } : cap;
        if (cap.png && S.cfg.key) { try { out.geminiDoc = await gemini(cap.png); } catch (e) { out.geminiLoi = e.message; } }
      } else out.loi = 'Không thấy ô Nhập mã Captcha';
    } catch (e) { out.loi = e.message; }
    out.diag = diag; out.nhatKy = $('log').textContent.slice(-1500);
    var t = JSON.stringify(out, null, 1), ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); msg('Đã copy thông tin chẩn đoán (không có key). Dán gửi người hỗ trợ.'); } catch (e) { msg('Không copy được', 'r'); }
    ta.remove();
  };
  render();
  if (S.running && S.idx < S.list.length) { msg('Chạy tiếp từ tờ khai ' + (S.idx + 1) + '…'); setTimeout(start, 600); }
}
if (typeof module !== 'undefined' && module.exports) module.exports = HQ_TOOL;
