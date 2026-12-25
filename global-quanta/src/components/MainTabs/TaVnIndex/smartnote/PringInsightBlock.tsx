// Pring Insight PI-1 (T-049, 18/12/2026, docs/pring/t049) — khối trong Smart Note, CHỈ hiện khi Gateway bật FEATURE_PRING_INSIGHT.
// Năm phần, phần nào cũng ghi rõ mức bằng chứng:
//   1. Cảnh báo bẫy tăng.
//   2. Bối cảnh: bẫy giảm, giằng co hai chiều.
//   3. Dự báo mô hình kế tiếp: mô hình đang hình thành + bảng chuyển tiếp PCF-1 so với tỷ lệ nền.
//   4. Đồng thuận bộ lọc theo nhóm phụ thuộc.
//   5. Vùng OB gần giá với xác suất OBP.
// Thêm: chuỗi sự kiện và nút "Hiện trên chart".
// Không phải tín hiệu mua / bán. Tắt cờ -> trả null, không gọi mạng: Smart Note y như main.
// T-233 R1 (25/12/2026, giao diện v2): Smart Note chỉ còn mô hình — bỏ "Bản đồ · bộ lọc khác" (trùng thẻ bộ lọc) và mục OB (đã sang Tổng quan,
// bỏ con số xác suất khi OBP-r1 KHÔNG ĐẠT); tần suất kế tiếp, dự báo tuần, độ rộng, đồng thuận gom vào "Thống kê tham khảo" đóng sẵn ở cuối.
import { useEffect, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight, Eye, EyeOff, GitBranch, Layers, Sparkles } from "lucide-react";
import { useMarketFeatures } from "../../../../hooks/useMarketFeatures";
import { usePringInsight, type Breadth, type ChainEvent, type ChainKind, type InsightGeometry, type NextForecast, type PringInsightDoc } from "../../../../hooks/usePringInsight";
import { OUTCOME_VI, ROLE_VI, type PringInsightShape } from "../../../../lib/ta-command-center/chart/pringScene";
import { attachMapEvidence, EVIDENCE_VI, UNCLEAR_VI } from "../../../../lib/ta-command-center/chart/insightMap";
import { selectInsightPattern, selectStructurePattern, type InsightView } from "../../../../lib/ta-command-center/chart/pringInsightFocus";
import { clusterBy } from "../../../../lib/ta-command-center/patternNotes/patternClusters";

const pct = (x: number | null | undefined, d = 0) => (x == null || !Number.isFinite(x) ? "—" : `${(x * 100).toFixed(d)}%`);
const num = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "—" : Math.round(x).toLocaleString("vi-VN"));
const sgn = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "—" : `${x > 0 ? "+" : ""}${x.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%`);
/** Ngày hiển thị dd/mm/yyyy (dữ liệu và nút nhảy chart vẫn dùng ISO). */
export const vnDate = (d: string | null | undefined) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : d ?? "—");
const skill = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "—" : x.toLocaleString("vi-VN", { maximumFractionDigits: 4 }));
/** Cơ sở giá chuỗi Gateway dùng để tính: giá chưa điều chỉnh quyền thì mức vẽ có thể lệch sau chia tách / cổ tức. */
export const PRICE_BASIS_WARN = new Set(["NOMINAL_UNADJUSTED", "UNKNOWN"]);
const GROUP_VI: Record<string, string> = { G1: "đảo chiều cổ điển", G2: "tam giác / chữ nhật", G3: "nêm / mở rộng", G4: "cờ / tròn / cốc" };
const KIND_VI: Record<ChainKind, string> = { BULL_CONFIRMED: "Mua xác nhận", BEAR_CONFIRMED: "Bán xác nhận", BULL_TRAP: "Bẫy tăng", BEAR_FAILED: "Bán thất bại", TARGET1: "Đạt T1" };
const KIND_TONE: Record<ChainKind, string> = { BULL_CONFIRMED: "text-emerald-300", BEAR_CONFIRMED: "text-rose-300", BULL_TRAP: "text-amber-300", BEAR_FAILED: "text-violet-300", TARGET1: "text-violet-300" };

function Section({ icon, title, tag, children, defaultOpen = true, testId }: { icon: React.ReactNode; title: string; tag?: string; children: React.ReactNode; defaultOpen?: boolean; testId: string }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-md" style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)" }} data-testid={testId}>
      <button type="button" className="w-full flex items-center gap-1 px-1.5 py-1 text-[11px] text-slate-200" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}{icon}<span className="font-medium">{title}</span>
        {tag && <span className="ml-auto text-[11px] text-slate-400">{tag}</span>}
      </button>
      {open && <div className="px-1.5 pb-1.5 space-y-1 text-[11px] text-slate-300">{children}</div>}
    </div>
  );
}

