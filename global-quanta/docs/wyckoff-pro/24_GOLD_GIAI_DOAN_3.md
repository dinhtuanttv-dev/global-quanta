# 24 · Bộ nhãn chuẩn giai đoạn 3 (wp0s3) cho kiểm định ngoài mẫu WY-r2

Ngày 04/12/2026. Người dùng chọn "chọn 1": kiểm định WY-r2 dùng **mã mới hoàn toàn, chưa từng dán nhãn**.

## 1. Vì sao cần bộ này

- WY-r1 (tệp 18) đã dùng phần ngoài mẫu của 30 mã giai đoạn 1–2. Phần đó **đã bị nhìn**, nên không dùng lại để kiểm engine mới.
- G3 (wy-pro-1.1) chỉ được tinh chỉnh trên giai đoạn 1–2. Giai đoạn 3 chỉ dùng **một lần**, để chạy WY-r2.

## 2. Cách chọn mã (cố định trước khi xem dữ liệu)

- **15 mã VN30** chưa dùng ở giai đoạn 1–2: BCM, BVH, CTG, GVR, HDB, LPB, PLX, POW, SAB, SHB, SSB, TPB, VIB, VJC, VRE.
- **5 mã ngoài VN30**, mỗi mã một ngành khác: NLG (bất động sản), HCM (chứng khoán), DCM (phân bón), VHC (thuỷ sản), PC1 (xây lắp điện).
- Không mã nào trùng giai đoạn 1–2 (có test kiểm).

## 3. Cách làm

**Dữ liệu:** lịch sử Gateway, giá điều chỉnh, tới 04/12/2026. Lịch sử bắt đầu từ 2013, hoặc từ ngày niêm yết nếu muộn hơn (ví dụ BCM 2018, SSB 2021).

1. **Không dùng bản nháp engine.** Khác giai đoạn 1–2, nhãn được viết từ:
   - đỉnh/đáy zigzag theo % (Tuần 11%, Ngày 10%);
   - tỉ lệ khối lượng so với trung vị 50 nến.
   - Engine wy-pro (1.0 hay 1.1) **chưa chạy** trên 20 mã này.
2. **Quy ước và tiêu chí** giống giai đoạn 1–2 (tệp 02 §3, 10 §3, 16), cùng resolver R1–R7 (tệp 12 §2):
   - `scripts/wyckoff-wp0-review/spec-s3.ts`
   - chạy bằng `resolve.ts --stage=3`
3. **Kiểm vi phạm:** `goldViolations` ra **0** trên 20 mã × 2 khung.
4. **Bổ sung G4** (R8–R13, tệp 20), chạy bằng `enrich-g4.ts --set=s3`. Bước này thêm PS/PSY, Creek/ICE, JAC, Test, LPS/LPSY và cấu trúc Tuần cha. Kết quả: 0 vi phạm, 364 thay đổi.
   - Nhật ký: `s3-rule-log.txt` (resolver) và `s3-g4-log.txt` (G4).

**Các ca phải sửa trong lúc gắn nhãn:**
- **Resolver báo "không có nến vượt mức".** Ca này được coi là dấu hiệu nhãn sai, không phải lỗi máy, nên đã gán lại nhãn:
  - CTG khung Tuần 2018–20: thành tích luỹ, đáy COVID là Spring.
  - NLG: tái tích luỹ thất bại đổi thành phân phối, UTAD 08/2025.
  - HCM khung Tuần 2022: thành tích luỹ, Spring 11/2022.
- **Cửa sổ ngày trôi ra ngoài cấu trúc.** Đã ghim cửa sổ "a..b" và ghi rõ mốc Phase B cho SHB, LPB, POW, SSB, TPB, VIB, VRE, BCM, VHC, PC1.

## 4. Kết quả, đã khoá

| Tệp | Phiên bản | Mã băm (sha256) |
|---|---|---|
| `gold/wp0s3.gold.json` | wp0s3-gold-ai-1 | `29406f3d94e04be0eac88953e50117296c06f4a3831ca98517f97d878551c477` |
| `gold/wp0s3.g4.gold.json` | wp0s3-gold-ai-2 | `8f1a7450a3f8e37dcb369560b9033f686f0cab7ca35f9a2c3fc7739add02b050` |

- **254 cấu trúc:** khung Ngày 102, khung Tuần 152.
- **Theo loại:**
  - phân phối 72, tái phân phối 38;
  - tích luỹ 61, tái tích luỹ 61;
  - chưa rõ phía 22.
- **Kết cục:** lên 109, xuống 110, còn mở 22, thất bại 13.
- **Độ tin:** thấp 166, trung bình 88.
- **Liên hệ Ngày ↔ Tuần:** 92/102 cấu trúc Ngày có cấu trúc Tuần cha. Trong số đã rõ phía, 76 cùng phía và 5 ngược phía, tức **94% cùng phía**. Giai đoạn 1–2 là 96%.

Cả hai mã băm được khoá **trước khi viết dòng code G3 nào**. Prereg WY-r2 sẽ ghi lại hai mã băm này.

## 5. Giới hạn (nói thẳng)

- **Chỉ một người gán nhãn (AI), chưa có kiểm mù.** Ở giai đoạn 1, kiểm mù GPT (T-006) từng tìm ra 7 lỗi nghiêm trọng.
- **166/254 cấu trúc có độ tin thấp.** Đánh giá trên bộ này có độ nhiễu lớn.
- **Nhãn nhìn cả kết cục** (biết giá đi đâu sau đó), giống giai đoạn 1–2. Đây là bản chất của nhãn chuẩn, không phải dự báo.
- **Mã mới niêm yết** (SSB, BCM) có ít cấu trúc khung Tuần.
- **Không sửa nhãn sau khi đã chạy engine.** Nếu WY-r2 lộ ra nhãn sai, chỉ ghi lại; không sửa rồi chạy lại.
