// T-190 R1 — logic thuần của "bộ định tuyến" cho Sơ đồ chu trình cổ phiếu (docs/hl-state-cycle/T-190-quyet-dinh.md, phương án A).
// Không đổi dữ liệu, không suy đoán: chỉ gom / đếm lại `Lifecycle` và `LcEdge` đã có. MÔ TẢ.
import { LC_META, LC_NODES, type LcEdge, type LcEdgeEnd, type LcItem, type LcNode, type LcStage, type LcTone, type Lifecycle, type TrTone } from "./lifecycle";

export const RT_STAGES: LcStage[] = ["SOURCE", "PREP", "HELD", "OUT"];
/** Trần số đường vẽ cùng lúc: 4 đường từ đĩa tới các thẻ + tối đa 3 cung "lượt chuyển phiên này". */
export const RT_MAX_ARCS = 3;
export const RT_MAX_LINES = RT_STAGES.length + RT_MAX_ARCS;

export type RtFilter = "TODAY" | "HELD" | "WAIT" | "BLOCKED" | "ALL";
export const RT_FILTERS: { id: RtFilter; vi: string; hint: string }[] = [
  { id: "TODAY", vi: "Đổi phiên này", hint: "Mã có chuyển trạng thái đúng phiên đang xem" },
  { id: "HELD", vi: "Đang giữ", hint: "Lõi, Chạy lãi, PZ chưa xác định" },
  { id: "WAIT", vi: "Chờ nền", hint: "Hàng chờ và ba nhánh Chờ nền" },
  { id: "BLOCKED", vi: "Bị chặn", hint: "Chưa giao dịch được, ngành chưa ủng hộ (−2 / −1 / 0), rời Hợp lưu" },
  { id: "ALL", vi: "Tất cả", hint: "Mọi mã trong sơ đồ" },
];
const NODES_OF: Record<Exclude<RtFilter, "TODAY" | "ALL">, LcNode[]> = {
  HELD: ["HELD_CORE", "HELD_RUNNER", "HELD_NOPZ"],
  WAIT: ["QUEUE", "WAIT_EXT", "WAIT_COOL", "WAIT_REBASE"],
  BLOCKED: ["ILLIQUID", "SECTOR_LAG", "SECTOR_WEAK", "SECTOR_NA", "OFF_HL"],
};
export const STAGE_BLURB: Record<LcStage, string> = {
  SOURCE: "Chưa vào hàng chờ: ứng viên, thiếu thanh khoản, ngành chưa ủng hộ",
  PREP: "Đủ điều kiện, đang chờ suất hoặc chờ nền",
  HELD: "Đang nắm giữ trong danh mục",
  OUT: "Vừa ra danh mục hoặc kết thúc đợt chờ nền",
};
export const STAGE_TONE: Record<LcStage, LcTone> = { SOURCE: "context", PREP: "warn", HELD: "support", OUT: "risk" };
export const STAGE_STROKE: Record<LcStage, string> = { SOURCE: "#38bdf8", PREP: "#fbbf24", HELD: "#34d399", OUT: "#fb7185" };

const matches = (it: LcItem, f: RtFilter, today: ReadonlySet<string>) => f === "ALL" || (f === "TODAY" ? today.has(it.ticker) : NODES_OF[f].includes(it.node));
export const filterItems = (lc: Lifecycle, f: RtFilter, today: ReadonlySet<string>): LcItem[] => [...lc.items.values()].filter((it) => matches(it, f, today));
export function filterCounts(lc: Lifecycle, today: ReadonlySet<string>): Record<RtFilter, number> {
  const out: Record<RtFilter, number> = { TODAY: 0, HELD: 0, WAIT: 0, BLOCKED: 0, ALL: 0 };
  for (const it of lc.items.values()) for (const f of Object.keys(out) as RtFilter[]) if (matches(it, f, today)) out[f]++;
  return out;
}
/** Số mã theo giai đoạn (không lọc): đĩa trung tâm vẽ vòng cung theo tỷ lệ này. Giai đoạn Ra chỉ đếm mã có trạng thái EXITED; đợt chờ nền đã kết thúc (`lc.ended`) đứng riêng. */
export function stageTotals(lc: Lifecycle): Record<LcStage, number> {
  const t: Record<LcStage, number> = { SOURCE: 0, PREP: 0, HELD: 0, OUT: 0 };
  for (const it of lc.items.values()) t[LC_META[it.node].stage]++;
  return t;
}

