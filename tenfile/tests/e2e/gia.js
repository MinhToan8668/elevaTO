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
async function scan(page, html, goc = 0, mau = false, nghieng = 0.5) {
  await page.setContent(CSS + html);
  const png = (await page.screenshot({ clip: { x: 0, y: 0, width: 1170, height: 1655 } })).toString('base64');
  return page.evaluate(async ([png, goc, mau, nghieng]) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + png; await im.decode();
    const k = 1.4, W = im.width * k, H = im.height * k, n = goc % 180 !== 0, c = document.createElement('canvas');
    c.width = n ? H : W; c.height = n ? W : H;
    const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.translate(c.width / 2, c.height / 2); x.rotate((goc + nghieng) * Math.PI / 180); x.drawImage(im, -W / 2, -H / 2, W, H);
    const d = x.getImageData(0, 0, c.width, c.height); let s = 7;
    for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; if (mau) { const e = (s % 31) - 15; for (const j of [0, 1, 2]) d.data[i + j] = Math.max(0, Math.min(255, d.data[i + j] + e)); continue; } let v = d.data[i] + (s % 121) - 60 > 140 ? 255 : 0; if (s % 1500 === 0) v = 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; }
    x.putImageData(d, 0, 0);
    return { w: c.width, h: c.height, b: c.toDataURL('image/jpeg', 0.8).split(',')[1] };
  }, [png, goc, mau, nghieng]).then((r) => ({ ...r, b: Buffer.from(r.b, 'base64') }));
}