/** Thanh xác suất so với tỷ lệ nền (vạch mảnh = tỷ lệ nền). */
function ProbBar({ label, p, base, tone }: { label: string; p: number; base: number; tone: string }) {
  return (
    <div className="flex items-center gap-1" title={`${label}: ${pct(p, 1)} · tỷ lệ nền ${pct(base, 1)}`}>
      <span className="w-20 shrink-0 truncate">{label}</span>
      <span className="relative flex-1 h-2 rounded" style={{ background: "var(--q-line-2)" }}>
        <span className={`absolute inset-y-0 left-0 rounded ${tone}`} style={{ width: `${Math.min(100, p * 100)}%` }} />
        <span className="absolute inset-y-[-2px] w-px bg-slate-200" style={{ left: `${Math.min(100, base * 100)}%` }} />
      </span>
      <span className="w-20 text-right tabular-nums">{pct(p, 0)} <span className="text-slate-500">/ {pct(base, 0)}</span></span>
    </div>
  );
}

/** Dự báo kế tiếp (dùng chung cho khung ngày và tuần). */
function NextView({ next, horizon, unit }: { next: NextForecast | null; horizon: number; unit: string }) {
  if (!next) return <p className="text-slate-400">Chưa có mô hình xác nhận trong {horizon} {unit} gần nhất để làm mốc.</p>;
  return (
    <div className="space-y-0.5">
      <p>Sau <b>{next.from.label}</b> ({next.from.cat.startsWith("bull") ? "tăng" : "giảm"}, {vnDate(next.from.date)}, {next.from.barsAgo} {unit} trước) — trong {next.horizonLeft} {unit} còn lại, mô hình xác nhận kế tiếp:</p>
      <ProbBar label="Tăng" p={next.pBull} base={next.baseBull} tone="bg-emerald-400/70" />
      <ProbBar label="Giảm" p={next.pBear} base={next.baseBear} tone="bg-rose-400/70" />
      <ProbBar label="Chưa có" p={next.pNone} base={next.baseNone} tone="bg-slate-400/60" />
      <p className="text-slate-400">Hay gặp nhất: {next.top.slice(0, 3).map((x) => `${x.dir === "bull" ? "tăng" : "giảm"} ${GROUP_VI[x.group] ?? x.group} ${pct(x.p, 0)}`).join(" · ")} (mẫu {next.sample}).</p>
    </div>
  );
}

/** PI-2: độ rộng thị trường (bộ lọc loại trừ mô tả của T-047, đang ghi trước BR-1). */
function BreadthView({ b }: { b: Breadth }) {
  const down = b.state === "DOWN";
  return (
    <div className="space-y-0.5" data-testid="pring-breadth">
      <p>
        {b.br != null ? `${pct(b.br, 0)} mã đủ điều kiện trên MA50` : "—"}{b.chg10 != null ? ` · 10 phiên ${b.chg10 > 0 ? "+" : ""}${(b.chg10 * 100).toFixed(1)} điểm %` : ""}
        <span className="text-slate-500"> ({b.n} mã, {b.dataAsOf ? vnDate(b.dataAsOf) : "—"}{b.stale ? ", chưa cập nhật phiên mới" : ""})</span>
      </p>
      {b.state && (
        <p className={down ? "text-amber-300" : "text-emerald-300"} data-testid="pring-breadth-state">
          {down ? "Độ rộng đang giảm: tín hiệu mua Pring lúc này lịch sử kém" : "Độ rộng đang tăng"} — {down ? `${sgn(b.stats.down.excessPct)}, PF ${b.stats.down.pf}` : sgn(b.stats.up.excessPct)} ({down ? b.stats.down.note : b.stats.up.note}).
        </p>
      )}
      <p className="text-slate-400">Chỉ để tham khảo: đang ghi trước {b.stats.prereg}. {b.label}.</p>
    </div>
  );
}

/** T-060 PI-3c: các tham số của giao diện v2 (cờ FEATURE_PRING_INSIGHT_V2). Không truyền -> giao diện PI-1 y như main. */
export interface InsightV2Opts {
  timeframe: string; focusKey: string | null; onFocus?: (key: string | null) => void;
  view?: InsightView; onViewChange?: (view: InsightView) => void;
  sceneInfo: { drawn: number; dropped: number; clipped: number } | null;
  /** T-233 R2 (FEATURE_SN_V3): gom chip mô hình chồng nhau (cùng loại, cùng khung, trùng ≥ 50% thời gian). Tắt: y như main. */
  cluster?: boolean;
}
const KIND_DOT: Record<ChainKind, string> = { BULL_CONFIRMED: "#00F5A0", BEAR_CONFIRMED: "#FF0055", BULL_TRAP: "#FFB020", BEAR_FAILED: "#A855F7", TARGET1: "#A855F7" };
export const canDrawTf = (tf: string) => tf === "D" || tf === "W";
/** Backtest ngược T-060 (docs/pring/t060/KET_QUA.md): kịch bản của mô hình đang hình thành, khung ngày, 2014–2024, 12.301 mô hình. */
/** T-233 R1: "chưa đối chiếu" là đối chiếu HÌNH với engine, không phải kiểm định thống kê — ghi rõ để khỏi đọc nhầm. */
export const SHAPE_UNVERIFIED = "hình chưa đối chiếu engine";
export const SCENARIO_BACKTEST = "Backtest 2014–2024 (khung ngày): kích hoạt ~59% trong 60 phiên; sau kích hoạt đạt mục tiêu 1× ~25%, chạm vô hiệu ~26%, hết 60 phiên ~48%; R trung bình không hơn vào lệnh ngẫu nhiên cùng mức (chênh +0,04 / +0,01, KTC chứa 0).";

