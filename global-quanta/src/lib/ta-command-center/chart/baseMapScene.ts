// Lớp "Nền giá" (base-map): BaseMapDoc (quant-core/base-map) -> phần tử lớp phủ, đường trung bình và thang mức giá. Hàm thuần, chỉ ĐỌC tài liệu.
// Toạ độ MIỀN (ngày, giá), mọi mốc quy về nến có thật của khung đang xem (Tuần -> thứ Hai, Tháng -> phiên đầu tháng); không có nến thì bỏ.
//   Ngày  = docs.D · Tuần = docs.W (LCP chiếu từ docs.D) · Tháng = chiếu docs.W (chỉ giai đoạn, pivot, 52 tuần, đỉnh/đáy) · trong ngày = mức giá của docs.D.
// Nhãn: bộ vẽ lược theo ngân sách + va chạm và BỎ nhãn tràn mép, nên các thẻ chính canh phải, kết thúc tại nến cuối (đủ chỗ thì thẻ nằm bên phải nến cuối (tagSide "right")).
import type { OhlcvBar } from "../types";
import { isIntradayTf, type Timeframe } from "../TimeframeController";
import type { Stage4 } from "../../quant-core/mtf3/structure";
import type { BaseMapDoc, BmBase, BmKeyLevel } from "../../quant-core/base-map/types";
import { rgba, type SceneItem } from "./scene";
import { mondayOf } from "./pringScene";
import type { PriceLevel } from "./structure3Scene";

export type BmLayerKey = "stage" | "base" | "breakout" | "pivot" | "lcp" | "stop" | "targets" | "hl52" | "key" | "ma" | "vcp" | "rt" | "wbottom" | "ipo" | "earnings";
export type BmLayers = Record<BmLayerKey, boolean>;
export interface BmLayerMeta { key: BmLayerKey; label: string; number: number | null; hint: string; default: boolean }
export const BM_LAYERS: readonly BmLayerMeta[] = [
  { key: "stage", label: "Giai đoạn", number: 1, hint: "Màu nền: đỏ = giai đoạn 4, lam = 1, lục = 2, hổ phách = 3", default: true },
  { key: "base", label: "Nền giá", number: 2, hint: "Số thứ tự của từng nền; nền đang hình thành có thêm độ dài và độ sâu. Chữ xám = nền nông (chưa xuống dưới TB50), không tính vào số thứ tự", default: true },
  { key: "breakout", label: "Phá vỡ", number: 3, hint: "Nến đóng cửa vượt pivot: chấm và chữ HV = khối lượng lớn, thẻ LV = khối lượng thấp", default: true },
  { key: "pivot", label: "Pivot", number: 4, hint: "Đường chấm từ đầu nền tới nến phá vỡ (nền đang hình thành: tới nến cuối)", default: true },
  { key: "lcp", label: "LCP", number: 5, hint: "Các đường trung bình ngắn hạn hội tụ (chỉ tính trên khung Ngày)", default: true },
  { key: "stop", label: "Cắt lỗ", number: 6, hint: "Đáy nến trừ một phần ATR, chỉ nâng không hạ; đặt lại khi giá đóng cửa dưới mức", default: true },
  { key: "earnings", label: "Bảng kết quả", number: 7, hint: "Lợi nhuận, doanh thu theo năm và tăng trưởng theo quý", default: true },
  { key: "hl52", label: "52 tuần", number: 8, hint: "Đỉnh và đáy 52 tuần, kèm khoảng cách từ giá hiện tại", default: true },
  { key: "targets", label: "Mốc +%", number: null, hint: "Mốc chưa chạm, tính từ pivot của lần phá vỡ gần nhất; mốc đã chạm ghi ở bảng", default: true },
  { key: "key", label: "Đỉnh / đáy", number: null, hint: "Đỉnh và đáy quan trọng chưa bị phá", default: true },
  { key: "ma", label: "Đường TB", number: null, hint: "Ngày: EMA21, SMA50, SMA200 và đường giai đoạn SMA150. Tuần: SMA10, SMA40 và SMA30. Đường giai đoạn mang màu của giai đoạn đang chạy", default: true },
  { key: "vcp", label: "VCP", number: null, hint: "Các nhịp co hẹp dần trong nền", default: false },
  { key: "rt", label: "RT", number: null, hint: "Đoạn giá siết chặt trong nền", default: false },
  { key: "wbottom", label: "Đáy W", number: null, hint: "Đường cổ của đáy đôi đã vượt: từ đỉnh giữa hai đáy tới phiên đóng cửa vượt (chỉ khung Ngày)", default: true },
  { key: "ipo", label: "Nền IPO", number: null, hint: "Nền đầu tiên sau niêm yết (chỉ khi có ngày niêm yết và nến từ ngày đó)", default: true },
];
export const DEFAULT_BM_LAYERS: Readonly<BmLayers> = Object.freeze(Object.fromEntries(BM_LAYERS.map((l) => [l.key, l.default])) as BmLayers);

