// Dựng Scene (toạ độ miền) từ kết quả phân tích + hình vẽ tay — hàm thuần, thay toàn bộ lớp SVG cũ trong TVChartPanel.
// Mỗi lớp CHỈ vẽ khi người dùng bật (mặc định tắt hết). Mọi phần tử neo vào (ngày, giá) -> di chuyển cùng nến.
import type { IchimokuResult } from "../detectors/movingAverages";
import type { SmcState } from "../AnalysisController";
import type { WyckoffResult } from "../detectors/wyckoffDetector";
import type { LayerState } from "../LayerManager";
import type { DomainPoint, DrawingToolType, DrawnPrimitive } from "../DrawingManager";
import { buildFibLevels, FIB_TIME_SEQUENCE } from "../DrawingManager";
import type { OhlcvBar } from "../types";
import { GQ_COLORS, LABEL_PRIORITY, rgba, type Scene, type SceneItem } from "./scene";
import { TV_STYLE } from "./indicatorStyle";
import { completeShapePoints, isProgressive, shapeScene, SHAPE_SPEC, type ShapeKind } from "../drawing/shapes";
import type { SessionProfile, VolumeProfile, VwapPoint } from "../../quant-core";
import { ELLIOTT_PRO_LABEL_BUDGET, elliottProItems, type ElliottProInput } from "./elliottProScene";
import { elliottSceneItems, type ElliottSceneInput } from "./elliottScene";
import { ELLIOTT_V4_LABEL_BUDGET, elliottV4Items } from "./elliottV4Scene";
import { elliottStdItems } from "./elliottStdScene";
import { elliottClearItems } from "./elliottClearScene";
import { V4_OPTS_ANY, type V4Opts } from "./elliottV4Extras";
import type { V4Model } from "../../quant-core/elliott/v4/panelModel";
import { barPosition, dateAtPosition } from "./futureDates";
import { pringSceneItems, type PringScenePattern } from "./pringScene";
import { wyckoffProItems, type WyckoffProSceneInput } from "./wyckoffProScene";

/** G5: sự kiện riêng của từng nhánh trong engine Wyckoff v2 (AR / sự kiện v3 không thuộc nhánh nào → luôn vẽ). */
export const WY_ACC_EVENTS: ReadonlySet<string> = new Set(["PS", "SC", "ST", "Spring", "Test", "SOS", "LPS"]);
export const WY_DIS_EVENTS: ReadonlySet<string> = new Set(["PSY", "BC", "UT", "UTAD", "SOW", "LPSY"]);
/** Nhánh khớp pha: pha tăng → tích luỹ; pha giảm → phân phối; hết hiệu lực → theo kiểu cấu trúc lịch sử; không rõ → null (vẽ cả hai). */
export function wyckoffBranch(w: WyckoffResult): "acc" | "dis" | null {
  if (w.phase === "accumulation" || w.phase === "spring" || w.phase === "test" || w.phase === "markup") return "acc";
  if (w.phase === "distribution" || w.phase === "decline") return "dis";
  if (w.historical) return w.historical.kind === "distribution" ? "dis" : "acc";
  return null;
}
/** Tên vùng của lớp Wyckoff mặc định: v2 là vùng NÉN giá (không theo chuỗi SC → AR → ST). */
export const wyckoffRangeName = (w: WyckoffResult) => (w.engine === "v3" ? "Wyckoff range (v3)" : "Wyckoff vùng nén (v2)");

