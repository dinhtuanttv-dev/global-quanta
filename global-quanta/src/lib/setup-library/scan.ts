// Quét thư viện setup (T-206, đợt 2 T-207) trên một mã: gom setup của pa-book-2 (kết quả engine có sẵn), nến VSA vsa-uneeb-1, nến Nhật
// candle-tudela-1 và hộp Darvas darvas-1 thành MỘT danh sách
// dòng nhật ký, mỗi dòng mang id setup trong thư viện, nhãn kiểm định của đúng chiều đó và câu trích. Không điểm, không xác suất.
// Hàm thuần: Nhật ký tín hiệu (trình duyệt) và tác tử (Gateway, qua gateway.ts) dùng cùng hàm này.
import type { Bar, PASetup, PatternId, PriceActionResult } from "../price-action/types.ts";
import { EVIDENCE_LABEL_VI, citationVi, evidenceFor, setupById, SETUP_LIBRARY_VERSION } from "./registry.ts";
import type { EvidenceStatus, SetupDef, SetupDirection } from "./registry.ts";
import { detectVsaUneeb } from "./vsaUneeb.ts";
import type { VsaUneebRule } from "./vsaUneeb.ts";
import { detectCandleTudela } from "./candleTudela.ts";
import type { CandleTudelaRule } from "./candleTudela.ts";
import { detectDarvas } from "./darvas.ts";
import { hasVnStar, setupCode } from "./catalog.ts";
import type { DarvasRule } from "./darvas.ts";

/** patternId của pa-book-2 → id setup. Trend bar / outside bar là bối cảnh, không thành setup. */
export const PA_PATTERN_TO_SETUP: Readonly<Partial<Record<PatternId, string>>> = Object.freeze({
  PIN_BAR: "pa.pin-bar", KEY_REVERSAL_BAR: "pa.key-reversal", NR7: "pa.nr7", THREE_BAR_REVERSAL: "pa.three-bar-reversal",
  REVERSAL_BAR: "pa.reversal-bar", INSIDE_BAR: "pa.inside-bar", TWO_BAR_REVERSAL: "pa.two-bar-reversal",
  THREE_BAR_PULLBACK: "pa.three-bar-pullback", EXHAUSTION_CANDIDATE: "pa.exhaustion",
});
export const VSA_RULE_TO_SETUP: Readonly<Record<VsaUneebRule, string>> = Object.freeze({
  "down-thrust": "vsa.down-thrust", "selling-climax": "vsa.selling-climax", "no-supply": "vsa.no-supply",
  upthrust: "vsa.upthrust", "buying-climax": "vsa.buying-climax", "no-demand": "vsa.no-demand",
  "effort-less-result-down": "vsa.effort-less-result-down", "effort-more-result-down": "vsa.effort-more-result-down",
  "effort-less-result-up": "vsa.effort-less-result-up", "effort-more-result-up": "vsa.effort-more-result-up",
  "pseudo-down-thrust": "vsa.pseudo-down-thrust", "pseudo-upthrust": "vsa.pseudo-upthrust", "sos-retest": "vsa.sos-retest", "sow-retest": "vsa.sow-retest",
});
export const CANDLE_RULE_TO_SETUP: Readonly<Record<CandleTudelaRule, string>> = Object.freeze({ "dark-cloud": "nhat.dark-cloud", kicker: "nhat.kicker", star: "nhat.star" });
export const DARVAS_RULE_TO_SETUP: Readonly<Record<DarvasRule, string>> = Object.freeze({ breakout: "darvas.breakout", breakdown: "darvas.breakdown" });

const PA_STATE_VI: Readonly<Record<PASetup["state"], string>> = Object.freeze({
  forming: "đang chờ kích hoạt", triggered: "đã kích hoạt", invalidated: "đã vô hiệu", expired: "hết hạn",
} as Record<PASetup["state"], string>);

export interface SetupHit {
  /** Khoá ổn định cho React và sổ chấm: setupId|ngày|chiều. */
  key: string;
  setupId: string;
  /** Mã chuẩn kèm mũi tên của đúng chiều, ví dụ "VSA-R01↑" (catalog.ts, T-208). */
  code: string;
  nameVi: string;
  methodId: SetupDef["methodId"];
  engine: SetupDef["engine"];
  direction: SetupDirection;
  date: string;
  index: number;
  /** Trạng thái của setup pa-book-2 (null với nến VSA: sách không định nghĩa kích hoạt). */
  stateVi: string | null;
  trigger: number | null;
  invalidation: number | null;
  basisVi: string;
  evidence: EvidenceStatus;
  evidenceVi: string;
  citationVi: string;
  /** Setup đủ 4 điều kiện sao thị trường Việt Nam (catalog.ts). Không phải điểm, không nói setup có lãi. */
  vnStar: boolean;
}

export interface ScanOptions {
  /** Chỉ giữ dòng trong N phiên cuối (tính theo chỉ số nến). */
  recentBars?: number;
}

