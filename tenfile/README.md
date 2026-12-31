# Đặt tên hồ sơ (tờ khai, hóa đơn, hợp đồng, báo cáo…)

Trang: `https://minhtoan8668.github.io/elevaTO/tenfile/` (Edge/Chrome). Chọn thư mục PDF scan → tool đọc tiêu đề, số, ngày rồi đặt tên theo cú pháp của từng loại.
OCR chạy ngay trong trình duyệt, không gửi file ra ngoài, không cần key. Chỉ khi người dùng nhờ AI thì trang cần đọc mới gửi sang Google.

| Tệp | Vai trò |
|---|---|
| `index.html`, `app.js` | Giao diện: bảng, khung xem trước & đặt tên, quản lý loại và cú pháp, đổi tên / tách / ZIP |
| `kinh.css` | Giao diện liquid glass xanh bạc hà như PDF Studio, nền sáng / tối |
| `doc.js` | Mở PDF, vẽ trang, làm sạch ảnh (luồng phụ), chạy nhiều bộ OCR song song, tự xoay trang, đọc kỹ, đọc vùng khoanh |
| `loai.js` | Hàm thuần: nhận loại theo tiêu đề, lấy số/ngày/kỳ/tên, chia file thành từng báo cáo, dựng tên theo cú pháp |
| `mau.js` | Thư viện loại có sẵn và cú pháp mẫu (thêm loại mới ở đây) |
| `ai.js` | Nhờ Gemini đọc báo cáo máy chưa chắc (người dùng tự nạp key, tự bấm) |
| `hoc.js` | Hàm thuần: từ tên người dùng gõ suy ra cú pháp, giá trị đã sửa, chữ đứng trước giá trị |
| `core.js` | Hàm thuần riêng cho tờ khai hải quan |
| `vendor/` | pdf.js, tesseract.js + dữ liệu `vie`, `eng` (4.0.0_best_int), JSZip, pdf-lib |

Sửa tệp `.js`, `.css` nào thì tăng `?v=` của tệp đó trong `index.html`.

**Đọc số:** bộ tiếng Việt đọc chữ, bộ tiếng Anh đọc lại riêng chỗ có số (tiếng Việt hay sai chữ số). Hai bên lệch thì phóng to đọc lần 3; vẫn lệch → "Cần xem lại".
Tờ khai hải quan còn phải khớp dãy số in to góc phải. Chỉ dòng "Đã khớp" mới tự tích; loại lạ và chỗ chưa chắc không bao giờ tự đổi tên.

**Chứng từ LC:** file có invoice, có số LC và ≥ 2 loại chứng từ khác được coi là một bộ → `BCT LC số {lc} {tien}`; số tiền = tổng các invoice, đối chiếu với hối phiếu / thư gửi chứng từ.
Vận đơn không ghi giá trị: lấy số tiền theo bộ có cùng số vận đơn trong lô, hoặc theo tên file cũ. Mẫu lạ của từng hãng nhận theo các ô đặc trưng (`dauHieu` trong `mau.js`).

**Làm sạch ảnh trước OCR:** chuẩn hóa nền từng vùng (dòng tô màu, bút dạ quang, bóng mờ), đậm chữ màu nhạt, dò góc nghiêng để xóa đường kẻ bảng. Không xoay hay lọc nhiễu nét chữ: đã đo, đọc kém đi.
Số, số LC, số tiền dù 2 bộ đã khớp vẫn được phóng to đọc lại một lượt; số có đường kẻ chạy xuyên qua chữ đầu / cuối không bao giờ được coi là chắc.
Mỗi giá trị mang theo `ngo` (lý do chưa chắc) tới tận trạng thái dòng; sửa phần lấy giá trị thì giữ nguyên tắc: thà "Cần xem lại" còn hơn tự tích số sai.

**Nhờ AI (Gemini):** chỉ chạy khi người dùng bấm hoặc bật "tự nhờ AI", hỏi đồng ý lần đầu; gửi ảnh tối đa 3 trang mỗi báo cáo. AI chỉ điền giá trị: máy OCR cả trang đó rồi đối chiếu,
giá trị nào máy cũng thấy và không trái với ô máy đọc chắc thì mới "Đã khớp", còn lại vẫn "Cần xem lại". Key ở `localStorage['finlens_ai_settings_v1']` (chung với FinLens / e-Invoice), gửi trong header, không vào file xuất thiết lập.
KHÔNG ghi key vào repo. Key miễn phí: Google được dùng nội dung gửi lên và cho người duyệt đọc, nên giao diện phải giữ dòng cảnh báo này.

**Phân loại:** tiêu đề in trên trang quyết định. AI chọn loại mà tiêu đề nó chép lại thuộc loại khác, hoặc cùng họ nhưng khác việc (thanh toán / kiểm tra), thì không theo AI.
Thêm tiêu đề cho loại có sẵn trong `mau.js` thì tăng `BAN` để thiết lập đã lưu của người dùng được bổ sung.

**Tự học (`hocTu` trong `app.js`):** chỉ học khi người dùng đã duyệt tên (bấm Đổi tên / Tải ZIP). Học cách đặt tên (theo số đông trong lô; tên có chữ riêng thì gặp lần 2 mới nhớ), tiêu đề AI nhận ra, chữ đứng trước giá trị đúng, tên công ty sửa lỗi đọc, loại mới.
Điều nào học xong mà làm báo cáo khác vừa duyệt đọc sai đi thì không nhớ. Mọi thứ bỏ được ở tab thiết lập. Tên công ty chỉ nằm trong trình duyệt, không vào file xuất.

**Đổi tên trên máy:** file chọn lẻ thì xin quyền đúng thư mục chứa nó, chỉ đổi file trùng tên và giống từng byte. Chrome chặn sửa thẳng trong Downloads / Desktop / Documents, phải là thư mục con.

**Tốc độ:** file nhiều chứng từ chỉ đọc sâu những báo cáo sẽ dùng để đặt tên; đọc 20% đầu trang, cần mới đọc tiếp tới 30% / 60%; tờ khai in "1/52" thì đọc trang cuối rồi bỏ qua các trang giữa; trang trắng bỏ qua; số bộ OCR theo số nhân máy.

**Một file nhiều loại:** lấy tên loại ưu tiên nhất (theo thứ tự trong danh sách loại) / tách mỗi báo cáo thành 1 file (giữ file gốc) / giữ 1 file, ghép tên.

**Cú pháp:** `{so} {lc} {tien} {ngay} {ky} {ten} {mst} {loai} {tenloai} {stt} {goc} {trang} {thang} {nam}`, định dạng sau dấu hai chấm (`{ngay:yyyymmdd}`, `{ten:ngan}`, `{stt:3}`, `{so:-6}`), `[...]` là phần tự bỏ khi thiếu giá trị.
Thiết lập lưu ở `localStorage['tenfile_v3']`, có xuất / nhập file; bản v2 tự nâng cấp, giữ phần người dùng đã sửa.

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
