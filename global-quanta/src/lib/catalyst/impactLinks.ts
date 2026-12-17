// B1 + B3 (17/12/2026, docs/vi-mo-tac-dong/02 §4) — hàm thuần cho ImpactWorkspace. Không tính lại điểm nào của engine.
import type { CatalystSnapshot } from "../../types/catalyst";
import { CATALYST_SECTOR_ICB, type CatalystByIcb } from "./impactBoard";

export type Taxonomy = Record<string, { l1?: string; l2?: string; l3?: string }>;

/** Ngành của mỗi mã theo phân ngành ICB — cùng quy tắc ws_stock (worldSectors/chatTools.js): l3 nếu thuộc bảng ngành, không thì l2. */
export function tickerIcbMap(taxonomy: Taxonomy | null | undefined, icbs: Iterable<string>): Map<string, string> {
  const set = new Set(icbs);
  const out = new Map<string, string>();
  if (!taxonomy) return out;
  for (const [t, s] of Object.entries(taxonomy)) {
    const icb = s.l3 && set.has(s.l3) ? s.l3 : s.l2 && set.has(s.l2) ? s.l2 : null;
    if (icb) out.set(t.toUpperCase(), icb);
  }
  return out;
}

export interface TickerSignal { ticker: string; direction: "benefit" | "harm"; score: number }
export interface IcbCatalyst extends CatalystByIcb { signals: TickerSignal[] }

/**
 * Như catalystByIcb (main) nhưng nối MỌI mã có chiều tác động qua phân ngành (sửa L3) và xếp ▲/▼ theo compositeScore (sửa L4).
 * netScore giữ đúng cách cũ (tổng netScore các ngành xúc tác ánh xạ vào ICB). Mã không có trong phân ngành thì bỏ ra ngoài (đếm ở `unmatched`).
 */
export function catalystByIcbFull(snapshot: Pick<CatalystSnapshot, "sectors" | "tickerImpacts"> | null | undefined, tickerIcb: Map<string, string>): { byIcb: Map<string, IcbCatalyst>; unmatched: string[] } {
  const byIcb = new Map<string, IcbCatalyst>();
  const unmatched: string[] = [];
  const get = (icb: string) => {
    let v = byIcb.get(icb);
    if (!v) byIcb.set(icb, (v = { netScore: 0, sectors: [], benefit: [], harm: [], signals: [] }));
    return v;
  };
  if (!snapshot) return { byIcb, unmatched };
  for (const s of snapshot.sectors ?? []) {
    const icb = CATALYST_SECTOR_ICB[s.sector];
    if (!icb) continue;
    const v = get(icb);
    v.netScore += Number.isFinite(s.netScore) ? s.netScore : 0;
    v.sectors.push(s.sector);
  }
  for (const [ticker, r] of Object.entries(snapshot.tickerImpacts ?? {})) {
    if (r.direction !== "benefit" && r.direction !== "harm") continue;
    const icb = tickerIcb.get(ticker.toUpperCase());
    if (!icb) { unmatched.push(ticker); continue; }
    get(icb).signals.push({ ticker, direction: r.direction, score: Number.isFinite(r.compositeScore) ? r.compositeScore : 0 });
  }
  for (const v of byIcb.values()) {
    v.signals.sort((a, b) => b.score - a.score || a.ticker.localeCompare(b.ticker));
    v.benefit = v.signals.filter((x) => x.direction === "benefit").map((x) => x.ticker);
    v.harm = v.signals.filter((x) => x.direction === "harm").map((x) => x.ticker);
  }
  unmatched.sort();
  return { byIcb, unmatched };
}

export interface LayerLike { id: string; labelVi: string; available: boolean; direction: -1 | 0 | 1 | null; seal: string }
export interface Consensus { up: string[]; down: string[]; flat: number; missing: number; mergedNews: boolean; verdict: "agree-up" | "agree-down" | "conflict" | "thin" }
/** Lớp xúc tác và sự kiện có thể cùng một tin gốc -> gộp thành một nguồn khi đếm (02 §4 B3). */
const NEWS = new Set(["catalyst", "events"]);

/** B3: đếm lớp cùng / ngược chiều — chỉ mô tả, không thành điểm, không xếp hạng. */
export function consensus(layers: LayerLike[]): Consensus {
  const up: string[] = [], down: string[] = [];
  let flat = 0, missing = 0;
  const news = layers.filter((l) => NEWS.has(l.id) && l.available && (l.direction === 1 || l.direction === -1));
  const mergedNews = news.length > 1;
  for (const l of layers) {
    if (NEWS.has(l.id)) continue;
    if (!l.available) { missing++; continue; }
    if (l.direction === 1) up.push(l.labelVi); else if (l.direction === -1) down.push(l.labelVi); else flat++;
  }
  if (news.length) {
    const sum = news.reduce((s, l) => s + (l.direction ?? 0), 0);
    const label = news.map((l) => l.labelVi).join(" + ");
    if (sum > 0) up.push(label); else if (sum < 0) down.push(label); else flat++;
  }
  for (const l of layers) if (NEWS.has(l.id) && !(l.available && (l.direction === 1 || l.direction === -1))) { if (!l.available) missing++; else flat++; }
  const verdict = up.length + down.length < 2 ? "thin" : up.length && down.length ? "conflict" : up.length ? "agree-up" : "agree-down";
  return { up, down, flat, missing, mergedNews, verdict };
}
