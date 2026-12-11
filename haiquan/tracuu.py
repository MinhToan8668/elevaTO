# -*- coding: utf-8 -*-
"""
Tra cứu tờ khai hải quan hàng loạt trên customs.gov.vn, chụp lại kết quả, lưu vào Word.

Chạy trên máy tính (Windows), mở Edge/Chrome thật:
    python tracuu.py danh_sach.xlsx
    python tracuu.py --tk 108000000009 --dn 4000000000 --cmt 012345678901

Mỗi tờ khai: điền form -> giải captcha (ddddocr -> Gemini -> tự gõ) -> Lấy thông tin
-> chụp nguyên vùng từ tiêu đề "Tra cứu thông tin tờ khai hải quan" tới hết
"Thông tin người kiểm tra" (kể cả phần tràn xuống dưới màn hình)
-> đọc "Ngày thông quan": trống là CHƯA THÔNG QUAN, báo đỏ ngay trên màn hình và trong Word.
"""
import argparse
import base64
import csv
import datetime as dt
import io
import json
import os
import re
import sys
import time
import unicodedata

URL_MAC_DINH = "https://www.customs.gov.vn/index.jsp?pageId=136&cid=93"
THU_MUC = os.path.dirname(os.path.abspath(__file__))

DO = "\033[91m"
XANH = "\033[92m"
VANG = "\033[93m"
HET = "\033[0m"


# ---------------------------------------------------------------- tiện ích chữ
def bo_dau(s):
    s = unicodedata.normalize("NFD", str(s or "")).replace("đ", "d").replace("Đ", "D")
    return "".join(c for c in s if unicodedata.category(c) != "Mn").lower().strip()


def chu_so(v, do_dai=None):
    """Ô Excel -> chuỗi số. Excel hay làm mất số 0 đầu của CCCD (075... -> 75...)."""
    if v is None:
        return ""
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    s = str(v).strip()
    if re.fullmatch(r"\d+\.0", s):
        s = s[:-2]
    if do_dai and s.isdigit() and len(s) == do_dai - 1:
        s = "0" + s
    return s


def so_tien(s):
    s = (s or "").strip().replace(",", "").replace(".", "").replace(" ", "")
    return int(s) if re.fullmatch(r"-?\d+", s) else None


# ------------------------------------------------------------- đọc danh sách
COT = {
    "tk": ("so to khai", "to khai", "so tk", "tk", "to khai thong quan", "so to khai hai quan"),
    "dn": ("ma doanh nghiep", "ma dn", "mst", "ma so thue", "ma don vi"),
    "cmt": ("so chung minh thu", "chung minh thu", "cmt", "cmnd", "cccd", "so cccd", "so cmnd"),
    "ghichu": ("ghi chu", "khach hang", "ten khach hang", "ten kh", "doi tac"),
    "hd": ("so hop dong", "hop dong", "so hd"),
    "inv": ("so invoice", "invoice", "so hoa don", "hoa don"),
}
# cột có chữ "tờ khai" nhưng không phải số tờ khai (vd "SỐ TIỀN TỜ KHAI")
KHONG_PHAI_TK = re.compile(r"tien|gia tri|ngay|tri gia")


def _nhan_cot(tieu_de):
    t = bo_dau(tieu_de).replace("_", " ").replace(".", " ")
    t = re.sub(r"\s+", " ", t).strip()
    if not t:
        return None
    for k, ds in COT.items():
        if t in ds:
            return k
    for k, ds in COT.items():
        if any(len(d) > 3 and d in t for d in ds):
            if k == "tk" and KHONG_PHAI_TK.search(t):
                continue
            if k in ("hd", "inv") and re.search(r"tien|gia tri|ngay", t):
                continue
            return k
    return None