/** Lớp có phần tử vẽ ở từng khung (Ngày / Tuần: tất cả). */
const TF_LAYERS: Record<"M" | "intraday", readonly BmLayerKey[]> = { M: ["stage", "base", "pivot", "hl52", "key", "earnings"], intraday: ["pivot", "stop", "hl52", "key", "targets", "earnings"] };
export const bmLayerDrawn = (key: BmLayerKey, tf: Timeframe): boolean => (tf === "D" || tf === "W" ? true : TF_LAYERS[tf === "M" ? "M" : "intraday"].includes(key));

export interface BmDocs { D: BaseMapDoc | null; W: BaseMapDoc | null }
export interface BaseMapSceneOpts {
  /** Nhãn rút gọn cho màn hình hẹp. */ compact?: boolean;
  /** Phát lại: nến cuối được phép vẽ. */ asOf?: string;
  /** "right" = thẻ mức giá nằm bên phải nến cuối như ảnh mẫu — chỉ dùng khi chỗ trống bên phải ≥ BASE_MAP_RIGHT_PX. Mặc định "left". */
  tagSide?: "left" | "right";
  /** Lớp Cấu trúc MTF cũng đang bật: tên có ở cả hai lớp (giai đoạn, pivot, cắt lỗ) ghi rõ "nền giá". `marks` = mức MTF đang vẽ, trùng thì nhãn báo. */
  beside?: { marks: readonly BesideMark[] } | null;
}
export interface BesideMark { price: number; name: string }
/** Ngân sách nhãn khi lớp này bật (mặc định của scene là 12). */
export const BASE_MAP_LABEL_BUDGET = 24;
/** tagSide "right": bề rộng (px) cần có bên phải nến cuối — hẹp hơn thì dùng "left", nếu không thẻ dài bị bỏ. Màn hình hẹp dùng thẻ ngắn. */
export const BASE_MAP_RIGHT_PX = 160;
export const BASE_MAP_RIGHT_PX_COMPACT = 96;

export const BM_COLORS = {
  tagStop: "#C2255C", tagLcp: "#7C3AED", tagLv: "#64748B",
  s1: "#4F8EF7", s2: "#34D399", s3: "#FFB020", s4: "#FB7185",
  base: "#8AB4FF", short: "#8A93A8", hv: "#34D399", lv: "#A3ADC2", lcp: "#C084FC", stop: "#FF5C8A", hi: "#34D399", lo: "#FB7185", key: "#B6C0D4", target: "#5EEAD4",
  fast: "#7DB7FF", mid: "#F59E42", rising: "#22A565", falling: "#D64550", flat: "#8A93A8", long: "#E2E8F0", vcp: "#22D3EE", rt: "#FFB020", w: "#2DD4BF", ipo: "#A855F7",
} as const;
const STAGE: Record<Stage4, { fill: string; color: string; text: string } | null> = {
  S1: { fill: rgba(BM_COLORS.s1, 0.13), color: BM_COLORS.s1, text: "GĐ1" }, S2: { fill: rgba(BM_COLORS.s2, 0.09), color: BM_COLORS.s2, text: "GĐ2" },
  S3: { fill: rgba(BM_COLORS.s3, 0.11), color: BM_COLORS.s3, text: "GĐ3" }, S4: { fill: rgba(BM_COLORS.s4, 0.11), color: BM_COLORS.s4, text: "GĐ4" }, NA: null,
};
/** Thứ tự giữ nhãn khi chật: nền hiện tại > cắt lỗ > pivot > 52 tuần > nền cũ > đỉnh/đáy > mốc > giai đoạn. */
const P = { breakout: 90, current: 98, stop: 96, pivot: 95, hi: 94, lo: 93, base: 70, ipo: 69, key: 60, rt: 56, vcp: 55, w: 54, target: 50, lcp: 92, stage: 20 } as const;
const DOTTED = [2, 3], PIVOT = [2, 5], DASHED = [6, 4], LONG = [9, 6], KEY = [11, 14];
const SUSPECT = "nghi giá chưa điều chỉnh";

/** Giá theo mã: cổ phiếu tính bằng đồng (nguyên, ≥ 1.000) không có số lẻ; còn lại 2 số lẻ (viFormat.priceDigitsFor — tệp đó kéo theo thư viện biểu đồ nên không nhập ở đây). */
export const digitsOf = (bars: readonly { close: number }[]): 0 | 2 => { const t = bars.slice(-50); return t.length > 0 && t.every((b) => Number.isInteger(b.close) && Math.abs(b.close) >= 1000) ? 0 : 2; };
const num = (v: number, d: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d }).replace("-", "−");
const signed = (v: number, d = 1) => `${v < 0 ? "−" : "+"}${num(Math.abs(v), d)}%`;
/** Hai mức của hai lớp lệch ≤ 0,3% coi là một. */
export const sameLevel = (a: number, b: number): boolean => b > 0 && Math.abs(a / b - 1) <= 0.003;
const near = (a: number, b: number, tol: number) => b > 0 && Math.abs(a / b - 1) < tol;

