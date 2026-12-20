// EW5 (03/12/2026) — Elliott Pro v4: Tổng quan / Quy tắc / Hiệu quả đọc MỘT cây (ew-v4.2, lịch sử dài Gateway, Tuần -> Ngày lồng nhau);
//   cây v3 (kịch bản có sổ ew-scn-1.0) giữ ở tab Kịch bản; so sánh v4 / v3 / GET cũ ở tab Theo sách (docs/elliott-pro-v4/03).
// EP4 (24/10/2026) — BẢNG "ELLIOTT PRO": một bảng duy nhất cho mọi thứ về Elliott, thay các khối rời.
//   Tổng quan — vị trí trên cây sóng v3 theo khung Tuần / Ngày / (khung trong ngày đang xem), nhãn kép, bật lớp + chế độ.
//   Kịch bản  — kịch bản có vòng đời + "Theo dõi kịch bản" (tạo một lần 3 cảnh báo: kích hoạt · mục tiêu 1 · vô hiệu).
//   Quy tắc   — quy tắc cứng / mềm của cấu trúc ở bậc hiển thị và các sóng con.
//   Hiệu quả  — sổ theo dõi thời gian thực (Gateway) + kiểm định lịch sử (EP5).
//   Của tôi   — chỉnh tay cách đếm, lịch sử phiên bản, cảnh báo.
//   Theo sách — engine GET cũ (E1–E6, DW1–DW9) để đối chiếu theo sách.
import { useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { Bell, BellRing, Eye, EyeOff } from "lucide-react";
import useSWR from "swr";
import { fetchMarketJson, isMarketGatewayEnabled } from "../../../services/marketDataClient";
import { aggregateToWeekly } from "../../../lib/ta-command-center/TimeframeController";
import type { OhlcvBar } from "../../../lib/ta-command-center/types";
import { buildWaveTree, describePosition, treeCovers, type WaveNode, type WaveTree } from "../../../lib/quant-core/elliott/v3/waveTree";
import { EP1_VALIDATION } from "../../../lib/quant-core/elliott/v3/validation";
import { STATE_LABEL, type EwScenario } from "../../../lib/quant-core/elliott/v3/scenarios";
import { displayLevel, ELLIOTT_PRO_MODES, type ElliottProMode, type ScenarioView } from "../../../lib/ta-command-center/chart/elliottProScene";
import { PATTERN_NAME } from "../../../lib/quant-core/elliott/patterns";
import { ElliottLedgerSummary, ElliottScenarioList } from "./ElliottScenarioList";
import { useElliottAlerts, type ElliottAlert } from "./ElliottAlertsPanel";
import { EP5_BACKTEST } from "../../../lib/quant-core/elliott/v3/backtestResults";
import { useElliottV4 } from "../../../hooks/useElliottV4";
import { V4_EVIDENCE_LINE, V4LiveBlock, V4Metrics, V4MineCompare, V4Overview, V4Rules } from "./ElliottV4Views";
import { DEGREE_VI } from "../../../lib/quant-core/elliott/v4/panelModel";

const CARD = { background: "rgba(2,6,15,0.6)", border: "1px solid rgba(148,163,184,0.1)", padding: 12 } as const;
type Tab = "overview" | "scenarios" | "rules" | "performance" | "mine" | "book";
const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Tổng quan" }, { id: "scenarios", label: "Kịch bản" }, { id: "rules", label: "Quy tắc" },
  { id: "performance", label: "Hiệu quả" }, { id: "mine", label: "Của tôi" }, { id: "book", label: "Theo sách" },
];
const fmt = (v: number) => Math.round(v).toLocaleString("vi-VN");
const toCandles = (bars: OhlcvBar[]) => bars.map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume }));

