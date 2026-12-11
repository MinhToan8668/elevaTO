# -*- coding: utf-8 -*-
"""Test: python -m unittest discover -s tests -v   (trong thư mục haiquan/)
Phần trình duyệt chạy với trang giả lập tests/mock/index.html (không gọi customs.gov.vn).
Số liệu trong test đều là số giả."""
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import tracuu  # noqa: E402

TEXT_OK = """Tra cứu thông tin tờ khai hải quan
Số tờ khai:
Mã doanh nghiệp:
THÔNG TIN TỜ KHAI
Mã hải quan\t60CB
Số tờ khai\t108000000009
Ngày đăng ký\t25-04-2026
Mã đơn vị\t4000000000
Ngày thông quan\t29-04-2026 19:29:33
Ngày qua khu vực giám sát\t04-05-2026 16:19:36
Tên luồng\tLuồng Vàng
Thông tin thuế\tSắc thuế\tPhải nộp\tĐã nộp\tCòn lại
Thuế giá trị gia tăng\t5,317,995\t5,317,995\t0
Trạng thái xử lý: Hoàn thành xử lý
Thời gian hiển thị: 11/12/2026 15:01:54
"""


class PhanTich(unittest.TestCase):
    def test_da_thong_quan(self):
        d = tracuu.phan_tich(TEXT_OK, "108000000009", "4000000000")
        self.assertTrue(d["thong_quan"])
        self.assertEqual(d["ngay_thong_quan"], "29-04-2026 19:29:33")
        self.assertEqual(d["so_to_khai"], "108000000009")
        self.assertEqual(d["ten_luong"], "Luồng Vàng")
        self.assertEqual(d["trang_thai"], "Hoàn thành xử lý")
        self.assertEqual(d["thue"][0]["phai_nop"], 5317995)
        self.assertEqual(d["canh_bao"], [])

    def test_chua_thong_quan(self):
        t = TEXT_OK.replace("29-04-2026 19:29:33", "").replace("5,317,995\t0", "5,317,995\t1,000")
        d = tracuu.phan_tich(t, "108000000009")
        self.assertFalse(d["thong_quan"])
        self.assertTrue(d["canh_bao"][0].startswith("CHƯA THÔNG QUAN"))
        self.assertIn("Còn nợ thuế 1,000 đ", d["canh_bao"])

    def test_sai_so_to_khai(self):
        d = tracuu.phan_tich(TEXT_OK, "108000000000")
        self.assertTrue(any("khác số đã nhập" in c for c in d["canh_bao"]))

    def test_thong_bao(self):
        self.assertEqual(tracuu.loai_thong_bao("Mã captcha không đúng"), "captcha")
        self.assertEqual(tracuu.loai_thong_bao("Mã xác nhận không chính xác"), "captcha")
        self.assertEqual(tracuu.loai_thong_bao("Không tìm thấy thông tin tờ khai"), "khong_thay")
        self.assertEqual(tracuu.loai_thong_bao("Xin chào"), "khac")

    def test_captcha_va_gemini(self):
        self.assertEqual(tracuu.sach_captcha(" p s t b d\n"), "pstbd")
        self.assertEqual(tracuu.sach_captcha("ab"), "")
        j = {"candidates": [{"content": {"parts": [{"text": "dskwe"}]}}]}
        self.assertEqual(tracuu.doc_tra_loi_gemini(j), "dskwe")
        self.assertEqual(tracuu.doc_tra_loi_gemini({}), "")


