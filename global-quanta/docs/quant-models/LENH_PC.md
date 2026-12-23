# Lệnh chạy trên PC — Kế hoạch 0 đồng (RISK-r1)

Chạy trên PC Windows của chủ dự án, từ worktree riêng (ví dụ `C:\Users\HP\gq-quant`), Node ≥ 20. Không tốn tiền: chỉ đọc Gateway, không đổi Railway, không gọi API trả phí.
Dữ liệu giá để **ngoài repo** (`C:\Users\HP\gq-data\risk-r1`). Script tự chặn nếu thư mục dữ liệu nằm trong repo.

## Thứ tự và điểm dừng

1. Đọc và duyệt prereg `01_PREREG_RISK-r1.md` (PR prereg). Muốn đổi ngưỡng thì đổi **trước** khi gộp; sau khi gộp, băm không được đổi nữa.
2. Gộp các PR theo thứ tự (prereg → đặc trưng → mô hình → Gateway), mỗi PR cần câu "merge #N".
3. Tải dữ liệu, chạy DEV (dưới đây). DEV được chạy nhiều lần, kết quả như nhau.
4. **DỪNG.** OOS chỉ chạy khi chủ dự án nói rõ "chạy OOS RISK-r1 một lần".
5. Bật trên Railway (`FEATURE_QUANT_RISK=1`) là câu cho phép riêng; có thể bật trước OOS, khi đó công cụ AI trả số kèm nhãn "Mô tả, chưa kiểm định" và sổ tiến bắt đầu ghi.

## Lệnh (cmd)

```bat
cd C:\Users\HP\gq-quant
git checkout main && git pull
cd global-quanta\backend
node --test test\quantRiskDefs.test.js test\quantRiskFeatures.test.js test\quantRiskModels.test.js test\quantRiskScript.test.js

rem 1) Tải dữ liệu (chỉ đọc Gateway, khoảng 265 mã; chạy lại để tải tiếp mã lỗi)
node scripts\risk-r1-validate.mjs fetch C:\Users\HP\gq-data\risk-r1 --conc 3

rem 2) Kiểm dữ liệu: số mã, số mẫu, tỷ lệ sụt mạnh
node scripts\risk-r1-validate.mjs panel C:\Users\HP\gq-data\risk-r1

rem 3) DEV: chọn λ, mô tả kết quả (khoảng 1 phút)
node scripts\risk-r1-validate.mjs dev C:\Users\HP\gq-data\risk-r1 ..\docs\quant-models\risk-r1-out
```

Prompt cho Claude Code sau bước 3:

```text
Đọc global-quanta/docs/quant-models/risk-r1-out/risk-r1-dev-report.json. Viết global-quanta/docs/quant-models/02_DEV_KET_QUA.md theo khuôn
docs/radar-a/02_DEV_KET_QUA.md: bảng QLIKE của 7 cấu hình V, p Diebold–Mariano so với 3 mốc, bao phủ khoảng 80%, Brier / BSS [KTC] / ECE / AUC của 4 cấu hình D,
cấu hình được chọn (report.selected), số cấu hình đã thử (11), câu thiên lệch sống sót. Ghi rõ "DEV chỉ mô tả, không phải phán quyết".
Sửa backend/src/market/quant/riskStatus.js: selected.V và selected.D theo report.selected (không đổi gì khác, không đổi riskDefs.js).
Chỉ commit báo cáo JSON và tài liệu, không commit dữ liệu giá. Thêm dòng TASKS.md, mở PR nháp, không merge.
```

## OOS một lần (T-180: CHUNG với RISK-r2, chỉ khi chủ dự án nói "chạy OOS RISK-r1 và RISK-r2 một lần")

Pha `oos` riêng lẻ của RISK-r1 và RISK-r2 **từ chối chạy** (mã 10). Chỉ chạy được qua lệnh gộp, một lần duyệt, một lần nhìn OOS cho cả hai. Quy trình đầy đủ, điều kiện và lệnh kiểm sau khi chạy: `LENH_OOS_24-12.md`.

