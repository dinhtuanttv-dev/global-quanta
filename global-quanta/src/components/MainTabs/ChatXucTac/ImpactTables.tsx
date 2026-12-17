// A3 + B1 + B3 (17/12/2026, docs/vi-mo-tac-dong/02 §3.2, §4) — bảng mã gộp, chi tiết ngành, đồng thuận lớp. Chỉ trong ImpactWorkspace.
// Bảng mã: mỗi chế độ giữ ĐÚNG tập dữ liệu cũ (không trộn thứ hạng):
//   Hưởng lợi = upMovers (F22 ▲), Bất lợi = downMovers (F22 ▼), Nhiều thẻ = Top hưởng lợi (F24), Đổi hạng = movers có hạng trước.
import { useMemo, useState } from "react";
import useSWR from "swr";
import type { CatalystSnapshot, MoverItem } from "../../../types/catalyst";
import type { TopBeneficiaryRow } from "../../../hooks/useTopBeneficiaries";
import { fetchMarketJson } from "../../../services/marketDataClient";
import { consensus, type IcbCatalyst } from "../../../lib/catalyst/impactLinks";
import type { ImpactDoc } from "../../elite10/center/StockImpactCard";
import { Card } from "./ImpactBoard";

const muted = { color: "var(--text-tertiary)" };
export type TickerMode = "benefit" | "harm" | "cards" | "rank";
const MODES: { id: TickerMode; label: string; hint: string }[] = [
  { id: "benefit", label: "Hưởng lợi", hint: "Mã có chiều tích cực, xếp theo điểm tổng hợp của engine (danh sách tăng hạng cũ)" },
  { id: "harm", label: "Bất lợi", hint: "Mã có chiều tiêu cực, xếp theo điểm tổng hợp (danh sách giảm hạng cũ)" },
  { id: "cards", label: "Nhiều thẻ", hint: "Top 10 hưởng lợi kèm số thẻ tin và tin nổi bật (khối Top hưởng lợi cũ)" },
  { id: "rank", label: "Đổi hạng", hint: "Mã có hạng ở lần quét trước — xếp theo mức đổi hạng" },
];

interface Row { ticker: string; direction: "benefit" | "harm"; score: number; rank: number | null; delta: number | null; cards: number | null; label: string }

function rowsOf(mode: TickerMode, snap: Pick<CatalystSnapshot, "upMovers" | "downMovers"> | null | undefined, top: TopBeneficiaryRow[], cardCount: Map<string, number>): Row[] {
  const mv = (m: MoverItem, direction: "benefit" | "harm"): Row => ({ ticker: m.ticker, direction, score: m.compositeScore, rank: m.rank, delta: m.prevRank == null ? null : m.prevRank - m.rank, cards: cardCount.get(m.ticker) ?? null, label: m.label });
  if (mode === "benefit") return (snap?.upMovers ?? []).map((m) => mv(m, "benefit"));
  if (mode === "harm") return (snap?.downMovers ?? []).map((m) => mv(m, "harm"));
  if (mode === "cards") return top.map((t) => ({ ticker: t.ticker, direction: "benefit", score: t.compositeScore, rank: t.rank, delta: null, cards: t.catalystCount, label: t.topDriver }));
  return [...(snap?.upMovers ?? []).map((m) => mv(m, "benefit")), ...(snap?.downMovers ?? []).map((m) => mv(m, "harm"))]
    .filter((r) => r.delta != null && r.delta !== 0).sort((a, b) => Math.abs(b.delta!) - Math.abs(a.delta!) || a.ticker.localeCompare(b.ticker));
}

