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
const SO_VIET = Math.min(LOI_NHAN < 5 ? LOI_NHAN + 1 : LOI_NHAN, (navigator.deviceMemory || 8) <= 4 ? 2 : 6), SO_ANH = Math.ceil(SO_VIET / 2);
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
// Cắt 1 vùng ảnh xám (phóng k lần) thành PGM: OCR nhận thẳng, khỏi nén / giải nén PNG
function catXam(a, sx, sy, w, h, k) {
  const W = Math.round(w * k), H = Math.round(h * k), dau = new TextEncoder().encode(`P5\n${W} ${H}\n255\n`), o = new Uint8Array(dau.length + W * H); o.set(dau); let i = dau.length;
  if (k === 1) for (let y = 0; y < H; y++, i += W) o.set(a.g.subarray((sy + y) * a.width + sx, (sy + y) * a.width + sx + W), i);
  else for (let y = 0; y < H; y++) {
    const fy = Math.min(h - 1.001, Math.max(0, (y + 0.5) / k - 0.5)), y0 = fy | 0, ty = fy - y0, p = (sy + y0) * a.width + sx, q = p + a.width;
    for (let x = 0; x < W; x++) { const fx = Math.min(w - 1.001, Math.max(0, (x + 0.5) / k - 0.5)), x0 = fx | 0, tx = fx - x0; o[i++] = (a.g[p + x0] * (1 - tx) + a.g[p + x0 + 1] * tx) * (1 - ty) + (a.g[q + x0] * (1 - tx) + a.g[q + x0 + 1] * tx) * ty; }
  }
  return o;
}
/** OCR vùng [y0,y1] của trang (ảnh từ lamSach); từ trả về theo tọa độ cả trang chia bề ngang */
async function ocr(kho, c, { y0 = 0, y1 = 1, x0 = 0, x1 = 1, k = 1, psm = '6' } = {}) {
  if (y1 > c.phan) c = await c.ca();
  if (x0 === 0 && x1 === 1) { const v = vungChu(c, y0, y1); if (!v) return { lines: [], text: '', conf: 0, dai: 0 }; [y0, y1] = v; }
  const sx = Math.max(0, Math.round(c.width * x0)), sy = Math.max(0, Math.round(c.height * y0)), w = Math.min(c.width - sx, Math.round(c.width * (x1 - x0))), h = Math.min(c.cao - sy, Math.max(8, Math.round(c.height * (y1 - y0))));
  if (w < 8 || h < 6) return { lines: [], text: '', conf: 0, dai: 0 };
  const v = catXam(c, sx, sy, w, h, k);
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
      const pg = await doc.getPage(n), tc = await pg.getTextContent(), its = tc.items.map((i) => (i.str ? { ...i, str: i.str.replace(/[\u0000-\u001f\u007f-\u00a0\u200b-\u200d\ufeff\ue000-\uf8ff]/g, ' ') } : i)).filter((i) => i.str && i.str.trim());   // PDF của core ngân hàng chèn ký tự ẩn giữa các chữ
      if (its.reduce((a, i) => a + i.str.length, 0) < 40) return null;
      const op = await pg.getOperatorList({ intent: 'print' }), O = pdfjsLib.OPS, [x0, y0, x1, y1] = pg.view, trang = Math.abs((x1 - x0) * (y1 - y0));
      let m = [1, 0, 0, 1, 0, 0], che = 0, an = 0, hien = 0, truoc = 0; const ngan = [];
      op.fnArray.forEach((f, i) => {
        const a = op.argsArray[i];
        if (f === O.save) ngan.push([m, che]); else if (f === O.restore) [m, che] = ngan.pop() || [m, che];
        else if (f === O.transform) m = [m[0] * a[0] + m[2] * a[1], m[1] * a[0] + m[3] * a[1], m[0] * a[2] + m[2] * a[3], m[1] * a[2] + m[3] * a[3], 0, 0];
        else if (f === O.setTextRenderingMode) che = a[0];
        else if (f === O.showText || f === O.showSpacedText) { if (che === 3 || che === 7) an++; else hien++; }
        else if ([O.paintImageXObject, O.paintJpegXObject, O.paintImageMaskXObject, O.paintInlineImageXObject].includes(f) && Math.abs(m[0] * m[3] - m[1] * m[2]) > trang * 0.6) truoc = hien;   // ảnh phủ kín trang, vẽ đè lên chữ
      });
      if (an > hien || truoc > hien / 2) return null;
      const vp = pg.getViewport({ scale: 1 }), W = vp.width, ds = [];
      for (const i of its) {
        const [x, y] = vp.convertToViewportPoint(i.transform[4], i.transform[5]), h = i.height || Math.hypot(i.transform[2], i.transform[3]) || 10;
        let d = ds.find((l) => Math.abs(l.y - y) < h * 0.4); if (!d) ds.push(d = { y, ws: [] });
        const cw = i.width / i.str.length;
        for (const m of i.str.matchAll(/\S+/g)) d.ws.push({ t: m[0], x0: (x + m.index * cw) / W, x1: (x + (m.index + m[0].length) * cw) / W, y0: (y - h) / W, y1: y / W, c: 99, kt: true, san: true });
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
function anhNho(c) {
  const h = Math.round(c.height * 0.27), k = 760 / c.width, v = document.createElement('canvas'); v.width = 760; v.height = Math.round(h * k);
  v.getContext('2d').drawImage(c, 0, 0, c.width, h, 0, 0, v.width, v.height);
  return new Promise((ok) => v.toBlob((b) => ok(b ? URL.createObjectURL(b) : ''), 'image/jpeg', 0.7));
}

// Đọc tiếp từ mốc a tới b, chừa chồng lên một ít để dòng nằm ngay vết cắt không bị đọc nửa chữ
async function docTiep(kho, c, r, a, b) {
  const H = c.height / c.width, s = await ocr(kho, c, { y0: a - 0.04, y1: b }), tren = r.lines.filter((l) => l.y1 < a * H - 0.004), day = Math.max(0, ...tren.map((l) => l.y1));
  const duoi = s.lines.filter((l) => (l.y0 + l.y1) / 2 > day), dai = r.dai + s.dai;
  return { lines: [...tren, ...duoi], text: r.text + '\n' + s.text, dai, conf: (r.conf * r.dai + s.conf * s.dai) / Math.max(1, dai) };
}
const thanBai = (ls) => ls.filter((l) => { const t = BC.chuDong(l); return l.x1 - l.x0 > 0.55 && t !== t.toUpperCase() && (t.match(/\p{Ll}/gu) || []).length > t.length * 0.5; }).length >= 3;
/** Làm sạch trang trước khi OCR (chạy ở luồng phụ): ép nền giấy về trắng (scan màu nền ngà làm OCR đọc ra rác), chữ màu nhạt đậm lên,
 *  xóa đường kẻ bảng. boDo: xóa mực đỏ (dấu mộc đè lên số). hang = số điểm tối trên từng hàng */
function sachXam(a, W, H, boDo) {
  const v = new Uint8Array(W * H);
  for (let i = 0, j = 0; j < v.length; i += 4, j++) {
    const R = a[i], G = a[i + 1], B = a[i + 2], lo = Math.min(R, G, B); let x = (R * 77 + G * 150 + B * 29) >> 8; x = (x + lo) >> 1;
    if (boDo && R - Math.max(G, B) > 45 && G - B < 0.3 * (R - B)) x = 255;
    v[j] = x;
  }
  // Nền cục bộ: từng ô 16px lấy mức sáng của phần giấy, để dòng tô màu, bút dạ quang, bóng mờ không bị coi là mực
  const O = 16, CW = Math.ceil(W / O), CH = Math.ceil(H / O), n0 = new Uint8Array(CW * CH), n1 = new Uint8Array(CW * CH), h = new Uint16Array(32);
  for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++) {
    h.fill(0); let n = 0; const y1 = Math.min(H, cy * O + O), x1 = Math.min(W, cx * O + O);
    for (let y = cy * O; y < y1; y += 2) for (let x = cx * O; x < x1; x += 2) { h[v[y * W + x] >> 3]++; n++; }
    let c = 0, b = 31; for (; b > 0; b--) { c += h[b]; if (c >= n * 0.3) break; } n0[cy * CW + cx] = Math.max(80, b * 8 + 7);
  }
  const o9 = []; for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++) { o9.length = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const y = cy + dy, x = cx + dx; if (y >= 0 && y < CH && x >= 0 && x < CW) o9.push(n0[y * CW + x]); } o9.sort((p, q) => p - q); n1[cy * CW + cx] = o9[o9.length >> 1]; }
  for (let y = 0, j = 0; y < H; y++) { const cy = (y / O | 0) * CW; for (let x = 0; x < W; x++, j++) { const n = n1[cy + (x / O | 0)]; if (n < 250) v[j] = Math.min(255, v[j] * 255 / n); } }
  const tren = 216, den = 50, k = 255 / (tren - den), toi = 150;
  // Góc nghiêng của trang (tới 2°), chỉ dùng để dò đường kẻ, không xoay ảnh vì nét chữ sẽ kém đi. Góc nào làm các dòng chữ dồn vào ít hàng nhất thì đó là góc nghiêng
  let nghieng = 0; const px = [], py = []; for (let y = 1; y < H; y += 3) for (let x = 1; x < W; x += 3) if (v[y * W + x] < toi) { px.push(x - W / 2); py.push(y); }
  if (px.length > 300) {
    const buoc = Math.max(1, px.length / 60000 | 0), dem = new Uint32Array(H / 3 + 100 | 0), diem = (t) => { dem.fill(0); for (let i = 0; i < px.length; i += buoc) dem[((py[i] - px[i] * t) / 3 + 50) | 0]++; let c = 0; for (const n of dem) c += n * n; return c; };
    let tot = 0, cao = diem(0) * 1.01; for (const [r, b] of [[0.036, 0.0024], [0.0024, 0.0004]]) { const g = tot; for (let t = g - r; t <= g + r + 1e-9; t += b) { const c = diem(t); if (c > cao) { cao = c; tot = t; } } }
    nghieng = tot;
  }
  // Đường kẻ (dò theo góc nghiêng, trong dải 3 điểm): liền dài hơn mọi nét chữ, cho phép đứt vài điểm vì nhiễu, và phải mỏng (dải dày là mảng màu, xóa sẽ mất chữ)
  const DN = Math.round(W * 0.06), DD = Math.round(W * 0.045), DAY = Math.max(5, Math.round(W * 0.006)), xoa = new Uint8Array(W * H), doc = new Uint8Array(W * H), toi1 = (i) => v[i] < toi;
  const mong = (p, buoc) => { let n = 1; for (let q = p - buoc; q >= 0 && toi1(q) && n <= DAY; q -= buoc) n++; for (let q = p + buoc; q < v.length && toi1(q) && n <= DAY; q += buoc) n++; return n <= DAY; };
  const xet = (o, n, buoc, ngang, dai, ho, m, le, giu) => {   // le[i]: lệch ngang ở bước i ; giu(i): còn trong trang
    const vt = (i) => o + i * buoc + le[i] * ngang, co = (i) => { const p = vt(i); return toi1(p) || toi1(p - ngang) || toi1(p + ngang); };
    for (let i = 0, dau = -1, cuoi = -1, so = 0; i <= n + ho; i++) {
      if (i < n && giu(i) && co(i)) { if (dau < 0) { dau = i; so = 0; } cuoi = i; so++; } else if (dau >= 0 && i - cuoi > ho) {
        const L = cuoi - dau + 1; if (L > dai && so > L * 0.75) { let day = 0; for (let k = 1; k < 16; k++) { const p = vt(dau + (L * k >> 4)); if ([p, p - ngang, p + ngang].some((q) => toi1(q) && !mong(q, ngang))) day++; }
          if (day < 6) for (let q = dau; q <= cuoi; q++) for (let e = -2; e <= 2; e++) { const p = vt(q) + e * ngang; if (p >= 0 && p < v.length && toi1(p) && mong(p, ngang)) m[p] = 1; } }
        dau = -1;
      }
    }
  };
  const leN = Int16Array.from({ length: W }, (_, x) => Math.round((x - W / 2) * nghieng)), leD = Int16Array.from({ length: H }, (_, y) => Math.round(-(y - H / 2) * nghieng));
  for (let y = 2; y < H - 2; y++) xet(y * W, W, 1, W, DN, 2, xoa, leN, (x) => y + leN[x] > 1 && y + leN[x] < H - 2);
  for (let x = 2; x < W - 2; x++) xet(x, H, W, 1, DD, 4, doc, leD, (y) => x + leD[y] > 1 && x + leD[y] < W - 2);
  for (let i = 0; i < doc.length; i++) if (doc[i]) xoa[i] = 1;
  const hang = new Uint32Array(H), g = new Uint8Array(W * H);
  for (let y = 0, j = 0; y < H; y++) for (let x = 0; x < W; x++, j++) {
    let q = v[j] >= tren ? 255 : v[j] <= den ? 0 : ((v[j] - den) * k) | 0;
    if (q < 255 && (xoa[j] || (y && xoa[j - W]) || (y < H - 1 && xoa[j + W]) || (x && xoa[j - 1]) || (x < W - 1 && xoa[j + 1]))) q = xoa[j] || q > 90 ? 255 : q;
    if (q < 150) hang[y]++; g[j] = doc[j] ? 254 : q;   // 254: chỗ vừa xóa đường kẻ dọc, để kiemSo biết mà nghi
  }
  return { g, hang };
}
let _tho = null, _so = 0; const _choTho = new Map();
// phan < 1: chỉ làm phần đầu trang (đa số trang chỉ cần đọc 30% đầu); cần sâu hơn thì .ca() làm cả trang, nhớ lại dùng tiếp
function lamSach(src, boDo = false, phan = 1) {
  if (!_tho) {
    const u = URL.createObjectURL(new Blob([`${sachXam}\nonmessage = (e) => { const { id, d, W, H, boDo } = e.data; const r = sachXam(new Uint8ClampedArray(d), W, H, boDo); postMessage({ id, ...r }, [r.g.buffer, r.hang.buffer]); };`], { type: 'text/javascript' }));
    _tho = Array.from({ length: Math.min(3, LOI_NHAN) }, () => { const w = new Worker(u); w.onmessage = (e) => { _choTho.get(e.data.id)[0](e.data); _choTho.delete(e.data.id); }; w.onerror = (e) => { for (const [, hong] of _choTho.values()) hong(new Error(e.message || 'lỗi xử lý ảnh')); _choTho.clear(); }; return w; });
  }
  const W = src.width, H = Math.ceil(src.height * phan), d = src.getContext('2d').getImageData(0, 0, W, H).data.buffer, id = ++_so;
  return new Promise((ok, hong) => { _choTho.set(id, [ok, hong]); _tho[id % _tho.length].postMessage({ id, d, W, H, boDo }, [d]); }).then(({ g, hang }) => { const a = { width: W, height: src.height, cao: H, g, hang, phan }; let f = null; a.ca = () => phan >= 1 ? Promise.resolve(a) : (f ||= lamSach(src, boDo)); return a; });
}
const itChu = (a) => a.hang.reduce((n, x) => n + (x > 8 ? 1 : 0), 0) < 10;
const trangTrong = async (a) => itChu(a) && itChu(await a.ca());
// Vùng [y0,y1] có chữ không, và chữ bắt đầu / kết thúc ở đâu
function vungChu(c, y0, y1) {
  const H = c.height, a = Math.max(0, Math.floor(y0 * H)), b = Math.min(c.cao, Math.ceil(y1 * H)); let d = -1, e = -1, n = 0;
  for (let y = a; y < b; y++) if (c.hang[y] > 5) { if (d < 0) d = y; e = y; n++; }
  if (n < 8) return null; const le = Math.round(c.width * 0.012);
  return [Math.max(a, d - le) / H, Math.min(b, e + le) / H];
}
/** Đọc kỹ: vẽ trang nét hơn, đọc kiểu chữ rải rác rồi tự xếp lại thành dòng. Dùng cho mẫu nhiều ô, chữ màu, 2 cột */
async function docKyTrang(may, f, n, goc, y1 = 0.5) {
  const v = await f.ve(n, 2300), c = await lamSach(goc ? xoay(v, goc) : v), r = await ocr(may.viet, c, { y1, psm: '11' });
  return { c, goc: goc ? xoay(v, goc) : v, lines: BC.xepDong(r.lines.flatMap((l) => l.ws).filter((w) => w.c >= 35 && /[\p{L}\p{N}]/u.test(w.t))) };
}
const GT = ['so', 'ngay', 'ky', 'mst', 'lc', 'tien'];
const tuDung = (p, r) => { const g = BC.layGiaTri(p, r); return new Set(GT.flatMap((k) => g[k]?.ws || [])); };
const tuCan = (p, r) => { const g = BC.layGiaTri(p, r); return { g, ws: [...new Set(GT.flatMap((k) => g[k]?.ws || []))].filter((w) => !w.kt && /\d/.test(w.t)) }; };
// Vùng này có mực đỏ (dấu mộc) không
function coDo(mau, o) {
  const x = Math.max(0, o.x0 * mau.width | 0), y = Math.max(0, o.y0 * mau.height | 0), w = Math.min(mau.width - x, (o.x1 - o.x0) * mau.width | 0), h = Math.min(mau.height - y, (o.y1 - o.y0) * mau.height | 0); if (w < 4 || h < 4) return false;
  const d = mau.getContext('2d').getImageData(x, y, w, h).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] - Math.max(d[i + 1], d[i + 2]) > 45 && d[i + 1] - d[i + 2] < 0.3 * (d[i] - d[i + 2])) n++;
  return n > w * h * 0.01;
}
/** Có đường kẻ dọc chạy xuyên qua chữ đầu hoặc chữ cuối của số không ("|80,000" dễ bị đọc thành "180,000") */
function dinhKe(c, w) {
  const W = c.width, h = (w.y1 - w.y0) * W, y0 = Math.max(0, Math.round(w.y0 * W - 1.6 * h)), y1 = Math.min(c.cao, Math.round(w.y1 * W + 1.6 * h)), a = w.y0 * W - 1, b = w.y1 * W + 1;
  return [[w.x0 * W - 2, w.x0 * W + 0.4 * h], [w.x1 * W - 0.4 * h, w.x1 * W + 2]].some(([p, q]) => { let n = 0, t = 0; for (let y = y0; y < y1; y++) { if (y > a && y < b) continue; t++; for (let x = Math.max(0, p | 0); x < Math.min(W, q); x++) if (c.g[y * W + x] === 254) { n++; break; } } return n > t * 0.3; });
}
/** Kiểm chéo các chỗ sẽ dùng để đặt tên: bộ tiếng Anh đọc lại đúng những dòng đó, còn lệch thì phóng to từng chữ đọc lần nữa */
async function kiemSo(may, c, p, r, mau, net) {
  const ty = c.width / c.height;
  const dong = async (ws) => {
    const ls = p.lines.filter((l) => l.ws.some((w) => ws.includes(w)));
    const as = await Promise.all(ls.map((l) => { const h = (l.y1 - l.y0) * 0.35; return ocr(may.anh, c, { x0: Math.max(0, l.x0 - 0.01), x1: Math.min(1, l.x1 + 0.01), y0: Math.max(0, (l.y0 - h) * ty), y1: Math.min(1, (l.y1 + h) * ty) }); }));
    BC.gopDoc(ls, as.flatMap((x) => x.lines));
  };
  let { ws } = tuCan(p, r); if (ws.length) { await dong(ws); const moi = tuCan(p, r).ws.filter((w) => !ws.includes(w) && !w.t2); if (moi.length) await dong(moi); }
  if (p.lines.some((l) => l.y1 * ty > c.phan - 0.02)) c = await c.ca();
  for (const w of tuDung(p, r)) if (/^\D*\d|\d\D*$/.test(w.t) && dinhKe(c, w)) { w.kt = false; w.ke = true; }
  let sachDo = null, anhNet = null; const K = BC.khoaSo, hop = (w) => { const h = w.y1 - w.y0; return { x0: Math.max(0.001, w.x0 - h * 0.35), x1: Math.min(1, w.x1 + h * 0.6), y0: Math.max(0, (w.y0 - h * 0.5) * ty), y1: Math.min(1, (w.y1 + h * 0.5) * ty), psm: '7' }; };
  const doc1 = async (kho, a, o) => K((await ocr(kho, a, o)).text.trim().replace(/^\W*(usd|eur|vnd|jpy|cny)\s*/i, '').split(/\s+/)[0] || ''), so = (w) => K(w.t.replace(/^\W*(usd|eur|vnd|jpy|cny)(?=\d)/i, ''));
  const g = BC.layGiaTri(p, r), chinh = new Set(['so', 'lc', 'tien'].flatMap((k) => g[k]?.ws || []).filter((w) => /\d/.test(w.t)));
  // Số, số LC, số tiền: dù 2 bộ đã khớp vẫn phóng to đọc lại một lượt ở cỡ khác, vì cả hai có thể cùng nhầm 5/S, 0/D trên một ảnh
  await Promise.all([...chinh].filter((w) => w.kt && !w.ke).map(async (w) => { const o = { ...hop(w), k: 1.7 }, a = await doc1(may.anh, c, o), bo = /[^\x00-\x7f]/.test(w.t) ? (t) => t.replace(/[a-z]+/g, '#') : (t) => t;   // chữ có dấu (HĐMB): bộ tiếng Anh không đọc được, chỉ so phần số
    if (bo(a) !== bo(so(w))) { w.kt = false; w.nghi = true; } }));
  await Promise.all(tuCan(p, r).ws.filter((w) => !w.ke).map(async (w) => {
    const o = hop(w), da = []; let nhan = '';
    if (w.nghi) {                                  // từng khớp nhưng lượt phóng to lại khác: chỉ nhận khi cả 2 bộ đọc ảnh nét hơn đều ra đúng số đó
      const a = await (anhNet ||= net()), [x, y] = await Promise.all([doc1(may.anh, a, o), doc1(may.viet, a, o)]); if (x === so(w) && y === so(w)) w.kt = true; return;
    }
    // w.t1 = bản tiếng Việt khi 2 bộ đọc lệch nhau. Bộ tiếng Anh đọc lại đúng ảnh cũ thì không được tự xác nhận mình: phải là ảnh nét hơn, hoặc trùng bản kia
    for (const lan of coDo(mau, o) ? [0, 1, 2] : [0, 1]) {   // lần 2: ảnh nét hơn; lần 3: xóa mực đỏ, phòng khi dấu mộc đè lên số
      const a = lan === 0 ? c : lan === 1 ? await (anhNet ||= net()) : await (sachDo ||= lamSach(mau, true)), t = await doc1(may.anh, a, lan === 1 ? o : lan === 2 ? { ...o, k: 1.5, x1: Math.min(1, w.x1 + (w.y1 - w.y0) * 5) } : { ...o, k: 1.5 });
      if (!t) continue; da.push(t);
      if (w.t1 && t === K(w.t1)) nhan = w.t1; else if (t === so(w) && (lan > 0 || !w.t1)) nhan = w.t;
      if (nhan) break;
    }
    // có lần nào đọc ra dài hơn (phần đuôi bị dấu che ở lần này) thì không nhận bản ngắn
    if (nhan && !da.some((t) => t.length > K(nhan).length && t.includes(K(nhan)))) { w.t = nhan; w.kt = true; }
  }));
}
/** Hóa đơn nhiều trang: tìm dòng tổng ở các trang sau. → p.tong = số tiền đọc được */
async function docTong(may, f, p, loai) {
  if (p.tong !== undefined) return p.tong;
  const chot = (q) => { const t = BC.layGiaTri(q, loai.find((x) => x.id === 'inv')).tien; return p.tong = t && BC.laTong(t.nhan) ? t : null; };
  if (p.lines[0]?.ws[0]?.san) return chot(p);
  const v = await f.ve(p.n), mau = p.goc ? xoay(v, p.goc) : v, c = await lamSach(mau), a = await ocr(may.viet, c, {}), q = { lines: a.lines, n: p.n }, l = loai.find((x) => x.id === 'inv');
  await kiemSo(may, c, q, l, mau, async () => { const x = await f.ve(p.n, 2600); return lamSach(p.goc ? xoay(x, p.goc) : x); });
  return chot(q);
}
/** Người dùng khoanh 1 vùng trên trang → chữ trong vùng */
async function docVung(may, f, n, goc, x0, y0, x1, y1) {
  const v = await f.ve(n, 2300), c = await lamSach(goc ? xoay(v, goc) : v), o = { x0, y0, x1, y1, k: x1 - x0 < 0.3 ? 1.5 : 1, psm: '6' };
  const [a, b] = await Promise.all([ocr(may.viet, c, o), ocr(may.anh, c, o)]); BC.gopDoc(a.lines, b.lines);
  return a.lines.length ? a.lines : b.lines;
}
/** Đọc 1 trang → { n, goc, lines, tk, st, anh } hoặc { n, trong: true }. nho.goc: chiều giấy của trang trước, thử trước cho nhanh */
async function docTrang(may, f, n, nho, loai, { ky = false, nhanh = false, goc: ep = null } = {}) {
  const p = { n, goc: 0, lines: [], tk: null, st: null, anh: '' };
  const san = await f.chu(n).catch(() => null);
  if (san?.length && !ky) {
    if (san.length > 15) for (const l of san) if (l.y0 > 0.62) l.sau = true;   // tiêu đề chỉ tìm ở nửa trên
    p.lines = san; p.tk = TK.docTrang(san.map(BC.chuDong).join('\n')); p.st = BC.soTrang(san);
    if (n === 1 || BC.phanLoai(p, loai).tieuDe) p.anh = await anhNho(await f.ve(n, 800));
    return p;
  }
  const goc = await f.ve(n);
  const sach0 = await lamSach(goc, false, DAU + 0.06); if (await trangTrong(sach0)) return { n, goc: 0, lines: [], trong: true, anh: n === 1 ? await anhNho(goc) : '' };
  let tot = null, than = false;
  for (const g of ep !== null ? [ep] : [nho.goc, ...[0, 180, 90, 270].filter((x) => x !== nho.goc)]) {
    const mau = g ? xoay(goc, g) : goc, c = g ? await lamSach(mau, false, DAU + 0.06) : sach0; let r = await ocr(may.viet, c, { y1: DAU0 }), toi = DAU0;
    const chac = r.dai >= 60 && r.conf >= 60, so = chac && TK.docTrang(r.text);
    if (r.dai >= 90 && r.conf < 25) { /* đọc ra chữ vô nghĩa: sai chiều giấy, thử chiều khác */ }
    else if (chac && so.tieuDe && so.so) { /* tờ khai: đủ */ }
    else if (chac && thanBai(r.lines) && !(() => { const k = BC.phanLoai({ lines: r.lines }, loai); return k.id || k.tieuDe; })()) { than = true; /* trang nội dung tiếp theo: đủ */ }
    else {
      r = await docTiep(may.viet, c, r, DAU0, DAU); toi = DAU;
      if (r.dai < 90) { r = await docTiep(may.viet, c, r, DAU, GIUA); toi = GIUA; }   // ít chữ: trang bìa, hoặc trang đang ngược
    }
    const conf = r.dai < 15 ? 0 : r.conf;
    const diem = conf * Math.sqrt(Math.min(500, r.dai));   // chữ nhiều và rõ; trang ngược hay ra vài chữ "rõ" tình cờ
    if (!tot || diem > tot.diem) tot = { diem, r, conf, g, c, toi, mau };
    if (conf >= 60 || (conf >= 50 && r.dai >= 150)) break;
  }
  if (tot.conf >= 50) nho.goc = tot.g;
  let { r, c, mau } = tot; p.goc = tot.g; p.lines = r.lines; p.conf = tot.conf;
  const so = TK.docTrang(r.text); let kq = BC.phanLoai(p, loai);
  const laTK = () => so.so || so.tieuDe || kq.id === 'tkhq';
  // Không ra loại nào mà cũng không phải trang nội dung → đọc kỹ lại
  const oDacTrung = kq.n && !BC.layGiaTri(p, loai.find((x) => x.id === kq.id)).so;   // chỉ nhận qua các ô đặc trưng, chưa thấy số
  if (ky || oDacTrung || (!laTK() && !kq.id && !than && !BC.laTieuDe(kq.tieuDe))) {
    const d = await docKyTrang(may, f, n, p.goc, ky ? 1 : 0.5), q = { n, lines: d.lines }, k2 = BC.phanLoai(q, loai), so2 = k2.id && BC.layGiaTri(q, loai.find((x) => x.id === k2.id)).so;
    const chu = (ls) => ls.reduce((a, l) => a + l.ws.filter((w) => w.c > 70 && BC.gon(w.t).length > 2).length, 0);
    if ((k2.id && (!oDacTrung || so2)) || (!kq.id && chu(d.lines) > chu(p.lines) * 0.9)) { p.lines = d.lines; delete p._cs; delete p._dg; kq = k2; c = d.c; mau = d.goc; p.ky = true; tot.toi = ky ? 1 : 0.5; }
  }
  if (laTK()) {
    const a = await ocr(may.anh, c, { y1: Math.min(0.2, tot.toi) }); BC.gopDoc(p.lines, a.lines);
    let chu = a.text, t = TK.docTrang(chu);
    // chưa đối chiếu được với dãy số in to → đọc lại góc phải và phần đầu ở cỡ khác
    for (const o of [{ x0: 0.6, y0: 0.02, y1: 0.17, psm: '11' }, { x0: 0.6, y0: 0.02, y1: 0.17, k: 0.6 }, { y1: 0.2, k: 0.8 }, { y1: 0.2, k: 1.35, psm: '11' }]) {
      if (t.chac || !(t.tieuDe || so.tieuDe)) break;
      chu += '\n' + (await ocr(may.anh, c, o)).text; t = TK.docTrang(chu);
    }
    p.tk = t.so ? t : { ...so, chac: false };
    p.tk.tieuDe = t.tieuDe || so.tieuDe; delete p._cs; kq = BC.phanLoai(p, loai);
  }
  p.toi = tot.toi; p.st = BC.soTrang(p.lines);
  if (n === 1 || kq.id || kq.tieuDe || p.tk?.so) p.anh = await anhNho(mau);
  if (kq.id || kq.tieuDe) { if (nhanh && !p.tk?.chac) p.chua = true; else await docSau(may, f, p, loai, { c, mau }); }
  return p;
}
/** Đọc nốt các giá trị cần để đặt tên trang này: đọc tiếp xuống dưới nếu còn thiếu, rồi kiểm chéo số.
 *  Tách riêng để file nhiều chứng từ chỉ đọc sâu những báo cáo sẽ dùng. */
