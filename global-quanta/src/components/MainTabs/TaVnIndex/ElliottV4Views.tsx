// Elliott Pro v4 · EW5 — các khối giao diện của engine ew-v4.2 trong bảng Elliott Pro (docs/elliott-pro-v4/03 §2).
//   Màu theo QUANTA UI v2: xanh nhấn chỉ cho vạch / nút đang bật, vàng chỉ cho cảnh báo, ĐẠT xanh lá, KHÔNG ĐẠT đỏ; chữ ≥ 11px.
import { useState } from "react";
import useSWR from "swr";
import { fetchMarketJson, isMarketGatewayEnabled } from "../../../services/marketDataClient";
import { compareManual } from "../../../lib/quant-core/elliott/v4/liveLedger";
import { BellPlus, BellRing } from "lucide-react";
import type { V4Model, V4Row } from "../../../lib/quant-core/elliott/v4/panelModel";
import { DEGREE_VI } from "../../../lib/quant-core/elliott/v4/panelModel";
import ew4 from "../../../lib/quant-core/elliott/eval/ew4-result.json";
import ewr1 from "../../../lib/quant-core/elliott/eval/ewr1-result.json";
import { useElliottAlerts, type ElliottAlert } from "./ElliottAlertsPanel";
import { fmtPrice } from "../../../lib/quant-core/elliott/price";

const fmt = fmtPrice;
const pct = (v: number | null | undefined) => (v == null ? "—" : `${(v * 100).toFixed(1).replace(".", ",")}%`);
const n2 = (v: number | null | undefined) => (v == null ? "—" : v.toFixed(2).replace(".", ","));
const BOX = { background: "rgba(148,163,184,0.04)", border: "1px solid rgba(148,163,184,0.08)", padding: 8 } as const;

/* eslint-disable @typescript-eslint/no-explicit-any */
const R = ew4 as any;
/** Bằng chứng rút gọn (một lần chấm ngoài mẫu EW4, nhãn chuẩn gold-1 đã duyệt + khoá mã băm). */
export const V4_EVIDENCE = {
  engine: R.engine as string,
  asOf: R.data.asOf as string,
  gold: `${R.gold.version} (${R.gold.status === "approved" ? "đã duyệt" : "nháp"})`,
  weekly: { m1: R.weekly.staticOOS.m1F1, m2: R.weekly.staticOOS.m2Label, n2: R.weekly.staticOOS.counted, m4: R.weekly.walkOOS.m4Position, m5: R.weekly.walkOOS.m5FlipsPer20, m7: R.weekly.walkOOS.m7StepsWithViolation },
  daily: { m1: R.daily.staticOOS.m1F1, m2: R.daily.staticOOS.m2Label, n2: R.daily.staticOOS.counted, m4: R.daily.walkOOS.m4Position, m5: R.daily.walkOOS.m5FlipsPer20, m7: R.daily.walkOOS.m7StepsWithViolation },
  m6: R.nesting.m6 as number,
  synthetic: (R.synthetic as { noise: number; m2: number }[]).map((x) => ({ noise: x.noise, m2: x.m2 })),
  gates: R.gates as { name: string; baseline: string; value: string; pass: boolean; rule: string }[],
};
/* eslint-enable @typescript-eslint/no-explicit-any */
/** EW7: kết quả kiểm định đặt trước EW-r1 (chạy một lần). */
export const EWR1 = ewr1 as { verdict: string; label: string; failed: string[]; ranAt: string; gates: { id: string; name: string; value: string; rule: string; pass: boolean }[] };
export const V4_EVIDENCE_LINE = `${EWR1.verdict === "ĐẠT" ? "ĐÃ KIỂM ĐỊNH" : "MÔ TẢ"} · ${V4_EVIDENCE.engine} · ngoài mẫu Tuần: nhãn đúng ${pct(V4_EVIDENCE.weekly.m2)}, vị trí ${pct(V4_EVIDENCE.weekly.m4)} · EW-r1 ${EWR1.verdict}${EWR1.failed.length ? ` (trượt ${EWR1.failed.join(", ")})` : ""}`;

const sideText = (s: "below" | "above") => (s === "below" ? "<" : ">");

