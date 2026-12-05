// IM1–IM4 (05/12/2026, docs/index-movers/00): hàm thuần cho tab "Trụ chỉ số" theo chuẩn Index Movers quốc tế.
// Chỉ trình bày lại số của /api/market/trading-matrix/index-impact (cùng công thức c_i), không thêm mô hình mới.
import type { ImpactItem, IndexImpactDoc } from "../../../../hooks/useTradingMatrix";

const lastOf = <T>(a: T[]): T => a[a.length - 1];
const ok = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

export interface BridgeStep { key: string; label: string; v: number; from: number; to: number; kind: "sector" | "other" | "residual"; title: string }
export interface Bridge { start: number; end: number; estimated: boolean; steps: BridgeStep[]; lo: number; hi: number }

/** IM1 — cầu nối theo ngành tính bằng MỨC VN-Index: đóng cửa trước → từng ngành → (chênh lệch tính toán) → hiện tại / đóng cửa.
 *  Không còn cột "Còn lại": mọi mã thuộc một ngành. Ngành nhỏ quá maxSectors gộp "Ngành khác". */
export function buildBridge(doc: IndexImpactDoc, maxSectors = 10): Bridge | null {
  const prev = doc.levels?.prev;
  if (!ok(prev) || !doc.sectors?.length || !doc.check) return null;
  const secs = doc.sectors.filter((s) => ok(s.points));
  const byAbs = [...secs].sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
  const keep = byAbs.slice(0, maxSectors), rest = byAbs.slice(maxSectors);
  const pos = keep.filter((s) => s.points >= 0).sort((a, b) => b.points - a.points);
  const neg = keep.filter((s) => s.points < 0).sort((a, b) => a.points - b.points);
  const steps: BridgeStep[] = [];
  let run = prev;
  const push = (key: string, label: string, v: number, kind: BridgeStep["kind"], title: string) => { steps.push({ key, label, v, from: run, to: run + v, kind, title }); run += v; };
  for (const s of [...pos, ...neg]) push(s.industry, s.industry, s.points, "sector", `${s.industry}: ${s.n} mã (${s.up} tăng / ${s.down} giảm)`);
  if (rest.length) push("__other", `Ngành khác (${rest.length})`, rest.reduce((a, s) => a + s.points, 0), "other", rest.map((s) => s.industry).join(", "));
  const actual = doc.check.actualPoints;
  const sumSectors = run - prev;
  if (ok(actual) && Math.abs(actual - sumSectors) >= 0.01) {
    push("__residual", "Chênh lệch tính toán", actual - sumSectors, "residual", "VN-Index thật − tổng đóng góp tính được (số cổ phiếu, sự kiện quyền, làm tròn)");
  }
  const end = ok(actual) ? prev + actual : prev + doc.check.predictedPoints;
  const all = [prev, end, ...steps.flatMap((s) => [s.from, s.to])];
  const lo0 = Math.min(...all), hi0 = Math.max(...all), pad = Math.max((hi0 - lo0) * 0.08, 0.5);
  return { start: prev, end, estimated: !ok(actual), steps, lo: lo0 - pad, hi: hi0 + pad };
}

export interface MoverRow extends ImpactItem { rank: number; share: number | null; vn30: boolean }
/** Gốc chia "% biến động chỉ số": VN-Index thật nếu có, không thì tổng tính được; |gốc| < 0,5 điểm -> không chia (tránh % phóng đại). */
export const shareBase = (doc: IndexImpactDoc): number | null => {
  const b = doc.check?.actualPoints ?? doc.check?.predictedPoints ?? null;
  return ok(b) && Math.abs(b) >= 0.5 ? b : null;
};

/** IM2 — bảng trụ theo chuẩn Index Movers: hai nhóm riêng — n mã kéo lớn nhất, n mã đè lớn nhất (lọc ngành tuỳ chọn). */
export function moverGroups(doc: IndexImpactDoc, n: number, industry: string | null = null): { pull: MoverRow[]; drag: MoverRow[] } {
  const base = shareBase(doc), vn30 = new Set(doc.vn30?.symbols ?? []);
  const pool = doc.items.filter((x) => !industry || x.industry === industry);
  const row = (x: ImpactItem, i: number): MoverRow => ({ ...x, rank: i + 1, share: base ? (x.points / base) * 100 : null, vn30: vn30.has(x.symbol) });
  return {
    pull: pool.filter((x) => x.points > 0).sort((a, b) => b.points - a.points).slice(0, n).map(row),
    drag: pool.filter((x) => x.points < 0).sort((a, b) => a.points - b.points).slice(0, n).map(row),
  };
}

