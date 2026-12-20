// Elliott Wave — giai đoạn 2 (E5): thẻ hai khung Tuần / Ngày + bảng phân tích chi tiết (phác đồ giá thật cạnh sơ đồ mẫu).
// Engine GET (quant-core/elliott) chạy trên trình duyệt từ chuỗi 750 phiên ngày; khung tuần gộp như biểu đồ W.
// Kết quả DIỄN GIẢI (INFERRED) và EXPERIMENTAL: kiểm định E4 không thấy lợi thế lợi suất (vnValidation.ts).
import { useContext, useState } from "react";
import { ElliottBookViewContext } from "./elliottBookContext";
import { Eye, EyeOff, LineChart, PencilLine, Sparkles, X } from "lucide-react";
import ProvenanceBadge from "./ProvenanceBadge";
import ElliottSketch, { ElliottSchematic } from "./ElliottSketch";
import { PatternChips, PatternRules } from "./ElliottPatternViews";
import type { ElliottMtf } from "../../../lib/quant-core/elliott/mtf";
import type { OscCount } from "../../../lib/quant-core/elliott/oscCount";
import type { ElliottState } from "../../../lib/quant-core/elliott";
import { elliottProjection, PROJECTION_NOTE } from "../../../lib/quant-core/elliott/projection";
import { INTRADAY_NOTE } from "../../../lib/quant-core/elliott/intraday";
import { describePosition, treeCovers, type WaveTree } from "../../../lib/quant-core/elliott/v3/waveTree";
import { EP1_VALIDATION } from "../../../lib/quant-core/elliott/v3/validation";
import { ElliottLedgerSummary, ElliottScenarioList, type ScenarioView } from "./ElliottScenarioList";
import { ELLIOTT_VN_NOTE, ELLIOTT_VN_TABLES, ELLIOTT_VN_VALIDATION, oscCheckVnNote, type ElliottCheckKey } from "../../../lib/quant-core/elliott/vnValidation";
import type { OhlcvBar } from "../../../lib/ta-command-center/types";

const CARD = { background: "rgba(2,6,15,0.6)", border: "1px solid rgba(148,163,184,0.1)" } as const;
const fmtP = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : Math.round(v).toLocaleString("vi-VN"));
const pct = (v: number | null | undefined, d = 0) => (v == null ? "—" : `${(v * 100).toFixed(d).replace(".", ",")}%`);

export const CHECK_LABEL: Record<ElliottCheckKey, string> = {
  wave3Band: "Sóng 3: dao động vượt dải 80% (T-20)",
  wave3Strongest: "Sóng 3: dao động mạnh nhất (T-13)",
  wave4Osc: "Sóng 4: dao động về ≥ 90%, phía đối diện ≤ 38% (T-15/16)",
  wave5Divergence: "Sóng 5: phân kỳ dao động (T-19)",
};
const CHECK_KEYS = Object.keys(CHECK_LABEL) as ElliottCheckKey[];

function WeightBar({ w }: { w: number }) {
  return (
    <div title="Trọng số tương đối giữa các kịch bản sóng (softmax điểm mô hình) — không phải xác suất xảy ra">
      <div className="flex justify-between text-[10px] text-slate-500"><span>Trọng số tương đối (chưa hiệu chỉnh)</span><span className="font-mono text-slate-300">{Math.round(w * 100)}%</span></div>
      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden"><div className="h-full rounded-full bg-cyan-500" style={{ width: `${Math.round(w * 100)}%` }} /></div>
    </div>
  );
}

function Checks({ st }: { st: ElliottState }) {
  const ch = st.scenario?.checks;
  if (!ch) return null;
  const rows = CHECK_KEYS.filter((k) => ch[k]);
  if (!rows.length) return null;
  return (
    <ul className="flex flex-wrap gap-1" data-testid="elliott-checks">
      {rows.map((k) => (
        <li key={k} title={`${CHECK_LABEL[k]} — ${oscCheckVnNote(k, st.scenario)}`}
          className={`text-[10px] px-1.5 py-0.5 rounded border ${ch[k]!.pass ? "border-emerald-500/30 text-emerald-300" : "border-slate-700 text-slate-500"}`}>
          {ch[k]!.pass ? "✓" : "✗"} {k === "wave3Band" ? "DĐ3 > dải" : k === "wave3Strongest" ? "DĐ3 mạnh nhất" : k === "wave4Osc" ? "DĐ4 về 0" : "PK sóng 5"}
        </li>
      ))}
    </ul>
  );
}