export function Ladder({ m }: { m: V4Model }) {
  return (
    <div className="rounded-lg p-2 space-y-1" style={BOX} data-testid="elliott-v4-ladder">
      <p className="text-[11px] font-semibold text-slate-400">Vị trí hiện tại</p>
      <ul className="space-y-0.5">
        {m.rows.map((r) => (
          <li key={r.level} className="flex flex-wrap items-baseline gap-x-1.5 text-[11px] leading-snug" data-testid="elliott-v4-row">
            <span className="w-9 shrink-0 text-slate-500">{r.frame}</span>
            <b className="text-slate-100">{DEGREE_VI[r.degree]}</b>
            <span className="text-slate-400">{r.title}</span>
            {r.current && <span className="text-slate-200">· đang <b>{r.current.text}</b> {r.current.dir > 0 ? "↑" : "↓"}</span>}
            {r.invalidation && <span className="ml-auto font-mono text-slate-500" title={`Vô hiệu: ${r.invalidation.text}`}>vô hiệu {sideText(r.invalidation.side)} {fmt(r.invalidation.price)}</span>}
          </li>
        ))}
      </ul>
      {!m.official && <p className={`text-[11px] ${m.nested ? "text-emerald-300" : "text-rose-300"}`} data-testid="elliott-v4-nested">
        {m.nested ? "✓ Sóng Ngày lồng đúng trong sóng Tuần (cùng một cây)" : "✗ Sóng Ngày chưa lồng trong sóng Tuần"}
      </p>}
    </div>
  );
}

/** Tên thẻ theo hạng THẬT của máy: cách đếm đang ghim hoặc đang xem không tự thành hạng 1. */
export const cardName = (c: V4Model["cards"][number]) => [c.pinned ? "Đang ghim" : null, c.rank != null ? `Hạng ${c.rank}` : c.pinned ? "ngoài ba hạng đầu" : "Cách khác"].filter(Boolean).join(" · ");
export function Cards({ m, pick, onPick, std = false }: { std?: boolean;  m: V4Model; pick: number; onPick: (i: number) => void }) {
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(1, m.cards.length)}, minmax(0, 1fr))` }} data-testid="elliott-v4-cards">
      {m.cards.map((c, i) => (
        <button key={c.id} type="button" aria-pressed={pick === i} onClick={() => onPick(i)} data-testid={`elliott-v4-card-${c.id}`}
          className={`text-left rounded-lg p-2 border ${pick === i ? "border-q-accent/60" : "border-slate-800"}`} style={{ background: "rgba(148,163,184,0.04)", padding: 8 }}>
          <p className="text-[11px] font-semibold text-slate-300">{m.official ? std ? cardName(c) : `Hạng ${i + 1}` : <>{c.id === "primary" ? "Chính" : `Thay thế ${c.id === "alt1" ? 1 : 2}`} · <span className="font-mono">{pct(c.weight)}</span></>}</p>
          <p className="text-[11px] text-slate-100 leading-snug">{c.text}</p>
          {c.invalidation && <p className="text-[11px] font-mono text-slate-500">Vô hiệu {sideText(c.invalidation.side)} {fmt(c.invalidation.price)}</p>}
        </button>
      ))}
    </div>
  );
}

export function GuideChecklist({ m, open }: { m: V4Model; open?: boolean }) {
  const [show, setShow] = useState(!!open);
  const g = m.guide;
  if (!g) return <p className="text-[11px] text-slate-500">Chưa có cấu trúc đã xong để chấm hướng dẫn.</p>;
  return (
    <div className="space-y-1" data-testid="elliott-v4-guide">
      <button type="button" onClick={() => setShow((v) => !v)} aria-expanded={show} className="flex w-full items-center gap-2 text-[11px] text-slate-300">
        <span>Hướng dẫn thoả {g.ok}/{g.total}</span>
        <span className="flex gap-0.5" aria-hidden>{Array.from({ length: g.total }, (_, i) => <span key={i} className={`h-2 w-2 rounded-sm ${i < g.ok ? "bg-q-accent" : "bg-slate-700"}`} />)}</span>
        <span className="ml-auto text-slate-500">{show ? "▾" : "▸"} chi tiết</span>
      </button>
      {show && (
        <div className="space-y-0.5">
          <p className="text-[11px] text-slate-500">{g.title}</p>
          <ul className="space-y-0.5">{g.items.map((x) => (
            <li key={x.key} className={`text-[11px] ${x.value > 0 ? "text-emerald-300/90" : x.value < 0 ? "text-rose-300/90" : "text-slate-500"}`}>
              {x.value > 0 ? "✓" : x.value < 0 ? "✗" : "·"} {x.label} <span className="text-slate-500">(trọng số {n2(x.weight)})</span>
              {x.detail && <span className="block pl-3 text-slate-400">{x.detail}</span>}
            </li>))}
          </ul>
          <p className="text-[11px] text-slate-500">Hướng dẫn chỉ xếp hạng các cách đếm hợp lệ (cộng điểm), không phải luật cứng, không phải xác suất.</p>
        </div>
      )}
    </div>
  );
}

export function InvalidationAlertButton({ r, ticker, official = false }: { r: V4Row; ticker: string; official?: boolean }) {
  const { data, save } = useElliottAlerts();
  if (!data || !r.invalidation) return null;
  const cond = { type: "level" as const, price: r.invalidation.price, side: r.invalidation.side };
  const ex = data.alerts.find((a) => a.symbol === ticker && a.enabled && JSON.stringify(a.condition) === JSON.stringify(cond));
  const toggle = () => {
    const next: ElliottAlert[] = ex ? data.alerts.filter((a) => a.id !== ex.id) : [...data.alerts, {
      id: `v4${Date.now().toString(36)}`, symbol: ticker, timeframe: "D", kind: "invalidation", label: `Elliott ${official ? "v5.3" : "v4"} · ${DEGREE_VI[r.degree]}: vô hiệu — ${r.invalidation!.text} (${fmt(r.invalidation!.price)})`,
      condition: cond, source: "auto", channels: { telegram: false }, enabled: true, oneShot: true, cooldownMin: 240, createdAt: new Date().toISOString(), lastFiredAt: null, firedCount: 0 }];
    void save(next);
  };
  return (
    <button type="button" onClick={toggle} aria-pressed={!!ex} data-testid="elliott-v4-alert"
      className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md border ${ex ? "border-amber-500/50 text-amber-300 bg-amber-500/10" : "border-slate-700 text-slate-300"}`}>
      {ex ? <BellRing className="w-3 h-3" /> : <BellPlus className="w-3 h-3" />}{ex ? "Đã gắn cảnh báo vô hiệu" : "Gắn cảnh báo vô hiệu"}
    </button>
  );
}