/** Mô tả kịch bản / kết cục của một mô hình (chữ, không phải lệnh). */
export function shapeSummary(p: PringInsightShape, unit: "phiên" | "tuần" = "phiên"): string {
  const up = p.dir === "bull";
  if (p.kind === "forming") {
    const sc = p.scenario;
    if (!sc || sc.trigger == null) return "Không dựng kịch bản: mức của mô hình chưa đủ hoặc không còn hợp lệ (VD tam giác đã quá điểm hội tụ).";
    return `Nếu đóng cửa ${up ? "trên" : "dưới"} ${num(sc.trigger)} → mục tiêu 1× ${num(sc.target)}; vô hiệu khi đóng cửa ${up ? "dưới" : "trên"} ${num(sc.invalidation)}.`;
  }
  const o = p.outcome ? `${OUTCOME_VI[p.outcome.kind] ?? p.outcome.kind} ngày ${vnDate(p.outcome.date)}` : `chưa đạt mục tiêu 1× cũng chưa thất bại trong 20 ${unit} sau xác nhận`;
  return `Xác nhận ${vnDate(p.confirmDate)}${p.breakout ? ` (phá vỡ ${vnDate(p.breakout.date)})` : ""} · mục tiêu 1× ${num(p.targets[0])} · thất bại 50% ${num(p.failLevel)} · kết cục: ${o}.`;
}