type OscRow = (OscCount & { agree: "match" | "differ" | "na" }) | null;
const AGREE: Record<"match" | "differ" | "na", { t: string; cls: string }> = {
  match: { t: "khớp đếm hình học", cls: "text-emerald-300 border-emerald-500/30" },
  differ: { t: "khác đếm hình học", cls: "text-amber-300 border-amber-500/30" },
  na: { t: "chưa đối chiếu", cls: "text-slate-500 border-slate-700" },
};
function OscLine({ o }: { o: OscRow }) {
  if (!o) return null;
  return (
    <p className="text-[10px] text-slate-400 leading-snug flex flex-wrap items-center gap-1" data-testid="elliott-osc-count" title="Đếm sóng theo Elliott Oscillator (sách GET): sóng 3 = đỉnh dao động vượt dải, sóng 4 kéo dao động về ≥ 90%, sóng 5 phân kỳ">
      <span>{o.label}</span>
      <span className={`text-[10px] px-1 rounded border ${AGREE[o.agree].cls}`}>{AGREE[o.agree].t}</span>
    </p>
  );
}

function FrameRow({ tag, st, partial, osc }: { tag: string; st: ElliottState | null; partial?: boolean; osc?: OscRow }) {
  return (
    <div className="rounded-lg p-2 space-y-1" style={{ background: "rgba(148,163,184,0.04)" }} data-testid={`elliott-row-${tag === "Tuần" ? "W" : tag === "Ngày" ? "D" : tag}`}>
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">{tag}</span>
        {partial && <span className="text-[10px] text-amber-300/80" title="Nến tuần cuối chưa đóng — cấu trúc tuần có thể đổi khi hết tuần">tuần chưa hết</span>}
      </div>
      {!st ? <p className="text-[10px] text-slate-500">Chưa đủ dữ liệu (cần ≥ 60 nến).</p> : (
        <>
          <p className={`text-[11px] font-bold leading-snug ${st.dir === "up" ? "text-emerald-300" : st.dir === "down" ? "text-rose-300" : "text-slate-400"}`}>{st.label}</p>
          {st.weight != null && <WeightBar w={st.weight} />}
          {st.invalidation && <p className="text-[10px] text-slate-400">Vô hiệu nếu giá {st.invalidation.side === "below" ? "thủng" : "vượt"} <span className="font-mono text-slate-200">{fmtP(st.invalidation.price)}</span></p>}
          <Checks st={st} />
          <PatternChips st={st} />
        </>
      )}
      <OscLine o={osc ?? null} />
    </div>
  );
}

interface CardProps {
  mtf: ElliottMtf | null;
  /** Khung biểu đồ đang xem — nút Gợi ý / lớp tự động dùng khung này (D hoặc W). */
  timeframe: string;
  autoOn: boolean;
  oscOn: boolean;
  onToggleAuto: () => void;
  onToggleOsc: () => void;
  onSuggest?: () => void;
  detailOpen: boolean;
  onToggleDetail: () => void;
  /** DW2/DW3: lớp thang Fibonacci + đường kịch bản minh hoạ (mặc định TẮT). */
  fibOn?: boolean;
  projOn?: boolean;
  onToggleFib?: () => void;
  onToggleProj?: () => void;
  /** DW5: kênh Base / Final / Corrective + điểm kích hoạt + giá đỉnh/đáy + thẻ mô hình. */
  guideOn?: boolean;
  onToggleGuide?: () => void;
  /** DW6: sóng con bậc nhỏ + nhãn kép bậc lớn. */
  subOn?: boolean;
  onToggleSub?: () => void;
  /** DW8: chỉnh tay cách đếm + lớp "của tôi". */
  editing?: boolean;
  onEdit?: () => void;
  mineOn?: boolean;
  hasMine?: boolean;
  onToggleMine?: () => void;
  /** DW1: cách đếm đang vẽ trên khung đang xem (0 = chính, 1–2 = phương án xếp sau). */
  pick?: number;
  onPick?: (k: number) => void;
  /** Giá đóng cửa nến cuối của khung đang xem (gốc đường kịch bản). */
  lastClose?: number | null;
  /** DW9: trạng thái Elliott của khung trong ngày (1H / 15m) đang xem. */
  intraday?: ElliottState | null;
  /** EP1: cây sóng nhiều bậc (engine v3) của khung đang xem. */
  tree?: WaveTree | null;
  /** EP2: kịch bản có vòng đời (đã xác nhận + tạm) của khung đang xem. */
  scenarios?: ScenarioView[];
}

