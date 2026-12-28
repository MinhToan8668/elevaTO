# Đặt tên file tờ khai hải quan

Trang: `https://minhtoan8668.github.io/elevaTO/tenfile/` (Edge/Chrome). Chọn thư mục PDF scan → tool tự tìm trang tờ khai,
đọc số, đặt tên `TKHQ <số tờ khai>.pdf`. OCR chạy ngay trong trình duyệt, không gửi file ra ngoài, không cần key.

| Tệp | Vai trò |
|---|---|
| `index.html` | Giao diện, đọc PDF (pdf.js), OCR (tesseract.js), tự xoay trang ngược/ngang, đổi tên trong thư mục hoặc tải ZIP |
| `core.js` | Hàm thuần: tìm số tờ khai trong chữ OCR, chốt số cho cả file, đặt tên. Sửa thì tăng `?v=` trong index.html |
| `vendor/` | pdf.js 3.11, tesseract.js 7 + lõi wasm + dữ liệu `eng` (4.0.0_best_int), JSZip |

**Khi nào tự tích chọn ("Đã khớp"):** số ở dòng "Số tờ khai" khớp dãy số in to góc phải (= số tờ khai bỏ chữ số đầu và cuối),
hoặc cùng một số có trên 2 trang. Còn lại là "Cần xem lại": không tự đổi tên, người dùng so với ảnh rồi tích.

**Đổi tên trong thư mục:** ghi bản tên mới → so từng byte với bản gốc → mới xóa bản tên cũ. Không ghi đè file có sẵn, trùng số thì thêm `(2)`.
Ngày sửa file (Date modified) sẽ thành lúc đổi tên.

Mặc định dừng ở tờ khai đầu tiên tìm được; file gộp nhiều tờ khai thì tích ô "Một file gộp nhiều tờ khai".

## Bản 1 file (mở bằng cách bấm đúp, không cần mạng)
```bash
cd tenfile && node build.mjs /đường/dẫn/DatTen_TKHQ.html
```

## Test
```bash
cd tenfile && npm test      # hàm thuần
cd tenfile && npm run e2e   # Chromium + OCR thật trên PDF scan giả
```
Số liệu trong test đều là số giả; không đưa tờ khai thật vào repo.
