// Smart Note Blueprint v2 — ghép 3 động cơ Bước 1 cho mọi mô hình Pattern Scanner v2 của một mã (dùng chung cho Smart Note và chart,
// để hai nơi luôn cùng số). Id mô hình khớp id thẻ Smart Note (backend patternNotes.fromPring): patterns:<khung>:<loại>:<ngày bắt đầu>.
import type { CompactBar, PatternDetailFull, PatternFull } from "../../../hooks/usePatterns";
import { ratePattern, type PatternRating } from "./patternRating";
import { developingFit, type DevelopingFit } from "./developingFit";
import { candleConfluence, type ConfluenceSignal } from "./candleConfluence";

export interface PatternInsight { id: string; pattern: PatternFull; bars: CompactBar[]; rating: PatternRating; fit: DevelopingFit | null; confluence: ConfluenceSignal[] }

export const noteIdOf = (p: Pick<PatternFull, "timeframe" | "type" | "startDate">) => `patterns:${p.timeframe}:${p.type}:${p.startDate}`;

export function insightOf(p: PatternFull, detail: Pick<PatternDetailFull, "bars">): PatternInsight {
  const bars = p.timeframe === "W" ? detail.bars.weekly : detail.bars.daily;
  const rating = ratePattern(p);
  return { id: noteIdOf(p), pattern: p, bars, rating, fit: developingFit(p, bars, rating.stars), confluence: candleConfluence(p, bars) };
}

/** Mọi mô hình (khung ngày + tuần) của chi tiết Pattern Scanner -> bảng theo id thẻ Smart Note. */
export function insightsOf(detail: PatternDetailFull | null | undefined): Map<string, PatternInsight> {
  const m = new Map<string, PatternInsight>();
  if (!detail) return m;
  for (const p of [...(detail.daily ?? []), ...(detail.weekly ?? [])]) m.set(noteIdOf(p), insightOf(p, detail));
  return m;
}