export interface SceneInput {
  /** EP3: dữ liệu lớp Elliott Pro (cây v3 + kịch bản + chế độ) — vẽ khi bật lớp elliottPro. */
  elliottPro?: ElliottProInput | null;
  /** EW5: mô hình Elliott v4 (ew-v4.2) — vẽ khi bật lớp elliottV4. */
  elliottV4?: V4Model | null;
  /** T-097: bản vẽ riêng cho cây v4 (Fibonacci / kênh / bậc nhỏ / kịch bản); mặc định tắt. */
  elliottV4Opts?: V4Opts | null;
  /** Hệ số đổi đơn vị giá của mô hình v4 sang đơn vị biểu đồ (v4PriceUnit); mặc định 1. */
  elliottV4Px?: number;
  /** EW-56: vẽ theo quy chuẩn chung (cờ elliottStyle). Không có -> như cũ. */
  elliottStd?: { log: boolean; forming: boolean; /** EW-59 (cờ elliottClear): một đường duy nhất */ clear?: boolean; /** EW-65 (cờ elliottRead): đường nêm / tam giác */ read?: boolean } | null;
  /** Elliott Pro v5 · T-227: lớp thẻ "Bản đồ" đã dựng sẵn (elliottMapItems, đã đổi đơn vị giá). null / rỗng = không vẽ. */
  elliottMapOverlay?: SceneItem[] | null;
  /** Wyckoff Pro (wy-pro) — vẽ khi bật lớp wyckoffPro. */
  wyckoffPro?: WyckoffProSceneInput | null;
  bars: OhlcvBar[];
  smc: SmcState;
  wyckoff: WyckoffResult | null;
  layers: LayerState | null;
  primitives: DrawnPrimitive[];
  draft: { toolType: DrawingToolType; p1: DomainPoint; p2: DomainPoint } | null;
  elliottDraft: DomainPoint[];
  fibExtension: boolean;
  highlight: { start: string; end: string } | null;
  /** P4: Volume Profile (composite D/W/M hoặc theo phiên intraday) + Anchored VWAP mặc định — từ quant-core (Worker). */
  profile?: { sessions: SessionProfile[]; composite: VolumeProfile | null } | null;
  /** `manual`: ngày neo do người dùng chọn (R5); không có -> tự động (đầu dải giao dịch). */
  avwap?: { anchorDate: string; points: VwapPoint[]; manual?: boolean } | null;
  /** 25/10: Ichimoku của khung đang xem — mây Senkou A/B dịch +shift kỳ (vẽ khi bật lớp ichimoku). */
  ichimoku?: Pick<IchimokuResult, "spanA" | "spanB" | "shift"> | null;
  /** Nền mờ giữa hai dải Bollinger; ba đường vẽ bằng series để đọc được theo crosshair. */
  bollinger?: { upper: (number | null)[]; lower: (number | null)[] } | null;
  /** SuperTrend vẽ từng đoạn cùng chiều: series đường của thư viện nối qua khoảng trống nên sẽ tạo đường chéo khi đổi chiều. */
  superTrend?: { up: (number | null)[]; down: (number | null)[] } | null;
  /** Dải MS-GARCH theo tỷ lệ so với nến cuối. Không truyền ở khung khác ngày hoặc khi xem lại. */
  msGarch?: { day: number; p10: number; p50: number; p90: number }[] | null;
  /** E5: đếm sóng Elliott tự động của khung đang xem (+ đếm tuần trên khung D) — vẽ khi bật lớp elliottAuto. */
  elliott?: Omit<ElliottSceneInput, "bars"> | null;
  /** P5: mô hình giá Pring của khung đang xem (Pattern Scanner v2) — vẽ khi bật lớp pring. */
  pring?: PringScenePattern[] | null;
  /** T-231 (FEATURE_PSV2_EW): nhãn sóng Elliott cho lớp pring. Không truyền -> như main. */
  pringWaves?: { timeframe: "D" | "W" } | null;
  /** TA-T6a: bản nháp hình chung (điểm đã bấm + điểm theo con trỏ), độ chính xác giá cho nhãn đo, vạch phân cách phiên (khung trong ngày). */
  shapeDraft?: { kind: ShapeKind; points: DomainPoint[]; hover: DomainPoint | null } | null;
  digits?: 0 | 2;
  sessionBreaks?: boolean;
  /** Smart Note v2 (N3): phần tử của mô hình bộ lọc đang "Vẽ lên chart" (noteSceneItems). */
  noteOverlay?: SceneItem[] | null;
  /** T-060 PI-3b: hình Pring Insight v2 khi người dùng bấm "Hiện trên chart" (pringInsightSceneItems). Không truyền -> như main. */
  pringInsight?: SceneItem[] | null;
  /** Smart Note Blueprint v2 (Bước 2): alertOverlayItems — chuông cảnh báo, điểm dự kiến Top-Fit, nến hội tụ. */
  alertOverlay?: SceneItem[] | null;
}

/** Số phiên vẽ histogram trên khung intraday (POC còn "naked" của các phiên cũ hơn vẫn vẽ thành đường). */
export const SVP_SESSIONS_DRAWN = 5;

const dirColor = (dir: string) => (dir === "bullish" ? GQ_COLORS.bull : GQ_COLORS.bear);

const barsIn = (bars: { date: string }[], from: string, to: string) => bars.filter((b) => b.date >= from && b.date <= to).length;

/**
 * Đoạn TRƯỚC xác nhận [nến gốc, nến xác nhận): mờ + nét đứt, không nhãn. Trả về ngày bắt đầu của phần đậm
 * (= ngày xác nhận nếu có và muộn hơn nến gốc; ngược lại nến gốc như trước).
 */
export function preConfirm(items: SceneItem[], origin: string, confirmed: string | null | undefined, shape: { top: number; bottom: number } | { price: number }, color: string): string {
  if (!confirmed || confirmed <= origin) return origin;
  if ("price" in shape) items.push({ kind: "hline", t1: origin, t2: confirmed, price: shape.price, color: rgba(color, 0.25), dash: [1, 3] });
  else items.push({ kind: "zone", t1: origin, t2: confirmed, top: shape.top, bottom: shape.bottom, fill: rgba(color, 0.04), stroke: rgba(color, 0.25), dash: [1, 3] });
  return confirmed;
}

/**
 * SM3 (05/12/2026, docs/smc-ob-probability/00 §3.3): MSB = đoạn ngang từ đỉnh / đáy bị phá tới nến phá + nhãn "MSB" / "CHoCH"
 * (nét đậm khi có displacement). OB = vùng tới khi thủng / hết hạn + vòng tròn ở nến gốc + nhãn "OB tăng / giảm".
 * KHÔNG ghi % trên OB: OBP-r1 KHÔNG ĐẠT (tỉ lệ giữ vùng ≈ 50% cho mọi OB). OB đã thủng / hết hạn chỉ vẽ (mờ) khi bật "lịch sử".
 */
