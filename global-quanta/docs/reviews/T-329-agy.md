### 4 ý chỉ báo khối lượng mới (khác nhau thật sự)

**Ý 1 — Thước Nén Biến Động KL (Vol-Shock Meter)**
- **(1) Trên chart:** Thay cột KL xanh/đỏ thường bằng cột xám nền; tô 2 mức cường độ hổ phách/trắng khi `z` vượt ngưỡng (không tô xanh/đỏ đoán chiều). Trên 390 px chỉ hiện cột + chấm cảnh báo mảnh trên đỉnh.
- **(2) Công thức (không nhìn trước):** `z_t = (ln(V_t) − median_60(ln V_{t−60..t−1})) / (1,4826 × MAD_60)`. Bỏ qua khi `C_t` chạm trần/sàn hoặc `V_t = 0`. Không tính `t` vào cửa sổ mốc.
- **(3) Dữ liệu:** Cần `V`, `ceiling`, `floor`. `OhlcvBar` (`global-quanta/src/lib/ta-command-center/types.ts:1-8`) **chưa có** trần/sàn và thoả thuận.
- **(4) Khác biệt:** OBV/MFI/A/D (`studiesV2.ts:95-99`, `extraIndicators.ts:65-89`) cộng dồn hướng giá; Delta dùng ước lượng mua/bán (`TVChartManager.ts:588`). Ý này **bỏ hoàn toàn dấu hướng**, chỉ đo độ bất thường `ln(V)` theo ANOM-r1.
- **(5) Điểm yếu:** Không nói chiều; dễ báo trùng ngày cơ cấu quỹ/đáo hạn phái sinh; `MAD = 0` ở mã mất thanh khoản.
- **(6) Cách kiểm:** Đăng ký trước, kiểm trên cửa sổ mới (chưa mở OOS 2025+). Đạt khi tỷ lệ phiên 5 ngày sau có `|lợi suất vượt chỉ số| > 2σ` cao hơn nền ≥ 1,3× và cận dưới KTC bootstrap khối 20 ngày > 1,0.

**Ý 2 — Thanh Tiến Độ KL Cùng Giờ (Intraday Pace)**
- **(1) Trên chart:** Một thanh ngang mỏng 6 px ngay dưới chú giải (cả 390 px & 1440 px) cho nến đang chạy: phần đậm = `KL đã khớp / TB20`, vạch đích = `1,4×`, chữ ngắn `Đủ thật` / `ATO` / `Trần`.
- **(2) Công thức:** `pace_t(m) = V_lũy_kế(m) / (TB_{d<t}(V_d) × F(m))`, tách riêng pha `ATO/ATC/PLO`. Khi `V_lũy_kế(m) ≥ 1,4 × TB`, gắn cờ cứng không cần ngoại suy.
- **(3) Dữ liệu:** Backend **đã có** `buildVolumeCurve`, `groupCurve`, `fractionAt` (`global-quanta/backend/src/market/strategies/intradayVolumeCurve.js:1-78`) và `exchangePhase`, `volumeMet` (`global-quanta/backend/src/market/strategies/sepa/intraday.js:41-91`). Frontend chart chưa nối.
- **(4) Khác biệt:** Mọi chỉ báo hiện có đều so KL nến đang chạy với TB cả ngày nên luôn báo thấp buổi sáng; ý này chuẩn hoá đúng theo giờ/sàn VN.
- **(5) Điểm yếu:** Đầu phiên (≤ 30 phút) nhiễu mạnh; mẫu IA1 mới 30 mã × 20 phiên (`01_IA1_KL_THEO_PHA.md:54`).
- **(6) Cách kiểm:** Sổ tiến ≥ 60 phiên, nhiều nhóm vốn hoá. Đạt khi cờ dự phóng đạt precision ≥ 75% tại phút 150 mà không ước cao quá 15% ở HOSE/HNX/UPCoM.

