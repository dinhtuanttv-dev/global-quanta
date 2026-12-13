# Cycle3D v1.3: bộ code hoàn chỉnh (giai đoạn A → E)

Trạng thái khi đóng gói (12/12/2026): **mã viết đủ, chưa có kết quả thống kê.** Chưa có dữ liệu 2012–2020 trong môi trường này,
nên chưa chạy tập DEV, chưa chọn tham số, chưa lập đăng ký trước, chưa chạy tập khóa. `core/selected.json` vẫn ở trạng thái `TAM`,
mọi nhãn hiện trên giao diện là **MÔ TẢ, chưa kiểm định**. Không có con số hiệu quả nào trong gói này được trình bày như kết quả.
Hệ thống không hứa "thời điểm chính xác": cửa sổ thời gian chỉ là khoảng, và chỉ hiện khi C3D/H-ENS-3 đã đạt trên tập khóa.

## 1. Có gì trong bản này

| Giai đoạn | Nội dung | Vị trí |
|---|---|---|
| A | Năm trường phái (Weinstein, Cổng 0, Wyckoff, Chu kỳ thời gian, Elliott không bỏ phiếu), gộp phiếu theo nhóm, cờ, sổ giả thuyết | `src/lib/quant-core/cycle3d/` |
| B | Chọn tham số trên DEV: minStrength chu kỳ, độ dài giai đoạn, nhóm theo kappa, lưới điểm vào 27 ô, bảng xác suất cửa sổ | `cycle3d/validate/*`, `scripts/cycle3d-dev-run.ts` |
| C | Đăng ký trước có sha256, tệp khóa chạy MỘT lần, phán quyết 8 giả thuyết với BH q = 0,1 | `validate/prereg.ts`, `validate/lock13.ts`, `scripts/cycle3d-prereg.ts`, `scripts/cycle3d-lock-run.ts` |
| D | Tab con **Chu kỳ 3D** cạnh Bộ Lọc (tab Kỹ thuật, `?sub=cycle3d`): "Đồng thuận năm trường phái", bảng 3D theo giá (X tuần, Y % so MA30, Z dốc MA30 %/tuần); cột "Đồng thuận" trong 5 bảng lọc (cạnh cột "Pha v0.4") | `src/components/MainTabs/TaVnIndex/Cycle3D*.tsx`, `Cycle3dCells.tsx`, `src/hooks/useCycle3d.ts` |
| E | Công tắc vận hành, cảnh báo vòng quét lâu và bộ nhớ cao, route chi tiết một mã | `backend/src/market/featureFlags.js`, `cycle3d/cycle3dService.js`, `routes/market.js` |

## 2. Biến môi trường (Gateway)

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `FEATURE_CONG0` | **bật** | Cổng 0 v0.4 đã chạy trên main từ #537/#538, nên không đặt biến = bật như main. Chỉ `0/false/off/no` mới tắt: job `scanCong0` không đăng ký, route `/api/market/cong0-*` trả 404 `disabled`, giao diện ẩn Phần 1, cột "Pha v0.4" và hai nút tô nổi. |
| `FEATURE_CYCLE3D` | tắt | Bật job `scanPhaseStack` (THAY `scanCong0`, Cổng 0 tính một lần trong cùng vòng và vẫn ghi bản Cổng 0 có "Kết nối phần 2") và hai route `/api/market/cycle3d-summary`, `/api/market/cycle3d/:symbol`. Tắt thì giao diện y như main: không có tab Chu kỳ 3D, không có cột "Đồng thuận". |
| `FEATURE_CYCLE3D_SCHOOLS` | đủ năm | Danh sách trường phái chạy, cách nhau bởi dấu phẩy hoặc khoảng trắng (`weinstein,cong0,wyckoff,timeCycle,elliott`). Tên lạ bị bỏ và ghi cảnh báo. |
| `CYCLE3D_WARN_MS` | 60000 | Vòng quét lâu hơn mức này thì ghi cảnh báo `VONG_QUET_LAU`. |
| `CYCLE3D_WARN_HEAP_MB` | 350 | Đỉnh heap vượt mức này thì ghi cảnh báo `HEAP_CAO`. |
| `FEATURE_CYCLE3D_PHA` | tắt | (Cần `FEATURE_CYCLE3D` bật.) Chi tiết một mã gửi thêm lớp cấu trúc v1.2 (11 pha con, vùng củng cố, kịch bản, trục Y cấu trúc / Z động lượng, RS so VN-Index) và nạp 5 năm nến cho lớp này. Tắt thì chi tiết y như main. |
| `FEATURE_CYCLE3D_PHA_SYMBOLS` | mọi mã | Bật dần: chỉ các mã trong danh sách (`FPT,HPG,VNM`) có lớp cấu trúc; mã khác y như `FEATURE_CYCLE3D_PHA` tắt. Bỏ trống = mọi mã. Mã sai dạng bị bỏ và ghi cảnh báo. |

