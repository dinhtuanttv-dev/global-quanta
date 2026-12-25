// T-235 Bản tin tổng hợp (Mẫu A2, docs/ta-brief-t235/02_MAU_GIAO_DIEN.md) — ghép các khối dưới tầng 1. Hàm thuần, không I/O.
// Tầng 1 (tier1.ts) chỉ gồm 3 nhóm đã đo. Mô hình giá, mức giá, OB, động lượng là MÔ TẢ, ngoài tầng 1, không cộng vào n/3.
import type { NoteModel, PatternNotesDoc } from "../../../hooks/usePatternNotes";
import type { ObMapView } from "../AnalysisController";
import type { OhlcvBar } from "../types";
import { nearestActiveOb } from "../obNote";
import { clusterBy } from "../patternNotes/patternClusters";
import { lifeTier, rankByShape, type ShapeScore } from "../patternNotes/shapeScore";
import { consensusCount, type ConsensusCount } from "./consensus";
import type { Tier1 } from "./tier1";
import { vn, vnDate, vnPrice } from "./wording";

/** Khoá gom cụm như Smart Note (PatternNotesBlock re-export). */
export const noteClusterKey = (m: NoteModel) => ({ kind: m.template, timeframe: m.timeframe, dir: m.dir, from: m.window.from, to: m.window.to });

export interface BriefPattern {
  id: string; title: string; timeframe: "D" | "W"; source: string; status: string;
  pinned: boolean; shape: number | null; variants: number;
}
export interface BriefLevels {
  pivot: number | null; invalid: number | null; measured: number | null;
  ob: { text: string; type: "bullish" | "bearish"; low: number; high: number } | null;
}
export interface BriefMomentum { rsi: number | null; macdHist: number | null; adx: number | null; adxVi: string; atrPct: number | null }
export interface TaBriefV1 {
  v: 1; ticker: string; tier1: Tier1;
  pattern: { top: BriefPattern | null; alternates: BriefPattern[]; consensus: ConsensusCount; loaded: boolean };
  levels: BriefLevels;
  pricevolSub: string | null;
  momentum: BriefMomentum;
  elite: string | null;
  warnings: string[];
}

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
  obMap: readonly ObMapView[];
  /** Nến đang vẽ (khung chart) — cho OB và VSA, cùng nguồn với khối OB cũ. */
  displayBars: readonly OhlcvBar[];
  lastVsa: { type: string; ago: number } | null;
  rsi: number | null; macdHist: number | null; adx: number | null; adxVi: string;
  volRatio: number | null; atrPct: number | null;
  /** "Danh mục HL hạng 3" / "Hàng chờ" / "Chờ nền" của MÃ ĐANG XEM; null khi không có. */
  eliteGroup: string | null;
  priceAdjusted: boolean; eventsSkipped: number;
}

const lv = (m: NoteModel, ...kinds: string[]) => { for (const k of kinds) { const x = m.levels.find((l) => l.kind === k)?.price; if (typeof x === "number" && Number.isFinite(x)) return x; } return null; };