/** Ba cảnh báo của một kịch bản (máy chủ chỉ so giá): kích hoạt (mức / đường B–D trên khung D), mục tiêu 1, vô hiệu. */
export function alertsForScenario(sc: EwScenario, ticker: string, tf: string): Omit<ElliottAlert, "id" | "createdAt" | "lastFiredAt" | "firedCount">[] {
  const up = sc.dir > 0;
  const base = { symbol: ticker, timeframe: tf, source: "auto" as const, channels: { telegram: false }, enabled: true, oneShot: true, cooldownMin: 240 };
  const trigger = sc.trigger.line && tf === "D"
    ? { type: "line" as const, a: { date: sc.trigger.line.a.time.slice(0, 10), price: sc.trigger.line.a.price }, b: { date: sc.trigger.line.b.time.slice(0, 10), price: sc.trigger.line.b.price }, side: (up ? "above" : "below") as "above" | "below" }
    : { type: "level" as const, price: sc.trigger.price, side: (up ? "above" : "below") as "above" | "below" };
  return [
    { ...base, kind: "channel", label: `${sc.title}: kích hoạt — ${sc.trigger.text}`, condition: trigger },
    { ...base, kind: "target", label: `${sc.title}: mục tiêu 1 ${sc.targets[0].label} ${fmt(sc.targets[0].price)}`, condition: { type: "level", price: sc.targets[0].price, side: up ? "above" : "below" } },
    { ...base, kind: "invalidation", label: `${sc.title}: vô hiệu — ${sc.invalidation.text}`, condition: { type: "level", price: sc.invalidation.price, side: up ? "below" : "above" } },
  ];
}

export function FollowButton({ sc, ticker, tf }: { sc: EwScenario; ticker: string; tf: string }) {
  const { data, save } = useElliottAlerts();
  if (!data || sc.provisional) return null;
  const want = alertsForScenario(sc, ticker, tf);
  const same = (a: ElliottAlert, w: (typeof want)[number]) => a.symbol === ticker && JSON.stringify(a.condition) === JSON.stringify(w.condition);
  const following = want.every((w) => data.alerts.some((a) => a.enabled && same(a, w)));
  const toggle = () => {
    const next = following ? data.alerts.filter((a) => !want.some((w) => same(a, w)))
      : [...data.alerts, ...want.filter((w) => !data.alerts.some((a) => same(a, w))).map((w, k) => ({ ...w, id: `f${Date.now().toString(36)}${k}`, createdAt: new Date().toISOString(), lastFiredAt: null, firedCount: 0 }))];
    void save(next as ElliottAlert[]);
  };
  return (
    <button type="button" onClick={toggle} aria-pressed={following} data-testid="elliott-follow"
      className={`inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded border ${following ? "border-amber-500/50 text-amber-300 bg-amber-500/10" : "border-slate-700 text-slate-300"}`}
      title="Tạo một lần 3 cảnh báo: kích hoạt · mục tiêu 1 · vô hiệu (máy chủ kiểm mỗi phút trong phiên)">
      {following ? <BellRing className="w-3 h-3" /> : <Bell className="w-3 h-3" />}{following ? "Đang theo dõi" : "Theo dõi kịch bản"}
    </button>
  );
}

export function RuleBlock({ n, title }: { n: WaveNode; title: string }) {
  return (
    <div className="space-y-0.5">
      <p className="text-[11px] text-slate-200"><span className="text-slate-400">{title}:</span> <b className="text-amber-300">{n.pattern}</b> {n.pattern ? PATTERN_NAME[n.pattern] : ""} {n.complete ? "" : "(đang hình thành)"}</p>
      {n.fit ? (
        <ul className="text-[11px] space-y-0.5">{n.fit.rules.map((r) => (
          <li key={r.id} className={r.pass === false ? (r.severity === "hard" ? "text-rose-300" : "text-slate-500") : r.pass ? "text-emerald-300/90" : "text-slate-500"}>
            {r.pass === false ? "✗" : r.pass ? "✓" : "…"} {r.severity === "hard" ? "[cứng]" : "[mềm]"} {r.text}
          </li>))}
        </ul>
      ) : <p className="text-[11px] text-slate-500">Cấu trúc đang hình thành: đã qua các quy tắc cứng áp dụng được (sóng 2 không vượt gốc, sóng 3 vượt đỉnh 1, sóng 4 không lấn sóng 1…) và quy tắc cực trị.</p>}
    </div>
  );
}