interface Ctx { tf: Timeframe; bars: readonly OhlcvBar[]; idx: Map<string, number>; lastIdx: number; last: string; first: string; map: (d: string) => string | null; px: (v: number) => string }
/** Quy ngày về khoá nến. null khi tài liệu không khớp chuỗi nến, hoặc tài liệu biết nhiều hơn thời điểm đang phát lại. */
function ctxOf(bars: readonly OhlcvBar[], tf: Timeframe, doc: BaseMapDoc, asOf?: string): Ctx | null {
  const idx = new Map(bars.map((b, i) => [b.date, i])), month = new Map<string, string>();
  if (tf === "M") for (const b of bars) if (!month.has(b.date.slice(0, 7))) month.set(b.date.slice(0, 7), b.date);
  const key = (d: string) => (tf === "W" ? mondayOf(d) : tf === "M" ? month.get(d.slice(0, 7)) ?? "" : d.slice(0, 10));
  const map = (d: string) => { const k = key(d); return idx.has(k) ? k : null; };
  const d = digitsOf(bars), px = (v: number) => num(v, d);
  if (isIntradayTf(tf)) return { tf, bars, idx, lastIdx: bars.length - 1, last: bars[bars.length - 1].date, first: bars[0].date, map: () => null, px };
  if (!doc.asOf) return null;
  const end = map(doc.asOf), cut = asOf ? map(asOf) : end;
  if (!end || !cut || end > cut) return null;
  return { tf, bars, idx, lastIdx: idx.get(end)!, last: end, first: bars[0].date, map, px };
}
/** Thẻ mức giá tại nến cuối: "left" = canh phải, kết thúc tại nến cuối (dy > 0 nằm dưới đường); "right" = bên phải nến cuối. */
function tag(c: Ctx, side: "left" | "right", price: number, text: string, color: string, priority: number, dy: number, short?: string): SceneItem {
  if (side === "left") return { kind: "text", t: c.last, price, label: { text, color, priority, ...(short ? { short } : {}) }, dy, align: "end" };
  const T = TAGS[color] ?? { fill: "rgba(0,0,0,0)", text: color }, label = { text, color: T.text, priority, tag: { fill: T.fill, tip: "left" as const } }; // đỉnh / đáy quan trọng: thẻ trong suốt = chữ trần ngang đường, như ảnh
  // k phải NGUYÊN: thư viện trả toạ độ 0 cho chỉ số lẻ (k = 0,01 từng đẩy mọi thẻ về mép trái, dưới bảng kết quả).
  return { kind: "future", from: c.last, points: [{ k: 0, price }, { k: 0, price }], color: "rgba(0,0,0,0)", label };
}
const TAGS: Record<string, { fill: string; text: string }> = { [BM_COLORS.stop]: { fill: BM_COLORS.tagStop, text: "#FFFFFF" }, [BM_COLORS.hi]: { fill: "#10332A", text: BM_COLORS.hi }, [BM_COLORS.lo]: { fill: "#381F26", text: BM_COLORS.lo } };
/** Thẻ dài hơn khoảng trống bên phải sẽ bị bộ vẽ bỏ: chữ ~5,5 px mỗi ký tự ở cỡ nhãn, cộng lề, mũi và khoảng cách tới nến (22 px). */
/** Đủ chỗ bên phải nến cuối để đặt thẻ? Chart chừa tối đa 35% bề rộng (roomFor) nên khung hẹp chỉ cần đạt mức đó. */
export const isRoomy = (rightPx: number, need: number, width: number): boolean => rightPx >= Math.min(need, width * 0.35) - 2;
const fitsRight = (text: string, compact: boolean) => text.length * 5.5 + 22 <= (compact ? BASE_MAP_RIGHT_PX_COMPACT : BASE_MAP_RIGHT_PX);
/** Độ lệch chữ so với đường (px): ba hàng xếp chồng phía trên, một hàng phía dưới. */
const ABOVE = -3, ABOVE2 = -16, ABOVE3 = -27, BELOW = 11; // hàng hai cách 16 px: -14 đè 2 px lên nhãn nền giữa đường pivot (mất nhãn pivot)

/** Khoảng cách (px) từ đáy khung giá tới chân chữ giai đoạn. */
const STAGE_LABEL_BOTTOM = 24;

