// Máy đọc: mở PDF, vẽ trang, OCR song song. Không phụ thuộc giao diện.
'use strict';
const V = new URL('vendor/', location.href).href;
// Bản 1 file (build.mjs) nhúng sẵn các tệp vendor dạng base64 trong window.GOI
const giaiMa = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const tep = (...t) => window.GOI ? URL.createObjectURL(new Blob(t.flatMap((x) => [GOI[x] ? giaiMa(GOI[x]) : x, '\n;']), { type: 'text/javascript' })) : V + t.at(-1);
const RONG = 1600, DAU0 = 0.2, DAU = 0.3, GIUA = 0.6;   // bề ngang trang khi OCR; đọc 20% đầu trang, cần mới đọc tiếp tới 30%, 60%

// ───────── Bộ OCR: tiếng Việt đọc chữ, tiếng Anh đọc và kiểm chéo số ─────────
class Kho {
  constructor(ds) { this.ranh = ds; this.cho = []; this.n = ds.length; }
  async dung(fn) {
    const w = this.ranh.pop() || await new Promise((ok) => this.cho.push(ok));
    try { return await fn(w); } finally { const k = this.cho.shift(); if (k) k(w); else this.ranh.push(w); }
  }
}
const LOI_NHAN = Math.max(1, (navigator.hardwareConcurrency || 2) - 1);
const SO_VIET = Math.min(LOI_NHAN, (navigator.deviceMemory || 8) <= 4 ? 2 : 6), SO_ANH = Math.ceil(SO_VIET / 2);
let _may = null;
function taoMay() {
  if (_may) return _may;
  const loi = 'tesseract-core-simd-lstm.wasm.js', dg = {};
  const tao = async (lang) => {
    // bản 1 file: gộp lõi + dữ liệu chữ vào worker, khỏi tải gì thêm
    const workerPath = dg[lang] ||= tep(loi, 'self.TesseractCore = self.TesseractCore || self.TesseractCoreWASM;', window.GOI ? `self.fetch = async () => new Response(Uint8Array.from(atob('${GOI[lang + '.traineddata.gz']}'), (c) => c.charCodeAt(0)));` : '', 'worker.min.js');
    const w = await new Promise((ok, hong) => Tesseract.createWorker(lang, 1, { workerPath, corePath: V + loi, langPath: window.GOI ? 'https://goi' : V.replace(/\/$/, ''), cacheMethod: window.GOI ? 'none' : 'write', workerBlobURL: false, errorHandler: (e) => hong(e) }).then(ok, hong));
    await w.setParameters({ tessedit_do_invert: '0', user_defined_dpi: '200' });   // khỏi thử đọc chữ trắng nền đen
    w.psm = ''; return w;
  };
  const nhieu = (n, l) => Promise.all(Array.from({ length: n }, () => tao(l))).then((d) => new Kho(d));
  return _may = Promise.all([nhieu(SO_VIET, 'vie'), nhieu(SO_ANH, 'eng')]).then(([viet, anh]) => ({ viet, anh })).catch((e) => { _may = null; throw e; });
}
/** OCR vùng [y0,y1] của trang; từ trả về theo tọa độ cả trang chia bề ngang */
async function ocr(kho, c, { y0 = 0, y1 = 1, x0 = 0, x1 = 1, k = 1, psm = '6' } = {}) {
  const sx = Math.round(c.width * x0), sy = Math.round(c.height * y0), v = document.createElement('canvas');
  const w = Math.round(c.width * (x1 - x0)), h = Math.max(8, Math.round(c.height * (y1 - y0)));
  v.width = Math.round(w * k); v.height = Math.round(h * k);
  const g = v.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, v.width, v.height); g.drawImage(c, sx, sy, w, h, 0, 0, v.width, v.height);
  const { data } = await kho.dung(async (m) => { if (m.psm !== psm) { await m.setParameters({ tessedit_pageseg_mode: psm }); m.psm = psm; } return m.recognize(v, {}, { text: true, blocks: true }); });
  const tx = (x) => (x / k + sx) / c.width, ty = (y) => (y / k + sy) / c.width, lines = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) {
    const d = BC.taoDong(l.words.map((u) => ({ t: u.text, x0: tx(u.bbox.x0), x1: tx(u.bbox.x1), y0: ty(u.bbox.y0), y1: ty(u.bbox.y1), c: u.confidence })));
    if (d) lines.push(d);
  }
  return { lines, text: data.text, conf: data.confidence, dai: data.text.replace(/\s/g, '').length };
}