async function docSau(may, f, p, loai, san = null) {
  p.chua = false; if (p.tk?.chac || !p.lines.length || p.lines[0].ws[0].san) return p;
  const kq = BC.phanLoai(p, loai), l = loai.find((x) => x.id === kq.id) || BC.goiY(kq.tieuDe, null), biet = !!kq.id;
  const mau = san?.mau || await (async () => { const v = await f.ve(p.n, p.ky ? 2300 : RONG); return p.goc ? xoay(v, p.goc) : v; })(), c = san?.c || await lamSach(mau);
  // còn thiếu giá trị mà cú pháp cần → đọc tiếp xuống giữa trang, rồi cuối trang (số LC, tổng tiền hay nằm dưới)
  const thieu = (g) => biet ? [...l.mau.matchAll(/\{(so|ngay|ky|ten|mst|lc|tien)/g)].some((m) => (!g[m[1]] || (m[1] === 'tien' && l.id === 'inv' && !BC.laTong(g.tien.nhan))) && (!/\[[^\]]*$/.test(l.mau.slice(0, m.index)) || m[1] === 'lc' || m[1] === 'tien')) : !g.so && !g.ngay;
  for (const b of [GIUA, 1]) {
    if (p.toi >= b || !thieu(BC.layGiaTri(p, l))) continue;
    if (b === 1 && !/\{(lc|tien)/.test(l.mau)) break;
    const cu = new Set(p.lines), v2 = await docTiep(may.viet, c, { lines: p.lines, text: '', conf: 0, dai: 0 }, p.toi, b);
    p.lines = v2.lines; for (const x of p.lines) if (!cu.has(x)) x.sau = true; p.toi = b; delete p._cs; delete p._dg;
  }
  await kiemSo(may, c, p, l, mau, async () => { const v = await f.ve(p.n, 2600); return lamSach(p.goc ? xoay(v, p.goc) : v); });
  return p;
}