/** EP1: dòng "Elliott Pro v3 (beta)" — vị trí hiện tại qua các bậc của cây sóng + nhãn kép + số liệu nghiệm thu. */
function TreeRow({ tree, scenarios = [] }: { tree: WaveTree | null; scenarios?: ScenarioView[] }) {
  if (!tree) return null;
  return (
    <div className="rounded-lg p-2 space-y-0.5" style={{ background: "rgba(34,211,238,0.05)", border: "1px solid rgba(34,211,238,0.18)" }} data-testid="elliott-v3-row">
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-cyan-900/60 text-cyan-200">Elliott Pro v3</span>
        <span className="text-[10px] text-amber-300/80">beta</span>
        {tree.dualLabel && <span className="text-[10px] px-1 rounded border border-amber-500/40 text-amber-300" title="Hai lời giải tốt nhất khác nhau: sóng đẩy hay sóng điều chỉnh ở bậc lớn">{tree.dualLabel}</span>}
        <span className="ml-auto text-[10px] text-slate-500">{tree.levels.length - 1} bậc · ngưỡng {(tree.basePct * 100).toFixed(1).replace(".", ",")}%</span>
      </div>
      <p className={`text-[10px] leading-snug ${treeCovers(tree) ? "text-cyan-100" : "text-slate-500"}`}>{describePosition(tree)}</p>
      <ElliottScenarioList items={scenarios} />
      <ElliottLedgerSummary />
      <p className="text-[10px] text-slate-500 leading-snug">{EP1_VALIDATION.summary}</p>
    </div>
  );
}

/** DW1: chọn cách đếm để vẽ — chính + phương án, kèm trọng số TƯƠNG ĐỐI (không phải xác suất). */
function CountPicker({ options, pick, onPick }: { options: ElliottState[]; pick: number; onPick: (k: number) => void }) {
  if (options.length < 2) return null;
  return (
    <div className="space-y-0.5" data-testid="elliott-count-picker">
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Cách đếm vẽ trên biểu đồ">
        {options.map((o, k) => (
          <button key={k} type="button" role="radio" aria-checked={pick === k} onClick={() => onPick(k)} title={o.label} data-testid={`elliott-pick-${k}`}
            className={`text-[10px] px-1.5 py-0.5 rounded-md border ${pick === k ? "border-q-accent/60 text-q-accent-strong bg-q-accent/15" : "border-slate-700 text-slate-400 hover:text-slate-200"}`}>
            {k === 0 ? "Chính" : `Phương án ${k + 1}`}{o.weight != null ? ` · ${Math.round(o.weight * 100)}%` : ""}
          </button>
        ))}
      </div>
      {pick > 0 && options[pick] && <p className="text-[10px] text-amber-200/90 leading-snug">Đang vẽ: {options[pick].label}</p>}
    </div>
  );
}

