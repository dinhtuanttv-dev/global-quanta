// SƠ ĐỒ CHU TRÌNH CỔ PHIẾU Elite HL (06/12/2026, docs/hl-state-cycle/01, Phương án 1 — PR2 logic) — hàm thuần, không gọi mạng.
// Mỗi mã có ĐÚNG MỘT trạng thái chính (nút của sơ đồ), xét theo thứ tự:
//   Đang giữ > Vừa ra > Chưa giao dịch được > Ngoài Hợp lưu (ngành −2 / −1 / 0, rớt tầng 1, vắng bảng) > Hàng chờ > Chờ nền > Ứng viên.
// Sửa E1–E5, E8, E9, G1, G4, G5 ở LỚP HIỂN THỊ: không đổi danh mục, thứ tự mua, tỷ trọng hay sổ (G2r và PZ-v2 giữ nguyên). MÔ TẢ.
// Gateway HL-C1 (PR1) gửi thêm trường cho dòng Chờ nền; tài liệu cũ thiếu trường -> suy từ `scores` (cùng ngưỡng hlTradable) và `against`.
import type { EliteDecision, HlClassCode, PzExit, PzState, PzWatchRow } from "./decisionTypes";
import type { HistSessionLite, Transition, WatchLogEntry } from "./cockpit";

export type LcNode =
  | "CANDIDATE" | "ILLIQUID" | "SECTOR_LAG" | "SECTOR_WEAK" | "SECTOR_NA" | "OFF_HL"
  | "QUEUE" | "WAIT_EXT" | "WAIT_COOL" | "WAIT_REBASE"
  | "HELD_CORE" | "HELD_RUNNER" | "HELD_NOPZ"
  | "EXITED";
export type LcStage = "SOURCE" | "PREP" | "HELD" | "OUT";
/** Màu theo nghĩa (cùng bộ quan hệ của Evidence Brain): support = tiến tới mua/giữ, risk = chặn/bán, context = đang theo dõi, ai = chạy lãi, muted = chưa đủ điều kiện. */
export type LcTone = "support" | "risk" | "context" | "ai" | "warn" | "muted";
export interface LcNodeMeta { id: LcNode; stage: LcStage; vi: string; tone: LcTone; hint: string }