**Ý 3 — Chỉ Số Cạn KL Trong Biên Hẹp (Quiet-Dry Ratio)**
- **(1) Trên chart:** Vùng nền mảnh dưới đáy pane KL khi KL co rút đồng thời biên độ giá hẹp (chấm/dải mờ, không chữ dày). 390 px chỉ cần 1 đường `0→100` mảnh.
- **(2) Công thức:** `QD_t = rank_60(V_t) + rank_60(ATR5_t / ATR20_t)` đảo ngược (chỉ dùng `bars[t−60..t−1]` làm phân vị chuẩn); cao = vừa cạn KL vừa nén biên. Không gán nhãn mua/bán.
- **(3) Dữ liệu:** Đủ ngay từ `OhlcvBar` (`atr` có sẵn ở `extraIndicators.ts:56-62`).
- **(4) Khác biệt:** `bollingerBands` (`bandsTrend.ts:12-26`) chỉ đo giá; `vsa` gán nhãn chủ quan nhiều điều kiện cứng. Ý này tách độc lập mức nén **KL × biến độ**, không phụ thuộc thứ tự ưu tiên 10 nhãn.
- **(5) Điểm yếu:** Có thể kẹt lâu ở cổ phiếu mất thanh khoản hoặc đi ngang dài (`Elder` cảnh báo giá vẫn rơi từ từ với KL thấp). *Giả thuyết chưa kiểm*: `QD_t` cao đi trước biên độ mở rộng.
- **(6) Cách kiểm:** So tần suất bứt biên `> 2σ` trong 10 phiên kế với ngày thường cùng mã/quý; đạt khi tỷ số ≥ 1,3, KTC khối 20 ngày > 1,0, dương cả hai nửa mẫu.

**Ý 4 — Bóng Vọng Cung T+2 (T+2 Supply Echo)**
- **(1) Trên chart:** Chiếu ngược một đường viền mờ lên cột KL ngày `t` bằng `z_vol` của phiên `t−2` (ngày cổ phiếu mua ở `t−2` về tài khoản); chỉ hiện khi `z_{t−2} ≥ 3`. Chạm vào hiện: *"KL t−2 đột biến, hôm nay hàng về"*.
- **(2) Công thức:** `echo_t = z_{t−2}` (dùng lại `z` của Ý 1, chỉ đọc quá khứ `t−2`). Bỏ qua ngày nghỉ theo số phiên giao dịch.
- **(3) Dữ liệu:** Đủ từ `OhlcvBar` + lịch phiên (dự án đã có lớp `timeEvents` đề cập T+2 ở `LayerManager.ts:53`, chưa chắc dữ liệu chi tiết bên trong).
- **(4) Khác biệt:** Đặc thù thanh toán VN; không chỉ báo nào trong OBV, MFI, VWAP, VProfile, Delta hay Wyckoff mô hình hoá áp lực cung theo chu kỳ T+2.
- **(5) Điểm yếu:** Chỉ mang tính mô tả; nếu `t−2` là phiên giảm sàn/cơ cấu quỹ thì không phản ánh cùng một hành vi mua.
- **(6) Cách kiểm:** *Giả thuyết chưa kiểm*: phiên `t` có `z_{t−2} ≥ 3` có biến động `|r_t − r_{VNI,t}|` hoặc `V_t` lớn hơn ngày thường không. Đạt khi chênh lệch > 0 với KTC bootstrap khối 20 ngày không chứa 0.

**Nên làm trước:** **Ý 2** (tận dụng ngay module đã viết ở backend, giải quyết nỗi đau thực tế hằng ngày trong phiên VN, gọn 1 dòng trên 390 px) rồi tới **Ý 1** (chỉ 1 công thức duy nhất bám đúng bằng chứng ANOM-r1, ít rủi ro overfitting nhất).