def doc_danh_sach(duong_dan, sheet=None, dn_chung="", cmt_chung=""):
    """Excel (.xlsx) hoặc CSV. Tự tìm dòng tiêu đề có cột Số tờ khai / Tờ khai thông quan
    (bảng kê giải ngân có vài dòng tên công ty ở trên). Ô gộp nhiều dòng: chỉ dòng đầu có số,
    các dòng sau trống thì bỏ; tờ khai lặp lại thì gộp, ghi chú nối số HĐ / invoice.
    dn_chung / cmt_chung: MST, CCCD dùng cho các dòng không có cột / ô trống."""
    if duong_dan.lower().endswith((".xlsx", ".xlsm")):
        import openpyxl
        wb = openpyxl.load_workbook(duong_dan, data_only=True, read_only=True)
        ws = wb[sheet] if sheet else wb.active
        dong = [list(r) for r in ws.iter_rows(values_only=True)]
    else:
        with open(duong_dan, encoding="utf-8-sig", newline="") as f:
            dong = list(csv.reader(f))
    for i, r in enumerate(dong[:30]):
        ma = [_nhan_cot(c) if c is not None else None for c in r]
        if "tk" in ma:
            break
    else:
        raise SystemExit("Không thấy cột 'Số tờ khai' / 'Tờ khai thông quan' trong 30 dòng đầu của " + duong_dan)
    # mỗi loại chỉ lấy cột đầu tiên
    da = set()
    for j, k in enumerate(ma):
        if k in da:
            ma[j] = None
        elif k:
            da.add(k)
    theo_tk = {}
    for r in dong[i + 1:]:
        d = {k: "" for k in COT}
        for j, k in enumerate(ma):
            if k and j < len(r) and r[j] is not None:
                d[k] = chu_so(r[j], 12 if k == "cmt" else None) if k in ("tk", "dn", "cmt") else str(r[j]).strip()
        tk = re.sub(r"[\s.]", "", d["tk"])
        if not re.fullmatch(r"\d{9,15}", tk):  # bỏ dòng trống, dòng tổng, "#####"
            continue
        d["tk"] = tk
        d["dn"] = d["dn"] or dn_chung
        d["cmt"] = d["cmt"] or cmt_chung
        if tk in theo_tk:
            cu = theo_tk[tk]
            for k in ("hd", "inv"):
                if d[k] and d[k] not in cu[k].split(", "):
                    cu[k] = ", ".join(x for x in (cu[k], d[k]) if x)
            continue
        theo_tk[tk] = d
    kq = list(theo_tk.values())
    for d in kq:
        phan = [d["ghichu"]] if d["ghichu"] else []
        if d["hd"]:
            phan.append("HĐ " + d["hd"])
        if d["inv"]:
            phan.append("Invoice " + d["inv"])
        d["ghichu"] = " — ".join(phan)
    return kq


# ------------------------------------------------------------ phân tích kết quả
NHAN = {
    "ma_hai_quan": "Mã hải quan",
    "ten_hai_quan": "Tên hải quan",
    "ma_loai_hinh": "Mã loại hình",
    "ten_loai_hinh": "Tên loại hình",
    "so_to_khai": "Số tờ khai",
    "ngay_dang_ky": "Ngày đăng ký",
    "ma_don_vi": "Mã đơn vị",
    "ngay_thong_quan": "Ngày thông quan",
    "ngay_qua_kvgs": "Ngày qua khu vực giám sát",
    "ten_luong": "Tên luồng",
}
NGAY = re.compile(r"\d{1,2}[-/.]\d{1,2}[-/.]\d{4}")


def _gia_tri(text, nhan):
    """Giá trị nằm sau nhãn trên cùng dòng (innerText của bảng: 'Nhãn<TAB>giá trị').
    Lấy lần xuất hiện cuối có giá trị: dòng 'Số tờ khai:' của form ở trên không có giá trị."""
    gt = None
    for m in re.finditer(r"^[ \t]*" + re.escape(nhan) + r"[ \t]*:?[ \t]*([^\n]*)$", text, re.M | re.I):
        v = m.group(1).strip()
        if v:
            gt = v
        elif gt is None:
            gt = ""
    return gt