```bat
cd C:\Users\HP\gq-quant\global-quanta\backend
set RISK_OOS_JOINT_APPROVED=1
node scripts\quant-oos-joint.mjs risk C:\Users\HP\gq-data\risk-r1 ..\docs\quant-models\risk-r1-out
set RISK_OOS_JOINT_APPROVED=
```

Lệnh gộp tự chặn lần chạy thứ hai (báo cáo đã có hoặc dấu uỷ quyền đã dùng). Prompt sau đó:

```text
Đọc global-quanta/docs/quant-models/risk-r1-out/risk-r1-oos-report.json. Viết global-quanta/docs/quant-models/03_OOS_KET_QUA.md theo khuôn
docs/radar-a/03_OOS_KET_QUA.md: từng cổng V1, V2, D1 đạt / không đạt kèm số, kết luận riêng cho biến động và cho sụt mạnh, câu thiên lệch sống sót.
Sửa riskStatus.js: oos = { ranAt, vol: "ĐẠT"|"KHÔNG ĐẠT", down: "ĐẠT"|"KHÔNG ĐẠT", report: "docs/quant-models/03_OOS_KET_QUA.md" }. Giữ approvedLabel = false.
Không chạy lại OOS. Thêm dòng TASKS.md, mở PR nháp, không merge.
```

Kết quả KHÔNG ĐẠT thì mô hình giữ nhãn "Mô tả, chưa kiểm định"; công cụ AI vẫn trả số kèm nhãn đó.

## ANOM-r1 (G2), dùng chung dữ liệu đã tải

Duyệt prereg `11_PREREG_ANOM-r1.md` trước. DEV được chạy. OOS (T-180) chạy CHUNG với ANOM-r2 qua lệnh gộp, chỉ khi chủ dự án nói "chạy OOS ANOM-r1 và ANOM-r2 một lần"; pha `oos` riêng lẻ từ chối (mã 10). Xem `LENH_OOS_24-12.md`.

```bat
cd C:\Users\HP\gq-quant\global-quanta\backend
node scripts\anom-r1-validate.mjs dev C:\Users\HP\gq-data\risk-r1 ..\docs\quant-models\anom-r1-out

rem OOS chung (chỉ khi đã được duyệt, sau 16:00 ngày 24/12/2026):
set ANOM_OOS_JOINT_APPROVED=1
node scripts\quant-oos-joint.mjs anom C:\Users\HP\gq-data\risk-r1 ..\docs\quant-models\anom-r1-out
set ANOM_OOS_JOINT_APPROVED=
```

## RANK-r1 (G4), dùng chung dữ liệu đã tải

Duyệt prereg `21_PREREG_RANK-r1.md` trước. Pha `dev` ghi thêm `rank-r1-model.json` (hệ số đóng băng cho sổ tiến). OOS là phụ, chỉ khi chủ dự án nói "chạy OOS RANK-r1 một lần".

```bat
cd C:\Users\HP\gq-quant\global-quanta\backend
node scripts\rank-r1-validate.mjs dev C:\Users\HP\gq-data\risk-r1 ..\docs\quant-models\rank-r1-out
```

Prompt sau đó: "Đọc rank-r1-dev-report.json, viết docs/quant-models/22_DEV_KET_QUA_RANK.md (bảng G1–G6, λ đã chọn, IC, câu thiên lệch sống sót, ghi rõ DEV chỉ mô tả). Chép nội dung rank-r1-model.json vào RANK_MODEL trong backend/src/market/quant/rankModel.js (giữ nguyên hash). Thêm dòng TASKS.md, mở PR nháp, không merge."

Báo cáo ANOM-r1 ghi `data.gapMeasure`: nếu báo thiếu giá mở cửa thì xoá thư mục `bars` và tải lại bằng `risk-r1-validate.mjs fetch` (bản mới lưu cả giá mở cửa).