function stageItems(doc: BaseMapDoc, c: Ctx, compact: boolean, own: string): SceneItem[] {
  const segs = doc.stage.segments, out: SceneItem[] = [], ev = doc.events.filter((e) => e.type === "stage").pop();
  segs.forEach((s, i) => {
    const st = STAGE[s.stage], t1 = c.map(s.from) ?? (s.from < c.first && s.to >= c.first ? c.first : null);
    // Dải nối liền tới đầu dải sau, không hở một nến giữa hai giai đoạn.
    const t2 = i + 1 < segs.length ? c.map(segs[i + 1].from) : c.last;
    if (!st || !t1 || !t2 || t1 > t2 || (t1 === t2 && i + 1 < segs.length)) return;
    const tentative = i === segs.length - 1 && Boolean(ev?.provisional && ev.date === s.from);
    // Chữ giai đoạn nằm SÁT ĐÁY (trên nhãn dải màu của MTF): mép trên là dòng OHLC và bảng kết quả, chữ vẽ ở đó bị che.
    out.push({ kind: "band", t1, t2, fill: st.fill, labelBottom: STAGE_LABEL_BOTTOM, ...(tentative ? { stroke: rgba(st.color, 0.4), dash: DOTTED } : {}),
      label: !own && !tentative ? undefined : { text: `${st.text}${own}${compact ? "" : ` · ${s.bars} ${doc.tf === "W" ? "tuần" : "phiên"}`}${tentative ? " · tạm" : ""}`, color: st.color, priority: P.stage + Math.min(9, i) } });
  });
  return out;
}

/** Nhãn nguyên văn của bộ tính; rút gọn: "Nền 3 · 5 tuần · 32%" -> "N3 · 5t · 32%". */
export function baseLabel(b: BmBase, compact: boolean): string {
  const extra = `${b.provisional && b.endDate ? (compact ? " · tạm" : " · phá vỡ tạm") : ""}${b.suspect ? ` · ${compact ? "nghi giá" : SUSPECT}` : ""}`;
  return (compact ? b.label.replace(/^Nền (?=\d)/, "N").replace(/^Nền /, "").replace(" tuần", "t") : b.label) + extra;
}

function baseItems(doc: BaseMapDoc, c: Ctx, L: BmLayers, compact: boolean): SceneItem[] {
  const out: SceneItem[] = [], all = [...doc.bases, doc.currentIpo, doc.current].filter((b): b is BmBase => b != null);
  all.forEach((b, order) => {
    const ipo = b.kind === "ipo", open = b.endDate == null;
    if (ipo && !L.ipo) return;
    const t1 = c.map(b.startDate), t2 = b.endDate ? c.map(b.endDate) : c.last;
    if (!t1 || !t2 || t1 >= t2) return;
    const dim = b.suspect ? 0.4 : 1, base = ipo ? BM_COLORS.ipo : b.short || !b.named ? BM_COLORS.short : BM_COLORS.base, col = b.suspect ? rgba(base, 0.6) : base;
    const named = ipo || L.base, isCurrent = doc.current?.id === b.id, label = { text: baseLabel(b, compact), color: col, priority: isCurrent ? P.current : ipo ? P.ipo : P.base - Math.min(9, all.length - 1 - order) - (b.short ? 0.5 : 0) };
    if (ipo) out.push({ kind: "zone", t1, t2, top: b.pivot, bottom: b.low, fill: rgba(base, 0.05 * dim), stroke: rgba(base, 0.4 * dim), dash: DOTTED });
    if (L.pivot) out.push({ kind: "hline", t1, t2, price: b.pivot, color: rgba(ipo ? base : BM_COLORS.base, 0.95 * dim), dash: PIVOT, width: 2, ...(named ? { labelAlign: "center" as const, label } : {}) }); // nét của nền nông vẫn màu xanh như ảnh mẫu, chỉ chữ màu xám
    if (named && !L.pivot) {
      // Nền sát mép phải: chữ bắt đầu ở đầu nền sẽ tràn khung và bị bỏ -> canh phải tại nến cuối.
      // Nền đã xong thì canh phải tại nến phá vỡ của NÓ, không phải nến cuối (nhãn sẽ rời khỏi đường).
      out.push(isCurrent || c.lastIdx - c.idx.get(t1)! < 25 ? { kind: "text", t: open ? c.last : t2, price: b.pivot, label, dy: ABOVE, align: "end" } : { kind: "text", t: t1, price: b.pivot, label, dy: ABOVE });
    }
    if (L.breakout && b.endDate) {
      const i = c.idx.get(t2)!, price = c.bars[i].low, dot = rgba(b.hv ? BM_COLORS.hv : BM_COLORS.lv, dim);
      // Khoảng cách tới đáy nến tính bằng px cố định như ảnh mẫu. Chấm đặc = vòng bán kính 2 nét 4; phá vỡ tạm (nến chưa đóng) = vòng rỗng nét đứt.
      if (b.hv === false) out.push({ kind: "text", t: t2, price: c.bars[i].low, dy: 12, label: { text: `LV${b.provisional ? " tạm" : ""}`, color: "#FFFFFF", priority: P.breakout, tag: { fill: BM_COLORS.tagLv, tip: "up" } } });
      else out.push(b.provisional ? { kind: "ring", t: t2, price, color: dot, r: 4, width: 1.5, dashed: true, dy: 12 } : { kind: "ring", t: t2, price, color: dot, r: 2.2, width: 4.4, dy: 12 });
      if (b.hv) out.push({ kind: "text", t: t2, price, dy: 34, align: "center", label: { text: `HV${b.provisional ? " tạm" : ""}`, color: dot, priority: P.breakout } });
    }
    if (L.vcp && b.legs.length) {
      const pts = b.legs.flatMap((k) => { const h = c.map(k.hiDate), l = c.map(k.loDate); return h && l && h < l ? [{ t: h, price: k.hi, text: "" }, { t: l, price: k.lo, text: compact && b.id !== doc.current?.id ? "" : `−${num(Math.round(k.depthPct), 0)}%` }] : []; }); // màn hình hẹp: chỉ nền hiện tại ghi % từng nhịp
      if (pts.length >= 2) out.push({ kind: "poly", points: pts.map(({ t, price }) => ({ t, price })), color: rgba(BM_COLORS.vcp, (b.vcp ? 0.85 : 0.6) * dim), width: 1, dash: [3, 2], nodeStyle: "halo", nodeLabels: pts.map((p) => p.text),
        ...(b.vcp ? { label: { text: compact ? "VCP" : `VCP · ${b.legs.length} nhịp`, color: BM_COLORS.vcp, priority: P.vcp } } : {}) });
    }
    if (L.rt && b.rt) {
      const a = c.map(b.rt.fromDate), z = c.map(b.rt.toDate);
      if (a && z) out.push({ kind: "hline", t1: a, t2: z, price: b.rt.price, color: rgba(BM_COLORS.rt, 0.9 * dim), width: 2.5, label: { text: compact ? "RT" : `RT · biên độ ${num(b.rt.rangePct, 1)}%`, color: BM_COLORS.rt, priority: P.rt } });
    }
  });
  return out;
}