// ───────── PDF ─────────
const SO_PDF = Math.min(3, LOI_NHAN); let _pdf = null, _vong = 0;
const mayPdf = () => (_pdf ||= (() => { const u = tep('pdf.worker.min.js'); return Array.from({ length: SO_PDF }, () => new pdfjsLib.PDFWorker({ port: new Worker(u) })); })())[_vong++ % SO_PDF];
function xoay(src, goc) {
  const ngang = goc % 180 !== 0, c = document.createElement('canvas');
  c.width = ngang ? src.height : src.width; c.height = ngang ? src.width : src.height;
  const x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(goc * Math.PI / 180); x.drawImage(src, -src.width / 2, -src.height / 2);
  return c;
}
async function moFile(file) {
  if (!/\.pdf$/i.test(file.name)) {
    const bmp = await createImageBitmap(file);
    return { soTrang: 1, dong: () => bmp.close(), chu: async () => null, ve: async (n, rong = RONG) => {
      const k = rong / Math.min(bmp.width, bmp.height), c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); return c;
    } };
  }
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, worker: mayPdf() }).promise;
  return {
    soTrang: doc.numPages, dong: () => doc.destroy(),
    // Trang in từ phần mềm có sẵn chữ → khỏi OCR. Trang scan mà máy scan nhúng sẵn chữ thì không tin, vẫn OCR lại.
    chu: async (n) => {
      const pg = await doc.getPage(n), tc = await pg.getTextContent(), its = tc.items.filter((i) => i.str && i.str.trim());
      if (its.reduce((a, i) => a + i.str.length, 0) < 40) return null;
      const op = await pg.getOperatorList({ intent: 'print' }), O = pdfjsLib.OPS;
      if (op.fnArray.some((f, i) => (f === O.paintImageXObject || f === O.paintJpegXObject || f === O.paintImageMaskXObject) && ((op.argsArray[i]?.[1] || op.argsArray[i]?.[0]?.width || 0) > 1000))) return null;
      const vp = pg.getViewport({ scale: 1 }), W = vp.width, ds = [];
      for (const i of its) {
        const [x, y] = vp.convertToViewportPoint(i.transform[4], i.transform[5]), h = i.height || Math.hypot(i.transform[2], i.transform[3]) || 10;
        let d = ds.find((l) => Math.abs(l.y - y) < h * 0.4); if (!d) ds.push(d = { y, ws: [] });
        const cw = i.width / i.str.length;
        for (const m of i.str.matchAll(/\S+/g)) d.ws.push({ t: m[0], x0: (x + m.index * cw) / W, x1: (x + (m.index + m[0].length) * cw) / W, y0: (y - h) / W, y1: y / W, c: 99, kt: true });
      }
      return ds.sort((a, b) => a.y - b.y).map((d) => BC.taoDong(d.ws)).filter(Boolean);
    },
    ve: async (n, rong = RONG) => {
      const pg = await doc.getPage(n), v0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: rong / Math.min(v0.width, v0.height) }), c = document.createElement('canvas');
      c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      // intent 'print': không dùng requestAnimationFrame, sang tab khác vẫn chạy tiếp
      await pg.render({ canvasContext: c.getContext('2d'), viewport: vp, intent: 'print', background: '#fff' }).promise;
      pg.cleanup(); return c;
    },
  };
}
function trangTrong(c) {                         // thu nhỏ rồi đếm điểm tối, trang trắng thì khỏi OCR
  const s = document.createElement('canvas'); s.width = 200; s.height = Math.round(200 * c.height / c.width);
  const g = s.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, s.width, s.height);
  const d = g.getImageData(4, 4, s.width - 8, s.height - 8).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 200) n++;
  return n < d.length / 4 * 0.0015;
}
function anhNho(c) {
  const h = Math.round(c.height * 0.27), k = 760 / c.width, v = document.createElement('canvas'); v.width = 760; v.height = Math.round(h * k);
  v.getContext('2d').drawImage(c, 0, 0, c.width, h, 0, 0, v.width, v.height);
  return new Promise((ok) => v.toBlob((b) => ok(b ? URL.createObjectURL(b) : ''), 'image/jpeg', 0.7));
}

