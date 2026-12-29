// Tạo PDF scan giả (số giả): dựng HTML → chụp → nghiêng, nhiễu, trắng đen như máy MFP → ghép PDF ảnh.
'use strict';
const toKhai = (so, { dau = so, nhanh = '', to = true, trang = '1/3' } = {}) => `<div style="position:relative">
<span style="float:right">${trang}</span>&lt;IMP&gt;<h2 style="margin:6px 0 6px 130px;font-size:21px">Tờ khai hàng hóa nhập khẩu (thông báo kết quả phân luồng)</h2>
${to ? `<div style="position:absolute;right:0;top:62px;font:44px Arial">${so.slice(1, 11)}</div>` : ''}
<div>Số tờ khai <b class="m" style="margin:0 40px;font-size:21px">${so}</b> Số tờ khai đầu tiên <span class="m" style="margin-left:20px">${dau} ${nhanh}</span></div>
<div>Số tờ khai tạm nhập tái xuất tương ứng</div><div>Mã phân loại kiểm tra <span class="m">2</span> &nbsp; Mã loại hình <span class="m">A11 2 [4]</span> &nbsp; Mã số hàng hóa đại diện của tờ khai <span class="m">8421</span></div>
<div>Ngày đăng ký <span class="m">18/07/2024 15:00:42</span></div><hr><div>Người nhập khẩu</div><div>&emsp;Mã <span class="m">0300000001</span></div><div>&emsp;Tên <span class="m">CONG TY TNHH VI DU</span></div>
<div>&emsp;Địa chỉ <span class="m">KCN Vi Du, Duong So 1, Tinh Mau, Viet Nam</span></div><hr><div>Người xuất khẩu</div><div>&emsp;Tên <span class="m">EXAMPLE TRADING CO LTD</span></div></div>`;
const hoaDon = '<h1>COMMERCIAL INVOICE</h1><p>No. INV-2024-001 &nbsp; Date 01/07/2024</p><p>Account 101112131415 &nbsp; Tax code 0300000001</p>' + '<p>Automotive filter parts, 120 PCS, unit price 15.00 USD, amount 1,800.00 USD</p>'.repeat(9);
const CSS = '<style>body{margin:0;width:1170px;padding:60px 70px;box-sizing:border-box;background:#fff;font:20px/1.55 Tahoma,"DejaVu Sans",sans-serif}.m{font-family:"Courier New","Liberation Mono",monospace}</style>';