/** Thẻ "Mô hình chính" + danh sách mô hình vẽ được của khung đang xem. */
function MainPatternCard({ geo, opts, unit, onDraw, structure }: {
  geo: InsightGeometry | null | undefined; opts: InsightV2Opts; unit: string;
  onDraw?: (key: string) => void; structure: PringInsightShape | null;
}) {
  const [showVariants, setShowVariants] = useState(false);
  const list = geo?.patterns ?? [];
  const main = selectInsightPattern(list, opts.focusKey);
  const context = structure && (
    <p className="text-[11px] text-slate-300" data-testid="pring-structure">
      Cấu trúc khung tuần: {structure.label} · {structure.role ? ROLE_VI[structure.role] ?? structure.role : "chưa rõ vai trò"} · {structure.kind === "forming"
        ? "đang hình thành" : structure.confirmDate ? `đã xác nhận ngày ${vnDate(structure.confirmDate)}` : "đã xác nhận"}
    </p>
  );
  if (!main) return <>{context}<p className="text-[11px] text-slate-400" data-testid="pring-main-empty">Chưa có mô hình Pring nào gần điểm phá vỡ (≤ 8%) hay vừa xác nhận ({unit}).</p></>;
  const tone = main.dir === "bull" ? "text-emerald-300" : "text-rose-300";
  const info = opts.sceneInfo;
  const tf = opts.timeframe === "W" ? "W" : "D";
  const groups = opts.cluster ? clusterBy(list, (p) => ({ kind: p.type, timeframe: tf, dir: p.dir, from: p.startDate, to: p.endDate })) : list.map((p) => ({ rep: p, variants: [] as PringInsightShape[] }));
  const variantsOf = new Map(groups.map((g) => [g.rep.key, g.variants.length]));
  // Mô hình đang chọn là một biến thể (VD bấm từ chart) → tự mở danh sách đầy đủ để chip đang chọn luôn thấy được.
  const expand = showVariants || (!!opts.cluster && !groups.some((g) => g.rep.key === main.key));
  const shownChips = opts.cluster && !expand ? groups.map((g) => g.rep) : list;
  return (
    <div className="rounded-md p-1.5 space-y-1 text-[11px]" style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)" }} data-testid="pring-main">
      {context}
      <div className="flex items-center gap-1 flex-wrap">
        <span className="text-slate-400">Mô hình {main.key === opts.focusKey ? "đang chọn" : "chính"} ({unit}):</span>
        <b className={tone}>{main.label}</b>
        {main.role && <span className="rounded px-1 text-[11px]" style={{ border: "1px solid var(--q-line-2)" }} data-testid="pring-main-role">{main.unclear ? UNCLEAR_VI : ROLE_VI[main.role] ?? main.role}</span>}
        {main.evidence && <span className={`rounded px-1 text-[11px] ${main.evidence === "engine-match" ? "text-emerald-300" : "text-amber-300"}`} style={{ border: "1px solid var(--q-line-2)" }} data-testid="pring-main-evidence"
          title={main.evidence === "engine-match" ? "Hình khớp engine gốc theo bộ đối chiếu của loại này. Không phải tín hiệu mua." : "Hình lấy nguyên từ engine, loại này chưa qua bộ đối chiếu. Không phải tín hiệu mua."}>{main.evidence === "unverified" ? SHAPE_UNVERIFIED : EVIDENCE_VI[main.evidence]}</span>}
        <span className="rounded px-1 text-[11px]" style={{ background: main.kind === "forming" ? "rgba(255,176,32,0.14)" : "rgba(148,163,184,0.14)" }}>{main.kind === "forming" ? `đang hình thành${main.distancePct != null ? ` · cách ${sgn(main.distancePct)}` : ""}` : "đã xác nhận"}</span>
        {onDraw && <button type="button" className="ws-btn ml-auto" onClick={() => onDraw(main.key)} data-testid="pring-main-draw"><Eye className="w-3.5 h-3.5" />Vẽ</button>}
      </div>
      <p className="text-slate-300" data-testid="pring-main-summary">{shapeSummary(main, opts.timeframe === "W" ? "tuần" : "phiên")}</p>
      {list.length > 1 && (
        <div className="flex flex-wrap gap-1" data-testid="pring-main-list">
          {shownChips.map((p) => (
            <button key={p.key} type="button" aria-pressed={p.key === main.key} className="rounded px-1.5 py-0.5 text-[11px]"
              style={{ borderWidth: 1, borderColor: p.key === main.key ? "var(--q-accent, #4f8ef7)" : "var(--q-line-2)", borderStyle: p.kind === "forming" ? "dashed" : "solid" }}
              disabled={!onDraw} onClick={() => onDraw?.(p.key)}>
              <span className={p.dir === "bull" ? "text-emerald-300" : "text-rose-300"}>{p.dir === "bull" ? "▲" : "▼"}</span> {p.label}
              {p.unclear ? ` · ${UNCLEAR_VI}` : p.role ? ` · ${ROLE_VI[p.role] ?? p.role}` : ""}
              {p.evidence === "unverified" ? <span className="ml-1 text-amber-300">· {SHAPE_UNVERIFIED}</span> : null}
              {opts.cluster && !expand && (variantsOf.get(p.key) ?? 0) > 0 ? <span className="ml-1 text-slate-400" data-testid="pring-chip-variants">+{variantsOf.get(p.key)}</span> : null}
            </button>
          ))}
          {opts.cluster && groups.length < list.length && (
            <button type="button" className="rounded px-1.5 py-0.5 text-[11px] text-slate-400" style={{ border: "1px dashed var(--q-line-2)" }} aria-pressed={expand}
              onClick={() => setShowVariants((v) => !v)} data-testid="pring-variants-toggle"
              title="Các mô hình cùng loại, cùng khung, vẽ trên gần như cùng đoạn nến (trùng ≥ 50% thời gian) được gom làm một chip.">
              {expand ? "Gom biến thể" : `Hiện ${list.length - groups.length} biến thể chồng nhau`}
            </button>
          )}
        </div>
      )}
      {info && (info.dropped > 0 || info.clipped > 0) && (
        <p className="text-amber-300" data-testid="pring-scene-info">
          {info.dropped > 0 ? `${info.dropped} mô hình nằm ngoài vùng nến đang tải — kéo chart về trước để xem. ` : ""}{info.clipped > 0 ? `${info.clipped} mô hình bị cắt ở mép trái chart.` : ""}
        </p>
      )}
      {main.kind === "forming" && main.scenario && opts.timeframe !== "W" && <p className="text-slate-400" data-testid="pring-scenario-backtest">{SCENARIO_BACKTEST}</p>}
      <p className="text-slate-500" title="Mô hình chi tiết dùng nét đứt khi đang hình thành, nét liền khi đã xác nhận. Biên tuần trên khung ngày luôn mờ và liền." data-testid="pring-main-note">Kịch bản là quy tắc của Pring, không phải dự báo. Mô tả, chưa kiểm định. <span aria-hidden="true">ⓘ</span></p>
    </div>
  );
}

/** Dòng thời gian ngang của chuỗi bối cảnh: chấm theo ngày, bấm để nhảy chart. */
function ChainStrip({ chain, until, onJump }: { chain: ChainEvent[]; until: string; onJump?: (d: string) => void }) {
  if (!chain.length) return null;
  const t = (d: string) => Date.parse(`${d}T00:00:00Z`);
  const a = t(chain[0].date), b = Math.max(t(until), a + 86_400_000);
  return (
    <div className="relative h-7 mx-1 my-1" data-testid="pring-chain-strip" aria-label="Dòng thời gian chuỗi sự kiện Pring">
      <span className="absolute left-0 right-0 top-3 h-px" style={{ background: "var(--q-line-2)" }} />
      {chain.map((e, i) => {
        const x = ((t(e.date) - a) / (b - a)) * 100;
        const title = `${vnDate(e.date)} · ${KIND_VI[e.kind]}${e.label ? ` · ${e.label}` : ""}`;
        return (
          <button key={`${e.date}-${e.kind}-${i}`} type="button" title={title} aria-label={title} disabled={!onJump} onClick={() => onJump?.(e.date)}
            className={`absolute top-1.5 w-3 h-3 -ml-1.5 rounded-full${e.eligible === false ? " opacity-40" : ""}`} style={{ left: `${x}%`, background: KIND_DOT[e.kind], border: "1px solid rgba(0,0,0,0.4)" }} />
        );
      })}
      <span className="absolute left-0 top-5 text-[11px] text-slate-500">{vnDate(chain[0].date)}</span>
      <span className="absolute right-0 top-5 text-[11px] text-slate-500">{vnDate(until)}</span>
    </div>
  );
}