export interface Reconcile { shown: number; shownN: number; rest: number; restN: number; predicted: number; actual: number | null; diff: number | null }
/** Dòng đối chiếu dưới bảng: các mã hiển thị + các mã còn lại = tổng tính được; so VN-Index thật (đơn vị: điểm chỉ số). */
export function reconcile(doc: IndexImpactDoc, shown: { symbol: string; points: number }[], industry: string | null = null): Reconcile | null {
  if (!doc.check) return null;
  const pool = industry ? doc.items.filter((x) => x.industry === industry) : doc.items;
  const shownSum = shown.reduce((a, x) => a + x.points, 0);
  const total = industry ? pool.reduce((a, x) => a + x.points, 0) : doc.check.predictedPoints;
  const actual = industry ? null : doc.check.actualPoints;
  return {
    shown: shownSum, shownN: shown.length, rest: total - shownSum, restN: Math.max(0, pool.length - shown.length), predicted: total,
    actual: ok(actual) ? actual : null, diff: ok(actual) ? actual - total : null,
  };
}

export interface Concentration { pull: number; drag: number; top5Share: number | null; vn30: number | null; nonVn30: number | null; up: number; down: number; flat: number }
/** IM3 — độ tập trung: tổng kéo / đè, 5 mã lớn nhất chiếm bao nhiêu % tổng |tác động|, VN30 vs ngoài VN30, số mã tăng / giảm. */
export function concentration(doc: IndexImpactDoc): Concentration {
  const it = doc.items;
  const abs = it.map((x) => Math.abs(x.points)).sort((a, b) => b - a), tot = abs.reduce((a, b) => a + b, 0);
  const members = doc.vn30?.symbols?.length ? new Set(doc.vn30.symbols) : null;
  const inV = members ? it.filter((x) => members.has(x.symbol)).reduce((a, x) => a + x.points, 0) : null;
  const all = it.reduce((a, x) => a + x.points, 0);
  return {
    pull: it.filter((x) => x.points > 0).reduce((a, x) => a + x.points, 0),
    drag: it.filter((x) => x.points < 0).reduce((a, x) => a + x.points, 0),
    top5Share: tot > 0 ? (abs.slice(0, 5).reduce((a, b) => a + b, 0) / tot) * 100 : null,
    vn30: inV, nonVn30: inV === null ? null : all - inV,
    up: doc.breadth?.up ?? it.filter((x) => x.changePct > 0).length,
    down: doc.breadth?.down ?? it.filter((x) => x.changePct < 0).length,
    flat: doc.breadth?.flat ?? it.filter((x) => x.changePct === 0).length,
  };
}

export interface PathSeries { key: string; label: string; pts: { t: number; v: number }[]; last: number }
/** IM4 — đường đóng góp trong phiên: tổng ước tính, VN-Index thật, và 5 trụ lớn nhất của ảnh chụp mới nhất. */
export function pathSeries(doc: IndexImpactDoc, k = 5): { total: PathSeries; actual: PathSeries | null; movers: PathSeries[] } | null {
  const p = (doc.path ?? []).filter((x) => ok(Date.parse(x.t)));
  if (p.length < 2) return null;
  const T = (s: string) => Date.parse(s);
  const total: PathSeries = { key: "__total", label: "Tổng ước tính", pts: p.map((x) => ({ t: T(x.t), v: x.total })), last: lastOf(p).total };
  const act = p.filter((x) => ok(x.actual)).map((x) => ({ t: T(x.t), v: x.actual as number }));
  const lastTop = Object.entries(lastOf(p).top).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, k).map(([s]) => s);
  const movers = lastTop.map((s) => {
    const pts = p.filter((x) => ok(x.top[s])).map((x) => ({ t: T(x.t), v: x.top[s] }));
    return { key: s, label: s, pts, last: lastOf(p).top[s] };
  });
  return { total, actual: act.length >= 2 ? { key: "__actual", label: "VN-Index thật", pts: act, last: lastOf(act).v } : null, movers };
}