class DocDanhSach(unittest.TestCase):
    def test_bang_ke_giai_ngan(self):
        """Giống bảng kê giải ngân: vài dòng tên công ty, tiêu đề dòng 7, ô tờ khai gộp nhiều dòng,
        có cột 'SỐ TIỀN TỜ KHAI' không được nhầm là số tờ khai."""
        import openpyxl
        wb = openpyxl.Workbook()
        ws = wb.active
        ws["A1"] = "CÔNG TY TNHH ABC (giả)"
        ws["E5"] = "BẢNG KÊ GIẢI NGÂN THANH TOÁN"
        ws.append([])
        ws.append(["STT", "ĐỐI TÁC", "SỐ HỢP ĐỒNG", "SỐ TIỀN HỢP ĐỒNG", "TỜ KHAI\nTHÔNG QUAN", "SỐ TIỀN\nTỜ KHAI", "SỐ INVOICE"])
        ws.append([1, None, "HĐ-01", 100.5, 108000000001, 100.5, "INV-01"])
        ws.append([2, None, "HĐ-02", 50, 108000000002, 80, "INV-02"])
        ws.append([3, None, "HĐ-03", 30, None, None, "INV-03"])  # ô gộp: dòng sau trống
        ws.append([4, None, "HĐ-04", 30, "108000000002", 30, "INV-04"])  # lặp lại
        ws.append([None, None, "TỔNG", 210, None, 210.5, None])
        with tempfile.TemporaryDirectory() as td:
            p = os.path.join(td, "bk.xlsx")
            wb.save(p)
            ds = tracuu.doc_danh_sach(p, dn_chung="4000000000", cmt_chung="075000000001")
        self.assertEqual([d["tk"] for d in ds], ["108000000001", "108000000002"])
        self.assertEqual(ds[0]["dn"], "4000000000")
        self.assertEqual(ds[0]["cmt"], "075000000001")
        self.assertEqual(ds[0]["ghichu"], "HĐ HĐ-01 — Invoice INV-01")
        self.assertEqual(ds[1]["ghichu"], "HĐ HĐ-02, HĐ-04 — Invoice INV-02, INV-04")

    def test_cccd_mat_so_0(self):
        self.assertEqual(tracuu.chu_so(75000000001.0, 12), "075000000001")
        self.assertEqual(tracuu.chu_so(108000000009.0), "108000000009")


def _chromium():
    for p in ("/opt/pw-browsers/chromium-1243/chrome-linux64/chrome",):
        if os.path.exists(p):
            return p
    return None


class TrinhDuyet(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        try:
            import playwright  # noqa: F401
        except ImportError:
            raise unittest.SkipTest("chưa cài playwright")

    def test_chay_mock(self):
        url = "file://" + os.path.join(HERE, "mock", "index.html")
        lan_goi = []

        def giai(png, lan):
            # lần đầu cố tình sai để test thử lại; sau đó đọc đúng mã từ ảnh (mock để mã ở data-code)
            lan_goi.append(lan)
            if len(lan_goi) == 1:
                return "zzzzz", "test"
            return GIAI_DUNG[0](), "test"

        ds = [
            {"tk": "108000000001", "dn": "4000000000", "cmt": "075000000001", "ghichu": "KH A"},
            {"tk": "108000000002", "dn": "4000000000", "cmt": "", "ghichu": ""},
            {"tk": "999999999999", "dn": "", "cmt": "", "ghichu": ""},
        ]
        GIAI_DUNG = [None]
        from playwright.sync_api import sync_playwright  # noqa: F401

        # gói tra_cuu_mot để solver đọc được mã đúng trên trang đang mở
        goc = tracuu.tra_cuu_mot

        def tra(page, dong, g, u, so_lan=6, cho=20, log=print):
            GIAI_DUNG[0] = lambda: page.get_attribute("#capimg", "data-code")
            return goc(page, dong, g, u, so_lan, 5, log)

        tracuu.tra_cuu_mot = tra
        try:
            with tempfile.TemporaryDirectory() as td:
                kq = tracuu.chay(ds, url, td, giai, an=True, duong_dan_trinh_duyet=_chromium(), log=lambda *_: None)
                r = kq["ket_qua"]
                self.assertEqual([x["trang_thai"] for x in r], ["ok", "ok", "khong_thay"])
                self.assertTrue(r[0]["du_lieu"]["thong_quan"])
                self.assertFalse(r[1]["du_lieu"]["thong_quan"])
                self.assertIn("Luồng Đỏ", r[1]["du_lieu"]["canh_bao"])
                # ảnh chụp cả phần tràn: cao hơn khung nhìn 768px
                from PIL import Image
                import io
                im = Image.open(io.BytesIO(r[0]["png"]))
                self.assertGreater(im.height, 768)
                self.assertLess(im.width, 1000)
                self.assertTrue(os.path.exists(kq["word"]))
                from docx import Document
                doc = Document(kq["word"])
                chu = "\n".join(p.text for p in doc.paragraphs)
                self.assertIn("CHƯA THÔNG QUAN", chu)
                self.assertIn("Đã thông quan ngày 29-04-2026 19:29:33", chu)
                self.assertEqual(len(doc.inline_shapes), 3)
                self.assertTrue(os.path.exists(kq["excel"]))
                if os.environ.get("HQ_PREVIEW"):  # lưu ảnh để xem bằng mắt
                    im.save(os.environ["HQ_PREVIEW"])
        finally:
            tracuu.tra_cuu_mot = goc


if __name__ == "__main__":
    unittest.main()
