-- Áp lực dòng tiền PR 2 (T-065, docs/dong-tien/04_SO_PHIEN.md mục 6): bản khung gọn của từng phiên trên lưới 18 ô theo sàn.
-- Chạy TRƯỚC khi bật FEATURE_FLOW_PRESSURE. Cờ tắt: Gateway không gửi cột này.
--   slots = { s: 'fs-1', x: sàn, m: BVC | LEE_READY, t: bước giá, v: [KL 18 ô], d: [delta | null], c: [giá đóng ô theo bước giá so tham chiếu],
--             l: [phần KL khớp ở phút khoá trần/sàn], r: Σ khung ÷ KL khớp − 1 }
alter table public.market_flow_daily add column if not exists slots jsonb;