export function composeBrief(p: BriefInput): TaBriefV1 {
  const models = p.notes && p.notes.symbol?.toUpperCase() === p.ticker.toUpperCase() ? p.notes.models : [];
  // Thứ tự: như tab Smart Note (Độ chuẩn hình khi snV3; Gateway khi tắt), rồi bậc vòng đời ổn định (còn hiệu lực trước).
  const shapeOf = new Map<string, ShapeScore>();
  let ordered: NoteModel[];
  if (p.snV3) { const r = rankByShape(models); r.forEach((x) => shapeOf.set(x.m.id, x.s)); ordered = r.map((x) => x.m); }
  else ordered = models.map((m, i) => ({ m, i, t: lifeTier(m.status) })).sort((a, b) => a.t - b.t || a.i - b.i).map((x) => x.m);
  const clusters = p.snV3 ? clusterBy(ordered, noteClusterKey) : ordered.map((m) => ({ rep: m, variants: [] as NoteModel[] }));
  const pinIdx = p.pinnedId ? clusters.findIndex((c) => c.rep.id === p.pinnedId || c.variants.some((v) => v.id === p.pinnedId)) : -1;
  if (pinIdx > 0) clusters.unshift(...clusters.splice(pinIdx, 1));
  const toPattern = (c: { rep: NoteModel; variants: NoteModel[] }, pinned: boolean): BriefPattern => {
    const m = pinned && p.pinnedId && c.rep.id !== p.pinnedId ? c.variants.find((v) => v.id === p.pinnedId) ?? c.rep : c.rep;
    return { id: m.id, title: m.title, timeframe: m.timeframe, source: m.sourceLabel, status: m.statusLabel, pinned, shape: shapeOf.get(m.id)?.score ?? null, variants: c.variants.length };
  };
  const top = clusters[0] ? toPattern(clusters[0], pinIdx >= 0) : null;
  const topModel = top ? models.find((m) => m.id === top.id) ?? null : null;

  const ob = nearestActiveOb(p.obMap as ObMapView[], p.displayBars as OhlcvBar[]);
  const obText = ob ? `${ob.ob.type === "bullish" ? "OB tăng" : "OB giảm"} ${vnPrice(ob.ob.bottom)}–${vnPrice(ob.ob.top)} (${ob.position === "inside" ? "giá trong vùng" : `${ob.position === "below" ? "dưới giá" : "trên giá"} ${vn(ob.distAtr)} ATR`})` : null;

  const warnings: string[] = [];
  if (p.forming) warnings.push("Đang trong phiên: tầng 1 tính tới nến ngày đã đóng");
  if (p.provisional) warnings.push(`Nến ${vnDate(p.tier1.asOf)} tạm chốt theo luồng giá, chờ nến chính thức`);
  if (p.timeframe !== "D") warnings.push(`Đang xem khung ${p.timeframe} · tầng 1 cố định khung D`);
  if (p.notes && p.tier1.asOf && p.notes.dataAsOf && p.notes.dataAsOf.slice(0, 10) < p.tier1.asOf) warnings.push(`Smart Note cũ (${vnDate(p.notes.dataAsOf)})`);
  if (!p.priceAdjusted || p.eventsSkipped > 0) warnings.push("Giá chưa điều chỉnh đủ quyền");

  return {
    v: 1, ticker: p.ticker, tier1: p.tier1,
    pattern: { top, alternates: clusters.slice(1, 3).map((c) => toPattern(c, false)), consensus: consensusCount(models), loaded: p.notes != null },
    levels: {
      pivot: topModel ? lv(topModel, "pivot", "entry") ?? topModel.plan?.entry ?? null : null,
      invalid: topModel ? lv(topModel, "invalid", "stop") ?? topModel.plan?.stop ?? null : null,
      measured: topModel ? lv(topModel, "target") ?? topModel.plan?.target ?? null : null,
      ob: ob && obText ? { text: obText, type: ob.ob.type as "bullish" | "bearish", low: ob.ob.bottom, high: ob.ob.top } : null,
    },
    pricevolSub: [p.volRatio != null && Number.isFinite(p.volRatio) ? `KL phiên ${vn(p.volRatio, 2)}× TB20` : null,
      p.lastVsa ? `VSA gần nhất: ${p.lastVsa.type}, ${p.lastVsa.ago === 0 ? "phiên cuối" : `${p.lastVsa.ago} phiên trước`}` : "VSA: không có tín hiệu trong 10 phiên"].filter(Boolean).join(" · ") || null,
    momentum: { rsi: p.rsi, macdHist: p.macdHist, adx: p.adx, adxVi: p.adxVi, atrPct: p.atrPct },
    elite: p.eliteGroup,
    warnings,
  };
}

/** Mọi chuỗi hiển thị của bản tin (để test cụm cấm). */
export function briefTexts(b: TaBriefV1): string[] {
  const out = [...b.tier1.groups.flatMap((g) => [g.name, g.text, g.age ?? ""]), b.tier1.dowLine ?? "", b.tier1.wyWeekLine ?? "", ...b.warnings, b.pricevolSub ?? "", b.levels.ob?.text ?? "", b.elite ?? ""];
  for (const x of [b.pattern.top, ...b.pattern.alternates]) if (x) out.push(x.title, x.status, x.source);
  return out.filter(Boolean);
}