// Đọc tiếp từ mốc a tới b, chừa chồng lên một ít để dòng nằm ngay vết cắt không bị đọc nửa chữ
async function docTiep(kho, c, r, a, b) {
  const H = c.height / c.width, s = await ocr(kho, c, { y0: a - 0.025, y1: b }), tren = r.lines.filter((l) => l.y1 < a * H - 0.004), day = Math.max(0, ...tren.map((l) => l.y1));
  const duoi = s.lines.filter((l) => (l.y0 + l.y1) / 2 > day), dai = r.dai + s.dai;
  return { lines: [...tren, ...duoi], text: r.text + '\n' + s.text, dai, conf: (r.conf * r.dai + s.conf * s.dai) / Math.max(1, dai) };
}
const thanBai = (ls) => ls.filter((l) => { const t = BC.chuDong(l); return l.x1 - l.x0 > 0.55 && t !== t.toUpperCase() && (t.match(/\p{Ll}/gu) || []).length > t.length * 0.5; }).length >= 3;
/** Đọc 1 trang → { n, goc, lines, tk, st, anh } hoặc { n, trong: true }. nho.goc: chiều giấy của trang trước, thử trước cho nhanh */
async function docTrang(may, f, n, nho, loai) {
  const p = { n, goc: 0, lines: [], tk: null, st: null, anh: '' };
  const san = await f.chu(n).catch(() => null);
  if (san?.length) {
    p.lines = san; p.tk = TK.docTrang(san.map(BC.chuDong).join('\n')); p.st = BC.soTrang(san);
    if (n === 1 || BC.phanLoai(p, loai).tieuDe) p.anh = await anhNho(await f.ve(n, 800));
    return p;
  }
  const goc = await f.ve(n);
  if (trangTrong(goc)) return { n, goc: 0, lines: [], trong: true, anh: n === 1 ? await anhNho(goc) : '' };
  let tot = null;
  for (const g of [nho.goc, ...[0, 180, 90, 270].filter((x) => x !== nho.goc)]) {
    const c = g ? xoay(goc, g) : goc; let r = await ocr(may.viet, c, { y1: DAU0 }), toi = DAU0;
    const chac = r.dai >= 60 && r.conf >= 60, so = chac && TK.docTrang(r.text);
    if (r.dai >= 90 && r.conf < 45) { /* đọc ra chữ vô nghĩa: sai chiều giấy, thử chiều khác */ }
    else if (chac && so.tieuDe && so.so) { /* tờ khai: đủ */ }
    else if (chac && thanBai(r.lines) && !(() => { const k = BC.phanLoai({ lines: r.lines }, loai); return k.id || k.tieuDe; })()) { /* trang nội dung tiếp theo: đủ */ }
    else {
      r = await docTiep(may.viet, c, r, DAU0, DAU); toi = DAU;
      if (r.dai < 90) { r = await docTiep(may.viet, c, r, DAU, GIUA); toi = GIUA; }   // ít chữ: trang bìa, hoặc trang đang ngược
    }
    const conf = r.dai < 15 ? 0 : r.conf;
    if (!tot || conf > tot.conf) tot = { r, conf, g, c, toi };
    if (conf >= 60) break;
  }
  if (tot.conf >= 60) nho.goc = tot.g;
  const { r, c } = tot; p.goc = tot.g; p.lines = r.lines; p.conf = tot.conf;
  const so = TK.docTrang(r.text); let kq = BC.phanLoai(p, loai);
  if (kq.id || kq.tieuDe || so.so || so.tieuDe) {
    const laTK = so.so || so.tieuDe || kq.id === 'tkhq', ty = c.width / c.height;
    // Bộ tiếng Anh chỉ đọc chỗ cần: tờ khai thì phần đầu; loại đã biết thì riêng các dòng có số, ngày; loại lạ mới đọc cả vùng
    let vung = [{ y1: tot.toi }];
    if (laTK) vung = [{ y1: Math.min(0.2, tot.toi) }];
    else if (kq.id) {
      const g0 = BC.layGiaTri(p, loai.find((x) => x.id === kq.id)), can = new Set([g0.so, g0.ngay, g0.ky, g0.mst].flatMap((x) => x?.ws || []));
      const ds = p.lines.filter((l) => l.ws.some((w) => can.has(w)));
      if (g0.so || g0.ngay) vung = ds.map((l) => { const h = (l.y1 - l.y0) * 0.5; return { x0: Math.max(0, l.x0 - 0.01), x1: Math.min(1, l.x1 + 0.01), y0: Math.max(0, (l.y0 - h) * ty), y1: Math.min(1, (l.y1 + h) * ty) }; });
    }
    const as = await Promise.all(vung.map((v) => ocr(may.anh, c, v))), a = { text: as.map((x) => x.text).join('\n'), lines: as.flatMap((x) => x.lines) };
    BC.gopDoc(p.lines, a.lines);
    if (laTK) {
      let chu = a.text, t = TK.docTrang(chu);
      // chưa đối chiếu được với dãy số in to → đọc lại góc phải và phần đầu ở cỡ khác
      for (const o of [{ x0: 0.6, y0: 0.02, y1: 0.17, psm: '11' }, { x0: 0.6, y0: 0.02, y1: 0.17, k: 0.6 }, { y1: 0.2, k: 0.8 }, { y1: 0.2, k: 1.35, psm: '11' }]) {
        if (t.chac || !(t.tieuDe || so.tieuDe)) break;
        chu += '\n' + (await ocr(may.anh, c, o)).text; t = TK.docTrang(chu);
      }
      p.tk = t.so ? t : { ...so, chac: false };
      p.tk.tieuDe = t.tieuDe || so.tieuDe;
    }
    delete p._cs; kq = BC.phanLoai(p, loai);
    const loaiNay = loai.find((x) => x.id === kq.id), gt = () => BC.layGiaTri(p, loaiNay || BC.goiY(kq.tieuDe || 'x', null));
    let g = gt();
    const can = loaiNay ? BC.dungTen(loaiNay.mau, { ...g, so: g.so?.v, ngay: g.ngay?.v, ky: g.ky?.v, ten: g.ten?.v, mst: g.mst?.v, loai: 'x', tenloai: 'x', goc: 'x', stt: 1, trang: 1 }).thieu.length : !g.so && !g.ngay;
    if (can && tot.toi < GIUA) {                 // thiếu số/ngày ở phần đầu → đọc tiếp xuống giữa trang
      const [v2, a2] = await Promise.all([docTiep(may.viet, c, { lines: p.lines, text: '', conf: 0, dai: 0 }, tot.toi, GIUA), ocr(may.anh, c, { y0: tot.toi - 0.025, y1: GIUA })]);
      p.lines = BC.gopDoc(v2.lines, a2.lines); delete p._cs; g = gt();
    }
    // 2 bộ đọc lệch nhau ở đúng chỗ cần dùng → phóng to riêng chỗ đó đọc lần 3
    for (const w of new Set([g.so, g.ngay, g.mst].flatMap((x) => x?.ws || []))) {
      if (w.kt || !/\d/.test(w.t)) continue;
      const h = w.y1 - w.y0, d = await ocr(may.anh, c, { x0: Math.max(0, w.x0 - h), x1: Math.min(1, w.x1 + h), y0: Math.max(0, (w.y0 - h * 0.5) * ty), y1: Math.min(1, (w.y1 + h * 0.5) * ty), k: 1.5, psm: '7' }), t = BC.gon(d.text);
      if (t && t === BC.gon(w.t)) w.kt = true; else if (t && w.t1 && t === BC.gon(w.t1)) { w.t = w.t1; w.kt = true; }
    }
  }
  p.st = BC.soTrang(p.lines);
  if (n === 1 || kq.id || kq.tieuDe || p.tk?.so) p.anh = await anhNho(c);
  return p;
}