export function smcSm3Items(smc: SmcState, layers: LayerState | null): SceneItem[] {
  const out: SceneItem[] = [];
  if (layers?.smcMsb) {
    for (const m of smc.msb) {
      const c = dirColor(m.type);
      out.push({ kind: "hline", t1: m.pivotDate, t2: m.date, price: m.level, color: rgba(c, m.displaced ? 0.95 : 0.6), width: m.displaced ? 2 : 1, dash: m.displaced ? undefined : [4, 3],
        label: { text: m.kind === "CHoCH" ? "CHoCH" : "MSB", color: c, priority: m.kind === "CHoCH" ? LABEL_PRIORITY.choch : LABEL_PRIORITY.bos } });
    }
  }
  if (layers?.smcOb) {
    for (const ob of smc.obMap) {
      const ended = ob.endDate != null;
      if (ended && !layers.smcObHist) continue;
      const c = dirColor(ob.type);
      const a = ended ? 0.35 : 1;
      const from = ended ? ob.date : preConfirm(out, ob.date, ob.confirmedDate, { top: ob.top, bottom: ob.bottom }, c);
      out.push({ kind: "zone", t1: from, t2: ob.endDate, top: ob.top, bottom: ob.bottom, fill: rgba(c, 0.13 * a), stroke: rgba(c, 0.45 * a), dash: ob.status === "MITIGATED" ? [3, 3] : ended ? [1, 3] : undefined,
        label: { text: `${ob.type === "bullish" ? "OB tăng" : "OB giảm"}${ob.broken ? " · đã thủng" : ob.status === "EXPIRED" ? " · hết hạn" : ob.status === "MITIGATED" ? " · đã chạm" : ""}`, color: rgba(c, ended ? 0.6 : 1), priority: ended ? LABEL_PRIORITY.other : LABEL_PRIORITY.obActive } });
      out.push({ kind: "ring", t: ob.date, price: (ob.top + ob.bottom) / 2, color: rgba(c, ended ? 0.4 : 0.9), r: 5, width: 1.5 });
    }
  }
  return out;
}