export interface V4State { model: V4Model | null; isLoading: boolean; error?: Error; enabled: boolean; startDate: string | null; closeOnlyUntil: string | null }

/** Thẻ Tổng quan (v4): thang vị trí · ô kịch bản · hướng dẫn · vùng mục tiêu · nút hành động. */
export function V4Overview({ st, ticker, layerOn, onToggleLayer }: { st: V4State; ticker: string; layerOn: boolean; onToggleLayer?: () => void }) {
  const [pick, setPick] = useState(0);
  if (!st.enabled) return <p className="text-[11px] text-slate-500">Elliott v4 cần Gateway (lịch sử dài).</p>;
  if (st.isLoading) return (
    <div className="space-y-1.5" data-testid="elliott-v4-loading" aria-busy="true">
      {[0, 1, 2].map((i) => <div key={i} className="h-5 rounded motion-safe:animate-pulse" style={{ background: "rgba(148,163,184,0.08)" }} />)}
      <p className="text-[11px] text-slate-500">Đang tải lịch sử dài và đếm sóng…</p>
    </div>
  );
  if (st.error || !st.model) return <p className="text-[11px] text-slate-500" data-testid="elliott-v4-empty">{st.error ? `Không tải được lịch sử dài cho ${ticker}.` : "Chưa dựng được cây sóng v4 (thiếu nến)."}</p>;
  const m = st.model;
  const target = [...m.rows].reverse().find((r) => r.frame === "Tuần" && r.targets.length);
  const near = [...m.rows].reverse().find((r) => r.invalidation && r.level >= 2) ?? m.rows[0];
  const shortHistory = st.startDate != null && st.startDate > "2015-12-31";
  return (
    <div className="space-y-1.5" data-testid="elliott-v4-overview">
      {shortHistory && <p className="text-[11px] text-amber-300">⚠ Chỉ có dữ liệu từ {st.startDate!.slice(0, 4)} — cách đếm bậc Cycle / Primary không tin cậy.</p>}
      <Ladder m={m} />
      <Cards m={m} pick={pick} onPick={setPick} />
      <p className="text-[11px] text-slate-500">Phần trăm là tỉ trọng điểm giữa các cách đếm, không phải xác suất (chưa hiệu chỉnh).</p>
      <GuideChecklist m={m} />
      {target?.current && (
        <p className="text-[11px] text-slate-300" data-testid="elliott-v4-targets">
          Vùng mục tiêu {target.current.text}: <span className="font-mono">{target.targets.map((t) => fmt(t.price)).join(" – ")}</span>
          <span className="text-slate-500"> ({target.targets.map((t) => t.label).join(" · ")}; tỉ lệ sách, chưa kiểm định)</span>
        </p>
      )}
      <div className="flex flex-wrap gap-1.5">
        {near && <InvalidationAlertButton r={near} ticker={ticker} />}
        {onToggleLayer && (
          <button type="button" onClick={onToggleLayer} aria-pressed={layerOn} data-testid="elliott-v4-toggle"
            className={`text-[11px] px-2 py-0.5 rounded-md border ${layerOn ? "border-q-accent/60 bg-q-accent/15 text-q-accent-strong" : "border-slate-700 text-slate-400"}`}>
            {layerOn ? "Ẩn lớp v4 trên chart" : "Vẽ lớp v4 lên chart"}
          </button>
        )}
      </div>
    </div>
  );
}