// ───── Chứng từ giả khác ─────
const cty = '<div>CÔNG TY TNHH VÍ DỤ</div><div>Mã số thuế: 0300000001</div><div>Địa chỉ: Đường Số 1, Tỉnh Mẫu, Việt Nam</div>';
const than = '<p>Hai bên thống nhất các nội dung về hàng hóa, số lượng, chất lượng, thời hạn giao hàng và phương thức thanh toán theo hợp đồng mua bán đã ký.</p>'.repeat(9);
const h = (t, co = 30) => `<h1 style="text-align:center;font-size:${co}px;margin:26px 0 8px">${t}</h1>`;
const giua = (t) => `<div style="text-align:center">${t}</div>`;
const L = {
  hoaDon: (so, ngay = 'Ngày 05 tháng 07 năm 2024') => cty + h('HÓA ĐƠN GIÁ TRỊ GIA TĂNG') + giua(ngay) + giua('Ký hiệu: 1C24TAA') + giua(`Số: ${so}`) + '<p>Họ tên người mua hàng: Nguyễn Văn Mẫu</p><p>Tên đơn vị: CÔNG TY CỔ PHẦN THỬ NGHIỆM</p>' + than,
  invoice: (so) => '<div>EXAMPLE TRADING CO LTD</div>' + h('COMMERCIAL INVOICE') + `<p>Invoice No: ${so}</p><p>Date: 01/07/2024</p>` + '<p>Automotive filter parts, 120 PCS, unit price 15.00 USD, amount 1,800.00 USD</p>'.repeat(9) + '<p>TOTAL AMOUNT: USD 16,200.00</p>',
  packing: (so) => '<div>EXAMPLE TRADING CO LTD</div>' + h('PACKING LIST') + `<p>Invoice No: ${so}</p><p>Date: 01/07/2024</p>` + '<p>Carton 1 to 10, automotive filter parts, net weight 120 KGS, gross weight 150 KGS</p>'.repeat(9),
  hopDong: (so) => giua('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM') + giua('Độc lập - Tự do - Hạnh phúc') + h('HỢP ĐỒNG MUA BÁN HÀNG HÓA') + giua(`Số: ${so}`) + '<p>Hôm nay, ngày 15 tháng 03 năm 2024, chúng tôi gồm:</p><p>BÊN A: CÔNG TY TNHH VÍ DỤ</p>' + than,
  canDoi: () => cty + h('BẢNG CÂN ĐỐI KẾ TOÁN') + giua('Tại ngày 31 tháng 12 năm 2024') + '<p>Tài sản ngắn hạn 100 1.234.567.890 1.034.567.890</p>'.repeat(14),
  kiemKe: (so, ngay = '20/08/2024') => cty + h('BIÊN BẢN KIỂM KÊ TÀI SẢN') + `<p>Số biên bản: ${so}</p><p>Ngày lập: ${ngay}</p>` + than,
  than: () => than + than,
  // Chứng từ LC (số giả)
  tb: (lc, ref, tien) => h('THÔNG BÁO', 22) + giua('<i>Bộ chứng từ hợp lệ</i>') + `<table style="width:100%;font-size:18px"><tr><td>Kính gửi:<td>VI DU MANUFACTURING<br>COMPANY LIMITED<td colspan=2 align=right>Ngày: 09-Dec-2026</table>
    <table border=1 cellspacing=0 cellpadding=6 style="width:100%;font-size:18px;margin-top:30px"><tr><td>Số tham chiếu của VIB: ${ref}<td>Số tham chiếu của Ngân hàng xuất trình: 129BP0000092<tr><td>Thư tín dụng số: ${lc}<td>Ngân hàng xuất trình chứng từ: EXAMPLE BANK<tr><td>Đơn vị trả tiền: VI DU<td>Trị giá đòi tiền: ${tien}<tr><td>Trích ký quỹ khi thanh toán: 0.00<td>Ngày đáo hạn: 07-Jun-2027</table>
    <p>Chứng từ</p><p>SIGNED COMMERCIAL INVOICE 3</p><p>BILL OF LADING 3</p><p>PACKING LIST 3</p><p>CERTIFICATE OF ORIGIN 1</p>`,
  xngd: (lc, tien) => '<h3 style="margin-top:120px">XÁC NHẬN GIAO DỊCH KIỂM TRA CHỨNG TỪ THEO LC GỬI ĐI</h3>' + `<table style="width:100%;font-size:18px"><tr><td>Ngày: 09/12/2026<td>Testkey: 111/2222<tr><td>Mã Trung tâm kinh doanh: 111<td>Số LC: ${lc}<tr><td>Profit centre: 111<td>Trị giá đòi tiền: ${tien}<tr><td colspan=2>Tên khách hàng: CÔNG TY TNHH VÍ DỤ</table><p>Yêu cầu đặc biệt (nếu có):</p><p>Loại phí thu, Số tiền USD 25.00, VAT 10%</p>`,
  xntt: (viec, lc, tien) => `<h3 style="margin-top:120px">XÁC NHẬN GIAO DỊCH ${viec}</h3>` + `<table style="width:100%;font-size:18px"><tr><td>Ngày: 31/12/2026<td>Testkey: 111/2222<tr><td>Mã Trung tâm kinh doanh: 111<td>Số LC: ${lc}<tr><td>Profit centre: 111<td>Trị giá đòi tiền: ${tien}<tr><td colspan=2>Tên khách hàng: CÔNG TY TNHH VÍ DỤ</table><p>Yêu cầu đặc biệt (nếu có):</p>`,
  cv: (ma) => h('CÔNG VĂN', 26) + `<p style="margin-top:40px">Mã hồ sơ: ${ma}</p><p>Kính gửi: Quý khách hàng</p><p>Về việc bổ sung chứng từ theo yêu cầu của chi nhánh, đề nghị quý khách nộp đủ hồ sơ.</p>`,
  cltf: (ngay) => h('BÁO CÁO CL - KERNEL - TF', 26) + giua(`Đến ngày: ${ngay}`) + '<p>Chi nhánh 111 WB_VD</p><p>Khách hàng: 02040000/CÔNG TY TNHH VÍ DỤ</p><table border=1 cellspacing=0 cellpadding=5 style="width:100%;font-size:16px"><tr><td>FACILCODE<td>FACIL DESC<td>EXPIREDATE<td>AMOUNT<tr><td>LOAN<td>facility for loan<td>12/08/2027<td>400,000,000,000<tr><td>TF-01<td>ISSUE LETTER OF CREDIT<td>12/08/2027<td>400,000,000,000<tr><td>TF-CU<td>CUSTOMER GUARANTEE<td>12/08/2027<td>400,000,000,000</table>',
  dnlc: (so) => h('GIẤY ĐỀ NGHỊ', 22) + giua('<b>Phát hành UPAS LC</b>') + `<p>Số: &emsp; /LC-VD &emsp;&emsp;&emsp;&emsp;&emsp;&emsp; Ngày : <span style="font:italic 30px cursive">~~</span>/<span style="font:italic 30px cursive">~~</span>/2026</p><p>Với mọi trách nhiệm thuộc về mình, căn cứ vào hợp đồng/hóa đơn số: ${so} Date: 21/10/2026, chúng tôi, CÔNG TY TNHH VÍ DỤ yêu cầu phát hành L/C với các nội dung sau:</p><table border=1 cellspacing=0 cellpadding=6 style="width:100%;font-size:18px"><tr><td>Loại thư tín dụng/ Type of credit<td>Ngày hết hạn/ Expiry<br>date: 14/03/2027<td>Ngân hàng thông báo/Advising Bank</table>`,
  pdlc: () => '<p style="margin-top:50px">PHÊ DUYỆT THỰC HIỆN THƯ TÍN DỤNG (L/C)</p><table border=1 cellspacing=0 cellpadding=6 style="width:100%;font-size:18px"><tr><td>Khách hàng (KH)<td><tr><td>Tên KH<td>CÔNG TY TNHH VÍ DỤ<tr><td>Hình thức cấp tín dụng (Phê duyệt tín dụng số 111/HĐTD/2026 ngày 21/07/2026)<td>400,000<tr><td>L/C (*)<td>22,628<tr><td>Tổng cộng<td>400,000</table>',
  thu: (lc, tien) => '<div>EXAMPLE MERCHANTS BANK</div>' + h('DOCUMENTS REMITTANCE', 24) + `<p>Our Ref No: 129BP0000092</p><p>L/C No: ${lc}</p><p>Total Amount: ${tien}</p><p>We enclose the following documents:</p><p>COMMERCIAL INVOICE 3</p><p>PACKING LIST 3</p><p>BILL OF LADING 3</p>`,
  invLc: (so, lc, tien) => giua('EXAMPLE AXLE CO., LTD.') + giua('NO. 1 SAMPLE ROAD, SAMPLE CITY') + h('<u>Commercial Invoice</u>', 26) + `<p>Consignee: VI DU MANUFACTURING COMPANY LIMITED</p><table style="width:100%;font-size:18px"><tr><td>Contract No.:HD-250<td>Contract Date:10/09/2026<tr><td>Invoice No.:${so}<td>Invoice Date:11/11/2026<tr><td>L/C NUMBER:${lc}<td>Currency: USD</table>
    <table border=1 cellspacing=0 cellpadding=6 style="width:100%;font-size:18px;margin-top:300px"><tr><td>Description<td>Qty<td>Unit price<td>Amount<tr><td>Axle type A<td>24<td>1,250.00<td>30,000.00<tr><td>Axle type B<td>30<td>1,500.00<td>45,000.00<tr><td>TOTAL:<td>54<td><td>${tien}</table>`,
  // Hóa đơn cột "Amount" không ghi loại tiền, dòng TOTAL nằm thấp; nen = màu tô dòng tổng; moc = dấu đỏ đè lên số LC
  invTo: (so, lc, { nen = '', dong = 12, tong = '80,000.00', moc = false } = {}) => giua('EXAMPLE AXLE CO., LTD.') + h('Commercial Invoice', 26) + `<p>Invoice No.: ${so}</p><p style="position:relative">L/C No.: ${lc} &nbsp; Currency: USD${moc ? '<span style="position:absolute;left:215px;top:-60px;width:150px;height:150px;border:7px solid #e0343c;border-radius:50%;box-sizing:border-box;color:#e0343c;font:700 15px Arial;padding:52px 14px;text-align:center">CONG TY VI DU</span>' : ''}</p>
    <table border=1 cellspacing=0 cellpadding=6 style="width:100%;font-size:18px;margin-top:${moc ? 70 : 10}px"><tr><td>Description<td>Qty<td>Amount${`<tr><td>Axle<td>10<td>${dong > 1 ? '5,000.00' : tong}`.repeat(dong)}${tong ? `<tr style="background:${nen || '#fff'}"><td>TOTAL:<td>160<td>${tong}` : ''}</table>`,
  plLc: (so, lc) => giua('EXAMPLE AXLE CO., LTD.') + h('<u>Packing List</u>', 26) + `<p>Invoice No.:${so}</p><p>L/C NUMBER:${lc}</p>` + '<p>Automotive axle, 54 packages, net weight 120 KGS, gross weight 150 KGS</p>'.repeat(8),
  bill: (so, lc) => `<table border=1 cellspacing=0 cellpadding=6 style="width:100%;font-size:16px;font-family:'Courier New','Liberation Mono',monospace"><tr><td width=52%><small>Shipper</small><br>EXAMPLE AXLE CO., LTD.<br>ADD: 1 SAMPLE ROAD, SAMPLE CITY<td rowspan=3 valign=top><small>B/L No.</small><br>${so}<div style="color:#F29A4A;font:600 26px Arial;margin-top:14px">SAMPLE LUCKY LOGISTICS LTD.</div><div style="color:#F29A4A;font:22px Arial;text-align:center">as the Carrier<br>BILL OF LADING</div><div style="font:11px Arial">${'The Carrier received the goods below in apparent good order and condition, unless otherwise specified. '.repeat(5)}</div>
    <tr><td><small>Consignee (if To Order so indicate)</small><br>TO ORDER OF EXAMPLE JOINT STOCK BANK<br>SAMPLE BRANCH<tr><td><small>Notify party (No claim shall attach)</small><br>VI DU MANUFACTURING COMPANY LIMITED<tr><td><small>Ocean vessel/Voyage No.</small><br>SAMPLE 2636S<td><small>Port of loading</small><br>SAMPLE PORT<tr><td><small>Port of discharge</small><br>VI DU PORT<td><small>Place of delivery</small><br>VI DU PORT</table>
    <p style="font:16px 'Courier New','Liberation Mono',monospace;margin-top:60px">ABCU1234567 / 40'HQ / 24PACKAGES / 12,720.000KGS / 37.674CBM</p><p style="font:18px 'Courier New','Liberation Mono',monospace;margin-top:380px">L/C NO.:${lc}</p>`,
};
module.exports = { toKhai, hoaDon, CSS, pdfAnh, scan, L };