/** Đường cổ đáy W đã vượt (gạch xanh ngọc, không nhãn, như ảnh mẫu). Đáy W còn nằm trong nền chỉ ghi ở bảng. */
const neckItems = (doc: BaseMapDoc, c: Ctx): SceneItem[] => doc.necks.flatMap((k): SceneItem[] => {
  const t1 = c.map(k.midDate) ?? (k.midDate < c.first && k.endDate > c.first ? c.first : null), t2 = c.map(k.endDate);
  return t1 && t2 && t1 < t2 ? [{ kind: "hline", t1, t2, price: k.price, color: rgba(BM_COLORS.w, 0.85), dash: KEY, width: 2 }] : [];
});

/** Chỉ lần LCP gần nhất, như ảnh mẫu: các lần cũ làm rối biểu đồ mà không còn mức nào dùng được (lịch sử có trong bảng). */
function lcpItems(doc: BaseMapDoc, c: Ctx, side: "left" | "right"): SceneItem[] {
  const e = doc.lcp.filter((x) => { const t = c.map(x.date); return t != null && t <= c.last; }).pop();
  if (!e) return [];
  const t = c.map(e.date)!, i = c.idx.get(t)!;
  // Ở mép phải dời thấp hơn để nhường chỗ cho thẻ cắt lỗ.
  return [{ kind: "text", t, price: c.bars[i].low, dy: side === "left" && c.lastIdx - i < 12 ? 14 : 6, label: { text: e.provisional ? "LCP tạm" : "LCP", color: "#FFFFFF", priority: P.lcp, tag: { fill: BM_COLORS.tagLcp, tip: "up" } } }];
}

/** Lần phá vỡ gần nhất còn hiệu lực: đã qua giai đoạn 1 / 4 kể từ đó thì mốc +% cũ hết ý nghĩa, không vẽ. */
const lastBroken = (doc: BaseMapDoc, intraday: boolean): BmBase | null => {
  const b = doc.bases.filter((x) => x.endIndex != null && !(intraday && x.provisional) && !x.suspect && x.targets.length).pop();
  return b && !doc.stage.series.slice(b.endIndex!).some((s) => s === "S4" || (s === "S1" && b.kind !== "ipo")) ? b : null;
};