def phan_tich(text, tk_nhap="", dn_nhap=""):
    """Đọc chữ trên trang kết quả -> dict + danh sách cảnh báo. Hàm thuần, có test."""
    text = (text or "").replace("\r", "").replace("\xa0", " ")
    d = {k: (_gia_tri(text, v) or "") for k, v in NHAN.items()}
    m = re.search(r"Trạng thái xử lý\s*:\s*([^\n]*)", text, re.I)
    d["trang_thai"] = m.group(1).strip() if m else ""
    m = re.search(r"Công chức kiểm tra hồ sơ\s*:\s*([^\n]*)", text, re.I)
    d["cong_chuc_ho_so"] = m.group(1).strip() if m else ""
    m = re.search(r"Thời gian hiển thị\s*:\s*([^\n]*)", text, re.I)
    d["thoi_gian_hien_thi"] = m.group(1).strip() if m else ""

    # bảng thuế: "Thuế giá trị gia tăng<TAB>5,317,995<TAB>5,317,995<TAB>0"
    thue = []
    for ln in text.split("\n"):
        o = [c.strip() for c in re.split(r"\t+", ln) if c.strip()]
        if len(o) >= 4 and all(so_tien(x) is not None for x in o[-3:]) and not re.search(r"\d", o[-4]):
            thue.append({"sac_thue": o[-4], "phai_nop": so_tien(o[-3]), "da_nop": so_tien(o[-2]), "con_lai": so_tien(o[-1])})
    d["thue"] = thue
    d["con_lai"] = sum(t["con_lai"] for t in thue)

    d["thong_quan"] = bool(NGAY.search(d["ngay_thong_quan"]))
    canh_bao = []
    if not d["thong_quan"]:
        canh_bao.append("CHƯA THÔNG QUAN (Ngày thông quan trống)")
    if d["thong_quan"] and not NGAY.search(d["ngay_qua_kvgs"]):
        canh_bao.append("Chưa qua khu vực giám sát")
    if d["con_lai"] > 0:
        canh_bao.append("Còn nợ thuế {:,} đ".format(d["con_lai"]))
    if tk_nhap and d["so_to_khai"] and re.sub(r"\D", "", d["so_to_khai"]) != re.sub(r"\D", "", tk_nhap):
        canh_bao.append("Số tờ khai trên kết quả ({}) khác số đã nhập".format(d["so_to_khai"]))
    if dn_nhap and d["ma_don_vi"] and d["ma_don_vi"].strip() != dn_nhap.strip():
        canh_bao.append("Mã đơn vị trên kết quả ({}) khác mã DN đã nhập".format(d["ma_don_vi"]))
    if "luồng đỏ" in d["ten_luong"].lower():
        canh_bao.append("Luồng Đỏ")
    d["canh_bao"] = canh_bao
    return d


def loai_thong_bao(msg):
    """Phân loại thông báo (alert / chữ lỗi trên trang) sau khi bấm Lấy thông tin."""
    t = bo_dau(msg)
    if re.search(r"captcha|ma xac (nhan|thuc)|ma kiem tra|ma bao mat|ma an toan", t):
        return "captcha"
    if re.search(r"khong tim thay|khong co (du lieu|thong tin|ket qua)|khong ton tai|chua co thong tin|khong hop le", t):
        return "khong_thay"
    return "khac"


# ------------------------------------------------------------------- captcha
def sach_captcha(s, do_dai=(4, 6)):
    s = re.sub(r"[^0-9a-zA-Z]", "", s or "").lower()
    return s if do_dai[0] <= len(s) <= do_dai[1] else ""


def phong_to(png, he_so=3):
    try:
        from PIL import Image
        im = Image.open(io.BytesIO(png)).convert("RGB")
        im = im.resize((im.width * he_so, im.height * he_so), Image.LANCZOS)
        b = io.BytesIO()
        im.save(b, "PNG")
        return b.getvalue()
    except Exception:
        return png


class GiaiCaptcha:
    def __init__(self, che_do="auto", gemini_key="", gemini_model="gemini-2.5-flash", hien_trinh_duyet=True):
        self.che_do = che_do
        self.key = gemini_key
        self.model = gemini_model
        self.tay = hien_trinh_duyet
        self._ocr = None
        self._ocr_loi = False

    def ddddocr(self, png):
        if self._ocr_loi:
            return ""
        if self._ocr is None:
            try:
                import ddddocr
                try:
                    self._ocr = ddddocr.DdddOcr(show_ad=False)
                except TypeError:
                    self._ocr = ddddocr.DdddOcr()
            except Exception:
                self._ocr_loi = True
                return ""
        try:
            return sach_captcha(self._ocr.classification(png))
        except Exception:
            return ""

    def gemini(self, png):
        if not self.key:
            return ""
        import requests
        url = "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent".format(self.model)
        body = {
            "contents": [{"parts": [
                {"text": "This image is a website captcha of about 5 characters (lowercase letters and/or digits). "
                         "Reply with only those characters, no spaces, no explanation."},
                {"inline_data": {"mime_type": "image/png", "data": base64.b64encode(phong_to(png)).decode()}},
            ]}],
            "generationConfig": {"temperature": 0},
        }
        try:
            r = requests.post(url, json=body, headers={"x-goog-api-key": self.key}, timeout=30)
            if r.status_code != 200:
                print(VANG + "  Gemini lỗi {}: {}".format(r.status_code, r.text[:200]) + HET)
                return ""
            return sach_captcha(doc_tra_loi_gemini(r.json()))
        except Exception as e:
            print(VANG + "  Gemini lỗi: {}".format(e) + HET)
            return ""

    def go_tay(self):
        if not self.tay:
            return ""
        try:
            return sach_captcha(input("  >> Nhìn captcha trên trình duyệt rồi gõ vào đây + Enter: "), (1, 10))
        except EOFError:
            return ""

    def __call__(self, png, lan):
        """lan: lần thử thứ mấy (0,1,...). Trả (chuỗi, nguồn)."""
        thu_tu = {
            "auto": ["ddddocr", "gemini", "tay"],
            "ddddocr": ["ddddocr", "tay"],
            "gemini": ["gemini", "tay"],
            "tay": ["tay"],
        }.get(self.che_do, ["tay"])
        # thử lại nhiều lần mà OCR offline vẫn sai thì chuyển Gemini sớm
        if self.che_do == "auto" and lan >= 2 and self.key:
            thu_tu = ["gemini", "ddddocr", "tay"]
        for nguon in thu_tu:
            s = {"ddddocr": self.ddddocr, "gemini": self.gemini}.get(nguon, lambda _p: self.go_tay())(png)
            if s:
                return s, nguon
        return "", ""


