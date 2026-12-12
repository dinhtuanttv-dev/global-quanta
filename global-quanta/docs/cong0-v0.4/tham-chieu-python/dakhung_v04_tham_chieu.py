"""Tham chieu Python doc lap cho lop da khung Thang - Tuan - Ngay (Cong 0 v0.4, muc 7A).

Viet rieng, khong doc cong thuc Excel: tu gia OHLC cua Chuan_D1 va tham so CauHinh,
tu gop W1, MN, tinh MA, ATR Wilder, do doc, xu huong, huong khung va nhan dong thuan.

Quy uoc khong nhin truoc: tai phien t dung
  - Ngay: nen D1 t;
  - Tuan: tuan da dong gan nhat TRUOC tuan cua t;
  - Thang: thang da dong gan nhat TRUOC thang cua t.

Chay: python3 -I dakhung_v04_tham_chieu.py CongBo_Cong0_v0.4.xlsx
"""
import sys
import openpyxl
import pandas as pd

TANG, GIAM, NGANG = "TĂNG", "GIẢM", "NGANG"
CHUA_DU = "CHƯA ĐỦ DỮ LIỆU"


def doc_cau_hinh(wb):
    ws = wb["CauHinh"]
    ch = {}
    for r in range(5, ws.max_row + 1):
        k, v = ws.cell(r, 1).value, ws.cell(r, 2).value
        if isinstance(k, str) and k.isupper():
            ch[k] = v
    return ch


def doc_d1(wb):
    ws = wb["Chuan_D1"]
    rows = []
    for r in range(6, ws.max_row + 1):
        if ws.cell(r, 1).value is None:
            break
        rows.append([ws.cell(r, c).value for c in range(1, 7)])
    df = pd.DataFrame(rows, columns=["t", "ngay", "mo", "cao", "thap", "dong"])
    df["ngay"] = pd.to_datetime(df["ngay"])
    return df


def chi_bao(df, ma_n, atr_n, k, eps):
    """MA, ATR Wilder, do doc, xu huong, huong khung tren mot chuoi nen da sap xep."""
    n = len(df)
    c, h, l = df["dong"].tolist(), df["cao"].tolist(), df["thap"].tolist()
    tr = [h[0] - l[0]] + [max(h[i] - l[i], abs(h[i] - c[i - 1]), abs(l[i] - c[i - 1])) for i in range(1, n)]
    atr = [None] * n
    for i in range(n):
        if i == atr_n - 1:
            atr[i] = sum(tr[:atr_n]) / atr_n
        elif i >= atr_n:
            atr[i] = (atr[i - 1] * (atr_n - 1) + tr[i]) / atr_n
    ma = [None] * n
    for i in range(ma_n - 1, n):
        ma[i] = sum(c[i - ma_n + 1:i + 1]) / ma_n
    xh, huong = [None] * n, [None] * n
    for i in range(n):
        if i < k or ma[i] is None or atr[i] is None or ma[i - k] is None:
            continue
        s = (ma[i] - ma[i - k]) / k / atr[i]
        xh[i] = TANG if s > eps else (GIAM if s < -eps else NGANG)
        if xh[i] == TANG and c[i] > ma[i]:
            huong[i] = TANG
        elif xh[i] == GIAM and c[i] < ma[i]:
            huong[i] = GIAM
        else:
            huong[i] = NGANG
    out = df.copy()
    out["ma"], out["atr"], out["xu_huong"], out["huong"] = ma, atr, xh, huong
    return out


def gop(df, khoa):
    g = df.groupby(khoa, sort=True)
    out = pd.DataFrame({
        "mo": g["mo"].first(), "cao": g["cao"].max(), "thap": g["thap"].min(), "dong": g["dong"].last(),
    }).reset_index()
    return out


def nz(x):
    """NaN cua pandas thanh None."""
    return None if x is None or (isinstance(x, float) and x != x) else x


def nhan_dong_thuan(m, w, d):
    """Nhan theo quy tac muc 7A, viet bang dieu kien (khong tra bang)."""
    if m is None or w is None or d is None:
        return CHUA_DU
    if m == NGANG:
        return "THÁNG ĐI NGANG"
    tang = m == TANG
    nguoc = GIAM if tang else TANG
    if w == m:
        if d == m:
            return "ĐỒNG THUẬN TĂNG" if tang else "ĐỒNG THUẬN GIẢM"
        return "ĐIỀU CHỈNH TRONG XU HƯỚNG TĂNG" if tang else "HỒI TRONG XU HƯỚNG GIẢM"
    if w == nguoc:
        return "NGƯỢC KHUNG: TUẦN GIẢM, THÁNG TĂNG" if tang else "NGƯỢC KHUNG: TUẦN TĂNG, THÁNG GIẢM"
    return "TUẦN CHỮNG, THÁNG TĂNG" if tang else "TUẦN CHỮNG, THÁNG GIẢM"


def tinh(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    ch = doc_cau_hinh(wb)
    ma_n, atr_n, eps = ch["MA_N"], ch["ATR_N"], ch["SLOPE_EPS"]
    d1 = doc_d1(wb)
    d1["khoa_tuan"] = d1["ngay"] - pd.to_timedelta(d1["ngay"].dt.weekday, unit="D")
    d1["khoa_thang"] = d1["ngay"].dt.to_period("M").dt.to_timestamp()
    d1i = chi_bao(d1, ma_n, atr_n, ch["SLOPE_K_D1"], eps)
    w1 = chi_bao(gop(d1, "khoa_tuan"), ma_n, atr_n, ch["SLOPE_K_W1"], eps)
    mn = chi_bao(gop(d1, "khoa_thang"), ma_n, atr_n, ch["SLOPE_K_MN"], eps)
    w_map = dict(zip(w1["khoa_tuan"], w1["huong"]))
    m_map = dict(zip(mn["khoa_thang"], mn["huong"]))
    w_keys, m_keys = list(w1["khoa_tuan"]), list(mn["khoa_thang"])
    ket_qua = []
    for _, r in d1i.iterrows():
        truoc_w = [k for k in w_keys if k < r["khoa_tuan"]]
        truoc_m = [k for k in m_keys if k < r["khoa_thang"]]
        w = nz(w_map[truoc_w[-1]]) if truoc_w else None
        m = nz(m_map[truoc_m[-1]]) if truoc_m else None
        d = nz(r["huong"])
        ket_qua.append((int(r["t"]), d, w, m, nhan_dong_thuan(m, w, d)))
    return ket_qua


if __name__ == "__main__":
    kq = tinh(sys.argv[1])
    from collections import Counter
    print(Counter(x[4] for x in kq))
