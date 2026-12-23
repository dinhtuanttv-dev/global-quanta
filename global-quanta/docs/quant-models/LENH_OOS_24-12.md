# Lệnh chạy OOS chung một lần, sau 16:00 ngày 24/12/2026

**Tài liệu này chỉ để đọc và làm theo khi chủ dự án đã cho phép. Claude không chạy các lệnh dưới đây và không đặt biến duyệt OOS ở bất kỳ đâu.** Mọi lệnh chạy trên PC Windows của chủ dự án, 0 đồng: không đổi Railway / Vercel, không `railway up`, không bật `FEATURE_*`, không gọi API trả phí.

## 0. Nguyên tắc

- OOS (02/01/2025 – 30/11/2026) chỉ được nhìn **một lần cho mỗi mô hình**, và r1 với r2 của cùng mô hình nhìn **cùng một lần** (T-180). Pha `oos` riêng lẻ của `risk-r1`, `anom-r1`, `quant-r2-validate` đều từ chối (mã 10); chỉ lệnh gộp `scripts/quant-oos-joint.mjs` chạy được.
- Hai lần chạy độc lập, mỗi lần cần **một câu cho phép đích danh** của chủ dự án:
  - "chạy OOS RISK-r1 và RISK-r2 một lần"
  - "chạy OOS ANOM-r1 và ANOM-r2 một lần"
  Duyệt riêng r1, riêng r2, hoặc duyệt của mô hình kia **không** mở khoá.
- Không trước **16:00 ngày 24/12/2026 (giờ Việt Nam)**. Trước đó lệnh thoát mã 6.
- Không chạy lại. Báo cáo hoặc dấu đã có thì lệnh thoát mã 2.
- Không chỉnh bất kỳ tham số, ngưỡng, luật nào theo kết quả OOS. RANK-r1 (phụ) **không** thuộc lệnh gộp; có câu cho phép riêng "chạy OOS RANK-r1 một lần" và hệ số đóng băng của nó đã nhìn 2025–2026 nên không còn sạch (xem `22_DEV_KET_QUA_RANK.md`).

## 1. Phải gộp xong trước khi chạy: thứ tự gộp

Mỗi PR cần câu "merge #N" riêng của chủ dự án (CLAUDE.md). Các PR xếp thành một chuỗi; gộp **đúng thứ tự dưới đây**, mỗi lần chờ Vercel đạt, rồi dời PR kế tiếp về `main` (rebase `--onto`, đã làm sẵn ở T-184: mỗi PR đã được rebase lên PR đứng trước nên không còn xung đột `TASKS.md` / `quantTools.js`).

| # | PR | Nội dung | Lý do thứ tự |
|---|---|---|---|
| 1 | **#735** | RISK-r1 DEV: chọn V-HARX-100 + D-LOGIT-1 (`riskStatus.js`) | gốc của chuỗi; E1 của r2 và cổng "D-LOGIT-1" phụ thuộc |
| 2 | **#736** | ANOM-r1 DEV: báo cáo mô tả | độc lập, chỉ tài liệu |
| 3 | **#737** | RANK-r1 DEV: điền `RANK_MODEL` | độc lập; công tắc RANK vẫn tắt |
| 4 | **#738** | T-175: rà soát GPT + 7 lần thăm dò DEV | tài liệu cơ sở của prereg r2 |
| 5 | **#740** | Sửa A06: `anomaly_today` ba trạng thái | phải vào trước r2 (cùng chạm `quantTools.js`) |
| 6 | **#739** | Prereg ANOM-r2 + RISK-r2 (băm khoá) | cơ sở của mã r2 |
| 7 | **#741** | Mã r2 + kiểm kho dữ liệu + rà soát T-179 | cần #739 |
| 8 | **#742** | OOS chung: pha `oos` chỉ qua lệnh gộp | **bắt buộc trước khi chạy OOS** |
| 9 | **#743** | Sửa ngày khuyết (phiên thật) | cần #742 (cùng chạm script) |
| 10 | **#744** | Đo làm tròn E1 (mô tả) | tài liệu |
| 11 | **#745** | Tài liệu này | cuối |

Sau khi gộp xong mục 8 trở lên, `main` có đủ khoá. **Không bật công tắc nào trên Railway** để chạy OOS: OOS chạy trên PC bằng dữ liệu đã tải, không cần Gateway.

## 2. Chuẩn bị (chủ dự án hoặc Claude làm, không cần duyệt OOS)