export function buildScene(inp: SceneInput): Scene {
  const items: SceneItem[] = [];
  const { bars, smc, layers } = inp;
  if (!bars.length) return { items };
  const last = bars[bars.length - 1].date;

  if (inp.highlight) {
    items.push({ kind: "band", t1: inp.highlight.start, t2: inp.highlight.end, fill: rgba(GQ_COLORS.uv, 0.08), stroke: rgba(GQ_COLORS.uv, 0.6), dash: [5, 3], label: { text: "Mẫu hình", color: GQ_COLORS.uv, priority: LABEL_PRIORITY.user } });
  }

  // SMC: chỉ vùng CÒN HIỆU LỰC (OB chưa test, FVG còn mở, thanh khoản chưa quét) — không nhãn "test", không vạch CE.
  if (layers?.smc) {
    const pd = smc.premiumDiscount;
    if (pd) {
      // Neo vào điểm bắt đầu của dải giao dịch (swing đã xác nhận), kéo dài tới mép phải.
      items.push({ kind: "zone", t1: pd.startDate, t2: null, top: pd.swingHigh, bottom: pd.midpoint, fill: rgba(GQ_COLORS.bear, 0.03) });
      items.push({ kind: "zone", t1: pd.startDate, t2: null, top: pd.midpoint, bottom: pd.swingLow, fill: rgba(GQ_COLORS.bull, 0.03) });
      items.push({ kind: "zone", t1: pd.startDate, t2: null, top: pd.oteHigh, bottom: pd.oteLow, fill: rgba(GQ_COLORS.amber, 0.06), stroke: rgba(GQ_COLORS.amber, 0.3), dash: [2, 2],
        label: { text: `OTE ${pd.legDir === "bullish" ? "▲" : "▼"} · ${pd.currentZone === "premium" ? "Premium" : pd.currentZone === "discount" ? "Discount" : "EQ"}`, color: GQ_COLORS.amber, priority: LABEL_PRIORITY.other } });
    }
    // R2 point-in-time: phần từ nến gốc tới nến XÁC NHẬN vẽ mờ, nét đứt (lúc đó chưa ai biết vùng này); từ nến xác nhận vẽ đậm.
    // SM3: bật lớp "Order Block" thì OB do lớp đó vẽ (tránh trùng); lớp SMC cũ giữ FVG / thanh khoản / PD.
    for (const ob of layers.smcOb ? [] : smc.obs) {
      const c = dirColor(ob.type);
      const from = preConfirm(items, ob.date, ob.confirmedDate, { top: ob.top, bottom: ob.bottom }, c);
      items.push({ kind: "zone", t1: from, t2: null, top: ob.top, bottom: ob.bottom, fill: rgba(c, 0.13), stroke: rgba(c, 0.45),
        label: { text: `OB ${ob.type === "bullish" ? "▲" : "▼"}`, color: c, priority: LABEL_PRIORITY.obActive } });
    }
    for (const g of smc.fvgs) {
      const c = g.type === "bullish" ? GQ_COLORS.cyan : GQ_COLORS.amber;
      const from = preConfirm(items, g.startDate, g.endDate, { top: g.top, bottom: g.bottom }, c);
      items.push({ kind: "zone", t1: from, t2: null, top: g.top, bottom: g.bottom, fill: rgba(c, 0.1),
        label: { text: "FVG", color: c, priority: LABEL_PRIORITY.fvgOpen } });
    }
    for (const l of smc.liquidity) {
      const c = l.type === "EQH" ? GQ_COLORS.bear : GQ_COLORS.bull;
      const from = preConfirm(items, l.date, l.confirmedDate, { price: l.price }, c);
      items.push({ kind: "hline", t1: from, t2: null, price: l.price, color: rgba(c, 0.5), dash: [3, 2],
        label: { text: l.type === "EQH" ? "BSL" : "SSL", color: c, priority: LABEL_PRIORITY.liquidity } });
    }
  }

  items.push(...smcSm3Items(smc, layers));

  const w = inp.wyckoff;
  if (layers?.wyckoff && w && w.rangeHigh !== null && w.rangeLow !== null && w.rangeStartDate) {
    // Cấu trúc đang hoạt động: đậm; cấu trúc lịch sử / hết hiệu lực: mờ + nhãn "(lịch sử)" — không trình bày như pha hiện tại.
    const current = (w.status ?? "active") === "active" && w.phase !== "undetermined";
    const a = current ? 1 : 0.45;
    items.push({ kind: "zone", t1: w.rangeStartDate, t2: w.rangeEndDate ?? last, top: w.rangeHigh, bottom: w.rangeLow, fill: rgba(GQ_COLORS.uv, 0.05 * a), stroke: rgba(GQ_COLORS.uv, 0.6 * a), dash: current ? [4, 3] : [2, 4],
      label: { text: `${wyckoffRangeName(w)}${current ? "" : " (lịch sử)"}`, color: GQ_COLORS.uv, priority: LABEL_PRIORITY.wyckoff } });
    const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
    const ev = w.evidence ?? null;
    // G5 (docs/wyckoff-pro/19): engine v2 chạy song song nhánh tích luỹ + phân phối trên cùng range → chỉ vẽ nhánh khớp pha.
    const branch = wyckoffBranch(w);
    for (const e of w.events) {
      if (branch === "acc" && WY_DIS_EVENTS.has(e.event)) continue;
      if (branch === "dis" && WY_ACC_EVENTS.has(e.event)) continue;
      // Sự kiện ghi ở ngày XẢY RA; chưa xác nhận -> "?"; xác nhận muộn hơn -> thêm "✓dd/mm" (ngày biết được).
      // Spring/UT kèm loại #1/#2/#3 theo tài liệu VSA.
      const sp = ev?.springs.find((x) => x.index === e.index);
      const name = sp ? `${e.event}#${sp.kind}` : e.event;
      const text = e.confirmedIndex === null ? `${name}?` : e.confirmedDate && e.confirmedDate !== e.date ? `${name} ✓${dm(e.confirmedDate)}` : name;
      items.push({ kind: "vline", t: e.date, color: rgba(GQ_COLORS.uv, 0.3 * a), dash: [2, 2], labelPrice: e.price, label: { text, color: GQ_COLORS.uv, priority: LABEL_PRIORITY.wyckoff } });
    }
    // W3: dòng thời gian Phase A–E — dải mỏng ngay dưới đáy range, ghim theo nến; đoạn hiện tại đậm hơn.
    if (current && w.phases?.length) {
      const hgt = w.rangeHigh - w.rangeLow;
      for (const [i, p] of w.phases.entries()) {
        items.push({ kind: "zone", t1: p.startDate, t2: p.endDate, top: w.rangeLow - 0.03 * hgt, bottom: w.rangeLow - 0.09 * hgt,
          fill: rgba(GQ_COLORS.uv, p.current ? 0.32 : i % 2 ? 0.1 : 0.18), stroke: rgba(GQ_COLORS.uv, p.current ? 0.8 : 0.3),
          label: { text: p.current ? `Phase ${p.phase} (hiện tại)` : `Phase ${p.phase}`, color: GQ_COLORS.uv, priority: LABEL_PRIORITY.wyckoff } });
      }
    }
    // W4: lần mua khớp (Lần 1/2/3) + cắt lỗ của lần gần nhất — chỉ cấu trúc đang hoạt động.
    const plan = current ? w.tranches ?? null : null;
    if (plan && plan.side === "buy") {
      const done = plan.tranches.filter((t) => t.status === "done" && t.date);
      for (const t of done) items.push({ kind: "vline", t: t.date!, color: rgba(GQ_COLORS.bull, 0.35), dash: [1, 3], labelPrice: t.price ?? undefined,
        label: { text: `Lần ${t.n}`, color: GQ_COLORS.bull, priority: LABEL_PRIORITY.wyckoff } });
      const lastDone = done[done.length - 1];
      if (lastDone?.stop != null) items.push({ kind: "hline", t1: lastDone.date!, t2: null, price: lastDone.stop, color: rgba(GQ_COLORS.bear, 0.55), dash: [4, 3],
        label: { text: `Cắt lỗ lần ${lastDone.n}`, color: GQ_COLORS.bear, priority: LABEL_PRIORITY.wyckoff } });
    }
    // W2: đường cung / cầu của xu hướng trước range + đường song song (kênh), cao trào ngoài kênh, mục tiêu ước lượng 1×.
    const tt = current ? w.tests ?? null : null;
    if (tt?.channel) {
      const ch = tt.channel, c = ch.kind === "down" ? GQ_COLORS.bear : GQ_COLORS.bull;
      items.push({ kind: "segment", a: { t: ch.line.a.date, price: ch.line.a.price }, b: { t: ch.line.b.date, price: ch.line.b.price }, color: rgba(c, 0.6), width: 1 });
      items.push({ kind: "segment", a: { t: ch.parallel.a.date, price: ch.parallel.a.price }, b: { t: ch.parallel.b.date, price: ch.parallel.b.price }, color: rgba(c, 0.35), width: 1, dash: [3, 3] });
      if (ch.climaxOutside) items.push({ kind: "vline", t: ch.climaxOutside.date, color: rgba(c, 0.3), dash: [2, 2], labelPrice: ch.climaxOutside.price,
        label: { text: ch.kind === "down" ? "ngoài kênh (quá bán)" : "ngoài kênh (quá mua)", color: c, priority: LABEL_PRIORITY.wyckoff } });
    }
    if (tt && tt.targets.length) {
      const t1 = tt.targets[0];
      items.push({ kind: "hline", t1: w.rangeEndDate ?? last, t2: null, price: t1.price, color: rgba(GQ_COLORS.amber, 0.5), dash: [2, 3],
        label: { text: "Mục tiêu ước lượng 1×", color: GQ_COLORS.amber, priority: LABEL_PRIORITY.wyckoff } });
    }
    // Creek / ICE và JAC · BUEC / phá ICE — chỉ với cấu trúc ĐANG HOẠT ĐỘNG (cấu trúc lịch sử không vẽ thêm).
    if (current && ev) {
      if (ev.creek) items.push({ kind: "poly", points: ev.creek.points.map((p) => ({ t: p.date, price: p.price })), color: rgba(GQ_COLORS.bull, 0.7), width: 1, dash: [5, 3],
        label: { text: "Creek", color: GQ_COLORS.bull, priority: LABEL_PRIORITY.wyckoff } });
      if (ev.ice) items.push({ kind: "poly", points: ev.ice.points.map((p) => ({ t: p.date, price: p.price })), color: rgba(GQ_COLORS.bear, 0.7), width: 1, dash: [5, 3],
        label: { text: "ICE", color: GQ_COLORS.bear, priority: LABEL_PRIORITY.wyckoff } });
      for (const b of ev.breaks) {
        // Chỉ cú phá còn hiệu lực (đủ biên độ + KL, chưa thất bại); cú phá yếu / thất bại chỉ liệt kê trong thẻ.
        if ((b.kind !== "JAC" && b.kind !== "ICE-break") || b.failed) continue;
        const c = b.kind === "JAC" ? GQ_COLORS.bull : GQ_COLORS.bear;
        items.push({ kind: "vline", t: b.date, color: rgba(c, 0.35), dash: [2, 2], labelPrice: b.price, label: { text: b.kind === "JAC" ? "JAC" : "phá ICE", color: c, priority: LABEL_PRIORITY.wyckoff } });
        if (b.backup) items.push({ kind: "vline", t: b.backup.date, color: rgba(c, 0.3), dash: [2, 2], labelPrice: b.backup.price, label: { text: b.kind === "JAC" ? "BUEC" : "hồi ICE", color: c, priority: LABEL_PRIORITY.wyckoff } });
      }
    }
  }

  // ---- Hình vẽ tay ----
  for (const p of inp.primitives) {
    if (p.toolType === "rectangle" && layers?.demandzone) {
      items.push({ kind: "zone", t1: p.p1.date, t2: p.p2.date, top: Math.max(p.p1.price, p.p2.price), bottom: Math.min(p.p1.price, p.p2.price),
        fill: rgba(GQ_COLORS.amber, 0.1), stroke: rgba(GQ_COLORS.amber, 0.6), dash: [4, 2] });
    } else if (p.toolType === "trendline" && layers?.trendline) {
      items.push({ kind: "segment", a: { t: p.p1.date, price: p.p1.price }, b: { t: p.p2.date, price: p.p2.price }, color: GQ_COLORS.cyan, width: 1.5 });
    } else if (p.toolType === "fibonacci") {
      const [from, to] = p.p1.date <= p.p2.date ? [p.p1.date, p.p2.date] : [p.p2.date, p.p1.date];
      for (const lvl of p.levels) {
        const ext = lvl.ratio > 1;
        items.push({ kind: "hline", t1: from, t2: to, price: lvl.price, color: rgba(ext ? "#F472B6" : GQ_COLORS.uv, 0.6), dash: [2, 2],
          label: { text: `${(lvl.ratio * 100).toFixed(1)}%`, color: ext ? "#F472B6" : GQ_COLORS.uv, priority: LABEL_PRIORITY.user } });
      }
    } else if (p.toolType === "elliott" && layers?.elliott) {
      const bad = p.violations.length > 0;
      items.push({ kind: "poly", points: p.points.map((pt) => ({ t: pt.date, price: pt.price })), color: bad ? GQ_COLORS.bear : GQ_COLORS.amber, dash: bad ? [4, 3] : undefined, nodeLabels: p.labels,
        label: bad ? { text: `Vi phạm ${p.violations.length} quy tắc`, color: GQ_COLORS.bear, priority: LABEL_PRIORITY.user } : undefined });
    } else if (p.toolType === "shape") {
      // TA-T6a: hình chung luôn hiện (trừ khi người dùng ẩn) — như TradingView.
      if (!p.hidden) items.push(...shapeScene(p.kind, p.points, p.text, { bars, digits: inp.digits }));
    } else if (p.toolType === "fibTimeZone") {
      // T-247: đếm tiếp sang nến tương lai (trước đây dừng ở nến cuối); neo của khung khác -> nến chứa ngày neo.
      const anchor = barPosition(bars, p.anchor.date);
      if (anchor < 0) continue;
      for (const seq of FIB_TIME_SEQUENCE) {
        const t = dateAtPosition(bars, anchor + seq);
        if (t === null) break;
        items.push({ kind: "vline", t, color: rgba("#F472B6", 0.5), dash: [3, 3], label: { text: String(seq), color: "#F472B6", priority: LABEL_PRIORITY.user } });
      }
    }
  }

  // ---- Hình đang vẽ dở (luôn hiện, bất kể lớp bật/tắt) ----
  const d = inp.draft;
  if (d) {
    if (d.toolType === "rectangle") items.push({ kind: "zone", t1: d.p1.date, t2: d.p2.date, top: Math.max(d.p1.price, d.p2.price), bottom: Math.min(d.p1.price, d.p2.price), fill: rgba(GQ_COLORS.amber, 0.08), stroke: rgba(GQ_COLORS.amber, 0.8), dash: [3, 3] });
    else if (d.toolType === "trendline") items.push({ kind: "segment", a: { t: d.p1.date, price: d.p1.price }, b: { t: d.p2.date, price: d.p2.price }, color: GQ_COLORS.cyan, dash: [4, 3] });
    else if (d.toolType === "fibonacci") {
      const [from, to] = d.p1.date <= d.p2.date ? [d.p1.date, d.p2.date] : [d.p2.date, d.p1.date];
      for (const lvl of buildFibLevels(d.p1, d.p2, inp.fibExtension)) {
        items.push({ kind: "hline", t1: from, t2: to, price: lvl.price, color: rgba(lvl.ratio > 1 ? "#F472B6" : GQ_COLORS.uv, 0.7), dash: [2, 2],
          label: { text: `${(lvl.ratio * 100).toFixed(1)}%`, color: GQ_COLORS.uv, priority: LABEL_PRIORITY.user } });
      }
    }
  }
  // TA-T6a: bản nháp hình chung — đủ điểm (kể cả điểm theo con trỏ) thì vẽ cả hình nét đứt, chưa đủ thì nối các điểm.
  const sd = inp.shapeDraft;
  if (sd) {
    const pts = sd.hover ? [...sd.points, sd.hover] : sd.points;
    // TA-T6b: mẫu hình / Elliott / bấm nhiều / kéo tay vẽ dần (nhãn từng điểm), không chờ đủ điểm.
    const dragging = SHAPE_SPEC[sd.kind].mode === "drag", P = dragging ? sd.points : pts;
    if (isProgressive(sd.kind) && P.length >= 1) items.push(...shapeScene(sd.kind, P, undefined, { bars, digits: inp.digits }, !dragging));
    else if (pts.length >= SHAPE_SPEC[sd.kind].clicks) items.push(...shapeScene(sd.kind, completeShapePoints(sd.kind, pts), undefined, { bars, digits: inp.digits }, true));
    else if (pts.length >= 2) items.push({ kind: "poly", points: pts.map((q) => ({ t: q.date, price: q.price })), color: "#2962FF", dash: [4, 3] });
    else if (pts.length === 1) items.push({ kind: "ring", t: pts[0].date, price: pts[0].price, color: "#2962FF", r: 4, width: 2 });
  }
  // TA-T6a: vạch dọc mờ giữa các phiên (khung trong ngày) như TradingView.
  if (inp.sessionBreaks) {
    for (let i = 1; i < bars.length; i++) if (bars[i].date.slice(0, 10) !== bars[i - 1].date.slice(0, 10)) items.push({ kind: "vline", t: bars[i].date, color: "rgba(148,163,184,0.18)", dash: [2, 4] });
  }
  if (inp.elliottDraft.length) {
    items.push({ kind: "poly", points: inp.elliottDraft.map((pt) => ({ t: pt.date, price: pt.price })), color: GQ_COLORS.amber, dash: [3, 2], nodeLabels: inp.elliottDraft.map((_, i) => String(i)) });
  }
  pushVolumeLayers(items, inp);
  if (layers?.ichimoku && inp.ichimoku) {
    const { spanA, spanB, shift } = inp.ichimoku;
    const points = spanA.flatMap((a, i) => (a != null && spanB[i] != null ? [{ k: i + shift, a, b: spanB[i] as number }] : []));
    // TA-T2 (Q2): mây Ichimoku màu mặc định TradingView (Lead 1 / Lead 2 + mây xanh / đỏ 10%).
    if (points.length > 1) items.push({ kind: "cloud", from: bars[0].date, points, up: TV_STYLE.ichimoku.cloudUp, down: TV_STYLE.ichimoku.cloudDown, lineA: TV_STYLE.ichimoku.spanA, lineB: TV_STYLE.ichimoku.spanB });
  }
  if (layers?.bollinger && inp.bollinger) {
    const { upper, lower } = inp.bollinger;
    const points = upper.flatMap((a, k) => (a != null && lower[k] != null ? [{ k, a, b: lower[k] as number }] : []));
    if (points.length > 1) items.push({ kind: "cloud", from: bars[0].date, points, up: TV_STYLE.bb.fill, down: TV_STYLE.bb.fill, lineA: "rgba(0,0,0,0)", lineB: "rgba(0,0,0,0)" });
  }
  if (layers?.supertrend && inp.superTrend) {
    // TA-T2: như TradingView — đoạn tăng / giảm tách riêng (màu dự án, Q1) + tô nền nhạt giữa giá đóng cửa và đường SuperTrend.
    for (const [values, color, fill] of [[inp.superTrend.up, TV_STYLE.st.up, TV_STYLE.st.fillUp], [inp.superTrend.down, TV_STYLE.st.down, TV_STYLE.st.fillDown]] as const) {
      let run: { t: string; price: number }[] = [];
      let area: { k: number; a: number; b: number }[] = [];
      const flush = () => {
        if (area.length > 1) items.push({ kind: "cloud", from: bars[0].date, points: area, up: fill, down: fill, lineA: "rgba(0,0,0,0)", lineB: "rgba(0,0,0,0)" });
        if (run.length > 1) items.push({ kind: "poly", points: run, color, width: 2 });
        run = []; area = [];
      };
      for (let i = 0; i < bars.length; i++) { const v = values[i]; if (v == null) flush(); else { run.push({ t: bars[i].date, price: v }); area.push({ k: i, a: bars[i].close, b: v }); } }
      flush();
    }
  }
  if (layers?.msgarch && inp.msGarch?.length && bars.length) {
    const last = bars[bars.length - 1], end = inp.msGarch[inp.msGarch.length - 1];
    items.push({ kind: "cone", from: last.date, fromPrice: last.close, steps: inp.msGarch.map((b) => ({ k: b.day, lo: last.close * b.p10, mid: last.close * b.p50, hi: last.close * b.p90 })), fill: rgba(GQ_COLORS.uv, 0.1), stroke: rgba(GQ_COLORS.uv, 0.7), midColor: rgba(GQ_COLORS.uv, 0.45),
      labels: [{ k: end.day, price: last.close * end.p90, label: { text: "MS-GARCH P90", color: GQ_COLORS.uv, priority: LABEL_PRIORITY.liquidity } }, { k: end.day, price: last.close * end.p10, label: { text: "P10", color: GQ_COLORS.uv, priority: LABEL_PRIORITY.liquidity } }] });
  }
  if (inp.elliott && (layers?.elliottAuto || layers?.elliottFib || layers?.elliottProj || layers?.elliottGuide || layers?.elliottSub || layers?.elliottMine || inp.elliott.mine?.editing))
    items.push(...elliottSceneItems({ bars, ...inp.elliott, show: { count: !!layers?.elliottAuto, fib: !!layers?.elliottFib, proj: !!layers?.elliottProj, guide: !!layers?.elliottGuide, sub: !!layers?.elliottSub, mine: !!layers?.elliottMine } }));
  if (layers?.pring && inp.pring?.length) items.push(...pringSceneItems(bars, inp.pring, inp.pringWaves ? { waves: true, timeframe: inp.pringWaves.timeframe } : {}));
  // Smart Note v2 (N3): mô hình bộ lọc người dùng bấm "Vẽ lên chart" — lớp tạm, không phụ thuộc công tắc lớp (mặc định không vẽ).
  if (inp.noteOverlay?.length) items.push(...inp.noteOverlay);
  if (inp.pringInsight?.length) items.push(...inp.pringInsight);
  // Smart Note Blueprint v2 (Bước 2): lớp cảnh báo / Top-Fit / hội tụ nến — song song với lớp Pring.
  if (inp.alertOverlay?.length) items.push(...inp.alertOverlay);
  // Elliott Pro v5 · T-227: lớp của thẻ "Bản đồ" (chỉ khi người dùng bật trong thẻ Hiển thị; cờ elliottMap tắt = luôn rỗng).
  if (inp.elliottMapOverlay?.length) items.push(...inp.elliottMapOverlay);
  if (layers?.wyckoffPro && inp.wyckoffPro) items.push(...wyckoffProItems(inp.wyckoffPro, bars, { showFailed: Boolean(layers.wyckoffProFailed) }));
  if (layers?.elliottV4 && inp.elliottV4) items.push(...(inp.elliottStd?.clear && inp.elliottV4.waves && bars.length > 1 ? elliottClearItems(inp.elliottV4, bars, inp.elliottV4Opts, { px: inp.elliottV4Px ?? 1, ...inp.elliottStd, faint: !!inp.elliott?.mine && (!!layers.elliottMine || inp.elliott.mine.editing) })
    : inp.elliottStd && inp.elliottV4.waves ? elliottStdItems(inp.elliottV4, bars, inp.elliottV4Opts, { px: inp.elliottV4Px ?? 1, ...inp.elliottStd }) : elliottV4Items(inp.elliottV4, bars, inp.elliottV4Opts, inp.elliottV4Px ?? 1)));
  if (layers?.elliottPro && inp.elliottPro) {
    items.push(...elliottProItems(inp.elliottPro, bars));
    return { items, labelBudget: ELLIOTT_PRO_LABEL_BUDGET[inp.elliottPro.mode] };
  }
  return layers?.elliottV4 && inp.elliottV4 ? { items, ...(inp.elliottStd ? { keepClear: true } : {}), labelBudget: ELLIOTT_V4_LABEL_BUDGET + (inp.elliottV4Opts && V4_OPTS_ANY(inp.elliottV4Opts) ? 24 : 0) } : { items };
}