def doc_tra_loi_gemini(j):
    try:
        return "".join(p.get("text", "") for p in j["candidates"][0]["content"]["parts"])
    except (KeyError, IndexError, TypeError):
        return ""


# ------------------------------------------------------------------ trình duyệt
JS_TIM_CAPTCHA = r"""
() => {
  const inp = [...document.querySelectorAll('input')].find(i => /captcha|mã xác|ma xac/i.test((i.placeholder||'') + ' ' + (i.name||'') + ' ' + (i.id||'')));
  if (!inp) return null;
  let el = inp, img = null;
  for (let k = 0; k < 4 && el && !img; k++) {
    el = el.parentElement;
    if (!el) break;
    img = el.querySelector('img, canvas');
  }
  if (!img) img = [...document.querySelectorAll('img, canvas')].find(x => /captcha/i.test((x.src||'') + (x.id||'') + (x.className||'')));
  if (!img) return null;
  img.setAttribute('data-hq', 'captcha-img');
  inp.setAttribute('data-hq', 'captcha-input');
  // nút làm mới: nút gần ảnh captcha nhất (không phải nút Lấy thông tin)
  const box = img.getBoundingClientRect();
  let best = null, dmin = 1e9;
  for (const b of document.querySelectorAll('button, a, input[type=button], i, span.fa, .btn')) {
    if (/lấy thông tin/i.test(b.innerText || b.value || '')) continue;
    const r = b.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const d = Math.abs(r.left - box.right) + Math.abs((r.top + r.bottom) / 2 - (box.top + box.bottom) / 2);
    if (r.left >= box.right - 2 && d < dmin && d < 120) { dmin = d; best = b; }
  }
  if (best) best.setAttribute('data-hq', 'captcha-refresh');
  return true;
}
"""

# Vùng chụp = từ tiêu đề "Tra cứu thông tin tờ khai hải quan" tới hết khối kết quả
# (dòng "Thời gian hiển thị" / "Thông tin người kiểm tra"), bề ngang theo cột nội dung.
JS_VUNG_CHUP = r"""
() => {
  const tim = (re, cuoi) => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n, kq = null;
    while ((n = w.nextNode())) {
      if (re.test(n.nodeValue) && n.parentElement && n.parentElement.getClientRects().length) {
        kq = n.parentElement; if (!cuoi) return kq;
      }
    }
    return kq;
  };
  const dau = tim(/Tra cứu thông tin tờ khai/i) || tim(/THÔNG TIN TỜ KHAI/i);
  const ket = tim(/Thời gian hiển thị/i, true) || tim(/Công chức kiểm tra hàng/i, true)
           || tim(/THÔNG TIN NGƯỜI KIỂM TRA/i, true) || tim(/Tên luồng/i, true);
  if (!dau || !ket) return null;
  // tổ tiên chung nhỏ nhất -> bề ngang khối nội dung
  const cha = new Set(); for (let e = dau; e; e = e.parentElement) cha.add(e);
  let chung = ket; while (chung && !cha.has(chung)) chung = chung.parentElement;
  // phần tử khối (td / table / div) bao dòng cuối để lấy mép dưới cả khung
  let khoiCuoi = ket;
  for (let e = ket; e && e !== chung; e = e.parentElement) {
    if (/^(TABLE|DIV|SECTION|FIELDSET)$/.test(e.tagName)) { khoiCuoi = e; break; }
  }
  const sx = window.scrollX, sy = window.scrollY;
  const rc = (chung || document.body).getBoundingClientRect();
  const rd = dau.getBoundingClientRect(), rk = khoiCuoi.getBoundingClientRect();
  const pad = 10;
  const x = Math.max(0, rc.left + sx - pad), y = Math.max(0, rd.top + sy - pad);
  return { x, y, width: Math.min(rc.width + 2 * pad, document.documentElement.scrollWidth - x),
           height: Math.max(rk.bottom, rd.bottom) + sy + pad - y };
}
"""


