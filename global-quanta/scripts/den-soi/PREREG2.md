# Đèn soi — đăng ký trước lần đo thứ hai (TEST2), 22/12/2026

Lý do: lần đo TEST đầu v2 trượt C2 (chặn nhầm 4,8 %). Người dùng đồng ý sửa hai lỗi và đo lại trên bộ dữ liệu mới.
v2.1 = v2 + (a) không tách chữ đứng sau số trong khoá ("vix3m"), (b) số đếm 0–12 không neo được trường thì bỏ phép thử trùng ngẫu nhiên, + lưu đệm chỉ mục (không đổi kết quả). Không sửa gì khác.

Băm SHA-256 (16 ký tự đầu), chốt trước khi chạy v2.1 trên TEST2:
scripts/den-soi/bench.mjs 2e67f8fbf095e677
scripts/den-soi/bench2.mjs aaf907a3f1e2fd71
scripts/den-soi/run2.mjs 560c68256a9f05ec
backend/src/market/catalystChat/numberAudit2.js e503831ea4e4be8f

TEST2 = vnd-hpg-annual, vnd-vcb-annual, vnindex-daily-2019h2, abnormal-reaction-oracle, seasonality-oracle (chưa dùng ở DEV/TEST); tối đa 40 lá mỗi khoá; văn thật = docs/pring + docs/wyckoff-pro (tối đa 200 câu mỗi thư mục).
Chạy đúng một lần: node scripts/den-soi/run2.mjs --json=scripts/den-soi/ket-qua-test2.json

Tiêu chí giữ nguyên: C1 lọt v2.1 ≤ một nửa v1; C2 chặn nhầm câu đúng ≤ v1 + 2 điểm; C3 chặn nhầm văn thật ≤ 1 %; C4 test chạy được vẫn đạt (đã kiểm trước: 83/94 như v1, 11 tệp thiếu gói).
Đã biết trước: v2.1 trên DEV lọt 9,9 % / chặn nhầm 4,6 %; trên TEST cũ (đã nhìn) lọt 8,2 % / chặn nhầm 1,8 %.