interface Level { /** Chữ rút gọn của thẻ khi chật: [chỉ %, chỉ giá]. */ short?: [string, string]; price: number; text: string; color: string; priority: number; dy: number; dash: number[]; width: number; from: string | null; role: "stop" | "pivot" | "hi" | "lo" | "key" }
const NEAR_HI = 1.04, OWN = " nền giá";
/** Các mức còn hiệu lực tại nến cuối, đã gộp mức trùng (pivot = đỉnh 52 tuần, đáy quan trọng = đáy 52 tuần). */
function levelsOf(doc: BaseMapDoc, c: Ctx, L: BmLayers, compact: boolean, beside: BaseMapSceneOpts["beside"]): Level[] {
  const own = beside ? OWN : "";
  // Trong ngày: nến ngày đang chạy vượt pivot chưa phải phá vỡ (phải đóng cửa) -> pivot vẫn đứng đó.
  const cur = doc.current ?? (isIntradayTf(c.tf) ? doc.bases.filter((b) => b.kind === "base" && b.provisional).pop() ?? null : null);
  const out: Level[] = [], hl = doc.hl52, w52 = hl?.full ? "52T" : compact ? "<52T" : "(chưa đủ 52T)", tentative = doc.lastClosed ? "" : " · tạm";
  const intraday = isIntradayTf(c.tf), merged = Boolean(L.pivot && L.hl52 && cur && hl && near(hl.hi, cur.pivot, 0.003));
  if (L.stop && c.tf !== "M" && doc.stop.now != null) {
    const s = doc.stop.series, now = doc.stop.now;
    let i = s.length - 1;
    while (i > 0 && s[i - 1] != null && Math.abs((s[i - 1] as number) - now) < 1e-9) i--;
    out.push({ role: "stop", price: now, text: `Cắt lỗ${own} ${c.px(now)}${doc.stop.pct == null ? "" : ` (${signed(doc.stop.pct)})`}${tentative}`, short: doc.stop.pct == null ? undefined : [`Cắt lỗ ${signed(doc.stop.pct)}`, `Cắt lỗ${compact ? "" : own} ${c.px(now)}`], color: BM_COLORS.stop, priority: P.stop, dy: BELOW, dash: doc.lastClosed ? [] : DOTTED, width: 1.4, from: doc.dates[Math.min(i, Math.max(0, s.length - 6))] ?? null });
  }
  if (L.pivot && cur && !merged) {
    // Đỉnh 52 tuần sát pivot (≤ 4%): xếp ba hàng nền / pivot / đỉnh; cách 4–12% thì hàng thứ hai sẽ đè đường đỉnh nên pivot nằm dưới đường.
    const roomAbove = !hl || !L.hl52 || hl.hi > cur.pivot * 1.12 || hl.hi <= cur.pivot * NEAR_HI;
    out.push({ role: "pivot", price: cur.pivot, text: `Pivot${own} ${c.px(cur.pivot)}`, color: cur.short || !cur.named ? BM_COLORS.short : BM_COLORS.base, priority: P.pivot, dy: intraday ? (hl && L.hl52 && hl.hi <= cur.pivot * NEAR_HI ? BELOW : ABOVE) : roomAbove ? ABOVE2 : BELOW, dash: DOTTED, width: 1.6, from: cur.startDate });
  }
  if (L.hl52 && hl) {
    const close = Boolean(L.pivot && cur && hl.hi >= cur.pivot && hl.hi <= cur.pivot * NEAR_HI), rows = intraday ? [ABOVE, ABOVE2] : [ABOVE2, ABOVE3], hiDy = merged ? (intraday ? ABOVE : ABOVE2) : close ? rows[1] : ABOVE;
    out.push({ role: "hi", price: hl.hi, text: `${merged ? `Pivot${own}${compact ? "/Đỉnh" : " = Đỉnh"}` : "Đỉnh"} ${w52} ${c.px(hl.hi)} (${signed(hl.hiPct)})`, short: merged ? [`Pivot ${signed(hl.hiPct, 0)}`, `Pivot${compact ? "" : own} ${c.px(hl.hi)}`] : [`Đỉnh ${w52} ${signed(hl.hiPct, 0)}`, compact ? `Đỉnh ${c.px(hl.hi)}` : `Đỉnh ${hl.full ? "52T" : "<52T"} ${c.px(hl.hi)}`], color: BM_COLORS.hi, priority: merged ? P.pivot : P.hi, dy: hiDy, dash: DASHED, width: 1, from: hl.hiDate });
    out.push({ role: "lo", price: hl.lo, text: `Đáy ${w52} ${c.px(hl.lo)} (${signed(hl.loPct)})`, short: [`Đáy ${w52} ${signed(hl.loPct, 0)}`, compact ? `Đáy ${c.px(hl.lo)}` : `Đáy ${hl.full ? "52T" : "<52T"} ${c.px(hl.lo)}`], color: BM_COLORS.lo, priority: P.lo, dy: BELOW, dash: DASHED, width: 1, from: hl.loDate });
  }
  if (L.key) {
    const taken = out.map((l) => l.price), close = doc.metrics.close ?? 0, live = doc.keyLevels.filter((k) => !k.brokenDate && !(k.kind === "L" && hl && k.price <= hl.lo * 1.005)); // đáy dưới đáy 52 tuần: quá cũ, ảnh mẫu cũng không vẽ
    const pick = (kind: "H" | "L", n: number): BmKeyLevel[] => {
      const kept: BmKeyLevel[] = [];
      for (const k of live.filter((x) => x.kind === kind).sort((a, b) => Math.abs(a.price - close) - Math.abs(b.price - close))) if (![...taken, ...kept.map((x) => x.price)].some((p) => near(k.price, p, 0.012))) kept.push(k);
      return kept.slice(0, n);
    };
    const rows = [...pick("L", compact ? 3 : 4), ...(intraday ? [] : pick("H", compact ? 1 : 2))];
    rows.forEach((k, i) => out.push({ role: "key", price: k.price, text: `${k.kind === "L" ? "Đáy" : "Đỉnh"} ${c.px(k.price)}`, color: BM_COLORS.key, priority: P.key - i, dy: k.kind === "L" ? BELOW : ABOVE, dash: KEY, width: 2, from: k.date }));
  }
  for (const l of beside ? out : []) { const names = [...new Set(beside!.marks.filter((x) => sameLevel(x.price, l.price)).map((x) => x.name))]; if (names.length) l.text += ` = ${names.join(", ")} MTF`; }
  return out;
}