interface LedgerRow { scenario: EwScenario; loggedAt: string; state: keyof typeof STATE_LABEL; outcome: string | null }

export function SymbolLedger({ ticker }: { ticker: string }) {
  const { data } = useSWR<{ rows: LedgerRow[] } | null>(isMarketGatewayEnabled() ? ["elliott-ledger", ticker] : null,
    () => fetchMarketJson<{ rows: LedgerRow[] }>("/api/market/elliott/ledger", { symbol: ticker }).catch(() => null), { revalidateOnFocus: false });
  if (!data?.rows.length) return <p className="text-[11px] text-slate-500">Sổ chưa có kịch bản của {ticker} (ghi sổ mỗi phiên sau 16:10).</p>;
  return (
    <ul className="space-y-0.5" data-testid="elliott-symbol-ledger">
      {data.rows.slice(0, 12).map((r) => (
        <li key={r.scenario.id} className="text-[11px] text-slate-400">
          <span className="font-mono">{r.loggedAt}</span> · {r.scenario.title} {r.scenario.dir > 0 ? "↑" : "↓"} (bậc {r.scenario.level}) · <span className="text-slate-200">{STATE_LABEL[r.state]}</span>
          {r.outcome && <span className={r.outcome === "hit" ? "text-emerald-300" : "text-rose-300"}> · {r.outcome === "hit" ? "đạt MT1 trước vô hiệu" : "vô hiệu sau kích hoạt"}</span>}
        </li>
      ))}
    </ul>
  );
}

export function BacktestTable() {
  const b = EP5_BACKTEST;
  const pct = (v: number | null) => (v == null ? "—" : `${(v * 100).toFixed(1).replace(".", ",")}%`);
  return (
    <div className="space-y-1" data-testid="elliott-backtest">
      <p className="text-[11px] text-slate-400">{b.summary}</p>
      <table className="w-full text-[11px]">
        <thead><tr className="text-slate-500 text-left"><th>Mẫu</th><th className="text-right">Kết thúc</th><th className="text-right">Đạt MT1</th><th className="text-right">Ngẫu nhiên</th><th className="text-right">z</th></tr></thead>
        <tbody>{b.byTemplate.map((r) => (
          <tr key={r.template} className="text-slate-300"><td>{r.title}</td><td className="text-right">{r.n}</td><td className="text-right">{pct(r.hitRate)}</td><td className="text-right">{pct(r.expectedRate)}</td>
            <td className={`text-right ${r.z != null && r.z >= 1.96 ? "text-emerald-300" : r.z != null && r.z <= -1.96 ? "text-rose-300" : ""}`}>{r.z == null ? "—" : r.z.toFixed(2).replace(".", ",")}</td></tr>))}
          <tr className="text-slate-100 font-semibold border-t border-slate-800"><td>Tất cả</td><td className="text-right">{b.all.n}</td><td className="text-right">{pct(b.all.hitRate)}</td><td className="text-right">{pct(b.all.expectedRate)}</td><td className="text-right">{b.all.z == null ? "—" : b.all.z.toFixed(2).replace(".", ",")}</td></tr>
        </tbody>
      </table>
      <p className="text-[11px]">Kết luận theo đăng ký trước: <b className={b.verdict === "ĐẠT" ? "text-emerald-300" : "text-rose-300"}>{b.verdict}</b></p>
    </div>
  );
}