// PDF tối thiểu, mỗi trang 1 ảnh JPEG
function pdfAnh(anh) {
  const p = [], off = []; let len = 0;
  const w = (b) => { b = Buffer.isBuffer(b) ? b : Buffer.from(b, 'latin1'); p.push(b); len += b.length; };
  const obj = (n, f) => { off[n] = len; w(`${n} 0 obj\n`); f(); w('\nendobj\n'); };
  w('%PDF-1.4\n');
  obj(1, () => w('<</Type/Catalog/Pages 2 0 R>>'));
  obj(2, () => w(`<</Type/Pages/Count ${anh.length}/Kids[${anh.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`));
  anh.forEach((a, i) => {
    const n = 3 + i * 3, W = a.w > a.h ? 842 : 595, H = a.w > a.h ? 595 : 842, c = `q ${W} 0 0 ${H} 0 0 cm /I Do Q`;
    obj(n, () => w(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`));
    obj(n + 1, () => { w(`<</Type/XObject/Subtype/Image/Width ${a.w}/Height ${a.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${a.b.length}>>stream\n`); w(a.b); w('\nendstream'); });
    obj(n + 2, () => w(`<</Length ${c.length}>>stream\n${c}\nendstream`));
  });
  const x = len; w(`xref\n0 ${off.length}\n0000000000 65535 f \n` + off.slice(1).map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer<</Size ${off.length}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return Buffer.concat(p);
}
async function scan(page, html, goc = 0) {
  await page.setContent(CSS + html);
  const png = (await page.screenshot({ clip: { x: 0, y: 0, width: 1170, height: 1655 } })).toString('base64');
  return page.evaluate(async ([png, goc]) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + png; await im.decode();
    const k = 1.4, W = im.width * k, H = im.height * k, n = goc % 180 !== 0, c = document.createElement('canvas');
    c.width = n ? H : W; c.height = n ? W : H;
    const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.translate(c.width / 2, c.height / 2); x.rotate((goc + 0.5) * Math.PI / 180); x.drawImage(im, -W / 2, -H / 2, W, H);
    const d = x.getImageData(0, 0, c.width, c.height); let s = 7;
    for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; let v = d.data[i] + (s % 121) - 60 > 140 ? 255 : 0; if (s % 1500 === 0) v = 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; }
    x.putImageData(d, 0, 0);
    return { w: c.width, h: c.height, b: c.toDataURL('image/jpeg', 0.8).split(',')[1] };
  }, [png, goc]).then((r) => ({ ...r, b: Buffer.from(r.b, 'base64') }));
}

// ───── Chứng từ giả khác ─────
const cty = '<div>CÔNG TY TNHH VÍ DỤ</div><div>Mã số thuế: 0300000001</div><div>Địa chỉ: Đường Số 1, Tỉnh Mẫu, Việt Nam</div>';
const than = '<p>Hai bên thống nhất các nội dung về hàng hóa, số lượng, chất lượng, thời hạn giao hàng và phương thức thanh toán theo hợp đồng mua bán đã ký.</p>'.repeat(9);
const h = (t, co = 30) => `<h1 style="text-align:center;font-size:${co}px;margin:26px 0 8px">${t}</h1>`;
const giua = (t) => `<div style="text-align:center">${t}</div>`;
const L = {
  hoaDon: (so, ngay = 'Ngày 05 tháng 07 năm 2024') => cty + h('HÓA ĐƠN GIÁ TRỊ GIA TĂNG') + giua(ngay) + giua('Ký hiệu: 1C24TAA') + giua(`Số: ${so}`) + '<p>Họ tên người mua hàng: Nguyễn Văn Mẫu</p><p>Tên đơn vị: CÔNG TY CỔ PHẦN THỬ NGHIỆM</p>' + than,
  invoice: (so) => '<div>EXAMPLE TRADING CO LTD</div>' + h('COMMERCIAL INVOICE') + `<p>Invoice No: ${so}</p><p>Date: 01/07/2024</p>` + '<p>Automotive filter parts, 120 PCS, unit price 15.00 USD, amount 1,800.00 USD</p>'.repeat(9),
  packing: (so) => '<div>EXAMPLE TRADING CO LTD</div>' + h('PACKING LIST') + `<p>Invoice No: ${so}</p><p>Date: 01/07/2024</p>` + '<p>Carton 1 to 10, automotive filter parts, net weight 120 KGS, gross weight 150 KGS</p>'.repeat(9),
  hopDong: (so) => giua('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM') + giua('Độc lập - Tự do - Hạnh phúc') + h('HỢP ĐỒNG MUA BÁN HÀNG HÓA') + giua(`Số: ${so}`) + '<p>Hôm nay, ngày 15 tháng 03 năm 2024, chúng tôi gồm:</p><p>BÊN A: CÔNG TY TNHH VÍ DỤ</p>' + than,
  canDoi: () => cty + h('BẢNG CÂN ĐỐI KẾ TOÁN') + giua('Tại ngày 31 tháng 12 năm 2024') + '<p>Tài sản ngắn hạn 100 1.234.567.890 1.034.567.890</p>'.repeat(14),
  kiemKe: (so, ngay = '20/08/2024') => cty + h('BIÊN BẢN KIỂM KÊ TÀI SẢN') + `<p>Số biên bản: ${so}</p><p>Ngày lập: ${ngay}</p>` + than,
  than: () => than + than,
};
module.exports = { toKhai, hoaDon, CSS, pdfAnh, scan, L };
