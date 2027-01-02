// Smart Note v2 (N2 + N3, 28/11/2026) — "MÔ HÌNH BỘ LỌC PHÁT HIỆN": bộ lọc nào đang chứa mã (dải chip), mỗi mô hình một thẻ gồm
// "Mô hình mẫu" (sơ đồ chuẩn) + "Trên mã" (số liệu thật), tỷ lệ so chuẩn, điều kiện, mức giá; nút "Vẽ lên chart" (bấm lại để tắt —
// Q2: không tự vẽ) và "Lưu thành hình vẽ". Chọn mã từ một bộ lọc -> `focus` mở sẵn nhóm của bộ lọc đó.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronRight, Eye, EyeOff, Info, Pin, PinOff, Save, X } from "lucide-react";
import { explainPatternModels, usePatternNotes, type ExplainResult, type NoteModel, type NoteSource } from "../../../../hooks/usePatternNotes";
import { orientTemplate, templateFor } from "../../../../lib/ta-command-center/patternNotes/templates";
import { ewTemplate, noteWaves } from "../../../../lib/ta-command-center/patternNotes/noteWaves";
import { useMarketFeatures } from "../../../../hooks/useMarketFeatures";
import PatternWavesCard from "./PatternWavesCard";
import { actualSketch } from "../../../../lib/ta-command-center/patternNotes/noteScene";
import { ActualSvg, TemplateSvg } from "./PatternSketches";
import CupBookSchematic from "../cup/CupBookSchematic";
import { clusterBy, type Cluster } from "../../../../lib/ta-command-center/patternNotes/patternClusters";
import { LIFE_VI, rankByShape, type ShapeScore } from "../../../../lib/ta-command-center/patternNotes/shapeScore";
import { fmtPrice, hollowPoints, pctFromPivot, redrawOf, signedPct, vnDay } from "../../../../lib/ta-command-center/patternNotes/noteFormat";
import { touchCounts, touchLabels } from "../../../../lib/ta-command-center/patterns/boundaryTouch";
import "./smartNote.css";

/** modelId (Blueprint v2): mở đúng thẻ đó (VD bấm chuông trên chart -> "Xem thẻ") thay vì thẻ đầu của nhóm. */
export interface NoteFocus { source: NoteSource; n: number; modelId?: string }
interface Props {
  ticker: string;
  focus?: NoteFocus | null;
  drawnId: string | null;
  onDraw: (m: NoteModel | null) => void;
  onSave: (m: NoteModel) => void;
  // Smart Note Blueprint v2 (03/12/2026) — TUỲ CHỌN, không truyền thì thẻ y như trước:
  /** Phần thêm ở dòng tiêu đề thẻ (sao, Form-Fit) — không tương tác. */
  headerFor?: (m: NoteModel) => ReactNode;
  /** Phần thêm ở đầu thân thẻ khi mở (chi tiết sao, thanh gắn cảnh báo). */
  extraFor?: (m: NoteModel) => ReactNode;
  /** Thứ hạng sắp xếp (nhỏ trước) — VD Top-Fit lên đầu; bằng nhau giữ thứ tự Gateway. */
  rankOf?: (m: NoteModel) => number;
  /** Rê chuột vào thẻ (null khi rời) — chart làm nổi các điểm của mô hình đó. */
  onHover?: (m: NoteModel | null) => void;
  /** T-233 R2 (FEATURE_SN_V3): gom mô hình chồng nhau — một thẻ đại diện + biến thể thu gọn. Tắt: danh sách y như main. */
  cluster?: boolean;
  /** T-233 R3 (FEATURE_SN_V3): sắp theo Độ chuẩn hình + thẻ "Mô hình chuẩn hình nhất" ở đầu (thay rankOf). Tắt: y như main. */
  shape?: boolean;
  /** SN-PIN (FEATURE_SN_PIN): id mô hình đang ghim của mã này + bật / tắt ghim (null = bỏ ghim). Không truyền: thẻ y như main. */
  pinnedId?: string | null;
  onPin?: (m: NoteModel | null) => void;
}

/** Khoá gom cụm của một thẻ: loại mẫu, khung, hướng, cửa sổ thời gian. */
export const noteClusterKey = (m: NoteModel) => ({ kind: m.template, timeframe: m.timeframe, dir: m.dir, from: m.window.from, to: m.window.to });