export interface RtRow { node: LcNode; vi: string; tone: LcTone; hint: string; items: LcItem[]; hidden: number }
export interface RtCard { stage: LcStage; count: number; rows: RtRow[]; emptyNodes: number }
const hiddenOf = (lc: Lifecycle, n: LcNode): number => {
  const h = lc.hidden; if (!h) return 0;
  return n === "QUEUE" ? h.queue : n === "ILLIQUID" ? h.illiquid : n === "CANDIDATE" ? h.candidates : n === "SECTOR_NA" ? h.sectorNa : 0;
};
/** Một thẻ giai đoạn: chỉ các trạng thái CÓ mã (sau lọc) hoặc có mã bị cắt khỏi danh sách; trạng thái rỗng gộp thành một con số. */
export function buildCard(lc: Lifecycle, stage: LcStage, f: RtFilter, today: ReadonlySet<string>): RtCard {
  const rows: RtRow[] = [];
  let empty = 0, count = 0;
  for (const n of LC_NODES.filter((x) => x.stage === stage)) {
    const items = lc.byNode[n.id].filter((it) => matches(it, f, today));
    const hidden = f === "ALL" ? hiddenOf(lc, n.id) : 0;
    count += items.length;
    if (items.length || hidden) rows.push({ node: n.id, vi: n.vi, tone: n.tone, hint: n.hint, items, hidden }); else empty++;
  }
  return { stage, count, rows, emptyNodes: empty };
}
export const stageOfEnd = (e: LcEdgeEnd): LcStage | null => (e === "BASE" ? "PREP" : e === "ENDED" ? "OUT" : e === "START" ? null : LC_META[e].stage);

export interface RtArc { key: string; from: LcStage; to: LcStage; n: number; tone: TrTone; tickers: string[] }
/** Tối đa 3 cung "lượt chuyển phiên này" giữa HAI giai đoạn khác nhau, nhiều mã đổi nhất trước (hoà: nhiều lượt hơn, rồi theo khoá — ổn định). */
export function todayArcs(edges: LcEdge[], today: ReadonlySet<string>, max = RT_MAX_ARCS): RtArc[] {
  const m = new Map<string, RtArc>();
  for (const e of edges) {
    const a = stageOfEnd(e.from), b = stageOfEnd(e.to), tk = e.tickers.filter((t) => today.has(t));
    if (!a || !b || a === b || !tk.length) continue;
    const key = `${a}>${b}:${e.tone}`, x = m.get(key) ?? { key, from: a, to: b, n: 0, tone: e.tone, tickers: [] };
    x.n += tk.length; for (const t of tk) if (!x.tickers.includes(t)) x.tickers.push(t);
    m.set(key, x);
  }
  return [...m.values()].sort((p, q) => q.tickers.length - p.tickers.length || q.n - p.n || p.key.localeCompare(q.key)).slice(0, Math.max(0, Math.min(max, RT_MAX_ARCS)));
}
/** Đường từ đĩa tới 4 thẻ; đường tới giai đoạn của mã đang chọn sáng, còn lại mờ. Không chọn mã: không đường nào sáng. */
export const hubLines = (selStage: LcStage | null): { stage: LcStage; bright: boolean }[] => RT_STAGES.map((stage) => ({ stage, bright: selStage === stage }));
/** Tổng số đường sẽ vẽ (kiểm trần). */
export const lineBudget = (arcs: RtArc[]) => RT_STAGES.length + arcs.length;

/** Thanh 20 phiên: tổng lượt chuyển theo loại cạnh, thứ tự cố định để thanh ổn định giữa các ngày. */
export const TONE_ORDER: TrTone[] = ["enter", "good", "hot", "cool", "neutral", "blocked", "bad", "exit"];
export function toneTotals(edges: LcEdge[]): { tone: TrTone; n: number }[] {
  const t = new Map<TrTone, number>();
  for (const e of edges) t.set(e.tone, (t.get(e.tone) ?? 0) + e.n);
  return TONE_ORDER.filter((k) => (t.get(k) ?? 0) > 0).map((k) => ({ tone: k, n: t.get(k)! }));
}