interface Props {
  /** Super Chart: yêu cầu mở tab từ bên ngoài (mỗi yêu cầu là một đối tượng mới). */
  tabRequest?: { tab: string; n: number } | null;
  ticker: string;
  timeframe: string;
  tree: WaveTree | null;
  scenarios: ScenarioView[];
  dailyBars: OhlcvBar[];
  layerOn: boolean;
  onToggleLayer: () => void;
  mode: ElliottProMode;
  onMode: (m: ElliottProMode) => void;
  mine: ReactNode;
  book: ReactNode;
  /** EW5: lớp chart Elliott v4 (mặc định tắt). */
  v4LayerOn?: boolean;
  onToggleV4Layer?: () => void;
  /** EW6: cách đếm tay đang dùng (để so với máy v4 ở thẻ Của tôi). */
  minePoints?: { date: string; label: string }[] | null;
}

/** Khung v3 (Tuần / Ngày / khung trong ngày) — chỉ còn để đối chiếu ở tab Theo sách. */
export function V3Frames({ frames }: { frames: { tag: string; t: WaveTree | null }[] }) {
  return (
    <div className="space-y-1" data-testid="elliott-v3-frames">
      {frames.map((f) => (
        <div key={f.tag} className="rounded-lg p-2" style={{ background: "rgba(148,163,184,0.04)" }}>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-black px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">{f.tag}</span>
            {f.t?.dualLabel && <span className="text-[11px] px-1 rounded border border-amber-500/40 text-amber-300">{f.t.dualLabel}</span>}
            {f.t && <span className="ml-auto text-[11px] text-slate-500">{f.t.levels.length - 1} bậc · ngưỡng {(f.t.basePct * 100).toFixed(1).replace(".", ",")}%</span>}
          </div>
          <p className={`text-[11px] leading-snug ${treeCovers(f.t) ? "text-slate-200" : "text-slate-500"}`}>{f.t ? describePosition(f.t) : "Chưa đủ nến."}</p>
        </div>
      ))}
    </div>
  );
}