export function TickerBoard({ snapshot, top, cardCount, tickerIcb, icb, icbName, selected, onPick }: {
  snapshot: CatalystSnapshot | null | undefined; top: TopBeneficiaryRow[]; cardCount: Map<string, number>;
  tickerIcb: Map<string, string>; icb: string | null; icbName: string; selected: string | null; onPick: (t: string) => void;
}) {
  const [mode, setMode] = useState<TickerMode>("benefit");
  const all = useMemo(() => rowsOf(mode, snapshot, top, cardCount), [mode, snapshot, top, cardCount]);
  const rows = icb ? all.filter((r) => tickerIcb.get(r.ticker) === icb) : all;
  return (
    <Card title="Cổ phiếu chịu tác động · chất xúc tác" testId="impact-ticker-board"
      tag={<span className="text-[11px] font-bold px-1.5 py-0.5 rounded" style={{ border: "1px solid rgba(245,158,11,0.35)", color: "var(--q-warn)" }} title='Chiều "tích cực / tiêu cực" của engine chưa kiểm chứng đủ mẫu sạch (X6).'>THỬ NGHIỆM</span>}>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Chế độ bảng mã">
        {MODES.map((m) => (
          <button key={m.id} type="button" role="tab" aria-selected={mode === m.id} title={m.hint} data-testid={`impact-ticker-mode-${m.id}`} onClick={() => setMode(m.id)}
            className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
            style={mode === m.id ? { background: "var(--q-accent-soft)", border: "1px solid var(--q-accent-line)", color: "var(--q-text)" } : { border: "1px solid var(--border)", color: "var(--text-secondary)" }}>{m.label}</button>
        ))}
      </div>
      {icb && <p className="text-[11px]" data-testid="impact-ticker-icb-note" style={muted}>Chỉ mã thuộc ngành {icbName} (theo phân ngành ICB): {rows.length}/{all.length} mã.</p>}
      {!rows.length ? <p className="text-[11px] py-2" style={muted}>{all.length ? "Không có mã nào của ngành đang chọn trong danh sách này." : "Lần quét gần nhất không có mã trong danh sách này."}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-[11px]" style={{ borderCollapse: "collapse", minWidth: 520 }}>
            <thead><tr style={muted}>
              <th className="text-left font-normal">#</th><th className="text-left font-normal">Mã</th><th className="font-normal">Chiều</th>
              <th className="font-normal" title="Điểm tổng hợp 0–100 của engine (độ nổi bật của tín hiệu, không phải xác suất)">Điểm</th>
              <th className="font-normal" title="Hạng đổi so với lần quét trước (+ = lên hạng)">Δ hạng</th><th className="font-normal">Thẻ</th><th className="text-left font-normal">Tin nổi bật</th>
            </tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.direction}-${r.ticker}`} data-testid={`impact-ticker-row-${r.ticker}`} aria-selected={selected === r.ticker} onClick={() => onPick(r.ticker)}
                  style={{ borderTop: "1px solid rgba(148,163,184,0.08)", cursor: "pointer", background: selected === r.ticker ? "var(--q-accent-soft)" : undefined }}>
                  <td className="py-1 font-mono tabular-nums" style={muted}>{r.rank ?? i + 1}</td>
                  <td className="font-bold" style={{ color: "var(--q-text)" }}>{r.ticker}</td>
                  <td className="text-center" style={{ color: r.direction === "benefit" ? "var(--positive)" : "var(--negative)" }}>{r.direction === "benefit" ? "▲ tích cực" : "▼ tiêu cực"}</td>
                  <td className="text-center font-bold font-mono tabular-nums" style={{ color: "var(--q-text)" }}>{r.score}</td>
                  <td className="text-center font-mono tabular-nums" style={{ color: r.delta == null || r.delta === 0 ? "var(--text-tertiary)" : r.delta > 0 ? "var(--positive)" : "var(--negative)" }}>{r.delta == null ? "mới" : r.delta === 0 ? "=" : `${r.delta > 0 ? "+" : ""}${r.delta}`}</td>
                  <td className="text-center font-mono tabular-nums" style={muted}>{r.cards ?? "—"}</td>
                  <td style={{ color: "var(--text-secondary)", maxWidth: 360 }} className="truncate" title={r.label}>{r.label || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-[11px]" style={muted}>Bấm một mã để xem tác động lên mã đó. “Thẻ” là số thẻ tin khớp mã trong snapshot — một tin có thể nằm ở nhiều ngành, nên đây không phải số sự kiện độc lập.</p>
    </Card>
  );
}

/** Chi tiết ngành đang chọn (B1): mọi mã của ngành có chiều tác động, xếp theo điểm; đánh dấu thành phần lớn. */
export function SectorDetail({ icb, name, data, constituents, onPickTicker, onOpenWorld, canOpenWorld, onClose }: {
  icb: string; name: string; data: IcbCatalyst | undefined; constituents: Map<string, number>;
  onPickTicker: (t: string) => void; onOpenWorld: () => void; canOpenWorld: boolean; onClose: () => void;
}) {
  const sig = data?.signals ?? [];
  const nb = sig.filter((s) => s.direction === "benefit").length, nh = sig.length - nb;
  return (
    <Card title={`Ngành đang chọn · ${name} (ICB ${icb})`} testId="impact-sector-detail">
      <div className="flex flex-wrap items-center gap-2 text-[11px]" style={{ color: "var(--text-secondary)" }}>
        <span>Xúc tác: <b style={{ color: "var(--positive)" }}>▲ {nb}</b> · <b style={{ color: "var(--negative)" }}>▼ {nh}</b> mã{data?.sectors.length ? ` · nhóm engine: ${data.sectors.join(", ")}` : ""}</span>
        <span className="ml-auto flex gap-1.5">
          {canOpenWorld && <button type="button" onClick={onOpenWorld} data-testid="impact-open-world" className="rounded px-1.5 py-0.5 text-[11px] font-bold" style={{ border: "1px solid var(--q-accent-line)", color: "var(--q-text)" }}>Phân tích ngành thế giới</button>}
          <button type="button" onClick={onClose} className="rounded px-1.5 py-0.5 text-[11px]" style={{ border: "1px solid var(--border)", color: "var(--text-secondary)" }}>Đóng</button>
        </span>
      </div>
      {sig.length ? (
        <div className="flex flex-wrap gap-1.5" data-testid="impact-sector-tickers">
          {sig.map((s) => {
            const w = constituents.get(s.ticker);
            return (
              <button key={s.ticker} type="button" onClick={() => onPickTicker(s.ticker)} data-testid={`impact-sector-ticker-${s.ticker}`}
                title={`${s.direction === "benefit" ? "Tích cực" : "Tiêu cực"} · điểm ${s.score}${w != null ? ` · thành phần lớn ${(w * 100).toFixed(1)}%` : " · không thuộc nhóm thành phần lớn"}`}
                className="rounded px-1.5 py-0.5 text-[11px] font-bold"
                style={{ border: `1px solid ${s.direction === "benefit" ? "rgba(16,185,129,0.4)" : "rgba(244,63,94,0.4)"}`, color: s.direction === "benefit" ? "var(--positive)" : "var(--negative)" }}>
                {s.direction === "benefit" ? "▲" : "▼"} {s.ticker} <span style={muted}>{s.score}</span>{w != null ? <span style={{ color: "var(--q-text-2)" }}> ★</span> : null}
              </button>
            );
          })}
        </div>
      ) : <p className="text-[11px]" style={muted}>Lần quét gần nhất không có mã nào của ngành mang chiều tác động.</p>}
      <p className="text-[11px]" style={muted}>Mã nối với ngành qua phân ngành ICB (không chỉ 5 mã lớn). ★ = thuộc nhóm thành phần lớn của bảng chiến lược. Điểm là điểm tổng hợp của engine xúc tác (THỬ NGHIỆM).</p>
    </Card>
  );
}

const VERDICT_VI = { "agree-up": "Các lớp có tín hiệu cùng chiều tích cực", "agree-down": "Các lớp có tín hiệu cùng chiều tiêu cực", conflict: "Các lớp mâu thuẫn", thin: "Quá ít lớp có chiều để so" } as const;

/** B3: đồng thuận / mâu thuẫn giữa các lớp của hồ sơ 7 lớp — chỉ mô tả. Dùng chung bộ đệm SWR với StockImpactCard. */
export function ConsensusStrip({ ticker }: { ticker: string }) {
  const { data } = useSWR<ImpactDoc>(["elite-impact", ticker], () => fetchMarketJson<ImpactDoc>(`/api/elite/impact/${encodeURIComponent(ticker)}`), { revalidateOnFocus: false, dedupingInterval: 5 * 60_000 });
  if (!data?.layers) return null;
  const c = consensus(data.layers);
  const tone = c.verdict === "conflict" ? "var(--q-warn)" : c.verdict === "agree-up" ? "var(--positive)" : c.verdict === "agree-down" ? "var(--negative)" : "var(--text-secondary)";
  return (
    <div data-testid="impact-consensus" className="rounded-lg px-3 py-2 text-[11px]" style={{ border: "1px solid rgba(148,163,184,0.15)", background: "rgba(148,163,184,0.04)", color: "var(--text-secondary)" }}>
      <b style={{ color: tone }}>{VERDICT_VI[c.verdict]}</b>
      {" · "}▲ {c.up.length ? c.up.join(", ") : "—"} · ▼ {c.down.length ? c.down.join(", ") : "—"}
      {c.missing ? ` · ${c.missing} lớp chưa có dữ liệu` : ""}
      <span style={muted}> — chỉ đếm số lớp, không phải điểm; mỗi lớp có mức bằng chứng riêng ở bảng dưới.{c.mergedNews ? " Xúc tác và sự kiện có thể cùng một tin gốc nên tính là một." : ""}</span>
    </div>
  );
}

interface ReactionItem { sourceId: string; title: string; direction: string; publishedAt: string | null; baseDate?: string; lastDate?: string; sessions?: number; partial?: boolean; stockPct?: number | null; indexPct?: number | null; reasonVi?: string }
interface ReactionDoc { ticker: string; items: ReactionItem[]; noteVi: string }
const pctVi = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : `${v > 0 ? "+" : ""}${(v * 100).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);
const dm = (s?: string | null) => (s ? s.slice(0, 10).split("-").reverse().slice(0, 2).join("/") : "—");

/** B4: giá đã đi bao xa kể từ mỗi tin trực tiếp của mã — biến động thô, như đọc biểu đồ (không lợi suất vượt theo chiều; sổ X6-F đang bịt mắt). */
export function ReactionPanel({ ticker }: { ticker: string }) {
  const { data, error, isLoading } = useSWR<ReactionDoc>(["impact-reaction", ticker], () => fetchMarketJson<ReactionDoc>(`/api/catalysts/reaction/${encodeURIComponent(ticker)}`), { revalidateOnFocus: false, dedupingInterval: 5 * 60_000, shouldRetryOnError: false });
  return (
    <Card title={`Giá sau tin · ${ticker}`} testId="impact-reaction">
      {isLoading ? <p className="text-[11px] italic" style={muted}>Đang tính…</p>
        : error ? <p className="text-[11px]" style={muted}>Chưa tính được phản ứng giá: {String((error as Error).message ?? error)}</p>
        : !data?.items.length ? <p className="text-[11px]" style={muted}>Lần quét gần nhất không có tin trực tiếp nào gắn với {ticker}.</p>
        : <ul className="space-y-1" style={{ listStyle: "none", padding: 0 }}>
            {data.items.map((it) => (
              <li key={it.sourceId} data-testid={`impact-reaction-${it.sourceId}`} className="text-[11px] rounded px-2 py-1" style={{ background: "rgba(148,163,184,0.05)", color: "var(--text-secondary)" }}>
                <span style={{ color: it.direction === "benefit" ? "var(--positive)" : it.direction === "harm" ? "var(--negative)" : "var(--text-tertiary)" }}>{it.direction === "benefit" ? "▲" : it.direction === "harm" ? "▼" : "•"}</span>{" "}
                <span style={{ color: "#f1f5f9" }}>{it.title || it.sourceId}</span>
                <br />
                {it.reasonVi ? <span style={muted}>{it.reasonVi}</span> : (
                  <span>Tin ngày {dm(it.publishedAt && new Date(Date.parse(it.publishedAt) + 7 * 3600_000).toISOString())} · từ đóng cửa {dm(it.baseDate)} sau {it.sessions} phiên{it.partial ? " (phiên cuối đang giao dịch)" : ""}: {ticker} <b style={{ color: "#f1f5f9" }}>{pctVi(it.stockPct)}</b> · VN-Index {pctVi(it.indexPct)}</span>
                )}
              </li>
            ))}
          </ul>}
      <p className="text-[11px]" style={muted}>{data?.noteVi ?? "Biến động thô kể từ tin — không phải lợi suất vượt theo chiều tín hiệu, không phải kiểm định."} Chiều ▲/▼ là chiều engine gán (THỬ NGHIỆM).</p>
    </Card>
  );
}
