# Quy ước làm việc cho Claude

- Làm xong một thay đổi (đã chạy test liên quan) thì **tự đẩy lên nhánh đang làm, tạo PR vào `main` và merge luôn**
  — chủ repo đã đồng ý cho làm vậy với mọi lần sau, không cần hỏi lại. Trang chạy từ `main` (GitHub Pages).
- Trước khi tạo PR: đưa nhánh lên bản `main` mới nhất (merge `origin/main`), chạy lại test của phần đã sửa.
- Không merge khi test của phần đã sửa còn đỏ; khi đó báo lại cho chủ repo thay vì merge.
- App AI BCTC ở `ai/`: test unit `cd ai && node --test tests/*.test.js`, test trình duyệt
  `cd ai && node --test --test-concurrency=1 tests/e2e/app.e2e.js`.
- Tool Bảng kê giải ngân ở `bangke/` (1 file `index.html`): test unit `cd bangke && node --test tests/*.test.js`,
  test trình duyệt `cd bangke && node --test --test-concurrency=1 tests/e2e/app.e2e.js`.
- Tiện ích giải ngân ở `giaingan/` (TestKey / đáo hạn / số tiền bằng chữ + module VBA): test `cd giaingan && npm test`,
  test trình duyệt `cd giaingan && npm run e2e`. Repo công khai: KHÔNG đưa bảng key TestKey thật, file Excel hay số liệu khách hàng vào đây.
- Tool CIC ở `cic/` (bản 7: 1 file `index.html`, 1 bookmarklet gộp hỏi tin + lấy báo cáo + tự dựng PDF từ báo cáo đã lưu (không cần Ctrl+P), lưu theo nhóm, theo tháng, cho công ty và cá nhân, gửi sang CIC Analyzer, tự nhận danh sách + kỳ do Analyzer giao rồi tự lấy và gửi về): test trình duyệt
  `cd cic && npm run e2e` (trang CIC giả lập trong `cic/tests/fixtures`, dữ liệu giả – không đưa MST/CCCD thật vào repo).
- Tool tra cứu tờ khai hải quan ở `haiquan/` (bookmarklet giống Tool CIC: `index.html` + `tool.js`; nút ⚡ là bộ nạp tải `tool.js` mới mỗi lần bấm — đổi tool thì tăng `VERSION` trong tool.js và `?v=` trong index.html): test unit `cd haiquan && npm test`,
  test trình duyệt `cd haiquan && npm run e2e` (trang HQ giả lập, không gọi customs.gov.vn).
  Không đưa số tờ khai / MST / CCCD thật hay Gemini key vào repo.
- Tool đặt tên hồ sơ ở `tenfile/` (OCR PDF scan ngay trong trình duyệt, nhận loại báo cáo theo tiêu đề, đặt tên theo cú pháp từng loại; loại có sẵn ở `mau.js`,
  sửa `.js` nào thì tăng `?v=` của tệp đó; file chưa chắc không được tự đổi tên; Gemini ở `ai.js` chỉ gửi khi người dùng bấm, kết quả AI phải đối chiếu với OCR, tiêu đề in trên trang quyết định loại; tự học ở `hoc.js` chỉ từ tên người dùng đã duyệt, KHÔNG ghi key vào repo):
  test unit `cd tenfile && npm test`, test trình duyệt `cd tenfile && npm run e2e` (PDF scan giả). Không đưa hồ sơ thật vào repo.
- Tool tra CIF ở `cif/` (1 file `index.html`, bookmarklet giống Tool CIC: chạy trên trang Know Your Customer, dán DS MST,
  tự điền ID Number + bấm Get Customer Information, đọc bảng Existing Customer Information, copy cột CIF / CSV): test trình duyệt
  `cd cif && npm run e2e` (trang KYC giả lập trong `cif/tests/fixtures`, dữ liệu giả – không đưa MST/CIF thật vào repo).
- AI FinLens ở `finlens/` (1 file `index.html`: chuyển form cũ → 2026, trích xuất BCTC, rà soát & duyệt trước khi ghi form): test trình duyệt
  `cd finlens && npm run e2e` (AI giả lập, số liệu giả). AI chỉ chép dòng thuyết minh, máy xếp nhóm và cộng; dòng lạ phải chờ người dùng duyệt.
  Repo công khai: KHÔNG ghi Gemini key hay số liệu khách hàng thật vào đây.