export default function ElliottProPanel({ ticker, timeframe, tree, scenarios, dailyBars, layerOn, onToggleLayer, mode, onMode, mine, book, tabRequest, v4LayerOn = false, onToggleV4Layer, minePoints = null }: Props) {
  const [tab, setTab] = useState<Tab>("overview");
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  // Super Chart: thanh công cụ yêu cầu mở một tab (VD "Chỉnh tay cách đếm" -> tab Của tôi); n đổi mỗi lần yêu cầu.
  useEffect(() => { if (tabRequest) setTab(tabRequest.tab as Tab); }, [tabRequest]);
  const v4 = useElliottV4(ticker);
  const v4State = { model: v4.model, isLoading: v4.isLoading, error: v4.error, enabled: v4.enabled, startDate: v4.history?.bars[0]?.date ?? null, closeOnlyUntil: v4.history?.closeOnlyUntil ?? null };
  const frames = useMemo(() => {
    const d = dailyBars.length >= 60 ? buildWaveTree(toCandles(dailyBars)) : null;
    const wk = dailyBars.length >= 300 ? aggregateToWeekly(dailyBars) : [];
    const w = wk.length >= 60 ? buildWaveTree(toCandles(wk)) : null;
    const rows: { tag: string; t: WaveTree | null }[] = [{ tag: "Tuần", t: w }, { tag: "Ngày", t: d }];
    if (timeframe === "1H" || timeframe === "15m") rows.push({ tag: timeframe, t: tree });
    return rows;
  }, [dailyBars, timeframe, tree]);
  const tf = timeframe === "W" || timeframe === "1H" || timeframe === "15m" ? timeframe : "D";
  const lv = tree ? displayLevel(tree) : 0;
  const shown = tree && lv ? tree.levels[lv][tree.levels[lv].length - 1] : null;
  // Bàn phím: ← → chuyển thẻ (role="tab").
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const i = TABS.findIndex((t) => t.id === tab), n = TABS.length;
    const next = TABS[(i + (e.key === "ArrowRight" ? 1 : n - 1)) % n].id;
    setTab(next);
    (e.currentTarget.querySelector(`[data-testid=elliott-pro-tab-${next}]`) as HTMLButtonElement | null)?.focus();
    e.preventDefault();
  };
  const h = v4.history;
  const v4Weekly = v4.model ? [...v4.model.rows].reverse().find((r) => r.frame === "Tuần" && r.current) ?? null : null;
  return (
    <div style={CARD} className="rounded-xl p-3 space-y-2" data-testid="elliott-pro-panel">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold text-slate-100">Elliott Pro v4</span>
        <button type="button" onClick={onToggleLayer} aria-pressed={layerOn} data-testid="elliott-pro-toggle" title="Lớp Elliott Pro (cây v3 + kịch bản có sổ)"
          className={`ml-auto inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-md border ${layerOn ? "border-q-accent/60 bg-q-accent/15 text-q-accent-strong" : "border-slate-700 text-slate-400"}`}>
          {layerOn ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}Trên biểu đồ
        </button>
        <span className="flex gap-0.5" role="radiogroup" aria-label="Chế độ Elliott Pro">
          {ELLIOTT_PRO_MODES.map((m) => (
            <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} onClick={() => onMode(m.id)} data-testid={`elliott-pro-panel-mode-${m.id}`}
              className={`text-[11px] px-1.5 py-0.5 rounded border ${mode === m.id ? "border-q-accent/60 bg-q-accent/15 text-q-accent-strong" : "border-slate-700 text-slate-400"}`}>{m.label}</button>
          ))}
        </span>
      </div>
      <p className="text-[11px] text-slate-500" data-testid="elliott-v4-source">
        {h ? <>Gateway · phiên {h.asOf.slice(8, 10)}/{h.asOf.slice(5, 7)} · {ticker} · dữ liệu {h.bars[0]?.date.slice(5, 7)}/{h.bars[0]?.date.slice(0, 4)} → nay{h.closeOnlyUntil ? ` · tới ${h.closeOnlyUntil.slice(0, 4)} nhiều phiên chỉ có giá đóng cửa` : ""}{h.stale ? " · dữ liệu cũ" : ""}</>
          : `${ticker} · lịch sử dài Gateway`}
      </p>
      <div className="rounded-md px-2 py-1" style={{ background: "rgba(148,163,184,0.04)" }}>
        <button type="button" onClick={() => setEvidenceOpen((v) => !v)} aria-expanded={evidenceOpen} data-testid="elliott-v4-evidence" className="w-full text-left text-[11px] text-slate-300">
          ⓘ {V4_EVIDENCE_LINE} <span className="text-slate-500">{evidenceOpen ? "▾" : "▸"}</span>
        </button>
        {evidenceOpen && <div className="pt-1"><V4Metrics /></div>}
        <p className="text-[11px] text-slate-500" title={EP5_BACKTEST.summary}>Kịch bản v3 (sổ ew-scn-1.0): <span className="text-amber-300">{EP5_BACKTEST.label}</span></p>
      </div>
      <div className="flex flex-wrap gap-1 border-b border-slate-800 pb-1" role="tablist" aria-label="Elliott Pro" onKeyDown={onTabKey}>
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} tabIndex={tab === t.id ? 0 : -1} onClick={() => setTab(t.id)} data-testid={`elliott-pro-tab-${t.id}`}
            className={`text-[11px] px-2 py-0.5 rounded-md ${tab === t.id ? "bg-slate-800 text-q-accent-strong" : "text-slate-400 hover:text-slate-200"}`}>{t.label}</button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-1.5" data-testid="elliott-pro-overview">
          <V4Overview st={v4State} ticker={ticker} layerOn={v4LayerOn} onToggleLayer={onToggleV4Layer} />
          {scenarios[0] && <p className="text-[11px] text-slate-400">Kịch bản có sổ (v3): <b className="text-slate-200">{scenarios[0].sc.title} {scenarios[0].sc.dir > 0 ? "↑" : "↓"}</b> — {scenarios[0].sc.provisional ? "tạm" : STATE_LABEL[scenarios[0].lc.state]} (xem tab Kịch bản)</p>}
        </div>
      )}

      {tab === "scenarios" && (
        <div className="space-y-1.5" data-testid="elliott-pro-scenarios">
          <p className="text-[11px] text-slate-500">Kịch bản có vòng đời từ cây v3 — đang ghi sổ ew-scn-1.0 (giữ nguyên để không đứt chuỗi đo). Sổ riêng của v4 bắt đầu ở EW6.</p>
          <ElliottScenarioList items={scenarios} />
          {scenarios.filter((v) => !v.sc.provisional && (v.lc.state === "waiting" || v.lc.state === "triggered")).slice(0, 3).map((v) => (
            <div key={v.sc.id} className="flex items-center gap-1 text-[11px] text-slate-400"><span>{v.sc.title} {v.sc.dir > 0 ? "↑" : "↓"}:</span><FollowButton sc={v.sc} ticker={ticker} tf={tf} /></div>
          ))}
          <ElliottLedgerSummary />
        </div>
      )}

      {tab === "rules" && (
        <div className="space-y-2" data-testid="elliott-pro-rules">
          {v4.model ? <V4Rules m={v4.model} /> : <p className="text-[11px] text-slate-500">{v4.isLoading ? "Đang đếm sóng v4…" : "Chưa dựng được cây v4."}</p>}
          <p className="text-[11px] text-slate-500">Quy tắc cứng loại bỏ, hướng dẫn mềm xếp hạng (không phải xác suất). Thêm quy tắc cực trị: mỗi điểm là đỉnh/đáy thật của đoạn kề bên.</p>
        </div>
      )}

      {tab === "performance" && (
        <div className="space-y-2" data-testid="elliott-pro-performance">
          <V4Metrics />
          <V4LiveBlock ticker={ticker} />
          <p className="text-[11px] font-semibold text-slate-300 pt-1">Sổ kịch bản v3 (ew-scn-1.0)</p>
          <ElliottLedgerSummary />
          <SymbolLedger ticker={ticker} />
          <BacktestTable />
        </div>
      )}

      {tab === "mine" && <div className="space-y-2" data-testid="elliott-pro-mine"><V4MineCompare m={v4.model} points={minePoints} />{mine}</div>}
      {tab === "book" && (
        <div className="space-y-2" data-testid="elliott-pro-book">
          <p className="text-[11px] font-semibold text-slate-300">Engine cũ, chỉ để so sánh</p>
          <table className="w-full text-[11px]" data-testid="elliott-compare">
            <thead><tr className="text-left text-slate-500"><th>Engine</th><th>Nói gì (khung Ngày)</th></tr></thead>
            <tbody>
              <tr className="text-slate-200 align-top"><td className="pr-2">v4.2 (mới)</td><td>{v4Weekly?.current ? `${DEGREE_VI[v4Weekly.degree]} ${v4Weekly.title} · đang ${v4Weekly.current.text}` : "—"}</td></tr>
              <tr className="text-slate-400 align-top"><td className="pr-2">v3 (có sổ)</td><td>{frames[1].t ? describePosition(frames[1].t) : "—"}</td></tr>
            </tbody>
          </table>
          <p className="text-[11px] text-slate-500">Hai engine có thể khác nhau: v3 đếm trên 750 phiên, mỗi khung một cây; v4 đếm một cây trên lịch sử dài. Panel dùng v4; v3 giữ cho sổ kịch bản.</p>
          <V3Frames frames={frames} />
          {shown ? <>
            <RuleBlock n={shown} title={`v3 · bậc ${lv} (đang xem)`} />
            {shown.children.filter((c) => (c.kind === "motive" || c.kind === "corrective") && c.fit).slice(-3).map((c, k) => <RuleBlock key={k} n={c} title={`v3 · sóng con ${shown.childLabels[shown.children.indexOf(c)] ?? ""}`} />)}
          </> : null}
          <p className="text-[11px] text-slate-500 leading-snug">{EP1_VALIDATION.summary}</p>
          {book}
        </div>
      )}
    </div>
  );
}
