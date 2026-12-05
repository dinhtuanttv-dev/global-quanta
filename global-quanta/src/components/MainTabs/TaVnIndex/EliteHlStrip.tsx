// 05/12/2026 — Danh mục Elite HL + cổ phiếu chờ (tab Quyết định › 1. Bảng quyết định hôm nay) trong tab Kỹ thuật › 1. Phân tích kỹ thuật.
// Đặt CÙNG HÀNG với thanh tab con (khoảng trống bên phải) -> không tốn thêm chiều cao ở màn rộng; màn hẹp xuống một dòng cuộn ngang.
// Cùng nguồn /api/elite/decision (khoá SWR "elite-decision" dùng chung với tab Quyết định — không gọi thêm Gateway), không thêm số mới.
// Bấm mã -> mở mã đó trên chart. Chỉ chọn mã, không đổi danh mục; mô tả, không phải khuyến nghị.
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEliteDecision } from "../../../hooks/elite10/useEliteCenter";
import { hlPicks, type EliteDecision, type PzState } from "../../../lib/elite10/decisionTypes";
import { PZ_VI } from "../../../lib/elite10/cockpit";

export type StripGroup = "portfolio" | "queue" | "watch";
export interface StripItem { ticker: string; rank: number | null; weight: number | null; pz: PzState | null; title: string }

const pctTxt = (x: number | null | undefined, signed = false) =>
  x == null || !Number.isFinite(x) ? "—" : `${signed && x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`;
const LANE_VI = { CORE: "Lõi", RUNNER: "Chạy lãi", WAIT: "Chờ nền" } as const;

/** Ba nhóm của bảng quyết định: danh mục đang giữ (theo hạng HL), hàng chờ, theo dõi chờ nền (chỉ mã CHƯA giữ — mã đang giữ đã ở danh mục). */
export function eliteStripGroups(d: EliteDecision | null | undefined): Record<StripGroup, StripItem[]> {
  const picks = hlPicks(d).slice().sort((a, b) => (a.hl.rank ?? 999) - (b.hl.rank ?? 999));
  const portfolio = picks.map((p) => ({
    ticker: p.ticker, rank: p.hl.rank ?? null, weight: p.weight ?? null, pz: p.hl.pz?.state ?? null,
    title: [`${p.ticker} · hạng HL ${p.hl.rank ?? "—"} · tỷ trọng ${pctTxt(p.weight)}`,
      `${p.hl.pz?.lane ? LANE_VI[p.hl.pz.lane] : p.hl.status === "NEW" ? "Vào mới" : "Đang giữ"}${p.hl.pz ? ` · ${PZ_VI[p.hl.pz.state]}` : ""}`,
      p.hl.sinceRet != null ? `Từ phiên vào: ${pctTxt(p.hl.sinceRet, true)}` : null,
      ...(p.hl.warnings ?? [])].filter(Boolean).join("\n"),
  }));
  const queue = (d?.hl?.queue ?? []).map((q) => ({
    ticker: q.ticker, rank: q.hlRank ?? null, weight: null, pz: q.pz?.state ?? null,
    title: `${q.ticker} · hạng HL ${q.hlRank}${q.reasonVi ? `\n${q.reasonVi}` : ""}`,
  }));
  const held = new Set(picks.map((p) => p.ticker));
  const watch = (d?.hl?.watch ?? []).filter((w) => !w.held && !held.has(w.ticker)).map((w) => ({
    ticker: w.ticker, rank: w.hlRank ?? null, weight: null, pz: w.pz?.state ?? null,
    title: `${w.ticker} · hạng HL ${w.hlRank ?? "—"} · ${PZ_VI[w.pz.state]} (chờ nền, chưa giữ)`,
  }));
  return { portfolio, queue, watch };
}

const GROUP_VI: Record<StripGroup, string> = { portfolio: "Danh mục", queue: "Hàng chờ", watch: "Chờ nền" };
const PZ_DOT: Partial<Record<PzState, string>> = {
  BUY_ZONE: "#22c55e", IN_BASE: "var(--q-accent, #4f8ef7)", EXTENDED: "#f59e0b", COOLING: "#94a3b8", REBASING: "#94a3b8", FAILED: "#ef4444",
};
const KEY = "gq.ta.eliteStrip";
function loadPref(): { open: boolean; group: StripGroup } {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (v && typeof v.open === "boolean" && v.group in GROUP_VI) return v; } catch { /* mặc định */ }
  return { open: true, group: "portfolio" };
}