/** P4 — Volume Profile + Anchored VWAP (mỗi lớp chỉ vẽ khi người dùng bật). Neo theo (ngày, giá) -> bám nến. */
function pushVolumeLayers(items: SceneItem[], inp: SceneInput) {
  const layers = inp.layers;
  if (layers?.vprofile && inp.profile) {
    const drawProfile = (p: VolumeProfile, widthFrac: number, label: string) => {
      items.push({ kind: "profile", t1: p.fromDate, t2: p.toDate, bins: p.bins, maxVolume: p.maxVolume, vaLow: p.val, vaHigh: p.vah, widthFrac,
        color: rgba(GQ_COLORS.cyan, 0.16), vaColor: rgba(GQ_COLORS.cyan, 0.34) });
      items.push({ kind: "hline", t1: p.fromDate, t2: p.toDate, price: p.poc, color: GQ_COLORS.amber, width: 1.5, label: { text: label, color: GQ_COLORS.amber, priority: LABEL_PRIORITY.obActive } });
      items.push({ kind: "hline", t1: p.fromDate, t2: p.toDate, price: p.vah, color: rgba(GQ_COLORS.cyan, 0.6), dash: [3, 3] });
      items.push({ kind: "hline", t1: p.fromDate, t2: p.toDate, price: p.val, color: rgba(GQ_COLORS.cyan, 0.6), dash: [3, 3] });
    };
    const { composite, sessions } = inp.profile;
    // R3: profile D/W/M không có giá khớp từng mức — ước tính từ OHLCV (phân bổ tam giác) -> ghi rõ nguồn + số nến.
    if (composite) drawProfile(composite, 0.45, composite.method === "triangular" ? `POC ≈ ước tính OHLCV · ${barsIn(inp.bars, composite.fromDate, composite.toDate)} nến` : "POC");
    const recent = sessions.slice(-SVP_SESSIONS_DRAWN);
    for (const sp of recent) drawProfile(sp.profile, 0.6, "POC");
    // Naked POC: POC phiên cũ chưa bị chạm lại -> kéo tới mép phải (mục tiêu thanh khoản kinh điển).
    for (const sp of sessions.slice(0, -1)) {
      if (!sp.naked) continue;
      items.push({ kind: "hline", t1: sp.profile.toDate, t2: null, price: sp.profile.poc, color: rgba(GQ_COLORS.amber, 0.55), dash: [6, 3],
        label: { text: "nPOC", color: GQ_COLORS.amber, priority: LABEL_PRIORITY.liquidity } });
    }
  }
  if (layers?.avwap && inp.avwap?.points.length) {
    const pts = inp.avwap.points;
    const line = (k: number) => pts.map((p) => ({ t: p.date, price: p.vwap + k * p.sigma }));
    items.push({ kind: "poly", points: line(0), color: GQ_COLORS.amber, width: 1.5, label: { text: `AVWAP · neo ${inp.avwap.anchorDate.slice(0, 10)} (${inp.avwap.manual ? "bạn chọn" : "tự động: đầu dải giao dịch"}) · ±1σ ±2σ`, color: GQ_COLORS.amber, priority: LABEL_PRIORITY.obActive } });
    for (const k of [1, -1]) items.push({ kind: "poly", points: line(k), color: rgba(GQ_COLORS.uv, 0.6), width: 1, dash: [4, 3] });
    for (const k of [2, -2]) items.push({ kind: "poly", points: line(k), color: rgba(GQ_COLORS.uv, 0.35), width: 1, dash: [2, 3] });
  }
}
