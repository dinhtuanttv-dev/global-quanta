-- Sổ phiên đối soát PR 2 (T-065, docs/dong-tien/04_SO_PHIEN.md): ghi bộ định nghĩa và delta BVC theo từng phiên.
-- Chạy TRƯỚC khi bật FEATURE_FLOW_LEDGER. Cờ tắt: Gateway không gửi các cột này (bảng chưa migration vẫn ghi được như main).
--   defs_version  bộ định nghĩa giờ phiên / ngưỡng đã dùng để tính dòng (vd 'fd-1'); null = dòng cũ (giờ HOSE cho mọi sàn)
--   exchange      sàn của mã TẠI phiên đó (theo market_daily), để phiên cũ của mã chuyển sàn giữ đúng lịch
--   bvc_delta     delta theo BVC của chính phiên, kể cả khi `method` = LEE_READY (đo độ lệch BVC – Lee–Ready, ĐĐ PR 9)
alter table public.market_flow_daily add column if not exists defs_version text;
alter table public.market_flow_daily add column if not exists exchange text;
alter table public.market_flow_daily add column if not exists bvc_delta numeric;
