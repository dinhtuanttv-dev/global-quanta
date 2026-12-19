-- Áp lực dòng tiền ĐĐ PR 9 (T-065, docs/dong-tien/04_SO_PHIEN.md mục 12): độ phủ tick của phiên để hiệu chuẩn dải sai số BVC.
-- Chạy TRƯỚC khi bật FEATURE_FLOW_BAND. Cờ tắt: Gateway không ghi cột này (dòng y như main).
alter table public.market_flow_daily add column if not exists tick_coverage numeric; -- KL đã phân loại Lee–Ready ÷ KL khớp liên tục