Bản này không đổi biến môi trường, cron hay cài đặt Vercel / Railway nào. Bật tính năng là việc của người vận hành.

## 3. Quy trình khi đã có dữ liệu

Dữ liệu theo định dạng `mtf3-fetch`: `<DIR>/d/<MA>.json` = `{ bars: [[date, o, h, l, c, closeNominal, vol, value]] }`, giá nghìn đồng,
từ 2012-06-01. Chỉ số: `VNINDEX.json` cùng định dạng.

1. **Nhãn chế độ thị trường (cho H-REG-1)**, cắt ở cuối DEV:
   ```
   cd backend && node scripts/cycle3d-regime.mjs ../data/VNINDEX.json ../out/regime-dev.json --to=2020-12-31
   ```
2. **Chạy DEV** (2012 → 2020-12-31, không đụng 2025 trở đi). Có thể chia mảnh `--shard=i/n` cho bước `hist` và `panel`:
   ```
   npx vite-node scripts/cycle3d-dev-run.ts --data=data --index=data/VNINDEX.json --regime=out/regime-dev.json --out=out/c3d-dev --period=dev
   ```
   Ra `out/c3d-dev/dev-report.json` và `out/c3d-dev/selected.candidate.json`. Tệp ứng viên **không tự chép**.
3. **Xem báo cáo, chép tham số và commit**: chép `selected.candidate.json` vào `src/lib/quant-core/cycle3d/core/selected.json`,
   đổi `status` thành `DA_CHON`, chạy `npx vitest run src/lib/quant-core/cycle3d`, rồi commit. Từ lúc này không sửa tham số nữa.
4. **Lập đăng ký trước** (cây git phải sạch; chỉ lập một lần cho mỗi phiên bản quy tắc):
   ```
   npx vite-node scripts/cycle3d-prereg.ts --data=data --dev-report=out/c3d-dev/dev-report.json
   ```
   Ra `docs/cycle3d/prereg-c3d-1.3.0.json`. Commit tệp này.
5. **Đóng băng tập khóa**, rồi commit `docs/cycle3d/lock-c3d-1.3.0.json`:
   ```
   npx vite-node scripts/cycle3d-lock-run.ts --create --data=data --index=data/VNINDEX.json --regime=out/regime-lock.json --lock-end=YYYY-MM-DD
   ```
6. **Chạy tập khóa MỘT lần**:
   ```
   npx vite-node scripts/cycle3d-lock-run.ts --run --data=data --index=data/VNINDEX.json --regime=out/regime-lock.json
   ```
   Tệp khóa được đánh dấu "đã chạy" trước khi tính, nên không chạy lại được. Kết quả: `out/c3d-lock/lock-report.json` và các dòng
   phán quyết thêm vào `src/lib/quant-core/validation/runs-c3d.json`. Xem rồi commit; giao diện đọc trạng thái từ sổ này.
   Lỗi giữa chừng: sửa mã, tăng phiên bản quy tắc, lập đăng ký trước mới. Không có đường "chỉnh rồi chạy lại".

Sau bước 6, nhãn nào có giả thuyết ĐẠT mới đổi từ "Mô tả" sang "Đã kiểm định". Cửa sổ thời gian chỉ hiện khi C3D/H-ENS-3 ĐẠT.

## 4. Khóa còn TẠM

`groups`, `weinsteinMedianAge`, `cong0MedianAgeW`, `timeCycle.W`, `timeCycle.D.minStrength`, `timeCycleWindowProb`, `entry`.
Đăng ký trước từ chối khi danh sách này chưa rỗng.

## 5. Bảy điểm lệch so với đặc tả (ghi trong đăng ký trước)

Xem `C3D_DEVIATIONS` trong `src/lib/quant-core/cycle3d/validate/prereg.ts`. Điểm chính: đánh giá ở nến ngày đầu tuần mới và vào lệnh
ở giá mở cửa phiên kế tiếp (lệch 1 phiên so với mục 7.3); cửa sổ khung Ngày không bao giờ hiện; H-ENS-3 chỉ kiểm khung Tuần.

## 6. Kiểm tra đã chạy (12/12/2026)

- `npx tsc --noEmit -p .`: không lỗi; script `cycle3d-*.ts` cũng không lỗi.
- `TZ=Asia/Ho_Chi_Minh npx vitest run`: 361 tệp, 2216 test đạt, 1 bỏ qua.
- `cd backend && npm test`: 1257 đạt, 0 lỗi, 6 bị hủy (6 test này cũng bị hủy y như vậy trên `main`, không do bản này).
- Chạy thử script DEV trên 4 mã dữ liệu tổng hợp: chạy trọn, ra báo cáo. Đây chỉ là kiểm tra công cụ, không phải kết quả.