def mo_trinh_duyet(pw, trinh_duyet="auto", an=False, duong_dan=None):
    chromium = pw.chromium
    if duong_dan:
        return chromium.launch(headless=an, executable_path=duong_dan)
    kenh = {"edge": ["msedge"], "chrome": ["chrome"], "chromium": [None]}.get(trinh_duyet, ["msedge", "chrome", None])
    loi = None
    for k in kenh:
        try:
            return chromium.launch(headless=an, channel=k) if k else chromium.launch(headless=an)
        except Exception as e:
            loi = e
    raise SystemExit("Không mở được trình duyệt (Edge/Chrome): {}".format(loi))


def dien(page, placeholder, gia_tri):
    o = page.get_by_placeholder(placeholder, exact=False).first
    if o.count() == 0:
        return False
    o.fill(gia_tri or "")
    return True


def tra_cuu_mot(page, dong, giai, url, so_lan=6, cho=20, log=print):
    """Trả dict: trang_thai in {ok, khong_thay, loi}, png (bytes), text, du_lieu, ghi_chu."""
    thong_bao = []
    page.on("dialog", lambda d: (thong_bao.append(d.message), d.accept()))
    ghi_chu = ""
    for lan in range(so_lan):
        thong_bao.clear()
        page.goto(url, wait_until="domcontentloaded", timeout=60000)
        page.get_by_placeholder("Số tờ khai").first.wait_for(timeout=30000)
        dien(page, "Số tờ khai", dong["tk"])
        dien(page, "Mã doanh nghiệp", dong.get("dn", ""))
        dien(page, "Số chứng minh", dong.get("cmt", ""))

        if not page.evaluate(JS_TIM_CAPTCHA):
            return {"trang_thai": "loi", "ghi_chu": "Không tìm thấy ô/ảnh captcha trên trang"}
        anh = page.locator("[data-hq=captcha-img]")
        try:
            page.wait_for_function(
                "() => { const i = document.querySelector('[data-hq=captcha-img]'); return !i || i.tagName !== 'IMG' || (i.complete && i.naturalWidth > 0); }",
                timeout=10000)
        except Exception:
            pass
        ma, nguon = giai(anh.screenshot(), lan)
        if not ma:
            ghi_chu = "Không đọc được captcha"
            continue
        log("  captcha [{}]: {}".format(nguon, ma))
        page.locator("[data-hq=captcha-input]").fill(ma)

        truoc = page.inner_text("body")
        page.get_by_text("Lấy thông tin", exact=False).last.click()

        het = time.time() + cho
        kq = None
        while time.time() < het:
            page.wait_for_timeout(400)
            if thong_bao:
                kq = loai_thong_bao(" ".join(thong_bao))
                ghi_chu = " ".join(thong_bao)
                break
            try:
                sau = page.inner_text("body")
            except Exception:
                continue  # trang đang tải lại
            if re.search(r"Ngày thông quan|Mã hải quan", sau, re.I) and re.search(r"Thời gian hiển thị|Tên luồng", sau, re.I):
                page.wait_for_timeout(600)  # để bảng vẽ xong
                kq = "ok"
                break
            moi = sau.replace(truoc, "") if truoc in sau else sau
            for ln in moi.split("\n"):
                if ln.strip() and ln not in truoc and loai_thong_bao(ln) != "khac":
                    kq = loai_thong_bao(ln)
                    ghi_chu = ln.strip()
                    break
            if kq:
                break
        if kq == "ok":
            text = page.inner_text("body")
            vung = page.evaluate(JS_VUNG_CHUP)
            if vung and vung["width"] > 50 and vung["height"] > 50:
                png = page.screenshot(full_page=True, clip=vung)
            else:
                png = page.screenshot(full_page=True)
            du_lieu = phan_tich(text, dong["tk"], dong.get("dn", ""))
            return {"trang_thai": "ok", "png": png, "text": text, "du_lieu": du_lieu}
        if kq == "khong_thay":
            png = page.screenshot(full_page=True)
            return {"trang_thai": "khong_thay", "png": png, "ghi_chu": ghi_chu or "Không tìm thấy tờ khai"}
        if kq == "captcha":
            log(VANG + "  captcha sai, thử lại ({}/{})".format(lan + 1, so_lan) + HET)
            continue
        log(VANG + "  không thấy kết quả sau {}s ({}), thử lại".format(cho, ghi_chu or "không có thông báo") + HET)
    return {"trang_thai": "loi", "ghi_chu": ghi_chu or "Hết số lần thử"}