export function baseMapSceneItems(chartBars: readonly OhlcvBar[], timeframe: Timeframe, docs: BmDocs | null | undefined, layers: BmLayers, opts: BaseMapSceneOpts = {}): SceneItem[] {
  const intraday = isIntradayTf(timeframe), doc = timeframe === "D" || intraday ? docs?.D : docs?.W;
  if (!doc || !chartBars.length) return [];
  const c = ctxOf(chartBars, timeframe, doc, opts.asOf), compact = opts.compact === true, side = intraday ? "left" : opts.tagSide ?? "left", full = timeframe === "D" || timeframe === "W";
  if (!c) return [];
  const items: SceneItem[] = [], tags: SceneItem[] = [];
  if (layers.stage && !intraday) items.push(...stageItems(doc, c, compact, opts.beside ? OWN : ""));
  for (const l of levelsOf(doc, c, layers, compact, opts.beside)) {
    const t1 = intraday ? c.first : l.from ? c.map(l.from) : null;
    if (!t1) continue;
    // Khung Ngày / Tuần: đường pivot do nền giá vẽ (kèm mọi nền cũ); khung khác chỉ có pivot hiện tại.
    if (!(l.role === "pivot" && full) && (l.role !== "stop" || intraday) && (intraday || t1 < c.last)) items.push({ kind: "hline", t1, t2: intraday ? null : c.last, price: l.price, color: rgba(l.color, l.role === "key" ? 0.7 : 0.8), dash: l.dash, width: l.width });
    if (l.role === "pivot" && full && layers.base && !opts.beside) continue; // nhãn nền đã nói mức này; số 280,80 còn ở trục phải và dock
    // Màn hình hẹp: thẻ chỉ ghi % vì giá nằm ở thẻ trục cùng màu (phát lại thì trục không có thẻ -> ghi giá). Mức trùng MTF giữ nguyên câu.
    if (side === "right" && l.short && !l.text.endsWith(" MTF") && (compact || !fitsRight(l.text, false))) l.text = l.short[compact && !opts.asOf ? 0 : 1];
    // Màn hẹp: bên trái là chỗ của bảng kết quả, thẻ pivot đặt ở đó bị che mất -> đưa sang phải bằng chữ ngắn.
    const pivotRight = l.role === "pivot" && compact && side === "right" && !intraday;
    if (pivotRight) l.text = `Pivot ${c.px(l.price)}`;
    tags.push(tag(c, !pivotRight && (l.role === "pivot" || !fitsRight(l.text, compact)) ? "left" : side, l.price, intraday ? `${l.text} · khung ngày` : l.text, l.color, l.priority, l.dy, l.text.endsWith(" MTF") ? undefined : l.short?.[compact && !opts.asOf ? 0 : 1]));
  }
  const broken = layers.targets && timeframe !== "M" ? lastBroken(doc, intraday) : null;
  for (const g of broken?.targets ?? []) {
    if (intraday) { if (!g.hitDate) { items.push({ kind: "hline", t1: c.first, t2: null, price: g.price, color: rgba(BM_COLORS.target, 0.5), dash: LONG, width: 1 }); tags.push(tag(c, "left", g.price, `Mốc +${num(g.pct, 0)}% ${c.px(g.price)}`, BM_COLORS.target, P.target, ABOVE)); } continue; }
    if (g.hitDate) continue; // ảnh mẫu không vẽ mốc đã chạm; bảng vẫn ghi
    const a = c.map(broken!.endDate!), z = c.last;
    if (!a || a > z) continue;
    if (a < z) items.push({ kind: "hline", t1: a, t2: z, price: g.price, color: rgba(BM_COLORS.target, 0.6), dash: [3, 4], width: 1 });
    tags.push({ kind: "text", t: z, price: g.price, dy: ABOVE, align: "end", label: { text: `+${num(g.pct, 0)}%${compact ? "" : ` · ${c.px(g.price)}`}`, color: BM_COLORS.target, priority: P.target } });
  }
  if (full) {
    items.push(...baseItems(doc, c, layers, compact));
    if (layers.wbottom && timeframe === "D") items.push(...neckItems(doc, c));
    if (layers.lcp && docs?.D) items.push(...lcpItems(docs.D, c, side));
  } else if (timeframe === "M" && layers.base && doc.current && c.map(doc.current.startDate)) {
    tags.push({ kind: "text", t: c.last, price: doc.current.pivot, dy: ABOVE, align: "end", label: { text: baseLabel(doc.current, compact), color: BM_COLORS.base, priority: P.current } });
  }
  return [...items, ...tags];
}

