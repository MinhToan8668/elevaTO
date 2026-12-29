# Đặt tên hồ sơ (tờ khai, hóa đơn, hợp đồng, báo cáo…)

Trang: `https://minhtoan8668.github.io/elevaTO/tenfile/` (Edge/Chrome). Chọn thư mục PDF scan → tool đọc tiêu đề, số, ngày rồi đặt tên theo cú pháp của từng loại.
OCR chạy ngay trong trình duyệt, không gửi file ra ngoài, không cần key.

| Tệp | Vai trò |
|---|---|
| `index.html`, `app.js` | Giao diện: bảng, khung xem trước & đặt tên, quản lý loại và cú pháp, đổi tên / tách / ZIP |
| `doc.js` | Mở PDF, vẽ trang, chạy nhiều bộ OCR song song, tự xoay trang |
| `loai.js` | Hàm thuần: nhận loại theo tiêu đề, lấy số/ngày/kỳ/tên, chia file thành từng báo cáo, dựng tên theo cú pháp |
| `mau.js` | Thư viện loại có sẵn và cú pháp mẫu (thêm loại mới ở đây) |
| `core.js` | Hàm thuần riêng cho tờ khai hải quan |
| `vendor/` | pdf.js, tesseract.js + dữ liệu `vie`, `eng` (4.0.0_best_int), JSZip, pdf-lib |

Sửa tệp `.js` nào thì tăng `?v=` của tệp đó trong `index.html`.

**Đọc số:** bộ tiếng Việt đọc chữ, bộ tiếng Anh đọc lại riêng chỗ có số (tiếng Việt hay sai chữ số). Hai bên lệch thì phóng to đọc lần 3; vẫn lệch → "Cần xem lại".
Tờ khai hải quan còn phải khớp dãy số in to góc phải. Chỉ dòng "Đã khớp" mới tự tích; loại lạ và chỗ chưa chắc không bao giờ tự đổi tên.

**Tốc độ:** đọc 20% đầu trang, cần mới đọc tiếp tới 30% / 60%; tờ khai in "1/52" thì đọc trang cuối rồi bỏ qua các trang giữa; trang trắng bỏ qua; số bộ OCR theo số nhân máy.

**Một file nhiều loại:** lấy tên loại ưu tiên nhất (theo thứ tự trong danh sách loại) / tách mỗi báo cáo thành 1 file (giữ file gốc) / giữ 1 file, ghép tên.

**Cú pháp:** `{so} {ngay} {ky} {ten} {mst} {loai} {tenloai} {stt} {goc} {trang} {thang} {nam}`, định dạng sau dấu hai chấm (`{ngay:yyyymmdd}`, `{ten:ngan}`, `{stt:3}`, `{so:-6}`), `[...]` là phần tự bỏ khi thiếu giá trị.
Thiết lập lưu ở `localStorage['tenfile_v2']`, có xuất / nhập file.

**Đổi tên trong thư mục:** ghi bản tên mới → so từng byte → mới xóa bản tên cũ. Không ghi đè file có sẵn. Date modified sẽ thành lúc đổi tên.

## Bản 1 file (mở bằng cách bấm đúp, không cần mạng)
```bash
cd tenfile && node build.mjs /đường/dẫn/DatTen_HoSo.html
```

## Test
```bash
cd tenfile && npm test      # hàm thuần
cd tenfile && npm run e2e   # Chromium + OCR thật trên PDF scan giả (tests/e2e/gia.js)
```
Số liệu trong test đều là số giả; không đưa hồ sơ thật vào repo.