```bat
cd C:\Users\HP\gq-quant
git checkout main && git pull
cd global-quanta\backend
npm ci

rem 2.1 Mọi test liên quan phải đạt (0 lỗi, 0 huỷ)
node --test test\quantOosJoint.test.js test\quantR2.test.js test\quantR2Defs.test.js test\quantTradingDay.test.js test\quantRiskScript.test.js test\quantAnom.test.js test\featureFlags.test.js

rem 2.2 Băm prereg phải đúng như tài liệu (r1 không đổi, r2 đã khoá)
node -e "Promise.all([import('./src/market/quant/riskDefs.js'),import('./src/market/quant/anomDefs.js'),import('./src/market/quant/risk2Defs.js'),import('./src/market/quant/anom2Defs.js')]).then(([a,b,c,d])=>console.log({RISK_r1:a.RISK_PREREG_HASH,ANOM_r1:b.ANOM_PREREG_HASH,RISK_r2:c.RISK2_PREREG_HASH,ANOM_r2:d.ANOM2_PREREG_HASH}))"
rem Kỳ vọng: RISK_r1 61b68f79fa5753a6, ANOM_r1 c0c10699f14b6740, RISK_r2 c689602ccf20f266, ANOM_r2 949d8c25f8ef80b2

rem 2.3 Tải lại dữ liệu cho tới phiên mới nhất (chỉ đọc Gateway). Cần có nến tới ít nhất 30/11/2026 cộng 25 phiên chờ nhãn.
node scripts\risk-r1-validate.mjs fetch C:\Users\HP\gq-data\risk-r1 --conc 3
node scripts\risk-r1-validate.mjs panel C:\Users\HP\gq-data\risk-r1

rem 2.4 Không có biến duyệt nào đang đặt (kết quả phải là hai dòng trống)
echo [%RISK_OOS_JOINT_APPROVED%] [%ANOM_OOS_JOINT_APPROVED%]
echo [%RISK_R1_OOS_APPROVED%] [%RISK_R2_OOS_APPROVED%] [%ANOM_R1_OOS_APPROVED%] [%ANOM_R2_OOS_APPROVED%]
```

Các bước 2.1–2.4 không tiêu lượt OOS. Lệnh gộp tự kiểm dữ liệu của cả hai mô hình (`--preflight`: độ phủ mã ≥ 90 %, VN-Index tới hết giai đoạn, có mẫu có nhãn) trước khi tạo dấu uỷ quyền; dữ liệu thiếu thì thoát mã 7 hoặc 8 mà chưa tiêu lượt.

## 3. Chạy (chỉ sau khi chủ dự án gõ đúng câu cho phép, và không trước 16:00 24/12)

Chạy **từng mô hình một**, mỗi mô hình một lần duyệt. Biến duyệt chung chỉ tồn tại trong cửa sổ lệnh đó và được xoá ngay sau.

```bat
cd C:\Users\HP\gq-quant\global-quanta\backend

rem ---- RISK (câu cho phép: "chạy OOS RISK-r1 và RISK-r2 một lần") ----
set RISK_OOS_JOINT_APPROVED=1
node scripts\quant-oos-joint.mjs risk C:\Users\HP\gq-data\risk-r1 ..\docs\quant-models\risk-r1-out
set RISK_OOS_JOINT_APPROVED=

rem ---- ANOM (câu cho phép: "chạy OOS ANOM-r1 và ANOM-r2 một lần") ----
set ANOM_OOS_JOINT_APPROVED=1
node scripts\quant-oos-joint.mjs anom C:\Users\HP\gq-data\risk-r1 ..\docs\quant-models\anom-r1-out
set ANOM_OOS_JOINT_APPROVED=
```

Lệnh gộp làm theo thứ tự: (1) cổng chung; (2) kiểm dữ liệu r1 và r2; (3) tạo dấu uỷ quyền nguyên tử `.quant-<mô hình>-joint-oos-lock.json` cạnh dữ liệu giá; (4) chạy r1 rồi r2 với mã uỷ quyền một lần trong môi trường tiến trình con.

### Mã thoát

| Mã | Nghĩa | Việc cần làm |
|---|---|---|
| 0 | Xong cả hai | Sang mục 4 |
| 1 | Sai tham số | Gõ lại, chưa tiêu lượt |
| 2 | Đã dùng một lần (có báo cáo hoặc dấu) | **Không chạy lại.** Dùng báo cáo đã có |
| 5 | Chưa có duyệt chung đúng câu | Dừng; cần chủ dự án |
| 6 | Trước 16:00 24/12/2026 | Chờ |
| 7 | Dữ liệu thiếu (độ phủ mã hoặc tới ngày) | Tải lại dữ liệu (mục 2.3), chưa tiêu lượt |
| 8 | Không có mẫu có kết cục / nhãn trong giai đoạn | Kiểm dữ liệu, chưa tiêu lượt |
| 9 | Không tạo được dấu (quyền ghi thư mục dữ liệu) | Sửa quyền, chưa tiêu lượt |
| 10 | Gọi trực tiếp pha `oos` của r1 hoặc r2 (không qua lệnh gộp) | Dùng lệnh gộp |
| khác | Một tiến trình con lỗi sau khi dấu đã tạo | Dấu **đã dùng**; **không chạy lại**; báo chủ dự án quyết định (r1 hay r2 đã ghi báo cáo chưa?) |

