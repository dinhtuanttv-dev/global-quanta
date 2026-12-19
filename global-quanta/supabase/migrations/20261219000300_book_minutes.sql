-- Áp lực dòng tiền ĐĐ PR 6 (T-065, docs/dong-tien/04_SO_PHIEN.md mục 10): sổ lệnh tóm tắt theo phút cho mã đang có tick
-- (luồng X của StreamHub, 3 bước giá tốt nhất mỗi bên). Chạy TRƯỚC khi bật FEATURE_BOOK_RECORDER. Cờ tắt: không đọc / ghi.
-- Một dòng mỗi mã mỗi phiên; `minutes` là các cột song song theo phút (m = phút trong ngày giờ VN), giữ như tick (60 ngày).
create table if not exists public.market_book_minutes (
  symbol        text        not null,
  trading_date  date        not null,
  version       text        not null default 'bk-1',
  minutes       jsonb       not null, -- { m, b, a, i, bl, al, ae, be, n, g, cb?, fa? } (mục 10)
  summary       jsonb,                -- { snapshots, minutes, maxGapSec, gaps, askEaten, bidEaten }
  updated_at    timestamptz not null default now(),
  primary key (symbol, trading_date)
);
create index if not exists market_book_minutes_date_brin on public.market_book_minutes using brin (trading_date);

alter table public.market_book_minutes enable row level security;
grant select, insert, update, delete on public.market_book_minutes to service_role;
revoke all on public.market_book_minutes from anon, authenticated;