# ---------------------------------------------------------------------- Word
def _font(run, co=13, dam=False, mau=None):
    from docx.shared import Pt, RGBColor
    from docx.oxml.ns import qn
    run.font.name = "Times New Roman"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
    run.font.size = Pt(co)
    run.bold = dam
    if mau:
        run.font.color.rgb = RGBColor.from_string(mau)


def _to_nen(cell, mau):
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    tc = cell._element.get_or_add_tcPr()
    sh = OxmlElement("w:shd")
    sh.set(qn("w:val"), "clear")
    sh.set(qn("w:color"), "auto")
    sh.set(qn("w:fill"), mau)
    tc.append(sh)


def ghi_word(ket_qua, duong_dan):
    from docx import Document
    from docx.enum.section import WD_ORIENT  # noqa: F401
    from docx.enum.table import WD_TABLE_ALIGNMENT
    from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
    from docx.shared import Cm, Inches, Pt
    from docx.oxml.ns import qn

    doc = Document()
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.top_margin = sec.bottom_margin = Inches(0.7)
    sec.left_margin = sec.right_margin = Inches(0.8)
    st = doc.styles["Normal"]
    st.font.name = "Times New Roman"
    st.element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
    st.font.size = Pt(13)
    pf = st.paragraph_format
    pf.space_before = Pt(6)
    pf.space_after = Pt(6)
    pf.line_spacing = 1.2
    pf.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

    def doan(chu="", dam=False, mau=None, co=13, giua=False):
        p = doc.add_paragraph()
        if giua:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        if chu:
            _font(p.add_run(chu), co, dam, mau)
        return p

    doan("KẾT QUẢ TRA CỨU TỜ KHAI HẢI QUAN", True, co=14, giua=True)
    doan("Nguồn: customs.gov.vn — Tra cứu thông tin tờ khai hải quan. Thời điểm tra cứu: "
         + dt.datetime.now().strftime("%d/%m/%Y %H:%M"), giua=True)

    chua = [k for k in ket_qua if not k.get("du_lieu", {}).get("thong_quan")]
    if chua:
        doan("LƯU Ý: {}/{} tờ khai CHƯA THÔNG QUAN hoặc không tra được: {}".format(
            len(chua), len(ket_qua), ", ".join(k["dong"]["tk"] for k in chua)), True, "C00000")

    # bảng tổng hợp
    tieu_de = ["STT", "Số tờ khai", "Mã DN", "Ngày đăng ký", "Ngày thông quan", "Luồng", "Ghi chú"]
    bang = doc.add_table(rows=1, cols=len(tieu_de))
    bang.style = "Table Grid"
    bang.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, t in enumerate(tieu_de):
        c = bang.rows[0].cells[i]
        c.text = ""
        _font(c.paragraphs[0].add_run(t), 11, True)
        c.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
        _to_nen(c, "D9E2F3")
    for i, k in enumerate(ket_qua, 1):
        d = k.get("du_lieu", {})
        ghi = "; ".join(d.get("canh_bao", [])) if k["trang_thai"] == "ok" else k.get("ghi_chu", "Không tra được")
        hang = [str(i), k["dong"]["tk"], k["dong"].get("dn", ""), d.get("ngay_dang_ky", ""),
                d.get("ngay_thong_quan", "") or "CHƯA THÔNG QUAN", d.get("ten_luong", ""), ghi or "Đã thông quan"]
        if k["trang_thai"] != "ok":
            hang[4] = "—"
        cells = bang.add_row().cells
        for j, v in enumerate(hang):
            cells[j].text = ""
            p = cells[j].paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT if j == 6 else WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_before = p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.line_spacing = 1.0
            xau = not d.get("thong_quan")
            _font(p.add_run(v), 11, xau and j in (4, 6), "C00000" if xau and j in (4, 6) else None)
            if xau:
                _to_nen(cells[j], "FDE9E7")

    rong = sec.page_width - sec.left_margin - sec.right_margin
    for i, k in enumerate(ket_qua, 1):
        p = doc.add_paragraph()
        p.add_run().add_break(WD_BREAK.PAGE)
        dong = k["dong"]
        d = k.get("du_lieu", {})
        doan("{}. Tờ khai số {}{}".format(i, dong["tk"], " — " + dong["ghichu"] if dong.get("ghichu") else ""), True)
        if k["trang_thai"] != "ok":
            doan("KHÔNG TRA ĐƯỢC: " + k.get("ghi_chu", ""), True, "C00000")
        elif d.get("thong_quan"):
            doan("Đã thông quan ngày {}{}".format(
                d["ngay_thong_quan"], " — " + d["ten_luong"] if d.get("ten_luong") else ""), True, "00703C")
        else:
            doan("CHƯA THÔNG QUAN — ô Ngày thông quan trống. Cần kiểm tra lại với khách hàng.", True, "C00000")
        for cb in d.get("canh_bao", []):
            if not cb.startswith("CHƯA THÔNG QUAN"):
                doan("Lưu ý: " + cb, False, "C00000")
        if k.get("png"):
            pa = doc.add_paragraph()
            pa.alignment = WD_ALIGN_PARAGRAPH.CENTER
            pa.paragraph_format.line_spacing = 1.0
            pa.add_run().add_picture(io.BytesIO(k["png"]), width=rong)
    doc.save(duong_dan)