## 4. Lệnh kiểm sau khi chạy (đọc, không tiêu lượt)

```bat
cd C:\Users\HP\gq-quant\global-quanta\backend

rem 4.1 Báo cáo và dấu đã có, đúng một bản mỗi thứ
dir ..\docs\quant-models\risk-r1-out\risk-r1-oos-report.json ..\docs\quant-models\risk-r1-out\risk2-oos-report.json
dir ..\docs\quant-models\anom-r1-out\anom-r1-oos-report.json ..\docs\quant-models\anom-r1-out\anom2-oos-report.json
dir C:\Users\HP\gq-data\risk-r1\.quant-*-oos-lock.json C:\Users\HP\gq-data\risk-r1\.quant-*-joint-oos-lock.json

rem 4.2 Mỗi báo cáo mang đúng băm prereg, đúng giai đoạn, và nói rõ phase = oos
node -e "for (const f of ['risk-r1-out/risk-r1-oos-report.json','risk-r1-out/risk2-oos-report.json','anom-r1-out/anom-r1-oos-report.json','anom-r1-out/anom2-oos-report.json']) { const r=JSON.parse(require('fs').readFileSync('../docs/quant-models/'+f,'utf8')); console.log(f, r.prereg, r.hash, r.phase, JSON.stringify(r.window), r.verdict) }"
rem Kỳ vọng: phase = oos; window.from >= 2025-01-02, window.to <= 2026-11-30; băm = 4 băm ở mục 2.2

rem 4.3 Hai báo cáo của cùng mô hình ra trong cùng một lần chạy (ranAt cách nhau vài phút, cùng ngày)
node -e "for (const [a,b] of [['risk-r1-out/risk-r1-oos-report.json','risk-r1-out/risk2-oos-report.json'],['anom-r1-out/anom-r1-oos-report.json','anom-r1-out/anom2-oos-report.json']]) { const t=(f)=>Date.parse(JSON.parse(require('fs').readFileSync('../docs/quant-models/'+f,'utf8')).ranAt); console.log(a.split('/')[0], Math.round(Math.abs(t(a)-t(b))/60000)+' phút') }"

rem 4.4 Không có gì khác bị đổi (chỉ có tệp báo cáo mới, chưa commit)
git status --short

rem 4.5 Không còn biến duyệt nào trong cửa sổ lệnh
echo [%RISK_OOS_JOINT_APPROVED%] [%ANOM_OOS_JOINT_APPROVED%]
```

Dấu hiệu bất thường cần dừng và báo: băm không khớp; `window` ra ngoài 02/01/2025 – 30/11/2026; chỉ một trong hai báo cáo của một mô hình; `phase` khác `oos`; `git status` có tệp mã bị sửa.

## 5. Sau khi chạy: ghi kết quả (một PR nháp mỗi mô hình, không merge)

Dùng đúng khuôn trong `LENH_PC.md` (RISK) và các prompt tương ứng:

- **RISK:** viết `docs/quant-models/03_OOS_KET_QUA.md` (V1, V2, D1 của r1; Q1–Q5 và quyết định của r2; câu thiên lệch sống sót). Sửa `riskStatus.js`: `oos = { ranAt, vol, down, report }`, giữ `approvedLabel = false`.
- **ANOM:** viết `docs/quant-models/13_OOS_KET_QUA_ANOM.md` (A1 của r1; N1–N5 và quyết định của r2, kèm số cảnh báo đúng / sai mỗi ngày cho ba nhóm).
- Mọi kết quả KHÔNG ĐẠT: mô hình giữ nhãn "Mô tả, chưa kiểm định". **Không** chỉnh luật; muốn đổi thì viết r3 (băm mới, và OOS 2025–2026 đã dùng nên chỉ còn sổ tiến để kiểm).
- Phán quyết chính của r2 vẫn là **sổ tiến** (≥ 250 phiên đã chốt kết cục) kể từ ngày bật `FEATURE_QUANT_ANOM2` / `FEATURE_QUANT_RISK2`. Bật trên Railway cần câu cho phép riêng (đặt biến + `railway up`).
- Việc để SAU OOS (đã hoãn có chủ đích): kiểm soát dai dẳng (cùng tập cảnh báo, kết cục của khối 5 phiên trước) và ghi nền nến phút (B1).
