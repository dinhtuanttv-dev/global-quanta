// T-093 — điểm vào của lớp đối chiếu sách + thị trường VN cho bảng Cấu trúc MTF v2. Thuần, không mạng, không đồng hồ.
import { prepareMtf3Bars } from "../ta-command-center/chart/mtf3Space/prepareBars";
import type { PreparedBars } from "../ta-command-center/chart/mtf3Space/types";
import { isIndexTicker, normalizeVenue } from "../price-action/market";
import { PRICE_BASIS_LABEL } from "../../hooks/useTaSeries";
import { bookClimaxFlags, bookRatioCompare, bookTransition12, bookTrendTemplate, vnMarketFlags, vnRelativeStrength } from "./bookRules";
import { buildMtf3Answers, validationLine } from "./answers";
import type { Mtf3PanelV2Input, Mtf3PanelV2Model } from "./types";

export * from "./types";
export * from "./bookRules";
export * from "./terms";
export { buildMtf3Answers, validationLine, VALIDATION_ENGINE } from "./answers";

const EMPTY_PREP = (reason: string): PreparedBars => ({
  closedBars: [], snapshot: null, replaying: false, degraded: true, degradedReason: reason, basisMismatch: false, partialBarDropped: false, asOfUsed: null, notices: [],
});

export function buildMtf3PanelV2Model(input: Mtf3PanelV2Input): Mtf3PanelV2Model {
  const { doc } = input;
  let prep: PreparedBars;
  try {
    prep = prepareMtf3Bars({ doc, dailyBars: input.dailyBars, dailyPriceBasis: input.dailyPriceBasis ?? null, replayDate: input.replayDate ?? null, mode: "tunnel" });
  } catch (e) {
    prep = EMPTY_PREP(e instanceof Error ? e.message : "Chuỗi ngày không hợp lệ");
  }
  const bars = prep.closedBars;
  const isIndex = isIndexTicker(input.ticker);
  const book = bars.length ? bookTrendTemplate(bars) : null;
  const transition = bars.length ? bookTransition12(bars) : null;
  const s2 = [...(doc.structure?.frames?.D?.segments ?? [])].reverse().find((s) => s.stage === "S2");
  const currentStage = doc.structure?.context?.D.stage;
  const climax = bars.length && currentStage === "S2" && s2 ? bookClimaxFlags(bars, s2.from) : null;
  const ratiosD = doc.bases?.D ? bookRatioCompare(doc.bases.D.contractions) : [];
  const ratiosW = doc.bases?.W ? bookRatioCompare(doc.bases.W.contractions) : [];
  const bench = input.benchmarkBars
    ? input.replayDate ? input.benchmarkBars.filter((b) => b.date <= input.replayDate!) : input.benchmarkBars
    : null;
  const rs = bars.length ? vnRelativeStrength(bars, bench, isIndex) : null;
  const base = doc.bases?.D ?? doc.bases?.W ?? null;
  const vn = vnMarketFlags(bars, normalizeVenue(input.exchange ?? null), { from: base?.from ?? null, to: base?.to ?? null }, input.exchangeHistory ?? []);
  const replaying = prep.replaying;
  const answers = buildMtf3Answers({ doc, prep, book, transition, climax, ratiosD, rs, vn, replaying });
  const basisLabel = doc.priceBasis ? ((PRICE_BASIS_LABEL as Record<string, string>)[doc.priceBasis] ?? doc.priceBasis) : null;
  return { prep, book, transition, climax, ratiosD, ratiosW, rs, vn, answers, basisLabel, validationLine: validationLine(doc) };
}
