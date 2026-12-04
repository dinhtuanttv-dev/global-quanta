# 19 · Vì sao hai bộ Wyckoff không giống sơ đồ chuẩn — G1 + G5 + thư viện cấu trúc mẫu

Ngày 04/12/2026. Rà soát chỉ đọc, sau đó làm G1 + G5 theo cho phép của người dùng. **Engine không đổi**, nên kết quả WY-r1 (tệp 18) giữ nguyên. Wyckoff Pro vẫn là **thử nghiệm · mô tả**.

## 1. Số đo (30 mã của bộ nhãn, dữ liệu từ 2015)

| Có trong một cấu trúc | Bộ nhãn chuẩn (494) | v2 (mặc định) | Wyckoff Pro |
|---|---|---|---|
| Bắt đầu bằng SC/BC | có | 24–33% | có |
| AR | 98–99% | không có sự kiện này | 90–100% |
| ST | 84–91% | 5–11% | 57–64% |
| Spring / UTAD | 9–10% | Spring 45%, UT 37% cùng lúc | 17% / 10% |
| LPS / LPSY | 9–16% | 15–35% | 2% |
| Đủ chuỗi AR + ST + C + SOS + LPS | **4–6%** | 1–4% | 0% |

- Bộ nhãn chuẩn, dù dán nhãn khi đã biết kết cục, chỉ có 4–6% cấu trúc đủ chuỗi như sơ đồ. 83% thuộc sơ đồ #2 (không có Spring).
- Khung Ngày, Wyckoff Pro: 54% cấu trúc kết thúc "thất bại". Số cấu trúc gấp 1,9 lần bộ nhãn chuẩn trên cùng giai đoạn.

## 2. Nguyên nhân

**Chung**
- Sơ đồ vẽ khi đã biết kết cục. Engine phải quyết định ở từng nến và không được vẽ lại.
- Biên độ trần/sàn làm khối lượng ở nến cao trào thấp giả.

**v2** (`quant-core/wyckoff.ts`)
- Range là vùng nén ≤ 8× ATR, dài 30–80 nến, nằm trong 120 nến gần nhất. Range không đi theo chuỗi SC → AR → ST.
- Không có AR.
- Hai nhánh tích luỹ và phân phối chạy song song trên cùng range.
- Mỗi sự kiện là nến đầu tiên vượt một ngưỡng.
- Spring không cần Phase B.

**Wyckoff Pro** (`wyckoffPro/engine.ts`)
- Chỉ một thang đỉnh/đáy, đảo chiều 3,5× ATR, nên LPS chỉ 2%.
- Phá vỡ tính từ nến đóng cửa đầu tiên ngoài biên. Hệ quả: vòng SOS → SOS thất bại lặp lại, cấu trúc bị cắt vụn.
- Phase D chỉ bắt đầu khi giá ra ngoài range.
- Biên range cố định.
- Không có PS/PSY, Creek/ICE, JAC/BUEC.

## 3. Đã làm trong PR này

**G1: lớp vẽ Wyckoff Pro kiểu sơ đồ, chỉ cho cấu trúc hiện tại**
- Đường dọc nét đứt chia pha, kèm nhãn "Phase X" bên dưới range.
  - Chỉ kẻ khi pha tiến lên (A → B → C → D → E).
  - Nếu engine đã lùi pha (ví dụ SOS thất bại, quay về B), thêm mốc "hiện tại · quay lại sau phá vỡ thất bại".
- Đường Kháng cự / Hỗ trợ, cùng đường "biên mở rộng" khi ST trong B / UT (UA) trong B vượt biên.
- Điểm đánh dấu tại đỉnh/đáy của mỗi sự kiện. Sự kiện cùng loại liền nhau gộp thành "UA ×n" tại điểm cực trị.
- Nhãn vùng ghi sơ đồ #1/#2 và mẫu gần nhất, ví dụ "gần mẫu Tích luỹ #1 4/6".
- Cấu trúc **thất bại ẩn theo mặc định**. Lớp mới "Wyckoff Pro · cấu trúc thất bại" (`wyckoffProFailed`, mặc định tắt, cần bật lớp Wyckoff Pro) hiện lại chúng.

