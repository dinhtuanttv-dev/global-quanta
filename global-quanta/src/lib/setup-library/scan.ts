// Quét thư viện setup (T-206) trên một mã: gom setup của pa-book-2 (kết quả engine có sẵn) và nến VSA vsa-uneeb-1 thành MỘT danh sách
// dòng nhật ký, mỗi dòng mang id setup trong thư viện, nhãn kiểm định của đúng chiều đó và câu trích. Không điểm, không xác suất.
// Hàm thuần: Nhật ký tín hiệu (trình duyệt) và tác tử (Gateway, qua gateway.ts) dùng cùng hàm này.
import type { Bar, PASetup, PatternId, PriceActionResult } from "../price-action/types.ts";
import { EVIDENCE_LABEL_VI, citationVi, evidenceFor, setupById, SETUP_LIBRARY_VERSION } from "./registry.ts";
import type { EvidenceStatus, SetupDef, SetupDirection } from "./registry.ts";
import { detectVsaUneeb } from "./vsaUneeb.ts";
import type { VsaUneebRule } from "./vsaUneeb.ts";

/** patternId của pa-book-2 → id setup. Trend bar / outside bar là bối cảnh, không thành setup. */
export const PA_PATTERN_TO_SETUP: Readonly<Partial<Record<PatternId, string>>> = Object.freeze({
  PIN_BAR: "pa.pin-bar", KEY_REVERSAL_BAR: "pa.key-reversal", NR7: "pa.nr7", THREE_BAR_REVERSAL: "pa.three-bar-reversal",
  REVERSAL_BAR: "pa.reversal-bar", INSIDE_BAR: "pa.inside-bar", TWO_BAR_REVERSAL: "pa.two-bar-reversal",
  THREE_BAR_PULLBACK: "pa.three-bar-pullback", EXHAUSTION_CANDIDATE: "pa.exhaustion",
});
export const VSA_RULE_TO_SETUP: Readonly<Record<VsaUneebRule, string>> = Object.freeze({
  "down-thrust": "vsa.down-thrust", "selling-climax": "vsa.selling-climax", "no-supply": "vsa.no-supply",
  upthrust: "vsa.upthrust", "buying-climax": "vsa.buying-climax", "no-demand": "vsa.no-demand",
});

const PA_STATE_VI: Readonly<Record<PASetup["state"], string>> = Object.freeze({
  forming: "đang chờ kích hoạt", triggered: "đã kích hoạt", invalidated: "đã vô hiệu", expired: "hết hạn",
} as Record<PASetup["state"], string>);

export interface SetupHit {
  /** Khoá ổn định cho React và sổ chấm: setupId|ngày|chiều. */
  key: string;
  setupId: string;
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
    key: `${def.id}|${date}|${direction}`, setupId: def.id, nameVi: def.nameVi, methodId: def.methodId, engine: def.engine,
    direction, date, index, ...rest, evidence, evidenceVi: evTxt, citationVi: citationVi(def),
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

/** Toàn bộ dòng của một mã, mới nhất trước. */
export function scanSetupLibrary(input: { bars: readonly Bar[]; priceAction: PriceActionResult | null; isClosed?: boolean }, { recentBars }: ScanOptions = {}): SetupHit[] {
  const closed = input.isClosed !== false;
  const all = [...hitsFromPriceAction(input.priceAction), ...hitsFromVsa(input.bars, closed)];
  const lastIndex = (closed ? input.bars.length : input.bars.length - 1) - 1;
  const kept = recentBars === undefined ? all : all.filter((h) => lastIndex - h.index < recentBars);
  return kept.sort((a, b) => b.index - a.index || a.setupId.localeCompare(b.setupId));
}

/** Mặc định Nhật ký chỉ hiện dòng mà CHIỀU đó đã có kiểm định (đạt hoặc không đạt). */
export function visibleHits(hits: readonly SetupHit[], { includeUntested = false }: { includeUntested?: boolean } = {}): SetupHit[] {
  return includeUntested ? [...hits] : hits.filter((h) => h.evidence !== "untested");
}

export const SETUP_LIBRARY_LABEL_VI = `Mô tả theo sách (${SETUP_LIBRARY_VERSION}). Chưa setup nào đạt kiểm định. Không phải khuyến nghị mua bán.`;
