// T-194 (22/12/2026) — khối "VIỆC HÔM NAY": một chỗ thay TodayRibbon + "Thay đổi hôm nay" + dòng chuyển trạng thái của thanh trạng thái.
// Bốn ô: Vào mới · Ra · Cần chú ý · Mua kế tiếp; dòng "Chuyển trạng thái"; "Nhịp quyết định chi tiết" (DecisionPulse) gập ở dưới.
// Chỉ trình bày todayModel() (hàm thuần). Phần tử mang data-hl-layer="compact" (quy ước test vân tay toàn bảng).
import type { ReactNode } from "react";
import type { EliteDecision } from "../../../lib/elite10/decisionTypes";
import { todayModel, type TodayItem, type TodayTone } from "../../../lib/elite10/todayDeck";
import { fmtDate, num } from "./boardParts";

const TONE: Record<TodayTone, { dot: string; ring: string; text: string }> = {
  in: { dot: "bg-emerald-400", ring: "border-emerald-400/35", text: "text-emerald-200" },
  out: { dot: "bg-rose-400", ring: "border-rose-400/35", text: "text-rose-200" },
  warn: { dot: "bg-amber-400", ring: "border-amber-400/35", text: "text-amber-200" },
  next: { dot: "bg-slate-200", ring: "border-white/20", text: "text-slate-100" },
  watch: { dot: "bg-violet-400", ring: "border-violet-400/35", text: "text-violet-200" },
};

function Tile({ id, title, tone, items, empty, onOpen, extra }: { id: string; title: string; tone: TodayTone; items: TodayItem[]; empty: string; onOpen: (t: string) => void; extra?: number }) {
  const c = TONE[tone];
  return (
    <div className={`flex min-w-0 flex-col rounded-lg border bg-q-surface/80 p-2.5 ${items.length ? c.ring : "border-white/10"}`} data-testid={`today-${id}`}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-300">
          <span className={`inline-block h-2 w-2 rounded-full ${items.length ? c.dot : "bg-slate-600"}`} aria-hidden="true" />{title}
        </span>
        <b className={`text-[18px] leading-none ${items.length ? c.text : "text-slate-500"}`} data-testid={`today-${id}-n`}>{items.length + (extra ?? 0)}</b>
      </div>
      {items.length === 0 ? <p className="text-[11px] text-slate-500">{empty}</p> : (
        <ul className="space-y-1">
          {items.map((x) => (
            <li key={`${x.ticker}-${x.text}`} className="flex min-w-0 items-baseline gap-2 text-[11px]">
              <button type="button" onClick={() => onOpen(x.ticker)} className={`shrink-0 font-mono font-bold ${c.text} hover:underline`} data-testid={`today-${id}-${x.ticker}`}>{x.ticker}</button>
              <span className="min-w-0 truncate text-slate-400" title={x.text}>{x.text}</span>
            </li>
          ))}
          {extra ? <li className="text-[11px] text-slate-500">+{extra} mã nữa trong bảng bên dưới</li> : null}
        </ul>
      )}
    </div>
  );
}