export function EliteHlStripView({ d, loading, error, current, onPick }: {
  d: EliteDecision | null | undefined; loading: boolean; error: string | null; current: string | null; onPick: (ticker: string) => void;
}) {
  const [pref, setPref] = useState(loadPref);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(pref)); } catch { /* bỏ qua */ } }, [pref]);
  const groups = useMemo(() => eliteStripGroups(d), [d]);
  const items = groups[pref.group];
  const frozen = Boolean(d?.hl?.dataGuard?.frozen);
  const date = d?.date ? d.date.slice(5).split("-").reverse().join("/") : null;

  if (!pref.open) {
    return (
      <button type="button" className="ws-btn" data-testid="elite-strip-open" onClick={() => setPref((p) => ({ ...p, open: true }))} title="Hiện Danh mục Elite HL">
        Elite HL{groups.portfolio.length ? ` · ${groups.portfolio.length}` : ""} <ChevronRight className="w-3.5 h-3.5" />
      </button>
    );
  }
  return (
    <div data-testid="elite-strip" role="region" aria-label="Danh mục Elite HL và cổ phiếu chờ"
      className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl px-2 py-1 text-[11px]"
      style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)", color: "var(--q-text)" }}>
      <span className="shrink-0 font-semibold whitespace-nowrap" title={d?.hl ? `Cổ phiếu ${pctTxt(d.hl.invested)} · Tiền mặt ${pctTxt(d.hl.cash)}` : undefined}>
        Elite HL{date ? <span className="font-normal opacity-60"> · {date}</span> : null}
      </span>
      {frozen && <span className="shrink-0 rounded px-1 text-[10px] font-semibold" style={{ background: "rgba(245,158,11,0.18)", color: "#fcd34d" }} title={d?.hl?.dataGuard?.reasonsVi.join("; ")}>ĐÓNG BĂNG</span>}
      <div role="tablist" aria-label="Nhóm mã" className="flex shrink-0 items-center gap-0.5">
        {(Object.keys(GROUP_VI) as StripGroup[]).map((g) => (
          <button key={g} type="button" role="tab" aria-selected={pref.group === g} data-testid={`elite-strip-tab-${g}`}
            onClick={() => setPref((p) => ({ ...p, group: g }))}
            className="rounded-md px-1.5 py-0.5 whitespace-nowrap"
            style={pref.group === g ? { background: "var(--q-accent-soft, rgba(79,142,247,0.18))", color: "var(--q-text)" } : { color: "var(--q-text-2, #94a3b8)" }}>
            {GROUP_VI[g]} <span className="num opacity-70">{groups[g].length}</span>
          </button>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto" style={{ scrollbarWidth: "none" }} data-testid="elite-strip-items">
        {items.length === 0 ? (
          <span className="whitespace-nowrap opacity-60" data-testid="elite-strip-empty">
            {error && !d ? "Không tải được danh mục" : loading && !d ? "Đang tải…" : !d?.hl ? "Chưa có danh mục Elite HL" : pref.group === "portfolio" ? "Danh mục 100% tiền mặt" : "Không có mã"}
          </span>
        ) : items.map((it) => {
          const active = it.ticker === current;
          return (
            <button key={it.ticker} type="button" onClick={() => onPick(it.ticker)} title={it.title} aria-current={active ? "true" : undefined}
              data-testid={`elite-strip-${it.ticker}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 whitespace-nowrap"
              style={{ border: `1px solid ${active ? "var(--q-accent, #4f8ef7)" : "var(--q-line-2, rgba(255,255,255,0.12))"}`, background: active ? "var(--q-accent-soft, rgba(79,142,247,0.18))" : "transparent" }}>
              {it.pz && <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: PZ_DOT[it.pz] ?? "#64748b" }} />}
              <b className="font-semibold">{it.ticker}</b>
              {it.weight != null && <span className="num opacity-70">{pctTxt(it.weight)}</span>}
            </button>
          );
        })}
      </div>
      <button type="button" className="shrink-0 opacity-70 hover:opacity-100" aria-label="Thu gọn Danh mục Elite HL" title="Thu gọn"
        data-testid="elite-strip-close" onClick={() => setPref((p) => ({ ...p, open: false }))}><ChevronLeft className="w-3.5 h-3.5" /></button>
    </div>
  );
}

/** Dải Elite HL cho tab Kỹ thuật — chỉ tải khi tab con 1 đang mở. */
export default function EliteHlStrip({ enabled, current, onPick }: { enabled: boolean; current: string | null; onPick: (ticker: string) => void }) {
  const { data, error, isLoading } = useEliteDecision(enabled);
  return <EliteHlStripView d={data} loading={isLoading} error={error ? String((error as Error).message ?? error) : null} current={current} onPick={onPick} />;
}