function hit(def: SetupDef, direction: SetupDirection, date: string, index: number, rest: Pick<SetupHit, "stateVi" | "trigger" | "invalidation" | "basisVi">): SetupHit {
  const evidence = evidenceFor(def, direction);
  const evTxt = evidence === "untested" ? EVIDENCE_LABEL_VI.untested
    : `${EVIDENCE_LABEL_VI[evidence]} (${def.evidence.test})`;
  return {
    key: `${def.id}|${date}|${direction}`, setupId: def.id, code: setupCode(def.id, direction), nameVi: def.nameVi, methodId: def.methodId, engine: def.engine,
    direction, date, index, ...rest, evidence, evidenceVi: evTxt, citationVi: citationVi(def), vnStar: hasVnStar(def),
  };
}

/** Setup pa-book-2 → dòng nhật ký. */
export function hitsFromPriceAction(result: PriceActionResult | null): SetupHit[] {
  if (!result || result.status !== "ready") return [];
  const out: SetupHit[] = [];
  for (const s of result.setups) {
    const id = PA_PATTERN_TO_SETUP[s.patternId];
    const def = id ? setupById(id) : null;
    if (!def) continue;
    const where = s.kind === "REVERSAL_AT_SUPPORT" ? "tại hỗ trợ" : s.kind === "REVERSAL_AT_RESISTANCE" ? "tại kháng cự" : "theo xu hướng";
    out.push(hit(def, s.direction, s.confirmedDate, s.confirmedIndex, {
      stateVi: PA_STATE_VI[s.state] ?? s.state, trigger: s.entryReference, invalidation: s.invalidationLevel,
      basisVi: `${def.nameVi} ${s.direction === "bullish" ? "tăng" : "giảm"} ${where}; ${result.engineVersion}`,
    }));
  }
  return out;
}

/** Nến VSA vsa-uneeb-1 → dòng nhật ký. */
export function hitsFromVsa(bars: readonly Bar[], isClosed = true): SetupHit[] {
  const out: SetupHit[] = [];
  for (const v of detectVsaUneeb(bars, { isClosed })) {
    const def = setupById(VSA_RULE_TO_SETUP[v.rule]);
    if (!def) continue;
    out.push(hit(def, v.direction, v.date, v.index, { stateVi: null, trigger: null, invalidation: v.invalidation, basisVi: v.basisVi }));
  }
  return out;
}

/** Mẫu nến Nhật candle-tudela-1 → dòng nhật ký. */
export function hitsFromCandles(bars: readonly Bar[], isClosed = true): SetupHit[] {
  const out: SetupHit[] = [];
  for (const c of detectCandleTudela(bars, { isClosed })) {
    const def = setupById(CANDLE_RULE_TO_SETUP[c.rule]);
    if (def) out.push(hit(def, c.direction, c.date, c.index, { stateVi: null, trigger: null, invalidation: c.invalidation, basisVi: c.basisVi }));
  }
  return out;
}

/** Hộp Darvas darvas-1 → dòng nhật ký. Mức kích hoạt = cạnh hộp bị phá. */
export function hitsFromDarvas(bars: readonly Bar[], isClosed = true): SetupHit[] {
  const out: SetupHit[] = [];
  for (const d of detectDarvas(bars, { isClosed })) {
    const def = setupById(DARVAS_RULE_TO_SETUP[d.rule]);
    if (def) out.push(hit(def, d.direction, d.date, d.index, {
      stateVi: null, trigger: d.rule === "breakout" ? d.boxTop : d.boxBottom, invalidation: d.invalidation, basisVi: d.basisVi,
    }));
  }
  return out;
}

/** Toàn bộ dòng của một mã, mới nhất trước. */
export function scanSetupLibrary(input: { bars: readonly Bar[]; priceAction: PriceActionResult | null; isClosed?: boolean }, { recentBars }: ScanOptions = {}): SetupHit[] {
  const closed = input.isClosed !== false;
  const all = [...hitsFromPriceAction(input.priceAction), ...hitsFromVsa(input.bars, closed), ...hitsFromCandles(input.bars, closed), ...hitsFromDarvas(input.bars, closed)];
  const lastIndex = (closed ? input.bars.length : input.bars.length - 1) - 1;
  const kept = recentBars === undefined ? all : all.filter((h) => lastIndex - h.index < recentBars);
  return kept.sort((a, b) => b.index - a.index || a.setupId.localeCompare(b.setupId));
}

/** Mặc định Nhật ký chỉ hiện dòng mà CHIỀU đó đã có kiểm định (đạt hoặc không đạt). */
export function visibleHits(hits: readonly SetupHit[], { includeUntested = false }: { includeUntested?: boolean } = {}): SetupHit[] {
  return includeUntested ? [...hits] : hits.filter((h) => h.evidence !== "untested");
}

export const SETUP_LIBRARY_LABEL_VI = `Mô tả theo sách (${SETUP_LIBRARY_VERSION}). Chưa setup nào đạt kiểm định. Không phải khuyến nghị mua bán.`;