def ghi_excel(ket_qua, duong_dan):
    import openpyxl
    from openpyxl.styles import Font, PatternFill
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "TongHop"
    cot = ["Số tờ khai", "Mã DN", "Ghi chú KH", "Kết quả", "Ngày đăng ký", "Ngày thông quan",
           "Ngày qua KVGS", "Luồng", "Loại hình", "Hải quan", "Trạng thái xử lý", "Còn nợ thuế", "Cảnh báo", "Ảnh"]
    ws.append(cot)
    for c in ws[1]:
        c.font = Font(bold=True)
    do = PatternFill("solid", fgColor="FDE9E7")
    for k in ket_qua:
        d = k.get("du_lieu", {})
        ws.append([k["dong"]["tk"], k["dong"].get("dn", ""), k["dong"].get("ghichu", ""),
                   {"ok": "Đã thông quan" if d.get("thong_quan") else "CHƯA THÔNG QUAN",
                    "khong_thay": "Không tìm thấy"}.get(k["trang_thai"], "Lỗi"),
                   d.get("ngay_dang_ky", ""), d.get("ngay_thong_quan", ""), d.get("ngay_qua_kvgs", ""),
                   d.get("ten_luong", ""), d.get("ma_loai_hinh", ""), d.get("ten_hai_quan", ""),
                   d.get("trang_thai", ""), d.get("con_lai", 0) if d else "",
                   "; ".join(d.get("canh_bao", [])) or k.get("ghi_chu", ""), k.get("anh", "")])
        if not d.get("thong_quan"):
            for c in ws[ws.max_row]:
                c.fill = do
    for col, w in zip("ABCDEFGHIJKLMN", [16, 14, 22, 18, 13, 20, 20, 12, 9, 26, 20, 12, 40, 30]):
        ws.column_dimensions[col].width = w
    wb.save(duong_dan)


# ---------------------------------------------------------------------- chạy
def doc_cau_hinh():
    p = os.path.join(THU_MUC, "config.json")
    if os.path.exists(p):
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    return {}


def chay(ds, url=URL_MAC_DINH, thu_muc_ra=None, giai=None, trinh_duyet="auto", an=False,
         duong_dan_trinh_duyet=None, so_lan=6, cho=20, log=print):
    from playwright.sync_api import sync_playwright
    thu_muc_ra = thu_muc_ra or os.path.join(THU_MUC, "ket_qua", dt.datetime.now().strftime("%Y%m%d_%H%M%S"))
    os.makedirs(thu_muc_ra, exist_ok=True)
    ket_qua = []
    with sync_playwright() as pw:
        br = mo_trinh_duyet(pw, trinh_duyet, an, duong_dan_trinh_duyet)
        ctx = br.new_context(viewport={"width": 1366, "height": 768}, locale="vi-VN")
        for i, dong in enumerate(ds, 1):
            log("[{}/{}] Tờ khai {} (DN {})".format(i, len(ds), dong["tk"], dong.get("dn") or "-"))
            page = ctx.new_page()
            try:
                k = tra_cuu_mot(page, dong, giai, url, so_lan, cho, log)
            except Exception as e:
                k = {"trang_thai": "loi", "ghi_chu": "Lỗi: {}".format(str(e).splitlines()[0][:200])}
            finally:
                page.close()
            k["dong"] = dong
            if k.get("png"):
                ten = "{:02d}_{}.png".format(i, re.sub(r"[^\w-]", "", dong["tk"]))
                with open(os.path.join(thu_muc_ra, ten), "wb") as f:
                    f.write(k["png"])
                k["anh"] = ten
            d = k.get("du_lieu", {})
            if k["trang_thai"] == "ok" and d.get("thong_quan"):
                log(XANH + "  ✓ Đã thông quan {} — {}".format(d["ngay_thong_quan"], d.get("ten_luong", "")) + HET)
                for cb in d["canh_bao"]:
                    log(DO + "  ! " + cb + HET)
            elif k["trang_thai"] == "ok":
                log(DO + "  !!! CHƯA THÔNG QUAN — tờ khai {} (Ngày thông quan trống)".format(dong["tk"]) + HET)
                for cb in d["canh_bao"][1:]:
                    log(DO + "  ! " + cb + HET)
            else:
                log(DO + "  !!! KHÔNG TRA ĐƯỢC: {}".format(k.get("ghi_chu", "")) + HET)
            ket_qua.append(k)
        br.close()

    ngay = dt.datetime.now().strftime("%Y%m%d_%H%M")
    word = os.path.join(thu_muc_ra, "KetQua_ToKhaiHQ_{}.docx".format(ngay))
    ghi_word(ket_qua, word)
    excel = os.path.join(thu_muc_ra, "TongHop_ToKhaiHQ_{}.xlsx".format(ngay))
    ghi_excel(ket_qua, excel)

    chua = [k for k in ket_qua if not k.get("du_lieu", {}).get("thong_quan")]
    log("")
    log("Xong {} tờ khai. Word: {}".format(len(ket_qua), word))
    if chua:
        log(DO + "CẦN NOTE: {} tờ khai chưa thông quan / không tra được:".format(len(chua)) + HET)
        for k in chua:
            log(DO + "  - {}: {}".format(k["dong"]["tk"], "CHƯA THÔNG QUAN" if k["trang_thai"] == "ok" else k.get("ghi_chu", "")) + HET)
    return {"ket_qua": ket_qua, "word": word, "excel": excel, "thu_muc": thu_muc_ra}


