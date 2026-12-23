# Đèn soi — đăng ký trước (22/12/2026, trước khi viết numberAudit2.js)

Băm SHA-256 (16 ký tự đầu): bench.mjs 2e67f8fbf095e677, run.mjs 5f98a62acee61da5. Sau dòng này không sửa hai tệp đó; nếu phải sửa thì ghi lại và coi kết quả là thăm dò.

Bộ ca: hạt 20261222, tối đa 6 lá mỗi khoá mỗi nguồn. DEV = elite-decision-20261023, macro-series-2026-11-19, quant (dùng để phát triển, nhìn bao nhiêu lần cũng được).
TEST = genie-prod-2026-12-10 + 88 đường dữ liệu của assistant-eval-multi; văn thật TEST = docs/quant-models. Chỉ chạy v2 trên TEST một lần, khi đã chốt mã.

Mốc v1 (main 91a3d90) đã đo: DEV lọt 84,4 % / chặn nhầm 2,1 %; TEST lọt 62,0 % trên 1.908 câu bịa, chặn nhầm câu đúng 0,0 % trên 273, chặn nhầm văn thật 0/180.

Tiêu chí đạt (cả bốn):
- C1: TEST tỉ lệ lọt của v2 ≤ một nửa của v1 (≤ 31,0 %).
- C2: TEST chặn nhầm câu đúng của v2 ≤ v1 + 2 điểm (≤ 2,0 %).
- C3: TEST chặn nhầm văn thật ≤ 1 % (≤ 1/180).
- C4: các test hiện có chạy được trên máy (83/94; 11 tệp thiếu gói express/zod) vẫn đạt khi thay v1 bằng v2.
Báo riêng nhóm cần neo (M6 đổi trường, M7 đổi thực thể) và nhóm không cần neo (còn lại).