/** Thẻ Quy tắc (v4): luật cứng của cấu trúc ở từng bậc + danh sách kiểm hướng dẫn mở sẵn. */
export function V4Rules({ m }: { m: V4Model }) {
  return (
    <div className="space-y-1.5" data-testid="elliott-v4-rules">
      <p className="text-[11px] font-semibold text-slate-300">Luật cứng · {m.official ? "bộ đếm " : "cây v4 "}({m.version})</p>
      <ul className="space-y-0.5">{m.rows.map((r) => (
        <li key={r.level} className="text-[11px] text-slate-300">
          <b>{DEGREE_VI[r.degree]}</b> {r.title}: {r.node.fit
            ? (() => { const hard = r.node.fit.rules.filter((x) => x.severity === "hard"); const ok = hard.filter((x) => x.pass !== false).length; return <span className={ok === hard.length ? "text-emerald-300" : "text-rose-300"}>{ok === hard.length ? "✓" : "✗"} {ok}/{hard.length} luật cứng</span>; })()
            : <span className="text-emerald-300/90">✓ đang hình thành, qua các luật cứng áp dụng được</span>}
          {r.invalidation && <span className="text-slate-500"> · vô hiệu {sideText(r.invalidation.side)} {fmt(r.invalidation.price)} ({r.invalidation.text})</span>}
        </li>))}
      </ul>
      {!m.official && <GuideChecklist m={m} open />}
    </div>
  );
}

/** Thẻ Hiệu quả (v4): bảng M1–M7 ngoài mẫu + cổng EW4 + trạng thái EW-r1. */
export function V4Metrics() {
  const e = V4_EVIDENCE;
  return (
    <div className="space-y-1" data-testid="elliott-v4-metrics">
      <p className="text-[11px] font-semibold text-slate-300">Độ đúng cách đếm v4 · ngoài mẫu (nhãn chuẩn {e.gold}, chấm {e.asOf})</p>
      <table className="w-full text-[11px]">
        <thead><tr className="text-left text-slate-500"><th>Khung</th><th className="text-right">M1 pivot</th><th className="text-right">M2 nhãn</th><th className="text-right">M4 vị trí</th><th className="text-right">M5 lật/20</th><th className="text-right">M7</th></tr></thead>
        <tbody>{(["weekly", "daily"] as const).map((k) => (
          <tr key={k} className="text-slate-300"><td>{k === "weekly" ? "Tuần" : "Ngày"}</td><td className="text-right">{pct(e[k].m1)}</td><td className="text-right">{pct(e[k].m2)} <span className="text-slate-500">({e[k].n2})</span></td>
            <td className="text-right">{pct(e[k].m4)}</td><td className="text-right">{n2(e[k].m5)}</td><td className="text-right">{pct(e[k].m7)}</td></tr>))}
        </tbody>
      </table>
      <p className="text-[11px] text-slate-400">M6 lồng Ngày trong Tuần: {pct(e.m6)} · dữ liệu giả M2: {e.synthetic.map((s) => `${pct(s.noise)} nhiễu ${pct(s.m2)}`).join(" · ")}</p>
      <ul className="space-y-0.5">{e.gates.map((g) => (
        <li key={g.name} className="text-[11px] text-slate-400">{g.name}: {g.value} ({g.rule}) <b className={g.pass ? "text-emerald-300" : "text-rose-300"}>{g.pass ? "ĐẠT" : "KHÔNG ĐẠT"}</b></li>))}
      </ul>
      <p className="text-[11px] font-semibold text-slate-300 pt-1">EW-r1 · kiểm định đặt trước ({EWR1.ranAt.slice(0, 10)})</p>
      <ul className="space-y-0.5" data-testid="elliott-ewr1">{EWR1.gates.map((g) => (
        <li key={g.id} className="text-[11px] text-slate-400">{g.id} {g.name}: {g.value} ({g.rule}) <b className={g.pass ? "text-emerald-300" : "text-rose-300"}>{g.pass ? "ĐẠT" : "KHÔNG ĐẠT"}</b></li>))}
      </ul>
      <p className="text-[11px] text-slate-500">{EWR1.verdict === "ĐẠT" ? "Đạt cả 5 cổng: v4 là mặc định." : "Không đạt đủ 5 cổng: cách đếm v4 hiển thị với nhãn MÔ TẢ (không phải tín hiệu đã kiểm định)."} Đây là kiểm độ đúng của cách đếm so với nhãn chuẩn, không phải lợi thế giao dịch.</p>
    </div>
  );
}