export function PringInsightView({ doc, onShow, shown, onJump, v2 }: { doc: PringInsightDoc; onShow?: (on: boolean) => void; shown?: boolean; onJump?: (date: string) => void; v2?: InsightV2Opts }) {
  const { bullTrap, bearTrap, whipsaw, chain } = doc.context;
  const { forming, next, model } = doc.forecast;
  const c = doc.consensus;
  const tfOk = !v2 || canDrawTf(v2.timeframe);
  const geoRaw = v2 ? (v2.timeframe === "W" ? doc.weekly?.geometry : doc.geometry) : null;
  const geo = geoRaw ? { ...geoRaw, patterns: attachMapEvidence(geoRaw.patterns, doc.map, v2?.timeframe === "W" ? "W" : "D") } : geoRaw; // T-066 PR4: không có `map` -> giữ nguyên
  const structure = v2?.timeframe === "D" ? selectStructurePattern(doc.weekly?.geometry?.patterns ?? []) : null;
  const mode = v2?.view?.mode ?? (shown ? "pattern" : "off");
  const changeView = v2?.onViewChange ?? (v2 && onShow ? (next: InsightView) => {
    v2.onFocus?.(next.mode === "pattern" ? next.key : null);
    onShow(next.mode !== "off");
  } : undefined);
  const draw = changeView && tfOk ? (key: string) => changeView({ mode: "pattern", key }) : undefined;
  const jump = (d: string) => (onJump ? <button type="button" className="underline decoration-dotted" onClick={() => onJump(d)}>{vnDate(d)}</button> : <span>{vnDate(d)}</span>);
  const chainOl = (
    <ol className="mt-1 space-y-0.5 border-l pl-2" style={{ borderColor: "var(--q-line-2)" }} data-testid="pring-chain">
      {chain.map((e, i) => (
        <li key={`${e.date}-${e.kind}-${i}`} className={`flex gap-1${e.eligible === false ? " opacity-50" : ""}`} title={e.eligible === false ? "Phiên ngoài điều kiện nghiên cứu (GTGD TB20 < 5 tỷ, giá < 5.000 hoặc chưa đủ 260 phiên): chỉ hiện, không tính vào bối cảnh và dự báo" : undefined}>
          <span className="tabular-nums text-slate-400 w-[74px] shrink-0">{jump(e.date)}</span>
          <span className={KIND_TONE[e.kind]}>{KIND_VI[e.kind]}</span>
          <span className="truncate text-slate-300">{e.label ?? ""}{e.price != null ? ` · ${num(e.price)}` : ""}{e.eligible === false ? " · ngoài điều kiện nghiên cứu" : ""}</span>
        </li>
      ))}
    </ol>
  );
  return (
    <div className="space-y-1" data-testid="pring-insight">
      <div className="flex items-center gap-1 text-[11px]">
        <Sparkles className="w-3.5 h-3.5 text-amber-300" /><span className="font-semibold text-slate-100">Pring Insight</span>
        <span className="text-slate-400">· {doc.label} · dữ liệu {vnDate(doc.dataAsOf)}{doc.eligibleNow === false ? " · ngoài điều kiện nghiên cứu (GTGD TB20 < 5 tỷ, giá < 5.000 hoặc chưa đủ 260 phiên lịch sử)" : ""}</span>
        {!v2 && onShow && (
          <button type="button" className="ws-btn ml-auto" aria-pressed={!!shown} onClick={() => onShow(!shown)} data-testid="pring-insight-show"
            disabled={!tfOk} title={tfOk ? undefined : "Chỉ vẽ được ở khung ngày (D) và tuần (W) — đổi khung để xem mô hình trên chart"}>
            {shown ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}{shown ? "Tắt trên chart" : "Hiện trên chart"}
          </button>
        )}
      </div>
      {PRICE_BASIS_WARN.has(doc.priceBasis) && (
        <p className="text-[11px] text-amber-300" data-testid="pring-price-basis">
          Chuỗi giá chưa điều chỉnh quyền ({doc.priceBasis === "UNKNOWN" ? "không rõ cơ sở giá" : "giá danh nghĩa"}): mức và hình có thể lệch nến sau chia tách / cổ tức.
        </p>
      )}

      {v2 && changeView && (
        <fieldset className="flex flex-wrap gap-1" aria-label="Pring trên chart" disabled={!tfOk} data-testid="pring-insight-show"
          title={tfOk ? undefined : "Chỉ vẽ được ở khung ngày (D) và tuần (W)"}>
          <button type="button" disabled={!tfOk} className="ws-btn" data-testid="pring-view-pattern" aria-pressed={mode === "pattern"}
            onClick={() => changeView({ mode: "pattern", key: null })}>Mô hình</button>
          <button type="button" disabled={!tfOk} className="ws-btn" data-testid="pring-view-chain" aria-pressed={mode === "chain"}
            onClick={() => changeView({ mode: "chain" })}>Chuỗi sự kiện</button>
          <button type="button" disabled={!tfOk} className="ws-btn" data-testid="pring-view-off" aria-pressed={mode === "off"}
            onClick={() => changeView({ mode: "off" })}>Tắt</button>
        </fieldset>
      )}
      {v2?.timeframe === "W" && mode === "chain" && <p className="text-[11px] text-amber-300" data-testid="pring-chain-daily">Chuỗi sự kiện chỉ có ở khung ngày.</p>}
      {v2 && !tfOk && <p className="text-[11px] text-amber-300" data-testid="pring-tf-note">Khung đang xem không vẽ được mô hình Pring — chọn khung ngày (D) hoặc tuần (W).</p>}
      {v2 && <MainPatternCard geo={tfOk ? geo : doc.geometry} opts={v2} unit={v2.timeframe === "W" ? "khung tuần" : "khung ngày"} onDraw={draw} structure={structure} />}
      {/* T-233 R1: "Bản đồ · bộ lọc khác" bỏ ở v2 — cùng các mô hình đó đã có thẻ ở "Bộ lọc đang phát hiện". Giao diện PI-1 không có mục này. */}

      {bullTrap && (
        <div className="rounded-md p-1.5 text-[11px]" style={{ background: "rgba(245,158,11,0.10)", border: "1px solid rgba(245,158,11,0.45)" }} data-testid="pring-bull-trap" role="status">
          <p className="flex items-center gap-1 text-amber-200 font-medium"><AlertTriangle className="w-3.5 h-3.5" /> Bẫy tăng: phá vỡ {bullTrap.label ?? ""} đã thất bại</p>
          <p className="text-slate-300">Ngày {jump(bullTrap.date)} ({bullTrap.daysAgo} phiên trước) đóng cửa dưới mức thất bại {num(bullTrap.failLevel)}; mức phá vỡ {num(bullTrap.breakoutLevel)}.
            Giá hiện {num(bullTrap.closeNow)} ({sgn(bullTrap.belowFailPct)} so với mức thất bại){bullTrap.recovered ? " — đã đóng lại trên mức phá vỡ." : "."}</p>
          <p className="text-slate-400">{bullTrap.stats.note}</p>
        </div>
      )}

      <Section icon={<GitBranch className="w-3.5 h-3.5 text-violet-300" />} title="Bối cảnh mô hình trước" tag="mô tả 2022–2024" testId="pring-context">
        {!bearTrap && !whipsaw && <p className="text-slate-400">Không có bẫy giảm hay giằng co trong 20 phiên gần nhất.</p>}
        {bearTrap && (
          <div data-testid="pring-bear-trap">
            <p className="text-emerald-200 font-medium">Bẫy giảm{bearTrap.fast ? " nhanh" : ""}: bán xác nhận rồi mua xác nhận sau {bearTrap.lag} phiên</p>
            <p>Bán: {bearTrap.sell.label} ({jump(bearTrap.sell.date)}) → Mua: {bearTrap.buy.label} ({jump(bearTrap.buy.date)}), mức phá vỡ {num(bearTrap.buy.level)}.</p>
            <p className="text-slate-400">Lịch sử: TB vượt trội T+20 ròng {sgn(bearTrap.stats.excessPct)} (n {bearTrap.stats.n}{bearTrap.stats.pf != null ? `, PF ${bearTrap.stats.pf}` : ""}) so với mọi tín hiệu Pring {sgn(doc.baseline.excessPct)}. {bearTrap.stats.note}</p>
          </div>
        )}
        {whipsaw && (
          <div data-testid="pring-whipsaw">
            <p className="text-violet-200 font-medium">Giằng co hai chiều</p>
            <p>{whipsaw.steps.map((s) => `${KIND_VI[s.kind as ChainKind] ?? s.kind} ${vnDate(s.date)}`).join(" → ")}</p>
            <p className="text-slate-400">Lịch sử: {sgn(whipsaw.stats.excessPct)} (n {whipsaw.stats.n}). {whipsaw.stats.note}</p>
          </div>
        )}
        {v2 && <ChainStrip chain={chain} until={doc.dataAsOf} onJump={onJump} />}
        {chain.length > 0 && !v2 && chainOl}
        {chain.length > 0 && v2 && (
          <details data-testid="pring-chain-details"><summary className="cursor-pointer text-slate-400">Danh sách {chain.length} sự kiện</summary>{chainOl}</details>
        )}
      </Section>

      {(() => {
        const refBody = <>
      <Section icon={<Sparkles className="w-3.5 h-3.5 text-amber-300" />} title={v2 ? "Tần suất mô hình kế tiếp (tham khảo, kỹ năng ≈ 0)" : "Dự báo mô hình kế tiếp"} tag={model.engine} testId="pring-forecast" defaultOpen={!v2}>
        {forming.length > 0 && !v2 && (
          <div data-testid="pring-forming">
            <p className="text-slate-200">Đang hình thành gần điểm phá vỡ:</p>
            {forming.slice(0, 3).map((f) => (
              <p key={`${f.type}-${f.startDate}`}>• {f.label} ({f.dir === "bull" ? "tăng" : "giảm"}{f.group ? `, ${GROUP_VI[f.group] ?? f.group}` : ""}) — cách đường phá vỡ {num(f.levelNow)} {sgn(f.distancePct)}{f.apexBarsAhead != null && f.apexBarsAhead > 0 ? `, đỉnh tam giác sau ${f.apexBarsAhead} phiên` : ""}</p>
            ))}
          </div>
        )}
        <div data-testid="pring-next"><NextView next={next} horizon={model.horizon} unit="phiên" /></div>
        <p className="text-slate-400" data-testid="pring-forecast-skill">
          Kỹ năng ngoài mẫu ({model.skill.holdout}, {model.skill.nTest} sự kiện, chấm tại phiên xác nhận): Brier skill {pct(model.skill.brierSkill9, 1)} so với tỷ lệ nền, theo hướng {pct(model.skill.brierSkillDir, 1)} — rất thấp, gần tỷ lệ nền. {model.label}.
        </p>
      </Section>

      {doc.weekly && (
        <Section icon={<Sparkles className="w-3.5 h-3.5 text-amber-300" />} title="Dự báo khung tuần" tag={doc.weekly.forecast.model.engine} testId="pring-weekly" defaultOpen={false}>
          {doc.weekly.forecast.forming.length > 0 && (
            <p>Đang hình thành (tuần): {doc.weekly.forecast.forming.slice(0, 2).map((f) => `${f.label} (${f.dir === "bull" ? "tăng" : "giảm"}) ${sgn(f.distancePct)}`).join(" · ")}</p>
          )}
          {doc.weekly.backtest && doc.weekly.backtest.brierSkillDir <= 0 && (
            <p className="text-amber-300" data-testid="pring-weekly-warn"><AlertTriangle className="inline w-3 h-3 mr-0.5" />{doc.weekly.backtest.note} (backtest {doc.weekly.backtest.forecasts} lần: hướng {pct(doc.weekly.backtest.brierSkillDir, 1)} so với nền)</p>
          )}
          <NextView next={doc.weekly.forecast.next} horizon={doc.weekly.forecast.model.horizon} unit="tuần" />
          <p className="text-slate-400">
            Nến tuần tới {vnDate(doc.weekly.dataAsOf)}{doc.weekly.partialDropped ? " (bỏ tuần đang dở)" : ""}. Kỹ năng ngoài mẫu ({doc.weekly.forecast.model.skill.holdout}, {doc.weekly.forecast.model.skill.nTest} sự kiện, chấm tại tuần xác nhận): Brier skill {pct(doc.weekly.forecast.model.skill.brierSkill9, 1)}, theo hướng {pct(doc.weekly.forecast.model.skill.brierSkillDir, 1)}. {doc.weekly.forecast.model.label}.
          </p>
        </Section>
      )}

      {doc.breadth && (
        <Section icon={<Layers className="w-3.5 h-3.5 text-violet-300" />} title="Độ rộng thị trường" tag={doc.breadth.state === "DOWN" ? "đang giảm" : doc.breadth.state === "UP" ? "đang tăng" : "—"} testId="pring-breadth-section">
          <BreadthView b={doc.breadth} />
        </Section>
      )}

      {c && (
        <Section icon={<Layers className="w-3.5 h-3.5 text-emerald-300" />} title="Đồng thuận bộ lọc" tag={`${c.bull} tăng · ${c.bear} giảm (nhóm độc lập)`} testId="pring-consensus" defaultOpen={false}>
          {c.groups.length === 0 ? <p className="text-slate-400">Chưa bộ lọc nào đang có mô hình còn hiệu lực.</p> : c.groups.map((g) => (
            <p key={g.group}><span className={g.dir === "bull" ? "text-emerald-300" : g.dir === "bear" ? "text-rose-300" : "text-amber-300"}>{g.dir === "bull" ? "▲" : g.dir === "bear" ? "▼" : "◆"}</span> {g.label}: {g.sources.join(", ")} ({g.votes} nguồn = 1 phiếu)</p>
          ))}
          <p className="text-slate-400">Điểm ròng {c.net > 0 ? "+" : ""}{c.net} trên {c.votes} nguồn. {c.note} {c.label}.</p>
        </Section>
      )}

        </>;
        return v2
          ? <Section icon={<Layers className="w-3.5 h-3.5 text-slate-400" />} title="Thống kê tham khảo · bối cảnh thị trường" tag="mô tả, kỹ năng ≈ 0" testId="pring-ref" defaultOpen={false}>{refBody}</Section>
          : refBody;
      })()}

      {!v2 && (
      <Section icon={<Layers className="w-3.5 h-3.5 text-violet-300" />} title="Vùng Order Block gần giá" tag={doc.ob.verdict ? (doc.ob.verdict.pass ? "OBP-r1 đạt" : "OBP-r1 KHÔNG ĐẠT") : "OBP-r1 chưa có"} testId="pring-ob" defaultOpen={false}>
          {doc.ob.zones.length === 0 ? <p className="text-slate-400">Không có OB còn hiệu lực trong ±8% quanh giá.</p> : doc.ob.zones.map((z) => (
            <p key={`${z.dir}-${z.date}`}>
              <span className={z.dir === "bull" ? "text-emerald-300" : "text-rose-300"}>{z.dir === "bull" ? "OB cầu" : "OB cung"}</span> {num(z.bottom)}–{num(z.top)} ({sgn(z.distancePct)}, từ {z.date}{z.touched ? ", đã chạm" : ""})
              {z.p != null ? ` · xác suất giữ vùng ${pct(z.p, 0)} (nền ${pct(z.prior, 0)})` : ""}
              {z.matches.length > 0 && <span className="text-amber-200"> · trùng {z.matches.join(", ")}</span>}
            </p>
          ))}
          <p className="text-slate-400">{doc.ob.verdict
            ? `Xác suất OBP chỉ mô tả: kiểm định OBP-r1 ${doc.ob.verdict.pass ? "đạt" : "không đạt"} (Brier skill ${skill(doc.ob.verdict.skill)}).`
            : "Xác suất OBP chỉ mô tả: chưa có tài liệu kiểm định OBP-r1 để đối chiếu."}</p>
        </Section>
      )}

      <p className="text-[11px] text-slate-500">Pring Insight đọc lại kết quả của engine Pring, không đổi trạng thái, mức dừng hay điểm của bộ lọc nào. Không phải khuyến nghị mua / bán.</p>
    </div>
  );
}

