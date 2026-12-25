// T-235: bản TS của đồng thuận theo NHÓM PHỤ THUỘC (backend/src/market/strategies/pring/consensus.js — dependencyGroup + filterConsensus).
// Chỉ phần đếm bull / bear / mixed. Luật phải khớp tệp JS (test đối chiếu trong consensus.test.ts). Mô tả, chưa kiểm định
// (T-047: hợp lưu ≥ 2 engine +0,14%, KTC chứa 0). Lưu ý: khác lifeTier (shapeScore.ts) — ở đây TARGET là hết hiệu lực.
import type { NoteModel } from "../../../hooks/usePatternNotes";

const INACTIVE = /FAIL|EXPIRED|INVALID|TARGET/i;

export function dependencyGroup(m: Pick<NoteModel, "source" | "family">): string {
  if (m.source === "camslim") return "cup";
  if (m.source === "ihs") return "hs";
  if (m.source === "sepa" || m.source === "base-breakout") return "trend-base";
  if (m.source === "convergence") return "confluence";
  if (m.source === "patterns") {
    const fam = String(m.family ?? "").toLowerCase();
    if (/cup|round|cốc|tròn/.test(fam)) return "cup";
    if (/hs|vai/.test(fam)) return "hs";
    return "pring";
  }
  return m.source ?? "other";
}

export interface ConsensusCount { bull: number; bear: number; mixed: number }

export function consensusCount(models: readonly Pick<NoteModel, "source" | "family" | "dir" | "status">[]): ConsensusCount {
  const groups = new Map<string, { bull: number; bear: number }>();
  for (const m of models) {
    if (!m || (m.dir !== "bull" && m.dir !== "bear")) continue;
    if (m.status && INACTIVE.test(String(m.status))) continue;
    const g = dependencyGroup(m), x = groups.get(g) ?? { bull: 0, bear: 0 };
    x[m.dir]++;
    groups.set(g, x);
  }
  let bull = 0, bear = 0, mixed = 0;
  for (const x of groups.values()) { if (x.bull && x.bear) mixed++; else if (x.bull) bull++; else bear++; }
  return { bull, bear, mixed };
}
