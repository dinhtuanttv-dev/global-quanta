-- Sổ phiên đối soát PR 3 (T-065, docs/dong-tien/04_SO_PHIEN.md): một dòng mỗi mã mỗi phiên, vẽ từ SỐ SÀN công bố và đối soát
-- với nến phút trước khi vẽ. Chạy TRƯỚC khi bật FEATURE_FLOW_LEDGER. Cờ tắt: Gateway không đọc / ghi bảng này.
-- Nhãn nguồn (docs mục 4): THẬT = số sàn (market_daily), ĐO = Lee–Ready trên tick, ƯỚC LƯỢNG = BVC, SUY RA = tính từ số thật.
create table if not exists public.market_session_ledger (
  symbol           text    not null,
  trading_date     date    not null,
  exchange         text,               -- sàn của mã TẠI phiên đó
  defs_version     text    not null,   -- bộ định nghĩa giờ phiên (flowDefs.FLOW_DEFS_VERSION)
  vol_ato          numeric,            -- KL theo pha từ nến phút (giờ phiên của sàn); chỉ vẽ khi recon_status = 'OK'
  vol_continuous   numeric,
  vol_atc          numeric,
  vol_plo          numeric,
  vol_other        numeric,            -- nến ngoài giờ phiên (nghỉ trưa, sau phiên)
  minute_volume    numeric,            -- Σ KL nến phút
  match_volume     numeric,            -- THẬT: KL khớp sàn công bố
  match_value      numeric,            -- THẬT: GT khớp (VND)
  deal_volume      numeric,            -- THẬT: KL thoả thuận
  deal_value       numeric,
  vwap             numeric,            -- THẬT: giá bình quân = GT khớp ÷ KL khớp
  close            numeric,
  ref_price        numeric,
  ceiling          numeric,
  floor            numeric,
  limit_lock       text check (limit_lock in ('CEILING', 'FLOOR')), -- đóng cửa ở trần / sàn: "kết quả bị chặn"
  recon_ratio      numeric,            -- Σ phút ÷ KL khớp − 1
  recon_status     text not null check (recon_status in ('OK', 'MISMATCH', 'MISSING')), -- ✓ ≤ 1% · ⚠ lệch hơn · ∅ thiếu
  foreign_buy_val  numeric,            -- THẬT, chốt cuối ngày; null = không có số ngoại (không ghi 0)
  foreign_sell_val numeric,
  foreign_net_val  numeric,
  foreign_room     numeric,
  foreign_source   text,               -- 'MARKET_DAILY' | 'MISSING'
  method           text check (method in ('BVC', 'LEE_READY')), -- chiều chủ động của phiên: ĐO (Lee–Ready) / ƯỚC LƯỢNG (BVC)
  delta            numeric,
  bvc_delta        numeric,
  updated_at       timestamptz not null default now(),
  primary key (symbol, trading_date)
);
create index if not exists market_session_ledger_date_brin on public.market_session_ledger using brin (trading_date);

alter table public.market_session_ledger enable row level security;
grant select, insert, update, delete on public.market_session_ledger to service_role;
revoke all on public.market_session_ledger from anon, authenticated;