**G5: lớp Wyckoff mặc định (v2)**
- Chỉ vẽ nhánh sự kiện khớp với pha: pha tăng vẽ nhánh tích luỹ, pha giảm vẽ nhánh phân phối, hết hiệu lực vẽ theo kiểu cấu trúc lịch sử.
- Đổi tên lớp thành "Wyckoff · vùng nén (v2)", nhãn vùng thành "Wyckoff vùng nén (v2)".
- Bản ghi nền SC0 chỉ đổi ở phần vẽ (scene). Đầu ra engine không đổi.

**Thư viện cấu trúc mẫu** (`wyckoffPro/schematics.ts`)
- 9 mẫu:
  - tích luỹ #1, #2;
  - phân phối #1, #2;
  - tái tích luỹ 4 dạng: SC địa phương, Shakeout + Spring, không Spring, hai bậc;
  - tái phân phối.
- Mỗi mẫu gồm: chuỗi sự kiện, pha, mức giá tương đối (0 = hỗ trợ, 1 = kháng cự), bước nào không bắt buộc, `schematicPath()` cho đường giá lý tưởng.
- Chỉ lưu khái niệm, không lưu hình ảnh. Nguồn: Pruden / Wyckoff Analytics, Forte (MTA Journal, 1994).
- `rankSchematics()` / `matchSchematic()` xếp hạng mẫu cho một cấu trúc wy-pro:
  - Lọc cứng: cùng chiều điểm dừng, cùng phía, cùng số sơ đồ khi engine đã khẳng định.
  - Điểm = số bước bắt buộc mà engine nhận ra được, xuất hiện **đúng thứ tự**.
  - Sự kiện thất bại huỷ sự kiện quyết định ngay trước nó: SOS-fail huỷ SOS, Spring-fail huỷ Spring.
  - **Chỉ gán mẫu khi đã có ít nhất 1 bước quyết định (Phase C/D) còn hiệu lực.** Cấu trúc còn ở Phase A/B chưa phân biệt được tích luỹ hay phân phối.
  - Hiện tại 10/40 cấu trúc đang chạy trên 30 mã được gán mẫu.
- Đây là mô tả, không phải xác suất hay tín hiệu.

## 4. Chưa làm (cần cho phép riêng)

- **G2:** lớp chú thích dùng thang đỉnh/đáy nhỏ cho PS/PSY, LPS/LPSY, Test, Creek/ICE, JAC/BUEC.
- **G4:** bổ sung bộ nhãn chuẩn các sự kiện trên.
- **G3:** engine wy-pro-1.1, chống cắt vụn, cho Phase D bắt đầu trong range. Cần WY-r2 với tệp đăng ký trước mới.
- **G6:** điểm giống sơ đồ theo đường giá, so `schematicPath` với đường giá chuẩn hoá.

## 5. Bước sau: lọc theo mẫu trong Smart Note (người dùng yêu cầu 04/12, làm sau nâng cấp)

- Smart Note thêm bộ lọc "Mẫu Wyckoff" với các lựa chọn:
  - từng mẫu trong `WYCKOFF_SCHEMATICS`;
  - pha hiện tại;
  - ngưỡng khớp (`matched / total`).
- Nguồn dữ liệu: `wyckoffPro()` trên lịch sử dài khung Ngày/Tuần, rồi `matchSchematic(current)`.
- Hiển thị:
  - "gần mẫu …, khớp m/n bước, Phase X";
  - danh sách bước còn thiếu so với mẫu (bước tiếp theo trong sơ đồ);
  - nhãn **thử nghiệm · mô tả**.
- Không xếp hạng theo lợi suất và không vào điểm Elite / Hợp lưu, vì WY-r1 không đạt.
