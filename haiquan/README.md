# Tra cứu tờ khai hải quan → chụp màn hình → Word

Tool chạy **trên máy tính** (Windows). Nó mở Edge/Chrome thật vào trang
[Tra cứu thông tin tờ khai hải quan](https://www.customs.gov.vn/index.jsp?pageId=136&cid=93) và với mỗi tờ khai:

1. điền Số tờ khai, Mã doanh nghiệp (MST), Số CMT/CCCD;
2. giải captcha: **ddddocr** (OCR offline) → **Gemini** (nếu có API key) → không được thì **hỏi bạn gõ** (nhìn trên trình duyệt);
   captcha sai thì tự làm mới và thử lại (tối đa 6 lần);
3. bấm *Lấy thông tin*, chụp **nguyên vùng** từ tiêu đề "Tra cứu thông tin tờ khai hải quan" tới hết
   "Thông tin người kiểm tra" — phần tràn xuống dưới màn hình cũng vào ảnh, không cần Ctrl+Shift+S;
4. đọc **Ngày thông quan**: trống → in đỏ `!!! CHƯA THÔNG QUAN` ngay trên màn hình, và đánh dấu đỏ trong Word/Excel.
   Ngoài ra cảnh báo: chưa qua khu vực giám sát, còn nợ thuế (cột *Còn lại* > 0), Luồng Đỏ,
   số tờ khai / mã đơn vị trên kết quả khác số đã nhập.

Kết quả ở `ket_qua/<ngày_giờ>/`:
- `KetQua_ToKhaiHQ_….docx` — bảng tổng hợp đầu file (dòng chưa thông quan tô đỏ), mỗi tờ khai 1 trang: trạng thái + ảnh chụp.
  Times New Roman 13, căn đều, lề trên/dưới 0,7", trái/phải 0,8", giãn đoạn 6pt, giãn dòng 1,2.
- `TongHop_ToKhaiHQ_….xlsx` — một dòng mỗi tờ khai.
- `01_<số tờ khai>.png`, … — ảnh gốc.

## Cài đặt (1 lần)
1. Cài [Python 3.10+](https://www.python.org/downloads/) (tick *Add python.exe to PATH*).
2. Chép thư mục `haiquan/` về máy, double‑click `CAI_DAT.bat`.
   Tool dùng Edge có sẵn trên máy, không cần tải trình duyệt riêng.
3. Mở `config.json` (CAI_DAT tạo từ `config.mau.json`), điền nếu muốn:
   - `gemini_api_key`: key lấy ở Google AI Studio → *Get API key*. **Không** đưa file này lên repo (đã có trong `.gitignore`).
   - `mst`, `cccd`: dùng chung cho cả danh sách, khỏi nhập lại mỗi lần.

## Chạy
**Cách nhanh:** kéo file Excel bảng kê thả lên `CHAY.bat`. Tool hỏi MST và CCCD (nếu chưa có trong `config.json`), rồi chạy.

**Dòng lệnh:**
```bat
python tracuu.py "Bang ke giai ngan.xlsx" --mst 0123456789 --cccd 012345678901
python tracuu.py --tk 108000000001 --mst 0123456789 --cccd 012345678901
python tracuu.py ds.xlsx --sheet "Sheet2" --captcha gemini --gemini-key AIza...
```

### File danh sách
Dùng thẳng file bảng kê giải ngân: tool tự tìm dòng tiêu đề (trong 30 dòng đầu) có cột
**Số tờ khai** hoặc **Tờ khai thông quan** — cột "Số tiền tờ khai" không bị nhầm.
- Ô tờ khai gộp nhiều dòng (1 tờ khai cho nhiều HĐ/invoice): tra **1 lần**, ghi chú gom đủ số HĐ và invoice.
- Dòng trống, dòng tổng, ô `#####` bị bỏ qua.
- Cột không bắt buộc: Mã doanh nghiệp / MST, CCCD / CMT (thiếu thì lấy `--mst`, `--cccd`), Số hợp đồng, Số invoice, Ghi chú / Đối tác.
- CCCD bị Excel làm mất số 0 đầu (11 chữ số) thì tool tự thêm lại.

### Tuỳ chọn
| Tuỳ chọn | Ý nghĩa |
|---|---|
| `--captcha auto` | ddddocr → Gemini → gõ tay (mặc định). Thử lại từ lần thứ 3 thì dùng Gemini trước |
| `--captcha gemini` / `ddddocr` / `tay` | chỉ dùng một cách (vẫn gõ tay được khi cách đó không ra chữ) |
| `--trinh-duyet edge\|chrome\|chromium` | mặc định thử Edge rồi Chrome |
| `--an` | chạy ẩn trình duyệt (khi đó không gõ tay captcha được) |
| `--ra <thư mục>` | nơi lưu kết quả |

## Test (dev)
```bash
cd haiquan && python -m unittest discover -s tests -v
```
Phần trình duyệt chạy với trang giả lập `tests/mock/index.html` (cùng cấu trúc trang HQ: captcha + alert khi sai,
bảng kết quả dài hơn màn hình). Repo công khai: số tờ khai / MST / CCCD trong test đều là số giả,
không đưa file bảng kê thật hay `config.json` lên đây.
