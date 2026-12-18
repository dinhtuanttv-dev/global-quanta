import { useSyncExternalStore } from "react";
import { Cloud, CloudOff } from "lucide-react";
import { watchlistSyncStatus, type SyncStatus } from "../../../lib/watchlistSync";
import type { SieuQuetStockItem } from "../../../hooks/useSieuQuetScanner";
import { useWatchlists, watchlistUndo } from "../../../hooks/useWatchlists";
import { basketSummary } from "./scannerTaxonomy";

const fmt1 = (v: number | null) => (v === null ? "—" : v.toFixed(1));

/**
 * Dải tóm tắt điểm của rổ đang xem (VN30 / danh mục / bộ lọc ngành).
 * PR-2 (18/12/2026): bỏ tên rổ và số mã — đã có ở nút rổ và "N mã" trên thanh lệnh; chỉ còn số liệu riêng của dải.
 */
export function BasketSummary({ items }: { items: SieuQuetStockItem[] }) {
  const s = basketSummary(items);
  if (!s.n) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400 mb-2 px-2 py-1 rounded" data-testid="basket-summary" style={{ background: "rgba(34,211,238,0.05)", border: "1px solid rgba(34,211,238,0.12)" }}>
      {s.outside > 0 && <span>{s.outside} mã ngoài universe</span>}
      <span>Smart TB <b className="text-slate-100">{fmt1(s.avgSmart)}</b></span>
      <span title="Điểm cơ bản / kỹ thuật trung bình">FA {fmt1(s.avgFa)} · TA {fmt1(s.avgTa)}</span>
      <span>RS TB {fmt1(s.avgRs)}</span>
      <span title="Số mã Up-Trend (giá > MA20 > MA50)">▲ Up-Trend {s.upTrend}/{s.n}</span>
      {s.breakout > 0 && <span>⚡ Breakout {s.breakout}</span>}
      {s.foreign > 0 && <span>🌍 NN mua ròng {s.foreign}</span>}
      {s.top.length > 0 && <span>Mạnh nhất: <b className="text-slate-200">{s.top.join(", ")}</b></span>}
      {s.groups.length > 1 && <span>Tỷ trọng: {s.groups.map((g) => `${g.name} ${Math.round(g.share * 100)}%`).join(" · ")}</span>}
    </div>
  );
}

/**
 * Dòng cảnh báo của rổ Danh mục (PR-2 18/12/2026) — thay dải chip mã: mã đã nằm trong bảng (ghim = chấm vàng, ghi chú = chấm trắng
 * ở sao), nên chỉ còn báo các mã KHÔNG lên được bảng (không tìm thấy / chưa đủ 50 phiên), mỗi mã có nút bỏ kèm Hoàn tác.
 * Không có gì để báo thì không vẽ gì.
 */
export default function WatchlistIssues({ notFound, insufficient, loading }: { notFound: string[]; insufficient: string[]; loading: boolean }) {
  const wl = useWatchlists();
  const inList = new Set(wl.active.tickers);
  const bad = [
    ...notFound.filter((t) => inList.has(t)).map((t) => [t, "không tìm thấy"] as const),
    ...insufficient.filter((t) => inList.has(t) && !notFound.includes(t)).map((t) => [t, "chưa đủ 50 phiên dữ liệu"] as const),
  ];
  if (!bad.length && !loading) return null;
  return (
    <div className="wl-issues" data-testid="watchlist-issues" role="status">
      {bad.length > 0 && <span className="wl-issues-lead">⚠ {bad.length} mã chưa lên bảng:</span>}
      {bad.map(([t, why]) => (
        <span key={t} className="wl-issue" title={why}>
          <b>{t}</b> <span className="wl-issue-why">{why}</span>
          <button type="button" aria-label={`Bỏ ${t} khỏi danh mục`} title="Bỏ khỏi danh mục (có Hoàn tác)"
            onClick={() => { const before = wl.removeTicker(t); if (before) watchlistUndo.push(before, t); }}>✕</button>
        </span>
      ))}
      {loading && <span className="wl-muted">Đang chấm điểm mã ngoài universe…</span>}
    </div>
  );
}

function syncText(st: SyncStatus) {
  const at = st.at ? new Date(st.at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : null;
  return st.mode === "synced" ? `☁ Đã đồng bộ theo tài khoản${at ? ` · ${at}` : ""} — mọi máy đăng nhập thấy cùng danh mục`
    : st.mode === "syncing" ? "☁ Đang đồng bộ danh mục…"
    : st.mode === "signed-out" ? "Chưa đăng nhập: danh mục chỉ lưu trên máy này"
    : `☁ Chưa đồng bộ được (${st.error ?? "lỗi"}) — sẽ thử lại`;
}
const useSync = () => useSyncExternalStore(watchlistSyncStatus.subscribe, watchlistSyncStatus.get, watchlistSyncStatus.get);

/** Trạng thái đồng bộ ★ Danh mục theo tài khoản, đủ chữ — trong menu ▾ Danh mục. */
export function SyncLine() {
  const st = useSync();
  if (st.mode === "off") return null;
  return <div data-testid="watchlist-sync" className={st.mode === "error" ? "wl-warn" : "wl-muted"}>{syncText(st)}</div>;
}

/** Biểu tượng ☁ trên dòng trạng thái của bảng (rổ Danh mục); rê chuột / đọc màn hình nghe đủ câu. */
export function SyncBadge() {
  const st = useSync();
  if (st.mode === "off") return null;
  const text = syncText(st);
  const bad = st.mode === "error" || st.mode === "signed-out";
  const Icon = bad ? CloudOff : Cloud;
  return (
    <span className={`wl-sync-badge is-${st.mode}`} data-testid="watchlist-sync-badge" role="img" aria-label={text} title={text}>
      <Icon aria-hidden />{st.mode === "syncing" ? "…" : null}
    </span>
  );
}