export default function TodayDeck({ d, today = [], onOpenTicker, children }: {
  d: EliteDecision; today?: { ticker: string; t: { label: string } }[]; onOpenTicker: (t: string) => void; children?: ReactNode;
}) {
  const m = todayModel(d, today);
  const attnAll = d.portfolio.filter((p) => p.hl && ((p.hl.exitBufferLs != null && p.hl.exitBufferLs < (d.hl!.rule.warnLsPct ?? 70) - (d.hl!.rule.exitLsPct ?? 60)) || (p.hl.warnings?.length ?? 0) > 0)).length;
  const pill = m.frozen
    ? { cls: "border-rose-400/50 bg-rose-500/10 text-rose-200", text: "Chốt dữ liệu — giữ nguyên danh mục" }
    : m.rebalance ? { cls: "border-emerald-400/50 bg-emerald-500/10 text-emerald-200", text: "Phiên cân bằng — được mua mới" }
    : { cls: "border-white/15 bg-white/[0.03] text-slate-300", text: "Chỉ xét bán — mua mới ở phiên cân bằng kế tiếp" };
  return (
    <section className="rounded-xl border border-white/10 bg-q-surface p-3" data-hl-layer="compact" data-testid="today-deck" aria-label="Việc hôm nay">
      <div className="mb-2.5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">Việc hôm nay</p>
          <p className="text-[15px] font-bold text-slate-50">Phiên {fmtDate(m.date)}<span className="ml-2 text-[11px] font-normal text-slate-400">{m.prevDate ? `so với phiên ${fmtDate(m.prevDate)}` : "phiên dựng đầu tiên"} · giữ {m.kept} mã · tiền mặt {m.cash == null ? "—" : `${num(m.cash * 100, 1)}%`}</span></p>
        </div>
        <span className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${pill.cls}`} data-testid="today-pill">{pill.text}</span>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Tile id="in" title="Vào mới" tone="in" items={m.added} empty={m.rebalance ? "Không có mã mới đạt đủ điều kiện." : "Chưa tới phiên mua."} onOpen={onOpenTicker} />
        <Tile id="out" title="Ra" tone="out" items={m.exits} empty="Không bán mã nào." onOpen={onOpenTicker} />
        <Tile id="attn" title="Cần chú ý" tone="warn" items={m.attention} empty="Không có mã nào gần ngưỡng bán hay có cảnh báo." onOpen={onOpenTicker} extra={Math.max(0, attnAll - m.attention.length)} />
        <Tile id="next" title="Mua kế tiếp" tone="next" items={m.next} empty="Hàng chờ trống." onOpen={onOpenTicker} />
      </div>
      {m.moved.length > 0 && (
        <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[11px]" data-testid="today-moved">
          <span className="font-bold uppercase tracking-wide text-slate-400">Chuyển trạng thái</span>
          {m.moved.slice(0, 8).map((x) => (
            <span key={`${x.ticker}-${x.text}`} className="rounded-full border border-violet-400/30 px-2 py-px">
              <button type="button" onClick={() => onOpenTicker(x.ticker)} className="font-mono font-bold text-violet-200 hover:underline">{x.ticker}</button> <span className="text-slate-400">{x.text}</span>
            </span>
          ))}
          {m.moved.length > 8 && <span className="text-slate-500">+{m.moved.length - 8}</span>}
        </p>
      )}
      {children && (
        <details className="mt-2 rounded-lg border border-white/10 bg-white/[0.015] px-2.5 py-1.5" data-testid="today-pulse">
          <summary className="cursor-pointer select-none text-[11px] font-bold text-slate-300">Nhịp quyết định chi tiết · lịch xét, danh mục, hàng chờ, vị trí giá, vốn và sự kiện so với phiên trước</summary>
          <div className="mt-2">{children}</div>
        </details>
      )}
    </section>
  );
}

/** T-194: gộp "Hàng chờ" (QueueDeck + ma trận) và "Theo dõi chờ nền" (HlWatchPanel) thành một khung hai thẻ. Cả hai luôn có trong DOM. */
export function QueueWatchTabs({ queue, watch, queueN, watchN, tab, onTab }: { queue: ReactNode; watch: ReactNode | null; queueN: number; watchN: number; tab: "queue" | "watch"; onTab: (t: "queue" | "watch") => void }) {
  const btn = (id: "queue" | "watch", label: string, n: number) => (
    <button type="button" role="tab" aria-selected={tab === id} onClick={() => onTab(id)} data-testid={`qw-tab-${id}`}
      className={`min-h-[30px] rounded-full border px-3 text-[11px] font-bold ${tab === id ? "border-white/30 bg-white/[0.07] text-slate-50" : "border-white/10 text-slate-400 hover:text-slate-100"}`}>
      {label} <span className="ml-1 rounded-full bg-white/10 px-1.5 text-[11px]">{n}</span>
    </button>
  );
  return (
    <section className="space-y-2" data-hl-layer="compact" data-testid="queue-watch">
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Hàng chờ và chờ nền">
        {btn("queue", "Hàng chờ mua", queueN)}
        {watch != null && btn("watch", "Chờ nền (đã rời vùng mua)", watchN)}
      </div>
      <div hidden={tab !== "queue"} data-testid="qw-panel-queue">{queue}</div>
      {watch != null && <div hidden={tab !== "watch"} data-testid="qw-panel-watch">{watch}</div>}
    </section>
  );
}