### Phản biện bản đặc tả hiện có

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| **Nhồi 10 nhãn VSA & 4 loại B1–B4**: luật cứng, nhiều ngưỡng tự đề xuất (`0,8`, `1,5`, `25%`, `40 nến`); mâu thuẫn với WY-r1 / PA-VOL-r1 không đạt và vỡ UI 390 px | Cao | `global-quanta/docs/wyckoff-pro/18_WY_R1_KET_QUA.md:19-40`; `global-quanta/docs/price-action-volume/02_RESULT.md:15-35` | Cắt còn 1 lớp tối giản (Ý 1/Ý 2), không ship 10 nhãn cứng |
| **Tự mâu thuẫn cửa sổ mốc**: §3 nói loại `t` khỏi trung bình nhưng §9.1 ghi "20 nến gồm cả nến t" cho hàng 4,5,6,9 | Cao | `global-quanta/docs/quant-models/12_DEV_KET_QUA_ANOM.md:33-46` | Thống nhất loại `t` khỏi mọi mốc TB/median/max/min |
| **Dùng ANOM-r2 nhưng giấu hạn chế**: đặc tả nêu 54,7% vs 50% nhưng bỏ sót `DEV đã bị nhìn 9 lần` và cùng độ nhạy KL thuần chỉ 50% | Cao | `global-quanta/docs/quant-models/r2-out/anom2-dev-report.json:21-25,82` | Ghi rõ thiên lệch nhìn DEV nhiều lần và so sánh ở cùng số cảnh báo |
| **`buy = V*(C-L)/R` trùng CLV của `accDist`**, dễ nhầm với Orderflow (`TICK`/`BVC`); không phải mua bán chủ động | Trung bình | `global-quanta/src/lib/ta-command-center/detectors/studiesV2.ts:95-99`; `global-quanta/src/lib/ta-command-center/TVChartManager.ts:588` | Đổi tên thành "tỷ trọng đóng cửa", không gọi là KL mua/bán |
| **Bỏ sót `LayerKey` & giới hạn lưu bố cục**: đặc tả nhét `volpro` vào `StudyType` (bị kẹp `MAX_STUDIES = 6`, `MAX_BYTES = 8KB`) | Trung bình | `global-quanta/src/lib/ta-command-center/chart/studies.ts:15,18-40`; `global-quanta/backend/src/market/watchlists/userWorkspace.js:8,116-123` | Tách thành `LayerKey` gắn thẳng với pane `volume` sẵn có thay vì `StudyType` |
| **Thiếu dữ liệu gốc trên `OhlcvBar`**: chưa có `ceiling`, `floor`, thoả thuận, `isClosed` | Trung bình | `global-quanta/src/lib/ta-command-center/types.ts:1-8` | Chốt schema backend trước khi viết luật trần/sàn & tách thoả thuận |
| **Không kiểm lớp `timeEvents` đã có T+2**; §7 viết như thể chưa có T+2 trên chart | Thấp | `global-quanta/src/lib/ta-command-center/LayerManager.ts:53` | Kiểm tra lại `timeEvents` trước khi làm Ý 4 / chú giải T+2 (chưa chắc phạm vi chi tiết) |
| **Dẫn đường dẫn lệch / thiếu**: `chart/studies.ts` thực tế nằm dưới `src/lib/ta-command-center/`; `flowCenter/flowState.ts` không tồn tại ở nhánh đó; mã giả §9.5 bị cắt cụt | Thấp | `global-quanta/src/lib/ta-command-center/chart/studies.ts:138`; `global-quanta/src/lib/ta-command-center/TVChartManager.ts:487-509` | Cập nhật đường dẫn đúng và hoàn chỉnh mã giả; kiểm tra nơi đặt `flowState.ts` (chưa chắc) |
| **Trích IA1 cho RVOL cùng phút**: IA1 thực tế chỉ đo ngoại suy tuyến tính & đường cong trung vị, 30 mã/1 tháng | Trung bình | `global-quanta/docs/intraday-alerts/01_IA1_KL_THEO_PHA.md:10-15,54`; `global-quanta/backend/src/market/strategies/intradayVolumeCurve.js:1-12` | Không lấy số precision của tuyến tính gán cho RVOL cùng phút |