/** Nhãn trục phải (setPriceLevels). `titles: false` khi lớp vẽ đã ghi tên mức: thư viện vẽ tiêu đề đè lên vùng giá sát trục, che nến cuối (màn hình hẹp) hoặc thẻ bên phải. */
export function baseMapPriceLevels(docs: BmDocs | null | undefined, timeframe: Timeframe, layers: BmLayers, opts: { titles?: boolean } = {}): PriceLevel[] {
  const doc = timeframe === "W" || timeframe === "M" ? docs?.W : docs?.D;
  if (!doc) return [];
  const out: PriceLevel[] = [], add = (price: number | null | undefined, color: string, title: string) => { if (price != null && Number.isFinite(price)) out.push({ price, color, title: opts.titles === false ? "" : title }); };
  const cur = doc.current, hl = doc.hl52, merged = Boolean(layers.pivot && layers.hl52 && cur && hl && near(hl.hi, cur.pivot, 0.003)), w52 = hl?.full ? "52T" : "<52T";
  if (layers.stop && timeframe !== "M") add(doc.stop.now, BM_COLORS.stop, "Cắt lỗ");
  if (layers.pivot && !merged) add(cur?.pivot, BM_COLORS.base, "Pivot");
  if (layers.hl52 && hl) { add(hl.hi, BM_COLORS.hi, merged ? `Pivot · Đỉnh ${w52}` : `Đỉnh ${w52}`); add(hl.lo, BM_COLORS.lo, `Đáy ${w52}`); }
  return out;
}

export interface BmOverlayLine { id: string; color: string; width: 1 | 2; values: (number | null)[] }
/**
 * Đường trung bình cho setOverlayLines. Series đường của thư viện NỐI QUA khoảng trống, nên đường giai đoạn tách thành nhiều đường,
 * mỗi đường một đoạn cùng chiều; đoạn sau bắt đầu từ điểm cuối của đoạn trước (không hở). Mã đường mang chiều vì màu chỉ đặt lúc tạo.
 */
export function baseMapOverlayLines(chartBars: readonly OhlcvBar[], timeframe: Timeframe, docs: BmDocs | null | undefined, layers: BmLayers): BmOverlayLine[] {
  const doc = timeframe === "D" ? docs?.D : timeframe === "W" ? docs?.W : null;
  if (!doc || !layers.ma || !chartBars.length) return [];
  const c = ctxOf(chartBars, timeframe, doc);
  if (!c) return [];
  const at = doc.dates.map((d) => { const k = c.map(d); return k ? c.idx.get(k)! : -1; }), blank = () => new Array<number | null>(chartBars.length).fill(null);
  const place = (src: readonly (number | null)[]) => { const v = blank(); src.forEach((x, i) => { if (at[i] >= 0) v[at[i]] = x; }); return v; };
  const m = doc.config.ma, out: BmOverlayLine[] = [];
  if (m.fast !== m.mid) out.push({ id: "fast", color: BM_COLORS.fast, width: 1, values: place(doc.lines.fast) });
  out.push({ id: "mid", color: BM_COLORS.mid, width: 2, values: place(doc.lines.mid) }, { id: "long", color: BM_COLORS.long, width: 2, values: place(doc.lines.long) });
  const stage = place(doc.lines.stage), dir = new Array<Stage4>(chartBars.length).fill("NA");
  doc.stage.series.forEach((r, i) => { if (at[i] >= 0) dir[at[i]] = r; });
  let run: BmOverlayLine | null = null, prev: Stage4 | undefined;
  stage.forEach((v, i) => {
    if (v == null) { run = null; prev = undefined; return; }
    if (!run || dir[i] !== prev) {
      const d = dir[i], next: BmOverlayLine = { id: `stage-${d}-${chartBars[i].date}`, color: d === "NA" ? BM_COLORS.flat : d === "S1" ? BM_COLORS.s1 : d === "S2" ? BM_COLORS.rising : d === "S3" ? BM_COLORS.s3 : BM_COLORS.falling, width: 2, values: blank() };
      if (run && i > 0) next.values[i - 1] = stage[i - 1];
      out.push(next); run = next; prev = d;
    }
    run.values[i] = v;
  });
  return out;
}
/** Giá các mức lớp này đang vẽ, để lớp Cấu trúc MTF không vẽ lại cùng một mức. */
export function baseMapLevelPrices(chartBars: readonly OhlcvBar[], timeframe: Timeframe, docs: BmDocs | null | undefined, layers: BmLayers, opts: BaseMapSceneOpts = {}): number[] {
  const doc = timeframe === "D" || isIntradayTf(timeframe) ? docs?.D : docs?.W, c = doc && chartBars.length ? ctxOf(chartBars, timeframe, doc, opts.asOf) : null;
  return doc && c ? levelsOf(doc, c, layers, opts.compact === true, null).map((l) => l.price) : [];
}
