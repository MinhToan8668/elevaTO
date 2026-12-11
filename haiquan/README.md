# Tool tra cứu tờ khai Hải quan (bookmarklet, giống Tool CIC)

Trang cài: `https://minhtoan8668.github.io/elevaTO/haiquan/` — kéo nút **⚡ Tool tờ khai HQ** lên thanh Favorites,
mở trang [Tra cứu thông tin tờ khai](https://www.customs.gov.vn/index.jsp?pageId=136&cid=93) rồi bấm nút đó.

| Tệp | Vai trò |
|---|---|
| `index.html` | Trang hướng dẫn + tạo bookmarklet từ `tool.js` (gắn sẵn địa chỉ thư mục tool để nạp `vendor/html2canvas.min.js`) |
| `tool.js` | Toàn bộ tool: bảng điều khiển (shadow DOM, góc phải dưới), điền form, captcha Gemini, chụp, phân tích, xuất Word (.docx tự dựng, không cần thư viện) |
| `vendor/html2canvas.min.js` | Chụp trang kết quả |

Cách chạy trên trang HQ: mở lại trang tra cứu trong iframe cùng domain phủ kín màn hình, nên trang có tải lại sau khi bấm
cũng không mất vòng chạy. Trang chặn iframe (X-Frame-Options) thì chạy thẳng trên trang và nhớ "đang chờ kết quả"
trong `localStorage` — trang tải lại thì bấm ⚡ lần nữa là đọc kết quả và chạy tiếp.

Ảnh chụp: nguyên trang (header → footer), bề ngang = khung chung của menu trái "Hệ thống DVCTT" và khối kết quả, cộng 18px mỗi bên, tỉ lệ 1,5.

Dữ liệu: `localStorage['hq_tool_v1']` (danh sách, kết quả, thiết lập kể cả Gemini key) và IndexedDB `hq_tool_img` (ảnh) — trên chính
trình duyệt người dùng, theo domain customs.gov.vn. Chỉ ảnh captcha được gửi đi (Google Gemini).

## Test
```bash
cd haiquan && npm test      # hàm thuần: phân tích kết quả, đọc danh sách dán từ bảng kê, zip, Word
cd haiquan && npm run e2e   # Chromium thật + trang HQ giả lập khác domain: AJAX / tải lại trang / chặn iframe / chặn iframe + tải lại
```
Trang HQ giả nằm trong `tests/e2e/app.e2e.js` (captcha đổi mỗi lần tải, sai thì alert), Gemini giả lập. Số liệu trong test đều là số giả —
repo công khai, không đưa số tờ khai / MST / CCCD thật vào đây.