export const LC_NODES: LcNodeMeta[] = [
  { id: "CANDIDATE", stage: "SOURCE", vi: "Ứng viên ngoài hàng chờ", tone: "support", hint: "Hợp lưu và giao dịch được nhưng ngoài 12 suất hàng chờ hiển thị. Vào hàng chờ khi có suất." },
  { id: "ILLIQUID", stage: "SOURCE", vi: "Chưa giao dịch được", tone: "muted", hint: "Cần GTGD TB20 ≥ 5 tỷ, giá ≥ 5.000đ và σ20 ≥ 0,5%/ngày." },
  { id: "SECTOR_LAG", stage: "SOURCE", vi: "Ngành Tụt hậu (−2)", tone: "risk", hint: "Không mua; mã đang giữ bị bán. Cần ngành về Cải thiện / Dẫn dắt (RRG ≥ 1)." },
  { id: "SECTOR_WEAK", stage: "SOURCE", vi: "Ngành Suy yếu (−1)", tone: "warn", hint: "Chưa mua (tầng 2 cần RRG ≥ 1). Với mã đang giữ, −1 chỉ là cảnh báo." },
  { id: "SECTOR_NA", stage: "SOURCE", vi: "Ngành chưa ủng hộ (0)", tone: "muted", hint: "Đạt tầng 1 nhưng ngành trung tính hoặc chưa rõ góc RRG — chưa đủ tầng 2." },
  { id: "OFF_HL", stage: "SOURCE", vi: "Rời Hợp lưu", tone: "muted", hint: "Rớt tầng 1 (LS < phân vị 80 hoặc < 2 mô hình TA) hoặc vắng bảng. Máy vị trí giá kết thúc đợt khi rớt 10 phiên liên tiếp." },
  { id: "QUEUE", stage: "PREP", vi: "Hàng chờ", tone: "support", hint: "Hợp lưu và giao dịch được; chờ phiên cân bằng, suất trống hoặc trần ngành." },
  { id: "WAIT_EXT", stage: "PREP", vi: "Chờ nền · Tăng nóng", tone: "context", hint: "Chờ lùi ≥ max(5%, 1,5×ATR14) hoặc hết tín hiệu nóng 2 phiên rồi về nền cũ." },
  { id: "WAIT_COOL", stage: "PREP", vi: "Chờ nền · Hạ nhiệt", tone: "context", hint: "Chờ đủ 4 điều kiện dựng nền: sâu ≤ 25% và trên SMA50, ATR5/ATR20 ≤ 0,7, KL5/KL50 ≤ 0,7, sức mạnh tương đối giữ đáy." },
  { id: "WAIT_REBASE", stage: "PREP", vi: "Chờ nền · Dựng nền mới", tone: "context", hint: "≥ 15 phiên sau đỉnh, giá về vùng mua của nền mới, rủi ro ≤ 10%, hết tín hiệu nóng." },
  { id: "HELD_CORE", stage: "HELD", vi: "Đang giữ · Lõi", tone: "support", hint: "Giá trong nền / vùng mua. Bán khi LS-v1 < 60, hết mô hình TA, ngành Tụt hậu, hoặc mất dữ liệu 2 phiên." },
  { id: "HELD_RUNNER", stage: "HELD", vi: "Đang giữ · Chạy lãi (PZ)", tone: "ai", hint: "Đã tăng nóng theo vị trí giá, vẫn trong vốn. Về Lõi khi hết nóng và kiểm lại nền." },
  { id: "HELD_NOPZ", stage: "HELD", vi: "Đang giữ · PZ chưa xác định", tone: "muted", hint: "Chưa tính được vị trí giá (thiếu nến / lệch phiên). Không phải tín hiệu bán." },
  { id: "EXITED", stage: "OUT", vi: "Vừa ra danh mục", tone: "risk", hint: "Bán trong phiên này theo luật G2r." },
];
export const LC_META: Record<LcNode, LcNodeMeta> = Object.fromEntries(LC_NODES.map((n) => [n.id, n])) as Record<LcNode, LcNodeMeta>;
export const LC_STAGE_VI: Record<LcStage, string> = { SOURCE: "Nguồn", PREP: "Chuẩn bị", HELD: "Đang giữ", OUT: "Ra / kết thúc" };

export interface LcItem {
  ticker: string; node: LcNode; rank: number | null; sectorKey: string | null;
  /** Lý do ngắn của trạng thái chính (giá trị cụ thể khi có). */
  reason: string | null;
  /** Nhãn phụ: trạng thái vị trí giá, cảnh báo ngành −1, chạy lãi ≥ 8%, theo dõi lâu, cũng ở danh sách khác… */
  flags: string[];
  pz: PzState | null;
  /** Số phiên làm việc (xấp xỉ, không trừ ngày lễ) từ ngày bắt đầu đợt theo dõi; null = không có dữ liệu. */
  watchDays: number | null;
}
export interface LcHidden { queue: number; illiquid: number; against: number; sectorNa: number; candidates: number }
export interface Lifecycle {
  date: string; frozen: boolean; frozenWhy: string[];
  items: Map<string, LcItem>; byNode: Record<LcNode, LcItem[]>;
  /** Số mã có thật nhưng Gateway đã cắt khỏi danh sách (tổng trước cắt − số hiển thị). null = Gateway cũ chưa gửi tổng. */
  hidden: LcHidden | null;
  /** Đợt theo dõi vị trí giá vừa kết thúc (≤ 5 phiên, đến hết phiên D): Về vùng mua / Về trong nền / Hỏng nền / Hết hạn. */
  ended: PzExit[];
  /** Mã vừa mất vị trí giá (gián đoạn dữ liệu, không phải chuyển trạng thái). */
  gaps: string[];
  /** Nguồn thanh khoản của dòng Chờ nền: Gateway (HL-C1) hay suy từ bảng điểm. */
  liquiditySource: "gateway" | "scores" | "none";
}

