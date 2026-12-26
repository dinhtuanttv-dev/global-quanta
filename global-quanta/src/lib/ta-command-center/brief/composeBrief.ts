// T-235 Bản tin tổng hợp (Mẫu A2, docs/ta-brief-t235/02_MAU_GIAO_DIEN.md) — ghép các khối dưới tầng 1. Hàm thuần, không I/O.
// Tầng 1 (tier1.ts) chỉ gồm 3 nhóm đã đo. Mô hình giá, mức giá, OB, động lượng là MÔ TẢ, ngoài tầng 1, không cộng vào n/3.
import type { NoteModel, NoteSource, PatternNotesDoc } from "../../../hooks/usePatternNotes";
import type { ObMapView } from "../AnalysisController";
import type { OhlcvBar } from "../types";
import { nearestActiveOb } from "../obNote";
import { clusterBy } from "../patternNotes/patternClusters";
import { lifeTier, rankByShape, type ShapeScore } from "../patternNotes/shapeScore";
import { consensusCount, type ConsensusCount } from "./consensus";
import type { Tier1 } from "./tier1";
import { vn, vnDate, vnIndexPoints, vnPct, vnPrice } from "./wording";

/** Khoá gom cụm như Smart Note (PatternNotesBlock re-export). */
export const noteClusterKey = (m: NoteModel) => ({ kind: m.template, timeframe: m.timeframe, dir: m.dir, from: m.window.from, to: m.window.to });

export interface BriefPattern {
  id: string; title: string; timeframe: "D" | "W"; source: string; status: string;
  pinned: boolean; shape: number | null; variants: number;
  /** T-236 (L3): bậc vòng đời (0 còn hiệu lực, 1 đã đạt mục tiêu / xong, 2 thất bại / hết hạn). */
  tier: 0 | 1 | 2;
  /** T-236 (L8): tiêu chí sách đạt / có kết luận (thay "độ khớp hình N/100" — điểm đó đếm KL hai lần). */
  checks: { ok: number; total: number; failed: string[] };
}
export interface BriefLevels {
  pivot: number | null; invalid: number | null; measured: number | null;
  ob: { text: string; type: "bullish" | "bearish"; low: number; high: number } | null;
  /** T-236 (L10): % khoảng cách từ giá mới nhất tới từng mức (dương = mức nằm trên giá). */
  dist: { pivot: number | null; invalid: number | null; measured: number | null };
  /** Giá mới nhất dùng để đo khoảng cách. */
  ref: number | null;
  /** T-236 PR C: cách hiểu từng mức khi Gateway gửi mức Pring đầy đủ (null = như cũ, lấy từ `levels`). */
  basis: { pivot: string | null; invalid: string | null } | null;
  /** T-236 (L15): "Đã pullback dd/mm · giá −0,9% so với ngưỡng phá vỡ". */
  pullback: string | null;
}
export interface BriefMomentum { rsi: number | null; macdHist: number | null; macdPct: number | null; adx: number | null; adxVi: string; atrPct: number | null }
export interface TaBriefV1 {
  v: 1; ticker: string; tier1: Tier1;
  pattern: {
    top: BriefPattern | null; alternates: BriefPattern[]; consensus: ConsensusCount; loaded: boolean;
    /** T-236 (L3): số cụm mô hình đã hết hiệu lực khi không còn mô hình nào còn hiệu lực (top = null). */
    inactiveOnly: number;
    /** T-236 (L9): số bộ lọc chỉ dò chiều tăng / tổng số bộ lọc của Smart Note, và số mô hình đang có đến từ các bộ lọc đó. */
    scan: { bullOnly: number; total: number; fromBullOnly: number };
  };
  levels: BriefLevels;
  pricevolSub: string | null;
  momentum: BriefMomentum;
  elite: string | null;
  warnings: string[];
}

export interface VsaBrief { type: string; dir: "bullish" | "bearish" | null; ago: number }