## Phản biện chéo
| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| **A. Cột KL trung thực** — TV 3 / TQ 4 / HQ 5 | Cao | `global-quanta/src/lib/ta-command-center/types.ts:1-8`; `global-quanta/backend/src/market/scanner/marketDaily.js:14-42`; `global-quanta/backend/src/market/strategies/technicalFilters.js:5` | **CHỌN (#1 làm trước).** *Lý do loại mạnh nhất:* `OhlcvBar` chưa nối trần/sàn/thoả thuận và `market_daily` chỉ có từ 2025-09 (backfill mặc định 260 phiên, `scannerJobs.js:44`); gạch chéo dễ rối ở 390 px nếu cột mảnh. Gợi ý: ẩn gạch chéo khi thu nhỏ, chỉ hiện ký hiệu tối giản. |
| **B. Độ bất thường (ln V, MAD)** — TV 4 / TQ 4 / HQ 4 | Cao | `global-quanta/backend/src/market/adjusted/corporateActions.js:65-75` | **CHỌN (#2).** Đúng bằng chứng `ANOM-r1` (trung tính chiều); KL đã điều chỉnh quyền nên so 60 phiên nhất quán. *Lý do loại mạnh nhất:* `ANOM-r1` mới ở DEV; ngoặc chữ dài dễ đè nến ở 390 px khi `z≥4` liên tiếp. |
| **C. KL riêng (hồi quy cuốn chiếu)** — TV 5 / TQ 2 / HQ 3 | Trung bình | `global-quanta/backend/src/market/strategies/technicalFilters.js:5` | **LOẠI.** *Lý do loại mạnh nhất:* quá khó đọc trên 390 px (3 lớp chồng), nhạy với phiên khoá trần/sàn và thiếu lịch sử dài trong `market_daily` (chưa chắc độ ổn định hệ số). |
| **D. Một cú hay cả tuần (`N`)** — TV 4 / TQ 3 / HQ 2 | Thấp | `global-quanta/src/lib/ta-command-center/types.ts:1-8` | **GỘP vào B.** *Lý do loại mạnh nhất:* thêm 5 vạch làm chật 390 px, không có bằng chứng tách 1 cú/cả tuần đổi được quyết định. Chỉ hiện số `N` trong tooltip khi `z≥4`. |
| **E. Nhịp cùng giờ** — TV 3 / TQ 5 / HQ 4 | Cao | `global-quanta/backend/src/market/scanner/volumeAnalysis.js:158-190`; `global-quanta/backend/src/market/scanner/intradayService.js:76-97` | **CHỌN (#3).** Tái dùng `sameTime` sẵn có. *Lý do loại mạnh nhất:* chỉ có ích cho 1 nến đang chạy trong phiên; mẫu phụ thuộc nến phút SSI (`taIntraday.js:45-64` có thể thưa/phẳng). |
| **F. Vết KL lớn (vùng H–L)** — TV 3 / TQ 2 / HQ 2 | Thấp | `global-quanta/src/lib/ta-command-center/types.ts:1-8` | **LOẠI.** *Lý do loại mạnh nhất:* chưa có bằng chứng hiệu quả (PA-VOL-r1/MF-r1 không ủng hộ); nhiều vùng kéo phải che nến trên 390 px và rối với vùng giá sẵn có. |
| **G. Giá vốn theo vòng quay** — TV 4 / TQ 3 / HQ 2 | Thấp | `global-quanta/backend/src/market/scanner/marketDaily.js:14-42` | **LOẠI.** *Lý do loại mạnh nhất:* thiếu dữ liệu free-float lịch sử (chưa chắc có trong kho), bị nhiễu bởi thoả thuận và cổ đông lớn không giao dịch nên ước lượng dễ lệch. |
| **H. Thước thoát hàng** — TV 3 / TQ 4 / HQ 4 | Trung bình | `global-quanta/backend/src/market/scanner/marketDaily.js:14-42` | **KHÔNG đưa vào chart.** *Lý do loại mạnh nhất:* là công cụ tính vị thế, không phải chỉ báo biểu đồ; p20 không phản ánh mất thanh khoản khi khoá sàn liên tiếp. Nên đặt ở thẻ vị thế/danh mục. |
| **I. Vân tay phiên (ATO/ATC)** — TV 3 / TQ 3 / HQ 3 | Trung bình | `global-quanta/backend/src/market/adjusted/taIntraday.js:14`; `global-quanta/backend/src/market/flowDefs.js:5-11` | **GỘP vào A/E (chỉ làm tooltip/cờ).** *Lý do loại mạnh nhất:* tối đa 30 phiên nến phút, luật đấu giá khác nhau theo sàn (HNX không ATO, UPCoM không ATO/ATC); `volumeAnalysis.js:169-170` đã tính `atoSharePct`/`atcSharePct`. |
| **J. Cạn trong biên hẹp** — TV 2 / TQ 4 / HQ 2 | Thấp | `global-quanta/src/lib/ta-command-center/types.ts:1-8` | **GỘP vào B (đuôi thấp) hoặc LOẠI.** *Lý do loại mạnh nhất:* trái bằng chứng PA-VOL-r1/MF-r1, dễ gây ảo giác "sắp nổ mua sớm"; dải mờ khó đọc trên 390 px. |
| **Chốt phương án** | Ghi chú | `global-quanta/backend/src/market/scanner/scannerJobs.js:44` | **Gộp:** D→B, I→A/E, J→B. **Tối đa 3 ý:** **A, B, E** (giữ trung tính chiều, gọn cho 390 px). **1 ý làm trước:** **A** (làm sạch nền KL trước khi xây B và E). |