/** Khối trong Smart Note: tự kiểm cờ; tắt cờ -> null (không gọi mạng). */
/**
 * `shown` + `onShownChange` (tuỳ chọn): trạng thái "Hiện trên chart" do cha giữ, dùng chung cho nhiều bản khối cùng lúc
 * (inspector, cổ điển, sheet Thêm) -> các bản ghi cùng một giá trị, bản unmount không xoá mốc. Không truyền -> tự giữ.
 */
export default function PringInsightBlock({ ticker, shown: shownProp, onShownChange, onMarkers, onJump, timeframe, focusKey = null, onFocus, sceneInfo = null, view, onViewChange, cluster = false }: {
  ticker: string; shown?: boolean; onShownChange?: (v: boolean) => void; onMarkers?: (doc: PringInsightDoc | null) => void; onJump?: (date: string) => void;
  /** T-060 PI-3c: chỉ dùng khi Gateway bật FEATURE_PRING_INSIGHT_V2; cờ tắt -> bỏ qua, giao diện PI-1 y như main. */
  timeframe?: string; focusKey?: string | null; onFocus?: (key: string | null) => void; sceneInfo?: InsightV2Opts["sceneInfo"];
  view?: InsightView; onViewChange?: (view: InsightView) => void;
  /** T-233 R2: gom chip mô hình chồng nhau (cờ FEATURE_SN_V3). */
  cluster?: boolean;
}) {
  const features = useMarketFeatures();
  const on = features.pringInsight === true;
  const { data, error, isLoading } = usePringInsight(ticker, on);
  const enabledV2 = on && features.pringInsightV2 === true && !!timeframe;
  const controlled = shownProp !== undefined || (enabledV2 && view !== undefined);
  const [shownLocal, setShownLocal] = useState(false);
  const [localView, setLocalView] = useState<InsightView>({ mode: "off" });

  // TVChartPanel truyền view chung. localView giữ tương thích với nơi dùng khối độc lập.
  const current = view ?? localView;
  const shown = enabledV2 && view ? view.mode !== "off" : shownProp ?? shownLocal;
  const setShown = controlled ? (v: boolean) => onShownChange?.(v) : setShownLocal;
  useEffect(() => { if (!controlled) setShownLocal(false); }, [ticker, controlled]);

  useEffect(() => {
    if (enabledV2 && !view) setLocalView({ mode: "off" });
  }, [ticker, enabledV2, view]);
  useEffect(() => {
    if (enabledV2 && !view) setLocalView((v) => v.mode === "pattern" ? { mode: "pattern", key: null } : v);
  }, [timeframe, enabledV2, view]);

  const v2: InsightV2Opts | undefined = enabledV2 && timeframe ? {
    timeframe, sceneInfo, view: current, cluster,
    focusKey: !view && focusKey != null ? focusKey : current.mode === "pattern" ? current.key : null,
    onViewChange: onViewChange ?? (onMarkers ? (next) => {
      setLocalView(next);
      onFocus?.(next.mode === "pattern" ? next.key : null);
      setShown(next.mode !== "off");
    } : undefined),
  } : undefined;
  useEffect(() => { if (on) onMarkers?.(shown && data ? data : null); }, [on, shown, data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (!controlled) onMarkers?.(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!on) return null;
  if (isLoading) return <p className="text-[11px] text-slate-400" data-testid="pring-insight-loading">Đang tính Pring Insight…</p>;
  if (error || !data) return <p className="text-[11px] text-slate-500" data-testid="pring-insight-error">Pring Insight: {error ? "chưa tải được dữ liệu, thử lại sau ít phút." : "chưa có dữ liệu."}</p>;
  return <PringInsightView doc={data} shown={shown} onShow={onMarkers ? setShown : undefined} onJump={onJump} v2={v2} />;
}