def main(argv=None):
    if os.name == "nt":
        os.system("")  # bật màu ANSI trong cmd
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except Exception:
            pass
    ap = argparse.ArgumentParser(description="Tra cứu tờ khai hải quan, chụp màn hình, xuất Word")
    ap.add_argument("danh_sach", nargs="?", help="File Excel/CSV: cột Số tờ khai, Mã doanh nghiệp, Số CMT/CCCD, Ghi chú")
    ap.add_argument("--tk", help="Tra 1 tờ khai")
    ap.add_argument("--dn", "--mst", default="", help="Mã DN / MST — dùng chung cho mọi tờ khai không có cột MST")
    ap.add_argument("--cmt", "--cccd", default="", help="Số CMT/CCCD — dùng chung cho mọi tờ khai không có cột CCCD")
    ap.add_argument("--sheet", default=None, help="Tên sheet (mặc định sheet đang mở)")
    ap.add_argument("--captcha", default=None, choices=["auto", "ddddocr", "gemini", "tay"],
                    help="Cách giải captcha (mặc định auto: ddddocr -> Gemini -> gõ tay)")
    ap.add_argument("--gemini-key", default=None, help="API key Gemini (hoặc biến môi trường GEMINI_API_KEY / config.json)")
    ap.add_argument("--gemini-model", default=None)
    ap.add_argument("--trinh-duyet", default="auto", choices=["auto", "edge", "chrome", "chromium"])
    ap.add_argument("--an", action="store_true", help="Chạy ẩn trình duyệt (không gõ tay captcha được)")
    ap.add_argument("--ra", help="Thư mục kết quả")
    ap.add_argument("--url", default=None, help=argparse.SUPPRESS)
    a = ap.parse_args(argv)

    cfg = doc_cau_hinh()
    a.dn = a.dn or ""
    if a.danh_sach and not a.an and not (a.dn or cfg.get("mst")):
        try:
            a.dn = input("MST / Mã doanh nghiệp (dùng chung cả danh sách, Enter để bỏ qua): ").strip()
            a.cmt = a.cmt or input("Số CCCD / CMT (Enter để bỏ qua): ").strip()
        except EOFError:
            pass
    if a.tk:
        ds = [{"tk": a.tk.strip(), "dn": a.dn.strip(), "cmt": a.cmt.strip(), "ghichu": ""}]
    elif a.danh_sach:
        ds = doc_danh_sach(a.danh_sach, a.sheet, a.dn.strip() or cfg.get("mst", ""), a.cmt.strip() or cfg.get("cccd", ""))
    else:
        ap.print_help()
        return 2
    if not ds:
        print("Danh sách trống.")
        return 2
    key = a.gemini_key or os.environ.get("GEMINI_API_KEY") or cfg.get("gemini_api_key", "")
    giai = GiaiCaptcha(a.captcha or cfg.get("captcha", "auto"), key,
                       a.gemini_model or cfg.get("gemini_model", "gemini-2.5-flash"), not a.an)
    kq = chay(ds, a.url or cfg.get("url", URL_MAC_DINH), a.ra, giai, a.trinh_duyet, a.an)
    if os.name == "nt":
        try:
            os.startfile(kq["word"])
        except Exception:
            pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