const HL_SEL = (c: HlClassCode | null | undefined) => c === "STRONG" || c === "CONFLUENCE";
const WAIT_NODE: Partial<Record<PzState, LcNode>> = { EXTENDED: "WAIT_EXT", COOLING: "WAIT_COOL", REBASING: "WAIT_REBASE" };
const PZ_VI_SHORT: Partial<Record<PzState, string>> = { EXTENDED: "Tăng nóng", COOLING: "Hạ nhiệt", REBASING: "Dựng nền mới", FAILED: "Hỏng nền", BUY_ZONE: "Vùng mua", IN_BASE: "Trong nền", NO_SETUP: "Chưa có nền", UNKNOWN: "PZ chưa rõ" };
export const LONG_WATCH_DAYS = 30;
const fmt1 = (x: number) => x.toLocaleString("vi-VN", { maximumFractionDigits: 2 });

/** Cùng ngưỡng với Gateway `hlTradable` (eliteHl.js) — null = giao dịch được. */
export function tradableWhy(s: { close?: number | null; advBn?: number | null; sigma20?: number | null } | null | undefined,
  rule: { minAdvBn?: number; minPrice?: number; minSigma20?: number } = {}): string | null {
  const minAdv = rule.minAdvBn ?? 5, minPrice = rule.minPrice ?? 5000, minSig = rule.minSigma20 ?? 0.005;
  if (!s || !(Number(s.close) > 0)) return "không có giá";
  if (!(Number(s.advBn) >= minAdv)) return `GTGD TB20 ${s.advBn == null ? "—" : fmt1(Number(s.advBn))} tỷ < ${minAdv} tỷ`;
  if (Number(s.close) < minPrice) return `giá < ${minPrice.toLocaleString("vi-VN")}đ`;
  if (!(Number(s.sigma20) >= minSig)) return "giá bị neo (σ20 < 0,5%/ngày)";
  return null;
}