/** DW3: căn cứ từng chặng của đường kịch bản đang vẽ. */
function ProjectionBasis({ st, lastClose }: { st: ElliottState | null; lastClose: number | null }) {
  const pr = st && lastClose != null ? elliottProjection(st, lastClose) : null;
  return (
    <div className="rounded-lg p-2 space-y-0.5" style={{ background: "rgba(245,158,11,0.05)", border: "1px solid rgba(245,158,11,0.2)" }} data-testid="elliott-projection-basis">
      {pr ? <ul className="text-[10px] text-slate-300 space-y-0.5">{pr.basis.map((b) => <li key={b}>• {b}</li>)}</ul>
        : <p className="text-[10px] text-slate-500">Không có đường kịch bản cho trạng thái này (đã qua ABC, chưa rõ cấu trúc, hoặc giá đã vượt mọi mức của engine).</p>}
      <p className="text-[10px] text-slate-500 leading-snug">{PROJECTION_NOTE}</p>
    </div>
  );
}

export default function ElliottWavePanel({ mtf, timeframe, autoOn, oscOn, onToggleAuto, onToggleOsc, onSuggest, detailOpen, onToggleDetail,
  fibOn = false, projOn = false, onToggleFib, onToggleProj, guideOn = false, onToggleGuide, subOn = false, onToggleSub, editing = false, onEdit, mineOn = false, hasMine = false, onToggleMine, pick = 0, onPick, lastClose = null, intraday = null, tree = null, scenarios = [] }: CardProps) {
  const bookView = useContext(ElliottBookViewContext);
  const isIntra = timeframe === "1H" || timeframe === "15m";
  const frameOk = timeframe === "D" || timeframe === "W" || (isIntra && !!intraday);
  const cur = isIntra ? intraday : !mtf ? null : timeframe === "W" ? mtf.week : timeframe === "D" ? mtf.day : null;
  const options = cur && cur.wave !== "none" ? [cur, ...(cur.alternates ?? [])] : [];
  const drawn = options[pick] ?? cur;
  const btn = (on: boolean) => `inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md border ${on ? "border-q-accent/60 text-q-accent-strong bg-q-accent/15" : "border-slate-700 text-slate-400 hover:text-slate-200"}`;
  return (
    <div style={CARD} className="rounded-xl p-3 space-y-1.5" data-testid="elliott-panel">
      <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide flex items-center gap-1 flex-wrap">
        Elliott Wave <ProvenanceBadge kind="INFERRED" />
        <span className="ml-auto normal-case text-[10px] px-1.5 py-0.5 rounded border border-amber-500/30 text-amber-300" title={ELLIOTT_VN_NOTE}>EXPERIMENTAL</span>
      </p>
      {!mtf ? <p className="text-[10px] text-slate-500">Đang tính…</p> : (
        <>
          <FrameRow tag="Tuần" st={mtf.week} partial={mtf.week?.partial} osc={mtf.osc.week} />
          <FrameRow tag="Ngày" st={mtf.day} osc={mtf.osc.day} />
          {isIntra && (
            <div data-testid="elliott-row-intraday">
              <FrameRow tag={timeframe} st={intraday} />
              <p className="text-[10px] text-slate-500 leading-snug">{intraday ? INTRADAY_NOTE : "Chưa đủ nến trong ngày để đếm sóng (cần ≥ 100 nến 1H / 200 nến 15m)."}</p>
            </div>
          )}
          <p className="text-[10px] text-slate-400 leading-snug" data-testid="elliott-relation">{mtf.relationText}</p>
          {bookView === "v3" && <TreeRow tree={tree} scenarios={scenarios} />}
          {onPick && <CountPicker options={options} pick={pick} onPick={onPick} />}
        </>
      )}
      <div className="flex flex-wrap gap-1 pt-0.5">
        <button type="button" onClick={onToggleAuto} aria-pressed={autoOn} className={btn(autoOn)} data-testid="elliott-toggle-auto">
          {autoOn ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}Trên biểu đồ
        </button>
        <button type="button" onClick={onToggleOsc} aria-pressed={oscOn} className={btn(oscOn)} data-testid="elliott-toggle-osc">
          {oscOn ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}Oscillator
        </button>
        {onToggleFib && (
          <button type="button" onClick={onToggleFib} aria-pressed={fibOn} disabled={!frameOk} className={btn(fibOn)} data-testid="elliott-toggle-fib"
            title="Thang Fibonacci của cách đếm đang chọn (mục tiêu sóng, mức hồi, mục tiêu sóng C)">
            {fibOn ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}Fibonacci
          </button>
        )}
        {onToggleGuide && (
          <button type="button" onClick={onToggleGuide} aria-pressed={guideOn} disabled={!frameOk} className={btn(guideOn)} data-testid="elliott-toggle-guide"
            title="Kênh Base / Final / Corrective, vòng tròn kích hoạt (nến phá kênh), giá tại đỉnh/đáy, thẻ mô hình và luân phiên Sharp / Sideways">
            {guideOn ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}Kênh & mốc
          </button>
        )}
        {onToggleSub && (
          <button type="button" onClick={onToggleSub} aria-pressed={subOn} disabled={!frameOk} className={btn(subOn)} data-testid="elliott-toggle-sub"
            title="Sóng con bậc nhỏ (i…v trong sóng đẩy, a b c trong sóng điều chỉnh) + nhãn kép bậc lớn (1)/(A) sau 5 sóng">
            {subOn ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}Bậc nhỏ
          </button>
        )}
        {onToggleProj && (
          <button type="button" onClick={onToggleProj} aria-pressed={projOn} disabled={!frameOk} className={btn(projOn)} data-testid="elliott-toggle-proj"
            title={PROJECTION_NOTE}>
            {projOn ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}Kịch bản
          </button>
        )}
        {onEdit && (
          <button type="button" onClick={onEdit} aria-pressed={editing} disabled={!frameOk} className={btn(editing)} data-testid="elliott-edit"
            title="Chỉnh tay cách đếm: bắt đầu từ cách đếm đang vẽ (hoặc phiên bản của bạn), chọn điểm trên biểu đồ, lưu thành phiên bản">
            <PencilLine className="w-3 h-3" />Chỉnh tay
          </button>
        )}
        {onToggleMine && hasMine && (
          <button type="button" onClick={onToggleMine} aria-pressed={mineOn} disabled={!frameOk} className={btn(mineOn)} data-testid="elliott-toggle-mine" title="Hiện cách đếm của tôi (phiên bản đang dùng)">
            {mineOn ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}Của tôi
          </button>
        )}
        {onSuggest && (
          <button type="button" onClick={onSuggest} disabled={!frameOk} className={btn(false)} data-testid="elliott-suggest"
          title={frameOk ? "Đưa đếm sóng của engine thành BẢN NHÁP hình vẽ tay — bạn chấp nhận hoặc huỷ" : "Gợi ý chỉ có trên khung D / W"}>
          <Sparkles className="w-3 h-3" />Gợi ý vẽ
        </button>
        )}
        <button type="button" onClick={onToggleDetail} aria-expanded={detailOpen} className={btn(detailOpen)} data-testid="elliott-open-detail">
          <LineChart className="w-3 h-3" />Phác đồ chi tiết
        </button>
      </div>
      {projOn && frameOk && mtf && <ProjectionBasis st={drawn} lastClose={lastClose} />}
    </div>
  );
}