export interface BriefInput {
  ticker: string;
  /** Khung chart đang xem (tầng 1 luôn khung D). */
  timeframe: string;
  tier1: Tier1;
  /** Nến ngày cuối có đang hình thành (trong phiên) — tầng 1 đã bỏ nến này. */
  forming: boolean;
  /** T-236: nến ngày cuối đã qua giờ chốt nhưng còn là nến tạm (luồng giá / Gateway) — tầng 1 tính cả nến này. */
  provisional?: boolean;
  notes: PatternNotesDoc | null;
  pinnedId: string | null;
  /** FEATURE_SN_V3: xếp theo Độ chuẩn hình + gom cụm như Smart Note; tắt thì giữ thứ tự Gateway. */
  snV3: boolean;
  /** T-237: cùng cách xếp hạng với tab Smart Note khi bật FEATURE_SN_V4. */
  snV4?: boolean;
  obMap: readonly ObMapView[];
  /** Nến đang vẽ (khung chart) — cho OB và VSA, cùng nguồn với khối OB cũ. */
  displayBars: readonly OhlcvBar[];
  /** T-236 (L18): tín hiệu VSA trong 10 nến gần nhất, cũ → mới, có chiều. */
  vsa: readonly VsaBrief[];
  rsi: number | null; macdHist: number | null; adx: number | null;
  /** T-236 (L20): KL nến D ĐÃ ĐÓNG cuối / TB 20 phiên trước đó (không dùng nến đang chạy). */
  volRatio: number | null; atrPct: number | null;
  /** "Danh mục HL hạng 3" / "Hàng chờ" / "Chờ nền" của MÃ ĐANG XEM; null khi không có. */
  eliteGroup: string | null;
  priceAdjusted: boolean; eventsSkipped: number;
  /** T-236 (S5): chuỗi điểm chỉ số → giá giữ 2 chữ số lẻ. */
  indexPoints?: boolean;
}

const lv = (m: NoteModel, ...kinds: string[]) => { for (const k of kinds) { const x = m.levels.find((l) => l.kind === k)?.price; if (typeof x === "number" && Number.isFinite(x)) return x; } return null; };

/** Mọi bộ lọc của Smart Note (NOTE_SOURCES ở backend patternNotes.js; `hits` chỉ liệt kê bộ lọc đang có mô hình nên không dùng để đếm). */
export const NOTE_SOURCE_IDS: readonly NoteSource[] = ["patterns", "camslim", "ihs", "base-breakout", "sepa", "convergence"];
/** Bộ lọc chỉ dò mô hình chiều tăng (patternNotes.js đặt cứng dir "bull"); patterns / convergence dò cả hai chiều. */
export const BULL_ONLY_SOURCES: ReadonlySet<string> = new Set(["camslim", "ihs", "base-breakout", "sepa"]);

/** T-236 (L11): nhãn ADX của Bản tin theo thang Wilder thường dùng (<20 yếu, 20–25 đang hình thành, 25–50 mạnh, ≥50 rất mạnh). */
export function adxBriefLabel(adx: number | null): string {
  if (adx == null || !Number.isFinite(adx)) return "chưa đủ dữ liệu";
  return adx < 20 ? "xu hướng yếu" : adx < 25 ? "xu hướng đang hình thành" : adx < 50 ? "xu hướng mạnh" : "xu hướng rất mạnh";
}

const VSA_ARROW = (d: VsaBrief["dir"]) => (d === "bullish" ? "▲" : d === "bearish" ? "▼" : "●");
const agoText = (n: number) => (n === 0 ? "phiên cuối" : `${n} phiên trước`);

/** T-236 (L18): VSA có chiều; tín hiệu khác trong 10 nến được nêu (tín hiệu ngược chiều không bị che). */
export function vsaLine(list: readonly VsaBrief[]): string {
  if (!list.length) return "VSA: không có tín hiệu trong 10 phiên";
  const last = list[list.length - 1], rest = list.slice(0, -1).reverse();
  const head = `VSA gần nhất ${VSA_ARROW(last.dir)} ${last.type}, ${agoText(last.ago)}`;
  if (!rest.length) return head;
  const shown = rest.slice(0, 2).map((x) => `${VSA_ARROW(x.dir)} ${x.type}`).join(", ");
  return `${head} (+${rest.length} tín hiệu khác trong 10 phiên: ${shown}${rest.length > 2 ? ", …" : ""})`;
}

const checksOf = (m: NoteModel): BriefPattern["checks"] => {
  const decided = m.checks.filter((c) => c.ok !== null);
  return { ok: decided.filter((c) => c.ok === true).length, total: decided.length, failed: decided.filter((c) => c.ok === false).map((c) => c.label) };
};