/** Số phiên làm việc (thứ Hai–Sáu) sau `from` đến hết `to`. Xấp xỉ: không trừ ngày nghỉ lễ. */
export function businessDaysBetween(from: string, to: string): number {
  const a = Date.parse(`${from.slice(0, 10)}T00:00:00Z`), b = Date.parse(`${to.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 0;
  let n = 0;
  for (let t = a + 86_400_000; t <= b; t += 86_400_000) { const w = new Date(t).getUTCDay(); if (w !== 0 && w !== 6) n++; }
  return n;
}

const sectorNode = (rrg: number | null | undefined): LcNode => (rrg != null && rrg <= -2 ? "SECTOR_LAG" : rrg != null && rrg <= -1 ? "SECTOR_WEAK" : "SECTOR_NA");
const rrgVi = (rrg: number | null | undefined) => (rrg == null ? "góc RRG chưa rõ" : rrg <= -2 ? "ngành Tụt hậu (−2)" : rrg === -1 ? "ngành Suy yếu (−1)" : rrg === 0 ? "ngành trung tính (0)" : `ngành RRG ${rrg}`);

export function resolveLifecycle(d: EliteDecision): Lifecycle {
  const hl = d.hl;
  const byNode = Object.fromEntries(LC_NODES.map((n) => [n.id, [] as LcItem[]])) as Record<LcNode, LcItem[]>;
  const items = new Map<string, LcItem>();
  const empty: Lifecycle = { date: d.date, frozen: false, frozenWhy: [], items, byNode, hidden: null, ended: [], gaps: [], liquiditySource: "none" };
  if (!hl) return empty;
  const rule = hl.rule ?? {};
  const scBy = new Map((d.scores ?? []).map((s) => [s.ticker, s as { close?: number | null; advBn?: number | null; sigma20?: number | null; rrgQuadrant?: number | null; sectorKey?: string | null }]));
  const againstBy = new Map(hl.against.map((a) => [a.ticker, a]));
  const watchBy = new Map<string, PzWatchRow>((hl.watch ?? []).filter((w) => !w.held).map((w) => [w.ticker, w]));
  const liquiditySource: Lifecycle["liquiditySource"] = [...watchBy.values()].some((w) => w.tradableWhy !== undefined) ? "gateway" : scBy.size ? "scores" : "none";
  const add = (it: Omit<LcItem, "flags" | "watchDays"> & { flags?: string[]; watchDays?: number | null }) => {
    if (items.has(it.ticker)) return;
    const full: LcItem = { flags: [], watchDays: null, ...it };
    items.set(it.ticker, full); byNode[it.node].push(full);
  };
  const daysOf = (w: PzWatchRow | undefined) => (w?.episodeSince ? businessDaysBetween(w.episodeSince, d.date) : null);
  const pzFlag = (s: PzState | null | undefined) => (s && WAIT_NODE[s] ? PZ_VI_SHORT[s]! : null);

  // 1) Đang giữ — tách theo ngăn vị trí giá; thiếu PZ (Gateway mặc định "UNKNOWN / CORE") -> PZ chưa xác định (G4).
  for (const p of d.portfolio) {
    const h = (p as { hl?: { rank?: number; rrg?: number | null; pz?: { state: PzState; lane: string | null }; runner?: { sinceRet: number } | null; warnings?: string[] } }).hl;
    const st = h?.pz?.state ?? null;
    const node: LcNode = !h?.pz || st === "UNKNOWN" ? "HELD_NOPZ" : h.pz.lane === "RUNNER" ? "HELD_RUNNER" : "HELD_CORE";
    const flags: string[] = [];
    if (node === "HELD_RUNNER" && st) flags.push(PZ_VI_SHORT[st] ?? st);
    if (h?.rrg === -1) flags.push("Cảnh báo: ngành Suy yếu (−1)");
    if (h?.runner) flags.push(`Lãi ≥ 8% từ phiên khoá (${Math.round(h.runner.sinceRet * 100)}%)`);
    add({ ticker: p.ticker, node, rank: h?.rank ?? null, sectorKey: p.sectorKey ?? null, reason: node === "HELD_NOPZ" ? "Chưa tính được vị trí giá" : st ? PZ_VI_SHORT[st] ?? st : null, pz: st, flags });
  }
  // 2) Vừa ra trong phiên.
  for (const x of hl.changes.exits) add({ ticker: x.ticker, node: "EXITED", rank: x.hlRank, sectorKey: scBy.get(x.ticker)?.sectorKey ?? null, reason: x.reasonVi, pz: null });

  // Các mã chưa giữ: hàng chờ, chưa giao dịch được, ngành phản đối, Chờ nền, ứng viên.
  type Cand = { ticker: string; rank: number | null; cls: HlClassCode | null; rrg: number | null; sectorKey: string | null; why: string | null; pz: PzState | null; w?: PzWatchRow; inQueue?: string | null; ill?: string | null };
  const pool = new Map<string, Cand>();
  const put = (c: Cand) => { const o = pool.get(c.ticker); pool.set(c.ticker, o ? { ...o, ...Object.fromEntries(Object.entries(c).filter(([, v]) => v != null)) } as Cand : c); };
  // Lý do có giá trị cụ thể (vd "GTGD TB20 1,26 tỷ < 5 tỷ") khi có bảng điểm; không thì giữ nguyên lý do Gateway.
  const illWhy = (t: string, reasonVi: string) => (scBy.get(t) ? tradableWhy(scBy.get(t), rule) : null) ?? reasonVi.replace(/^Chưa giao dịch được:\s*/, "");
  for (const q of hl.queueIlliquid ?? []) put({ ticker: q.ticker, rank: q.hlRank, cls: q.cls, rrg: q.rrg, sectorKey: q.sectorKey, why: null, pz: q.pz?.state ?? null, ill: illWhy(q.ticker, q.reasonVi) });
  for (const q of hl.queue) {
    if (q.code === "illiquid") put({ ticker: q.ticker, rank: q.hlRank, cls: q.cls, rrg: q.rrg, sectorKey: q.sectorKey, why: null, pz: q.pz?.state ?? null, ill: illWhy(q.ticker, q.reasonVi) });
    else put({ ticker: q.ticker, rank: q.hlRank, cls: q.cls, rrg: q.rrg, sectorKey: q.sectorKey, why: null, pz: q.pz?.state ?? null, inQueue: q.reasonVi });
  }
  for (const a of hl.against) put({ ticker: a.ticker, rank: a.hlRank, cls: "T1_SECTOR_AGAINST", rrg: a.rrg, sectorKey: scBy.get(a.ticker)?.sectorKey ?? null, why: null, pz: null });
  for (const w of watchBy.values()) {
    const sc = scBy.get(w.ticker);
    const tw = w.tradableWhy !== undefined ? w.tradableWhy : sc ? tradableWhy(sc, rule) : null;
    put({ ticker: w.ticker, rank: w.hlRank, cls: w.cls, rrg: w.rrg ?? againstBy.get(w.ticker)?.rrg ?? sc?.rrgQuadrant ?? null, sectorKey: w.sectorKey, why: null, pz: w.pz.state, w, ill: tw });
  }
  for (const c of hl.candidates ?? []) put({ ticker: c.ticker, rank: c.hlRank, cls: c.cls, rrg: c.rrg, sectorKey: c.sectorKey, why: null, pz: null });

  const ordered = [...pool.values()].sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999));
  for (const c of ordered) {
    if (items.has(c.ticker)) {
      // Mã đang giữ / vừa ra mà cũng có ở danh sách khác -> nhãn phụ (không đổi trạng thái chính).
      const it = items.get(c.ticker)!;
      if (c.inQueue) it.flags.push("cũng ở: Hàng chờ");
      continue;
    }
    const w = c.w, days = daysOf(w), flags: string[] = [];
    const pzF = pzFlag(c.pz);
    if (days != null && days >= LONG_WATCH_DAYS) flags.push(`Theo dõi lâu ~${days} phiên`);
    // 3) Chưa giao dịch được (E1) — đứng trước mọi nhóm khác của mã chưa giữ.
    if (c.ill) {
      if (!HL_SEL(c.cls)) flags.push(c.cls === "T1_SECTOR_AGAINST" || c.cls === "T1_SECTOR_NA" ? `cũng: ${rrgVi(c.rrg)}` : c.cls === "NOT_T1" ? "cũng: rớt tầng 1" : "cũng: vắng bảng tín hiệu");
      if (pzF) flags.push(pzF);
      add({ ticker: c.ticker, node: "ILLIQUID", rank: c.rank, sectorKey: c.sectorKey, reason: c.ill, pz: c.pz, flags, watchDays: days });
      continue;
    }
    // 4) Ngoài Hợp lưu (E2, E4, E5): ngành −2 / −1 / 0 tách riêng; rớt tầng 1; vắng bảng.
    if (!HL_SEL(c.cls)) {
      if (pzF) flags.push(pzF);
      if (c.cls === "T1_SECTOR_AGAINST" || c.cls === "T1_SECTOR_NA") {
        add({ ticker: c.ticker, node: c.cls === "T1_SECTOR_NA" ? "SECTOR_NA" : sectorNode(c.rrg), rank: c.rank, sectorKey: c.sectorKey, reason: `Đạt tầng 1, ${rrgVi(c.rrg)}`, pz: c.pz, flags, watchDays: days });
      } else {
        const off = w?.offT1;
        const reason = c.cls == null || w?.inPanel === false ? "Vắng bảng tín hiệu phiên này" : `Rớt tầng 1${off != null && off > 0 ? ` (${off}/10 phiên liên tiếp)` : ""}`;
        add({ ticker: c.ticker, node: "OFF_HL", rank: c.rank, sectorKey: c.sectorKey, reason, pz: c.pz, flags, watchDays: days });
      }
      continue;
    }
    // 5) Hàng chờ chính thức (G2r) — trạng thái nóng của vị trí giá chỉ là nhãn phụ (cổng PZ đang tắt).
    if (c.inQueue) { if (pzF) flags.push(pzF); if (w) flags.push("cũng ở: Chờ nền"); add({ ticker: c.ticker, node: "QUEUE", rank: c.rank, sectorKey: c.sectorKey, reason: c.inQueue, pz: c.pz, flags, watchDays: days }); continue; }
    // 6) Chờ nền: Hợp lưu ∩ giao dịch được ∩ chưa giữ ∩ PZ Tăng nóng / Hạ nhiệt / Dựng nền mới.
    const wn = c.pz ? WAIT_NODE[c.pz] : undefined;
    if (w && wn) { add({ ticker: c.ticker, node: wn, rank: c.rank, sectorKey: c.sectorKey, reason: w.pz.reasonVi ?? null, pz: c.pz, flags, watchDays: days }); continue; }
    // 7) Ứng viên Hợp lưu ngoài hàng chờ.
    add({ ticker: c.ticker, node: "CANDIDATE", rank: c.rank, sectorKey: c.sectorKey, reason: c.pz ? PZ_VI_SHORT[c.pz] ?? null : null, pz: c.pz, flags, watchDays: days });
  }
  for (const k of Object.keys(byNode) as LcNode[]) byNode[k].sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999));

  // Tổng bị cắt (E8): tổng trước cắt (HL-C1) − số mã đã có trên sơ đồ.
  const raw = hl.countsRaw;
  const knownAgainst = new Set([...hl.against.map((a) => a.ticker), ...[...watchBy.values()].filter((w) => w.cls === "T1_SECTOR_AGAINST").map((w) => w.ticker)]);
  const knownNa = [...watchBy.values()].filter((w) => w.cls === "T1_SECTOR_NA").length;
  const hidden: LcHidden | null = raw ? {
    queue: Math.max(0, raw.queue - hl.queue.filter((q) => q.code !== "illiquid").length),
    illiquid: Math.max(0, raw.queueIlliquid - (hl.queueIlliquid ?? []).length),
    against: Math.max(0, raw.against - knownAgainst.size),
    sectorNa: Math.max(0, raw.sectorNa - knownNa),
    candidates: Math.max(0, raw.candidates - (hl.candidates ?? []).length),
  } : null;
  return {
    date: d.date, frozen: Boolean(hl.dataGuard?.frozen), frozenWhy: hl.dataGuard?.reasonsVi ?? [], items, byNode, hidden,
    ended: (hl.watchExits ?? []).filter((e) => e.date <= d.date), gaps: hl.pz?.gaps ?? [], liquiditySource,
  };
}

// ---------- loại cạnh (E9) ----------
export type TrTone = "enter" | "exit" | "good" | "bad" | "hot" | "cool" | "neutral" | "blocked";
export const TR_TONE_VI: Record<TrTone, string> = {
  enter: "Vào danh mục", exit: "Ra danh mục", good: "Về nền / vùng mua", bad: "Hỏng nền / hết hạn", hot: "Tăng nóng", cool: "Hạ nhiệt / dựng nền", neutral: "Hàng chờ", blocked: "Chưa giao dịch được",
};
export function transitionTone(t: Transition): TrTone {
  if (t.kind === "ENTER") return "enter";
  if (t.kind === "EXIT") return "exit";
  if (t.kind === "BLOCKED") return "blocked";
  if (t.kind === "QUEUE") return "neutral";
  const to = t.label.split("→").pop()?.trim() ?? "";
  if (/Hỏng nền/.test(to)) return "bad";
  if (/Tăng nóng/.test(to)) return "hot";
  if (/Hạ nhiệt|Dựng nền/.test(to)) return "cool";
  if (/Vùng mua|Trong nền/.test(to)) return "good";
  return "neutral";
}

// ---------- cạnh chu trình đo từ dữ liệu khoá (cho PR3) ----------
export type LcEdgeEnd = LcNode | "BASE" | "ENDED" | "START";
export interface LcEdge { key: string; from: LcEdgeEnd; to: LcEdgeEnd; n: number; tickers: string[]; tone: TrTone }
const pzEnd = (s: string | null, held: boolean): LcEdgeEnd => {
  if (!s || s === "UNKNOWN") return "START";
  // Mã đang giữ: Gateway xếp FAILED vào nhánh Chạy lãi (annotatePz) — không phải "kết thúc đợt chờ nền".
  if (held) return s === "EXTENDED" || s === "COOLING" || s === "REBASING" || s === "FAILED" ? "HELD_RUNNER" : "HELD_CORE";
  if (s === "FAILED") return "ENDED";
  return WAIT_NODE[s as PzState] ?? "BASE";
};
/**
 * Lượt chuyển đã quan sát trong `window` phiên gần nhất ĐẾN HẾT phiên `asOf` (không nhìn trước — G1).
 * Nguồn: nhật ký PZ (đã khoá) + hl-history (vào / ra / hàng chờ / chưa giao dịch được). Cạnh chưa phân bổ được thì không đoán.
 */
export function lifecycleEdges(sessions: HistSessionLite[] | null | undefined, log: WatchLogEntry[] | null | undefined, asOf: string, window = 20): { edges: LcEdge[]; from: string | null; sessions: number } {
  const dates = [...new Set([...(sessions ?? []).map((s) => s.date), ...(log ?? []).map((e) => e.date)])].filter((x) => x <= asOf).sort().slice(-window);
  const from = dates[0] ?? null;
  const m = new Map<string, LcEdge>();
  const bump = (a: LcEdgeEnd, b: LcEdgeEnd, t: string, tone: TrTone) => {
    if (a === b) return;
    const key = `${a}>${b}`; const e = m.get(key) ?? { key, from: a, to: b, n: 0, tickers: [], tone };
    e.n++; if (!e.tickers.includes(t)) e.tickers.push(t); m.set(key, e);
  };
  if (from) {
    for (const e of log ?? []) {
      if (e.date < from || e.date > asOf) continue;
      const a = pzEnd(e.from, Boolean(e.held)), b = pzEnd(e.to, Boolean(e.held));
      if (a === "START" || b === "START") continue; // bắt đầu theo dõi / dữ liệu nối lại: không phải cạnh của chu trình
      const tone: TrTone = b === "ENDED" ? "bad" : e.to === "EXTENDED" ? "hot" : e.to === "COOLING" || e.to === "REBASING" ? "cool" : b === "BASE" || b === "HELD_CORE" ? "good" : "neutral";
      bump(a, b, e.ticker, tone);
    }
    const ss = [...(sessions ?? [])].filter((s) => s.date <= asOf).sort((a, b) => a.date.localeCompare(b.date));
    let prevQ = new Set<string>(), prevI = new Set<string>();
    for (const s of ss) {
      const q = new Set((s.queue ?? []).filter((x) => x.code !== "illiquid").map((x) => x.t));
      const ill = new Set([...(s.ill ?? []), ...(s.queue ?? []).filter((x) => x.code === "illiquid").map((x) => x.t)]);
      if (s.date >= from) {
        for (const t of s.added) bump(prevQ.has(t) ? "QUEUE" : "CANDIDATE", "HELD_CORE", t, "enter");
        for (const x of s.exits) bump("HELD_CORE", "EXITED", x.t, "exit");
        for (const t of q) if (!prevQ.has(t) && !s.added.includes(t)) bump(prevI.has(t) ? "ILLIQUID" : "CANDIDATE", "QUEUE", t, "neutral");
      }
      if (s.queue || s.ill) { prevQ = q; prevI = ill; }
    }
  }
  return { edges: [...m.values()].sort((a, b) => b.n - a.n), from, sessions: dates.length };
}