/** Bucket của tỷ lệ trong bảng (sách hoặc VN). */
function bucketOf(table: { max: number; p: number | null }[], r: number, f: (v: number) => string = (v) => pct(v)) {
  const k = table.findIndex((b) => r <= b.max);
  const lo = k > 0 ? table[k - 1].max : 0, hi = table[k]?.max ?? Infinity;
  return { range: hi === Infinity ? `> ${f(lo)}` : k === 0 ? `≤ ${f(hi)}` : `${f(lo)}–${f(hi)}`, p: table[k]?.p ?? null };
}
const times = (v: number) => `×${v.toFixed(2).replace(".", ",")}`;

interface DetailProps { mtf: ElliottMtf; daily: OhlcvBar[]; weekly: OhlcvBar[]; ticker: string; onClose: () => void }

export function ElliottDeepPanel({ mtf, daily, weekly, ticker, onClose }: DetailProps) {
  const [frame, setFrame] = useState<"W" | "D">(mtf.day?.scenario || !mtf.week?.scenario ? "D" : "W");
  const st = frame === "W" ? mtf.week : mtf.day;
  const bars = frame === "W" ? weekly : daily;
  const higher = frame === "D" && mtf.week?.scenario
    ? { points: mtf.weekPivotsOnDaily.map((p) => ({ date: p.dayDate, price: p.price })), labels: mtf.weekPivotsOnDaily.map((_, k) => `(${k})`) } : null;
  const sc = st?.scenario ?? null;
  const corr = sc?.correction ?? null;
  const oc = frame === "W" ? mtf.osc.week : mtf.osc.day;
  return (
    <div className="rounded-xl p-3 space-y-2" style={{ background: "linear-gradient(180deg, rgba(2,132,199,0.07), rgba(2,6,15,0.2))", border: "1px solid rgba(148,163,184,0.1)" }} data-testid="elliott-deep-panel">
      <header className="flex flex-wrap items-center gap-2">
        <span className="text-base font-black text-amber-400 tracking-wide">{ticker}</span>
        <span className="text-[10px] text-slate-400">Elliott Wave · engine GET · dữ liệu tới {mtf.day?.asOf ?? "—"}</span>
        <div className="flex gap-1 ml-auto" role="tablist">
          {(["W", "D"] as const).map((f) => (
            <button key={f} type="button" role="tab" aria-selected={frame === f} onClick={() => setFrame(f)} data-testid={`elliott-frame-${f}`}
              className={`text-[10px] px-2 py-0.5 rounded-md border ${frame === f ? "border-q-accent/60 text-q-accent-strong bg-q-accent/15" : "border-slate-700 text-slate-400"}`}>
              {f === "W" ? "Tuần" : "Ngày"}
            </button>
          ))}
          <button type="button" onClick={onClose} aria-label="Đóng phác đồ" className="p-1 rounded-md border border-slate-700 text-slate-400 hover:text-slate-200"><X className="w-3 h-3" /></button>
        </div>
      </header>
      <p className="text-[10px] text-slate-300 leading-snug">{mtf.relationText}</p>
      {oc && (
        <div className="rounded-lg p-2 text-[10px] space-y-0.5" style={CARD} data-testid="elliott-osc-detail">
          <p className="text-[10px] font-semibold text-slate-400 uppercase">Đếm theo dao động (phương pháp sách) · song song đếm hình học</p>
          <OscLine o={oc} />
          <p className="text-[10px] text-slate-500 font-mono">
            {oc.w3 && `Sóng 3 ${oc.w3.date} ${fmtP(oc.w3.price)}`}{oc.w4 && ` · Sóng 4 ${oc.w4.date} ${fmtP(oc.w4.price)}`}{oc.w5 && ` · Sóng 5 ${oc.w5.date} ${fmtP(oc.w5.price)}`}
          </p>
          <p className="text-[10px] text-slate-500">{ELLIOTT_VN_VALIDATION.O3.summary}</p>
        </div>
      )}

      {!st || st.wave === "none" ? (
        <p className="text-[10px] text-slate-500 py-4 text-center">{st ? st.label : "Chưa đủ dữ liệu cho khung này."} — không vẽ cấu trúc cũ.</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
          <div className="lg:col-span-2 rounded-lg p-2" style={CARD}>
            <p className={`text-[11px] font-bold mb-1 ${st.dir === "up" ? "text-emerald-300" : "text-rose-300"}`}>{st.label}</p>
            <ElliottSketch bars={bars} state={st} higher={higher} ticker={ticker} frame={frame} osc={oc} />
          </div>
          <div className="space-y-2">
            <div className="rounded-lg p-2" style={CARD}>
              <p className="text-[10px] font-semibold text-slate-400 uppercase mb-1">Sơ đồ mẫu (sách)</p>
              <ElliottSchematic wave={st.wave} dir={st.dir} />
            </div>
            {st.weight != null && <div className="rounded-lg p-2" style={CARD}><WeightBar w={st.weight} />
              {st.alternatives.length > 0 && <ul className="text-[10px] text-slate-400 mt-1 space-y-0.5">{st.alternatives.map((a) => <li key={a.label}>Phương án khác: {a.label}{a.weight != null ? ` · trọng số ${Math.round(a.weight * 100)}%` : ""}</li>)}</ul>}
            </div>}
          </div>
          <div className="lg:col-span-3"><PatternRules st={st} /></div>
        </div>
      )}

      {sc && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[10px]">
          <div className="rounded-lg p-2 space-y-1" style={CARD} data-testid="elliott-osc-checks">
            <p className="text-[10px] font-semibold text-slate-400 uppercase">Điều kiện dao động (sách) · tỷ lệ VN</p>
            {CHECK_KEYS.filter((k) => sc.checks[k]).map((k) => (
              <div key={k}>
                <span className={sc.checks[k]!.pass ? "text-emerald-300" : "text-slate-500"}>{sc.checks[k]!.pass ? "✓" : "✗"} {CHECK_LABEL[k]}</span>
                <div className="text-[10px] text-slate-500">{oscCheckVnNote(k, sc)}</div>
              </div>
            ))}
          </div>
          <div className="rounded-lg p-2" style={CARD} data-testid="elliott-ratios">
            <p className="text-[10px] font-semibold text-slate-400 uppercase mb-1">Tỷ lệ sóng · sách vs VN</p>
            <table className="w-full text-[10px]">
              <thead><tr className="text-slate-500"><th className="text-left font-normal">Sóng</th><th className="text-right font-normal">Tỷ lệ</th><th className="text-right font-normal">Khoảng</th><th className="text-right font-normal">Sách</th><th className="text-right font-normal">VN</th></tr></thead>
              <tbody>
                {(["w2", "w3", "w4"] as const).map((k) => {
                  const r = sc.ratios[k], f = k === "w3" ? times : (v: number) => pct(v), b = bucketOf(ELLIOTT_VN_TABLES[k], r, f), book = sc.stats?.[k]?.pct ?? null;
                  return (
                    <tr key={k} className="text-slate-300">
                      <td>{k === "w2" ? "2 / 1" : k === "w3" ? "3 / 1" : "4 / 3"}</td>
                      <td className="text-right font-mono">{f(r)}</td>
                      <td className="text-right text-slate-500">{b.range}</td>
                      <td className="text-right font-mono">{book == null ? "—" : `${book}%`}</td>
                      <td className="text-right font-mono">{pct(b.p)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="text-[10px] text-slate-500 mt-1">VN: 1.553 xung lực (225 mã, 2023–2026). Sóng 2 trên VN thường hồi sâu hơn sách.</p>
          </div>
          <div className="rounded-lg p-2 space-y-0.5" style={CARD} data-testid="elliott-levels">
            <p className="text-[10px] font-semibold text-slate-400 uppercase mb-1">Mức giá</p>
            {st!.levels.map((l) => <div key={l.label} className="flex justify-between gap-2"><span className="text-slate-400 truncate">{l.label}</span><span className="font-mono text-slate-200">{fmtP(l.price)}</span></div>)}
            {corr && (
              <p className="text-[10px] text-slate-400 pt-1">
                Điều chỉnh: <span className="text-slate-200">{corr.kind}</span>
                {corr.aWaves != null && ` · sóng A ${corr.aWaves} sóng con`}
                {corr.structureOk === false && " · cấu trúc A không khớp loại"}
                {corr.cDivergence && ` · ${corr.cDivergence.pass ? "C phân kỳ" : "C chưa phân kỳ"}`}
              </p>
            )}
          </div>
        </div>
      )}

      <details className="rounded-lg p-2 text-[10px]" style={CARD} data-testid="elliott-validation">
        <summary className="cursor-pointer text-slate-300 font-semibold">Kiểm định trên dữ liệu VN (đặt trước) — không tín hiệu nào có lợi thế</summary>
        <ul className="mt-1 space-y-0.5">
          {Object.entries(ELLIOTT_VN_VALIDATION).map(([k, v]) => (
            <li key={k}><span className={`font-mono mr-1 ${v.status === "PASS" ? "text-emerald-300" : v.status === "FAIL" ? "text-rose-300" : "text-amber-300"}`}>{k}</span><span className="text-slate-400">{v.summary}</span></li>
          ))}
        </ul>
      </details>
      <p className="text-[10px] text-slate-500">{ELLIOTT_VN_NOTE}</p>
    </div>
  );
}