const SOURCE_SHORT: Record<NoteSource, string> = { patterns: "Pattern Scanner", camslim: "CAMSLIM", ihs: "Vai đầu vai ngược", "base-breakout": "Base Breakout", sepa: "SEPA", convergence: "Hợp lưu" };
const f = fmtPrice;
const Mark = ({ ok }: { ok: boolean | null }) => ok == null ? <span className="text-slate-400" title="chưa xét" aria-label="chưa xét">·</span> : ok ? <Check className="w-3 h-3 text-emerald-300 inline" aria-label="đạt" /> : <X className="w-3 h-3 text-rose-300 inline" aria-label="chưa đạt" />;

function ModelCard({ redraw, m, ticker, bars, open, onToggle, drawn, onDraw, onSave, header, extra, onHover, ew = false, variant = false, pinned, onPin }: {
  redraw?: { failDate: string | null } | null;
  m: NoteModel; ticker: string; bars: Parameters<typeof actualSketch>[1]; open: boolean; onToggle: () => void; drawn: boolean; onDraw: () => void; onSave: () => void;
  header?: ReactNode; extra?: ReactNode; onHover?: (m: NoteModel | null) => void;
  /** T-231 S3 (FEATURE_PSV2_EW): đếm sóng Elliott + mẫu đúng chiều. Tắt: thẻ y như main. */
  ew?: boolean;
  /** T-233 R2: thẻ biến thể trong một cụm chồng nhau. */
  variant?: boolean;
  /** SN-PIN: undefined = không có tính năng ghim (như main). */
  pinned?: boolean;
  onPin?: () => void;
}) {
  const t0 = templateFor(m.template);
  const nw = useMemo(() => (ew && open ? noteWaves(m) : null), [ew, open, m]);
  // Bật: mẫu Elliott khi đếm được sóng, không thì mẫu Pring LẬT theo hướng mô hình (trước đây luôn vẽ phá lên).
  const t = ew ? (nw?.waves ? ewTemplate(m.template, nw.waves) : null) ?? (t0 ? orientTemplate(t0, m.dir) : null) : t0;
  const tDir: "bull" | "bear" = ew && t?.breakout ? (t.breakout === "down" ? "bear" : "bull") : m.dir;
  const sketch = useMemo(() => {
    if (!open) return null;
    const mm = nw?.waves ? { ...m, points: m.points.map((p) => ({ ...p, label: nw.byDate.get(p.date) ?? "" })) } : m;
    return actualSketch(mm, bars);
  }, [open, m, bars, nw]);
  const pivot = m.levels.find((l) => l.kind === "pivot")?.price ?? m.plan?.entry ?? null;
  const forming = m.status === "FORMING";
  const lastBar = bars[bars.length - 1];
  const fromPivot = lastBar ? pctFromPivot(lastBar[4], pivot) : null;
  const hollow = /WEDGE|TRIANGLE/.test(m.template) ? hollowPoints(m.points, m.lines, bars) : 0;
  return (
    <li className="rounded-md" style={{ border: "1px solid var(--q-line-2)", background: "var(--q-surface)" }} data-note-id={m.id} data-note-source={m.source} data-note-template={m.template} data-note-variant={variant ? "1" : undefined} data-open={open ? "" : undefined}
      onMouseEnter={onHover ? () => onHover(m) : undefined} onMouseLeave={onHover ? () => onHover(null) : undefined}>
      <button type="button" className="sn-head w-full flex items-center gap-1.5 text-left" onClick={onToggle} aria-expanded={open}>
        {open ? <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />}
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-semibold text-slate-100 truncate">{m.title} <span className="font-normal text-slate-400">· {m.timeframe === "W" ? "tuần" : "ngày"}</span></span>
          <span className="block text-[11px] text-slate-400 truncate">{SOURCE_SHORT[m.source]} · {m.statusLabel}</span>
          <span className="block text-[11px] text-slate-300" data-testid="note-direction">{m.dir === "bull" ? "↑" : "↓"} {m.status === "FORMING" ? `nghiêng ${m.dir === "bull" ? "tăng" : "giảm"} (chưa phá vỡ)` : `chiều ${m.dir === "bull" ? "tăng" : "giảm"}`}{m.partialWeek ? " · tuần chưa đóng" : ""}{m.warnings?.length ? ` · ⚠ ${m.warnings.length} cảnh báo` : ""}</span>
          {pinned && <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-100" data-testid="note-pinned-badge"><Pin className="w-3 h-3" aria-hidden />Đã ghim lên chart</span>}
          {m.stale && m.asOf && (
            <span className="block text-[11px] text-amber-300 truncate" data-testid="note-stale" title="Kết quả bộ lọc quét trước phiên dữ liệu đang hiện trên chart — hình có thể chưa cập nhật phiên mới nhất.">
              Quét ngày {m.asOf.slice(8, 10)}/{m.asOf.slice(5, 7)} · cũ hơn chart
            </span>
          )}
          {header}
        </span>
        {/* T-148: bỏ chữ EXPERIMENTAL trên thẻ (gây rối) — nhãn kiểm định vẫn đọc được ở ⓘ (luật dự án: mô tả, chưa kiểm định). */}
        {m.evidence && <span className="shrink-0 text-slate-400" title={`Nhãn kiểm định của bộ lọc: ${m.evidence} — mô tả, chưa kiểm định; không phải tín hiệu mua.`} aria-label={`Nhãn kiểm định: ${m.evidence}`} data-testid="note-evidence"><Info className="w-3 h-3" aria-hidden /></span>}
      </button>
      {open && (
        <div className="sn-body">
          {m.warnings?.length ? <ul data-testid="note-model-warnings">{m.warnings.map((w) => <li key={w} className="text-[11px] text-amber-300">⚠ {w}</li>)}</ul> : null}
          {m.failure && <p className="text-[11px] text-rose-300" data-testid="note-failure">Thất bại ngày {vnDay(m.failure.date)}{m.failure.reason ? `: ${m.failure.reason}` : ""}</p>}
          {redraw && <p className="text-[11px] text-amber-300" data-testid="note-redraw">⚠ Chồng lên một mô hình cùng loại vừa thất bại{redraw.failDate ? ` ngày ${vnDay(redraw.failDate)}` : ""} — có thể là vẽ lại.</p>}
          {hollow > 0 && <p className="text-[11px] text-slate-400" data-testid="note-hollow">{hollow} điểm cách biên của nó hơn nửa bề rộng mô hình (hình thưa).</p>}
          {m.levels.length > 0 && m.asOf && <p className="text-[11px] text-slate-400" data-testid="note-levels-asof">Mức giá tính tới {vnDay(m.asOf)}{m.pring?.levelAtBreakout != null || m.pring?.levelNow != null ? " · đường biên dốc đổi theo từng nến" : ""}</p>}
          {m.levels.length > 0 && (
            <table className="sn-levels text-[11px]" data-testid="note-levels">
              <caption className="sr-only">Mức giá</caption>
              <tbody>{m.levels.map((l, i) => {
                const pc = l.kind === "pivot" ? null : pctFromPivot(l.price, pivot);
                // T-237 (N4, T12): "Dừng lỗ" của mô hình chưa phá vỡ là lệnh chờ; mục tiêu 2 trở đi chỉ tham khảo.
                const name = forming && m.source === "patterns" && l.kind === "stop" ? `${l.label} (nếu vào lệnh sau phá vỡ)` : l.label === "Mục tiêu 2" ? `${l.label} (tham khảo)` : l.label;
                return <tr key={i}><td className="text-slate-400">{name}</td><td className="text-slate-100 font-mono">{f(l.price)}</td><td className="text-slate-400 font-mono">{pc == null ? "" : signedPct(pc)}</td></tr>;
              })}{m.pring?.levelAtBreakout != null && <tr data-testid="note-line-at-breakout"><td className="text-slate-400">Đường biên lúc phá vỡ{m.pring.breakoutDate ? ` (${vnDay(m.pring.breakoutDate)})` : ""}</td><td className="text-slate-100 font-mono">{f(m.pring.levelAtBreakout)}</td><td /></tr>}{m.borderOpposite != null && <tr data-testid="note-opposite"><td className="text-slate-400">Biên đối diện (thủng là hỏng mô hình)</td><td className="text-slate-100 font-mono">{f(m.borderOpposite)}</td><td /></tr>}{lastBar && <tr data-testid="note-last-close"><td className="text-slate-400">Giá đóng {vnDay(lastBar[0])}</td><td className="text-slate-100 font-mono">{f(lastBar[4])}</td><td className="text-slate-400 font-mono">{fromPivot == null ? "" : signedPct(fromPivot)}</td></tr>}</tbody>
            </table>
          )}
          {extra}
          {m.cup ? (
            <figure>
              <figcaption className="text-[11px] text-slate-400 mb-0.5">Mô hình mẫu — cốc tay cầm O'Neil (đang ở giai đoạn tô vàng)</figcaption>
              <CupBookSchematic status={m.cup.status} />
            </figure>
          ) : t && (
            <figure>
              <figcaption className="text-[11px] text-slate-400 mb-0.5">Mô hình mẫu — {t.name}</figcaption>
              <TemplateSvg t={t} dir={tDir} />
              <p className="text-[11px] text-slate-400 leading-snug">{t.rule}</p>
            </figure>
          )}
          <figure>
            <figcaption className="text-[11px] text-slate-400 mb-0.5">Trên {ticker} — số liệu bộ lọc</figcaption>
            {sketch ? <ActualSvg s={sketch} dir={m.dir} ticker={ticker} shortPivot={forming && m.lines.length > 0} /> : <p className="text-[11px] text-slate-400">Chưa đủ nến để vẽ.</p>}
          </figure>
          {nw && <PatternWavesCard nw={nw} />}
          {m.points.length > 0 && (
            <p className="text-[11px] text-slate-300 leading-snug" data-testid="note-points">{((shown) => m.points.map((p, k) => {
              const wv = nw?.waves ? nw.byDate.get(p.date) : undefined, name = shown[k] || "trong hình";
              return `${wv ? `${wv} (${name})` : name}: ${f(p.price)} (${vnDay(p.date)})`;
            }))(touchLabels(m.points)).join(" · ")}</p>
          )}
          {((n) => n && <p className="text-[11px] text-slate-400" data-testid="note-touches">Số lần chạm: biên trên {n.upper} · biên dưới {n.lower}. Điểm "trong hình" không chạm biên.</p>)(touchCounts(m.points))}
          {m.ratios.length > 0 && (
            <table className="w-full text-[11px]" data-testid="note-ratios">
              <tbody>{m.ratios.map((r, i) => (
                <tr key={i}><td className="text-slate-400 pr-1">{r.label}</td><td className="text-slate-100 font-mono text-right whitespace-nowrap">{r.value.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}{r.unit === "%" ? "%" : ` ${r.unit}`}</td>
                  <td className="text-slate-400 whitespace-nowrap" style={{ paddingLeft: 10 }}>{r.norm ?? ""}</td><td className="w-4 text-right"><Mark ok={r.ok} /></td></tr>
              ))}</tbody>
            </table>
          )}
          {m.checks.length > 0 && (
            <details data-testid="note-checks">
              <summary className="text-[11px] text-slate-300 cursor-pointer">Tiêu chí: {m.checks.filter((c) => c.ok === true).length} đạt · {m.checks.filter((c) => c.ok === false).length} chưa đạt · {m.checks.filter((c) => c.ok == null && !c.info).length} chưa xét{m.checks.some((c) => c.info) ? ` · ${m.checks.filter((c) => c.info).length} mô tả` : ""}</summary>
              <ul className="space-y-0.5">{m.checks.map((c, i) => <li key={i} className="text-[11px] text-slate-300 flex gap-1">{c.info ? <span className="text-slate-400" title="mô tả (điều kiện vốn bắt buộc) — không tính điểm" aria-label="mô tả">ℹ</span> : <Mark ok={c.ok} />}<span>{c.label}</span></li>)}</ul>
            </details>
          )}
          <div className="sn-actions">
            <button type="button" className="ws-btn" aria-pressed={drawn} onClick={onDraw} data-testid="note-draw">
              {drawn ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}<span>{drawn ? "Tắt trên chart" : "Vẽ lên chart"}</span>
            </button>
            <button type="button" className="ws-btn" onClick={onSave} data-testid="note-save" title="Thêm vào hình vẽ của bạn (sửa / kéo / đặt cảnh báo được)">
              <Save className="w-3.5 h-3.5" /><span>Lưu thành hình vẽ</span>
            </button>
          {onPin && (
            <button type="button" className="ws-btn" aria-pressed={pinned === true} onClick={onPin} data-testid="note-pin"
              title={pinned ? "Bỏ ghim: lần mở chart sau không tự vẽ mô hình này nữa" : "Ghim: mỗi lần mở mã này, chart tự vẽ mô hình (theo tài khoản; mỗi mã một mô hình)"}>
              {pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}<span>{pinned ? "Bỏ ghim khỏi chart" : "Ghim lên chart"}</span>
            </button>
          )}
          </div>
        </div>
      )}
    </li>
  );
}

/** T-233 R3: chip "Chuẩn hình NN" trên dòng tiêu đề thẻ. */
function ShapeChip({ s, v4 }: { s: ShapeScore | undefined; v4?: boolean }) {
  if (!s || s.score == null) return null;
  if (v4 && s.book) return <span className="block text-[11px] text-slate-300" data-testid="note-shape" title="Số tiêu chí đạt trên số tiêu chí đánh giá được — không tính điều kiện nhận dạng vốn đã bắt buộc. Không phải xác suất thắng; mô tả, chưa kiểm định.">Tiêu chí {s.book.passed}/{s.book.total} đạt · {LIFE_VI[s.tier]}{s.levelsOk === false ? " · ⚠ mức giá sai chiều" : ""}</span>;
  return <span className="block text-[11px] text-slate-300" data-testid="note-shape" title="Độ chuẩn hình: khớp tiêu chí sách và thứ tự mức giá — không phải xác suất thắng. Mô tả, chưa kiểm định.">Chuẩn hình {s.score}/100 · {LIFE_VI[s.tier]}</span>;
}

/** T-233 R3: thẻ đầu "Mô hình chuẩn hình nhất" — bảng từng thành phần, nhãn kiểm định ngay cạnh. */
/** T-233 R4: AI diễn giải các mô hình đứng đầu — bấm mới chạy; chỉ gửi id, Gateway dựng dữ kiện + kiểm số. */
function ShapeAiExplain({ ticker, ids }: { ticker: string; ids: string[] }) {
  const [res, setRes] = useState<ExplainResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ask = async () => {
    setBusy(true); setErr(null);
    try { setRes(await explainPatternModels(ticker, ids)); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const dropped = res ? res.dropped.banned + res.dropped.numbers : 0;
  return (
    <div className="space-y-1" data-testid="note-ai-explain">
      {!res && (
        <button type="button" className="ws-btn w-full justify-center" onClick={ask} disabled={busy} data-testid="note-ai-explain-btn">
          {busy ? "AI đang diễn giải…" : `AI diễn giải ${ids.length} mô hình đầu`}
        </button>
      )}
      {err && <p className="text-[11px] text-rose-300" data-testid="note-ai-explain-error">{err}</p>}
      {res && (
        <div className="space-y-1" data-testid="note-ai-explain-result">
          <ul className="text-[11px] text-slate-200 space-y-0.5 list-disc pl-4">{res.sentences.map((x, i) => <li key={i}>{x}</li>)}</ul>
          <p className="text-[11px] text-slate-400">
            {res.label}{res.model ? ` · ${res.model}` : ""}{res.cached ? " · bộ đệm" : ""}
            {dropped > 0 && <span data-testid="note-ai-explain-dropped"> · đã bỏ {dropped} câu không qua kiểm tra (số không khớp dữ kiện hoặc cụm cấm)</span>}
          </p>
        </div>
      )}
    </div>
  );
}

function TopShapeCard({ m, s, onOpen, ai, v4 }: { m: NoteModel; s: ShapeScore; onOpen: () => void; ai?: ReactNode; v4?: boolean }) {
  return (
    <section className="sn-top rounded-md space-y-1" style={{ border: "1px solid var(--q-line-2)", background: "var(--q-surface-2)" }} aria-label="Mô hình chuẩn hình nhất" data-testid="note-top-shape">
      <div className="flex items-center gap-1.5">
        <span className="text-[11px] text-slate-400">Chuẩn hình nhất</span>
        <span className="ml-auto text-[11px] text-slate-400">Mô tả, chưa kiểm định</span>
      </div>
      <p className="text-[12px] font-semibold text-slate-100">{m.title} <span className="font-normal text-slate-400">· {m.timeframe === "W" ? "tuần" : "ngày"} · {m.statusLabel}</span></p>
      <ul className="text-[11px] text-slate-300 space-y-0.5" data-testid="note-top-shape-parts">
        <li>{v4 ? "Tỷ lệ tiêu chí đạt" : "Điểm chuẩn hình"}: <b className="text-slate-100">{s.score}{v4 ? "%" : "/100"}</b> · {LIFE_VI[s.tier]}</li>
        <li>Tiêu chí sách: {s.book ? `${s.book.passed}/${s.book.total} đạt` : "không có tiêu chí đánh giá được"}</li>
        <li>Thứ tự mức giá (dừng lỗ · phá vỡ · mục tiêu): {s.levelsOk == null ? "thiếu mức" : s.levelsOk ? "đúng chiều" : "sai chiều"}</li>
        <li>Dữ liệu: {s.fresh ? "cùng phiên với chart" : "cũ hơn chart"}</li>
      </ul>
      <p className="text-[11px] text-slate-400">Độ chuẩn hình đo mức khớp sách và hình học, không phải xác suất thắng; chưa mô hình nào ở đây qua kiểm định đặt trước.</p>
      <button type="button" className="ws-btn w-full justify-center" onClick={onOpen} data-testid="note-top-shape-open">Mở thẻ mô hình</button>
      {ai}
    </section>
  );
}

export default function PatternNotesBlock({ ticker, focus, drawnId, onDraw, onSave, headerFor, extraFor, rankOf, onHover, cluster = false, shape = false, pinnedId, onPin }: Props) {
  const { data, error, isLoading } = usePatternNotes(ticker);
  const { psv2Ew, snV4 } = useMarketFeatures();
  const v4 = snV4 === true;
  const [source, setSource] = useState<NoteSource | "all">("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  // Đổi mã -> về "Tất cả", mở thẻ đầu; chọn từ bộ lọc (focus) -> lọc theo bộ lọc đó, mở thẻ đầu của nó.
  useEffect(() => { setSource("all"); setOpenId(null); setExpanded(new Set()); }, [ticker]);
  useEffect(() => {
    if (!focus) return;
    // Blueprint v2: focus có modelId -> mở đúng thẻ (nhóm "Tất cả") và cuộn tới thẻ.
    setSource(focus.modelId ? "all" : focus.source); setOpenId(focus.modelId ?? null);
    if (focus.modelId) setTimeout(() => document.querySelector(`[data-note-id="${CSS.escape(focus.modelId!)}"]`)?.scrollIntoView?.({ behavior: "smooth", block: "nearest" }), 120);
  }, [focus?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const shapeOf = useMemo(() => new Map<string, ShapeScore>(shape ? rankByShape(data?.models ?? [], { v4 }).map((x) => [x.m.id, x.s]) : []), [shape, data, v4]);
  const models = useMemo(() => {
    const list = (data?.models ?? []).filter((m) => source === "all" || m.source === source);
    if (shape) return rankByShape(list, { v4 }).map((x) => x.m);
    if (!rankOf) return list;
    return list.map((m, i) => ({ m, i, r: rankOf(m) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.m);
  }, [data, source, rankOf, shape, v4]);
  const shownOpen = openId ?? models[0]?.id ?? null;
  const groups: Cluster<NoteModel>[] = useMemo(() => (cluster ? clusterBy(models, noteClusterKey) : models.map((m) => ({ rep: m, variants: [] }))), [cluster, models]);
  const card = (m: NoteModel, variant = false) => (
    <ModelCard key={m.id} m={m} ticker={ticker} bars={m.timeframe === "W" ? data!.bars.weekly : data!.bars.daily} open={shownOpen === m.id}
      onToggle={() => setOpenId(shownOpen === m.id ? "" : m.id)} drawn={drawnId === m.id} onDraw={() => onDraw(drawnId === m.id ? null : m)} onSave={() => onSave(m)}
      header={<>{shape && <ShapeChip s={shapeOf.get(m.id)} v4={v4} />}{(!shape || m.source !== "patterns" || shownOpen === m.id) && headerFor?.(m)}</>} extra={shownOpen === m.id ? extraFor?.(m) : undefined} onHover={onHover} ew={psv2Ew === true} variant={variant}
      redraw={redrawOf(m, data?.recentEnded)} pinned={onPin ? pinnedId === m.id : undefined} onPin={onPin ? () => onPin(pinnedId === m.id ? null : m) : undefined} />
  );

  return (
    <section aria-label="Mô hình bộ lọc phát hiện" className="sn-root" data-testid="pattern-notes">
      <p className="text-[12px] font-semibold text-slate-100">Bộ lọc đang phát hiện {ticker}</p>
      {isLoading && <p className="text-[11px] text-slate-400">Đang tải mô hình…</p>}
      {error && <p className="text-[11px] text-rose-300">Chưa tải được mô hình ({error.message}).</p>}
      {data && data.hits.length === 0 && <p className="text-[11px] text-slate-400" data-testid="pattern-notes-empty">Chưa bộ lọc nào phát hiện mô hình cho {ticker} ở lần quét gần nhất{data.dataAsOf ? ` (${data.dataAsOf})` : ""}.</p>}
      {data && data.hits.length > 0 && (
        <>
          <div className="q-seg" role="tablist" aria-label="Lọc theo bộ lọc" data-testid="pattern-notes-hits">
            <button type="button" role="tab" aria-selected={source === "all"} onClick={() => { setSource("all"); setOpenId(null); }}>Tất cả ({data.models.length})</button>
            {data.hits.map((h) => (
              <button key={h.source} type="button" role="tab" aria-selected={source === h.source} data-hit={h.source} onClick={() => { setSource(h.source); setOpenId(null); }}>{SOURCE_SHORT[h.source]} ({h.count})</button>
            ))}
          </div>
          {shape && source === "all" && models[0] && shapeOf.get(models[0].id)?.score != null && (
            <TopShapeCard v4={v4} m={models[0]} s={shapeOf.get(models[0].id)!} onOpen={() => {
              setOpenId(models[0].id);
              setTimeout(() => document.querySelector(`[data-note-id="${CSS.escape(models[0].id)}"]`)?.scrollIntoView?.({ behavior: "smooth", block: "nearest" }), 60);
            }} ai={(() => { const ids = groups.slice(0, 3).map((g) => g.rep.id); return <ShapeAiExplain key={`${ticker}:${ids.join("|")}`} ticker={ticker} ids={ids} />; })()} />
          )}
          {data.recentEnded?.length ? (
            <ul data-testid="note-recent-ended">
              {data.recentEnded.map((e) => <li key={`${e.timeframe}:${e.type}:${e.startDate}`} className="text-[11px] text-slate-400">Vừa thất bại (bị mô hình khác che): {e.label} · {e.timeframe === "W" ? "tuần" : "ngày"}{e.failDate ? ` · ${vnDay(e.failDate)}` : ""}</li>)}
            </ul>
          ) : null}
          <ul className="sn-list">
            {groups.map(({ rep, variants }) => {
              if (!variants.length) return card(rep);
              // Biến thể đang mở / đang vẽ thì tự hiện, để không "mất" thẻ người dùng vừa chọn.
              const open = expanded.has(rep.id) || variants.some((v) => (v.id === shownOpen && openId != null) || v.id === drawnId);
              return (
                <li key={`cluster:${rep.id}`} className="space-y-1" data-testid="note-cluster" data-cluster-size={variants.length + 1}>
                  <ul className="space-y-1">{card(rep)}</ul>
                  <button type="button" className="w-full text-left text-[11px] text-slate-400 hover:text-slate-200 px-2" aria-expanded={open} data-testid="note-cluster-toggle"
                    onClick={() => setExpanded((s) => { const n = new Set(s); if (n.has(rep.id)) n.delete(rep.id); else n.add(rep.id); return n; })}
                    title="Cùng loại mô hình, cùng khung, vẽ trên gần như cùng đoạn nến (trùng ≥ 50% thời gian). Thẻ trên là bản đứng đầu theo thứ tự hiện tại.">
                    {open ? "▾" : "▸"} {variants.length} biến thể chồng nhau cùng đoạn nến
                  </button>
                  {open && <ul className="space-y-1 pl-3" style={{ borderLeft: "1px dashed var(--q-line-2)" }}>{variants.map((v) => card(v, true))}</ul>}
                </li>
              );
            })}
          </ul>
          {(data.warnings ?? []).map((w) => <p key={w} className="text-[11px] text-amber-300" data-testid="note-warning">{w}</p>)}
          <p className="text-[11px] text-slate-400">{data.disclaimer}</p>
        </>
      )}
    </section>
  );
}