interface V4Summary { total: number; closed: number; hits: number; hitRate: number | null; verdict: string; firstLogged: string | null; vnindexStability: { pairs: number; per20: number | null }; prereg: { minClosed: number; minHitRate: number } }

/** EW6: sổ kịch bản ew-v4 + độ ổn định thật (ảnh chụp hằng ngày trên Gateway). */
export function V4LiveBlock({ ticker }: { ticker: string }) {
  const on = isMarketGatewayEnabled();
  const { data: sum } = useSWR<V4Summary | null>(on ? "elliott-v4-summary" : null, () => fetchMarketJson<V4Summary>("/api/market/elliott/v4/summary").catch(() => null), { revalidateOnFocus: false });
  const { data: snaps } = useSWR<{ stability: { pairs: number; per20: number | null } } | null>(on ? ["elliott-v4-snaps", ticker] : null,
    () => fetchMarketJson<{ stability: { pairs: number; per20: number | null } }>("/api/market/elliott/v4/snapshots", { symbol: ticker, limit: "1" }).catch(() => null), { revalidateOnFocus: false });
  if (!sum || typeof sum.total !== "number" || !sum.vnindexStability || !sum.prereg) return <p className="text-[11px] text-slate-500" data-testid="elliott-v4-live">Sổ ew-v4 chưa có dữ liệu (Gateway ghi mỗi phiên sau 16:15).</p>;
  const st = snaps?.stability && typeof snaps.stability.pairs === "number" ? snaps.stability : null;
  return (
    <div className="space-y-0.5" data-testid="elliott-v4-live">
      <p className="text-[11px] font-semibold text-slate-300">Sổ kịch bản ew-v4 (thời gian thực{sum.firstLogged ? `, từ ${sum.firstLogged}` : ""})</p>
      <p className="text-[11px] text-slate-400">{sum.total} kịch bản · {sum.closed} đã kết thúc · đạt MT1 trước vô hiệu {pct(sum.hitRate)} — cổng: ≥ {sum.prereg.minClosed} kịch bản và ≥ {pct(sum.prereg.minHitRate)}: <b className={sum.verdict === "ĐẠT" ? "text-emerald-300" : sum.verdict === "KHÔNG ĐẠT" ? "text-rose-300" : "text-slate-300"}>{sum.verdict}</b></p>
      <p className="text-[11px] text-slate-400">Độ ổn định thật (lật nhãn / 20 phiên, ảnh chụp hằng ngày): VNINDEX {n2(sum.vnindexStability.per20)} ({sum.vnindexStability.pairs} cặp){ticker !== "VNINDEX" && st ? ` · ${ticker} ${n2(st.per20)} (${st.pairs} cặp)` : ""}</p>
    </div>
  );
}

/** EW6: thẻ "Của tôi" — so cách đếm tay với nhãn máy v4 (cùng ký hiệu trong ±5 ngày, mọi bậc). */
export function V4MineCompare({ m, points, degree = null }: { m: V4Model | null; points: { date: string; label: string }[] | null; degree?: string | null }) {
  if (!points?.length) return <p className="text-[11px] text-slate-500" data-testid="elliott-v4-mine">Chưa có cách đếm tay để so với máy ({m?.official ? "v5.3" : "v4"}).</p>;
  if (!m) return null;
  const r = compareManual(points, m.labels, 5, degree);
  return (
    <p className="text-[11px] text-slate-300" data-testid="elliott-v4-mine">
      So với máy ({m.official ? "v5.3" : "v4"}): <b>{r.matched}/{r.total}</b> điểm cùng nhãn (±5 ngày, {degree ? "cùng bậc" : "mọi bậc"}){r.total && r.matched / r.total < 0.5 ? " — cách đếm của bạn khác máy ở phần lớn điểm" : ""}.
    </p>
  );
}