export function composeBrief(p: BriefInput): TaBriefV1 {
  const models = p.notes && p.notes.symbol?.toUpperCase() === p.ticker.toUpperCase() ? p.notes.models : [];
  // Thứ tự: như tab Smart Note (Độ chuẩn hình khi snV3; Gateway khi tắt), rồi bậc vòng đời ổn định (còn hiệu lực trước).
  const shapeOf = new Map<string, ShapeScore>();
  let ordered: NoteModel[];
  if (p.snV3) { const r = rankByShape(models, { v4: p.snV4 === true }); r.forEach((x) => shapeOf.set(x.m.id, x.s)); ordered = r.map((x) => x.m); }
  else ordered = models.map((m, i) => ({ m, i, t: lifeTier(m.status) })).sort((a, b) => a.t - b.t || a.i - b.i).map((x) => x.m);
  const clusters = p.snV3 ? clusterBy(ordered, noteClusterKey) : ordered.map((m) => ({ rep: m, variants: [] as NoteModel[] }));
  const pinIdx = p.pinnedId ? clusters.findIndex((c) => c.rep.id === p.pinnedId || c.variants.some((v) => v.id === p.pinnedId)) : -1;
  if (pinIdx > 0) clusters.unshift(...clusters.splice(pinIdx, 1));
  const toPattern = (c: { rep: NoteModel; variants: NoteModel[] }, pinned: boolean): BriefPattern => {
    const m = pinned && p.pinnedId && c.rep.id !== p.pinnedId ? c.variants.find((v) => v.id === p.pinnedId) ?? c.rep : c.rep;
    return { id: m.id, title: m.title, timeframe: m.timeframe, source: m.sourceLabel, status: m.statusLabel, pinned, shape: shapeOf.get(m.id)?.score ?? null, variants: c.variants.length, tier: lifeTier(m.status), checks: checksOf(m) };
  };
  // T-236 (L3): không ghim → mô hình đầu bảng phải CÒN HIỆU LỰC; hết cả thì không có "mô hình đúng nhất" (không lấy mô hình thất bại).
  const pinnedTop = pinIdx >= 0 ? toPattern(clusters[0], true) : null;
  const top = pinnedTop ?? (clusters[0] && lifeTier(clusters[0].rep.status) === 0 ? toPattern(clusters[0], false) : null);
  const inactiveOnly = !top && clusters.length ? clusters.length : 0;
  // Mức giá chỉ lấy từ mô hình còn hiệu lực (ghim mô hình đã hết hiệu lực vẫn hiện, nhưng không đưa mức của nó lên).
  const topModel = top && top.tier === 0 ? models.find((m) => m.id === top.id) ?? null : null;
  const alternates = clusters.slice(1, 3).map((c) => toPattern(c, false));

  const ob = nearestActiveOb(p.obMap as ObMapView[], p.displayBars as OhlcvBar[]);
  const price = (v: number) => (p.indexPoints ? vnIndexPoints(v) : vnPrice(v));
  const obText = ob ? `${ob.ob.type === "bullish" ? "OB tăng" : "OB giảm"} ${price(ob.ob.bottom)}–${price(ob.ob.top)} (${ob.position === "inside" ? "giá trong vùng" : `${ob.position === "below" ? "dưới giá" : "trên giá"} ${vn(ob.distAtr)} ATR`})` : null;

  const warnings: string[] = [];
  if (p.forming) warnings.push("Đang trong phiên: tầng 1 tính tới nến ngày đã đóng");
  if (p.provisional) warnings.push(`Nến ${vnDate(p.tier1.asOf)} tạm chốt theo luồng giá, chờ nến chính thức`);
  // T-236 PR F (L2): cả Bản tin (không chỉ tầng 1) tính trên nến D đã đóng.
  if (p.timeframe !== "D") warnings.push(`Đang xem khung ${p.timeframe} · Bản tin cố định khung D (nến ngày đã đóng)`);
  if (p.notes && p.tier1.asOf && p.notes.dataAsOf && p.notes.dataAsOf.slice(0, 10) < p.tier1.asOf) warnings.push(`Smart Note cũ (${vnDate(p.notes.dataAsOf)})`);
  if (!p.priceAdjusted || p.eventsSkipped > 0) warnings.push("Giá chưa điều chỉnh đủ quyền");

  // T-236 PR C (L4, L5): Gateway gửi mức Pring đầy đủ → dùng NGƯỠNG đường tại thanh phá vỡ (không phải giá đóng) và mức thất bại thật
  // của engine: sau phá vỡ = mức gần giá hơn giữa "quay lại 50% thân" và mức vô hiệu (đóng cửa); trước phá vỡ = mức vô hiệu (trong phiên).
  const pr = topModel?.pring ?? null;
  const broke = pr != null && pr.levelAtBreakout != null;
  const pickFail = (a: number | null, b: number | null, bull: boolean) => { const xs = [a, b].filter((x): x is number => x != null && Number.isFinite(x)); return xs.length ? (bull ? Math.max(...xs) : Math.min(...xs)) : null; };
  const pivot = pr ? pr.levelAtBreakout ?? pr.levelNow : topModel ? lv(topModel, "pivot", "entry") ?? topModel.plan?.entry ?? null : null;
  const invalid = pr ? (broke ? pickFail(pr.failLevel, pr.invalidation, topModel!.dir !== "bear") : pr.invalidation) : topModel ? lv(topModel, "invalid", "stop") ?? topModel.plan?.stop ?? null : null;
  const basis = pr ? {
    pivot: broke ? `ngưỡng đường tại phiên phá vỡ ${vnDate(pr.breakoutDate)}${pr.breakoutClose != null ? ` (giá đóng phiên đó ${price(pr.breakoutClose)})` : ""}` : pr.levelNow != null ? "đường biên tại phiên cuối" : null,
    invalid: broke ? (invalid != null ? "đóng cửa vượt mức này thì mô hình thất bại" : "chưa có mức: cần giữ 2 phiên ngoài đường để xác nhận") : invalid != null ? "giá trong phiên chạm mức này trước khi phá vỡ thì mô hình thất bại" : "trước phá vỡ chưa có mức vô hiệu",
  } : null;
  const pullback = pr?.pullbackDate ? `Đã pullback ${vnDate(pr.pullbackDate)}${pr.pctFromBreakout != null ? ` · giá ${vnPct(pr.pctFromBreakout)} so với ngưỡng phá vỡ` : ""}` : null;
  const measured = topModel ? lv(topModel, "target") ?? topModel.plan?.target ?? null : null;
  const lastBar = p.displayBars[p.displayBars.length - 1];
  const ref = lastBar && Number.isFinite(lastBar.close) && lastBar.close > 0 ? lastBar.close : null;
  const dist = (x: number | null) => (x != null && ref != null ? (x / ref - 1) * 100 : null);
  const macdPct = p.macdHist != null && ref != null && Number.isFinite(p.macdHist) ? (p.macdHist / ref) * 100 : null;

  return {
    v: 1, ticker: p.ticker, tier1: p.tier1,
    pattern: {
      top, alternates, consensus: consensusCount(models), loaded: p.notes != null, inactiveOnly,
      scan: { bullOnly: NOTE_SOURCE_IDS.filter((x) => BULL_ONLY_SOURCES.has(x)).length, total: NOTE_SOURCE_IDS.length, fromBullOnly: models.filter((m) => BULL_ONLY_SOURCES.has(m.source)).length },
    },
    levels: {
      pivot, invalid, measured,
      ob: ob && obText ? { text: obText, type: ob.ob.type as "bullish" | "bearish", low: ob.ob.bottom, high: ob.ob.top } : null,
      dist: { pivot: dist(pivot), invalid: dist(invalid), measured: dist(measured) }, ref, basis, pullback,
    },
    pricevolSub: [p.volRatio != null && Number.isFinite(p.volRatio) ? `KL nến D ${vnDate(p.tier1.asOf)} ${vn(p.volRatio, 2)}× TB20 phiên` : null, vsaLine(p.vsa)].filter(Boolean).join(" · ") || null,
    momentum: { rsi: p.rsi, macdHist: p.macdHist, macdPct, adx: p.adx, adxVi: adxBriefLabel(p.adx), atrPct: p.atrPct },
    elite: p.eliteGroup,
    warnings,
  };
}

/** Mọi chuỗi hiển thị của bản tin (để test cụm cấm). T-236 (N5): gồm cả dòng đếm, dòng lệch, nhãn động lượng, tiêu chí. */
export function briefTexts(b: TaBriefV1, extra: readonly (string | null | undefined)[] = []): string[] {
  const out = [...b.tier1.groups.flatMap((g) => [g.name, g.text, g.age ?? ""]), b.tier1.dowLine ?? "", b.tier1.wyWeekLine ?? "", ...b.warnings, b.pricevolSub ?? "", b.levels.ob?.text ?? "", b.elite ?? "", b.momentum.adxVi];
  for (const x of [b.pattern.top, ...b.pattern.alternates]) if (x) out.push(x.title, x.status, x.source, ...x.checks.failed);
  out.push(b.levels.basis?.pivot ?? "", b.levels.basis?.invalid ?? "", b.levels.pullback ?? "");
  for (const x of extra) if (x) out.push(x);
  return out.filter(Boolean);
}
