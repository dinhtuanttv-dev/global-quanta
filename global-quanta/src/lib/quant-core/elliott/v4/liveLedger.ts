// Elliott Pro v4 · EW6 — ảnh chụp cách đếm hằng ngày, độ ổn định trên dữ liệu thật (M5 sống) và sổ kịch bản `ew-v4`.
//   Hàm thuần (đóng gói vào quantCore.mjs cho Gateway). Gateway: mỗi phiên sau đóng cửa chụp mô hình v4 của từng mã,
//   ghi kịch bản mới của sóng đang chạy ở bậc Tuần nhỏ nhất, chấm bằng nến SAU ngày ghi sổ (không nhìn trước).
import type { ElliottCandle } from "../elliottGet.js";
import type { Degree, Token } from "../eval/gold";
import { buildV4Model, type V4Model } from "./panelModel";

export const V4_LEDGER_VERSION = "ew-v4-ledger-1";
/** Cổng EW6 (đặt trước, docs/elliott-pro-v4/04): sổ ew-v4 khung Ngày không kém MT1 hiện tại 75,1% sau ≥ 60 kịch bản đã kết thúc. */
export const EW6_PREREG = { minClosed: 60, minHitRate: 0.751, note: "Đạt MT1 trước vô hiệu; nến cùng phiên chạm cả hai tính là vô hiệu." } as const;

export interface V4SnapRow { level: number; degree: Degree; frame: "Tuần" | "Ngày"; token: Token | null; text: string | null; dir: 1 | -1 | null; start: string; startPrice?: number; invalidation: number | null; target1: number | null }
export interface V4Snapshot {
  symbol: string;
  asOf: string;
  version: string;
  close: number;
  rows: V4SnapRow[];
  cards: { id: string; weight: number; text: string }[];
  guide: { ok: number; total: number } | null;
  nested: boolean;
}

/** Ảnh chụp gọn của mô hình (không chứa cây — vài trăm byte). */
export function v4Snapshot(symbol: string, m: V4Model, close: number): V4Snapshot {
  return {
    symbol, asOf: m.asOf, version: m.version, close,
    rows: m.rows.map((r) => {
      const last = r.node.children[r.node.children.length - 1];
      return { level: r.level, degree: r.degree, frame: r.frame, token: r.current?.token ?? null, text: r.current?.text ?? null, dir: r.current?.dir ?? null,
        start: String(last?.start.time ?? r.node.start.time).slice(0, 10), startPrice: last?.start.price ?? r.node.start.price, invalidation: r.invalidation?.price ?? null, target1: r.targets[0]?.price ?? null };
    }),
    cards: m.cards.map((c) => ({ id: c.id, weight: Math.round(c.weight * 1000) / 1000, text: c.text })),
    guide: m.guide ? { ok: m.guide.ok, total: m.guide.total } : null,
    nested: m.nested,
  };
}

/** Chụp từ chuỗi Ngày (lịch sử dài). */
export function snapshotFromDaily(symbol: string, daily: ElliottCandle[]): V4Snapshot | null {
  const m = buildV4Model(daily);
  return m ? v4Snapshot(symbol, m, daily[daily.length - 1].close) : null;
}

const NEXT: Partial<Record<Token, Token>> = { "1": "2", "2": "3", "3": "4", "4": "5", A: "B", B: "C", C: "D", D: "E", W: "X", X: "Y" };

/**
 * Độ ổn định thật (M5 sống): giữa hai ảnh chụp liên tiếp, ở mỗi bậc Tuần có ở ảnh trước:
 *   - cùng điểm bắt đầu mà đổi nhãn -> lật; mất bậc -> lật;
 *   - điểm bắt đầu mới: tự nhiên nếu là sóng kế tiếp (1→2, A→B…) hoặc bắt đầu SAU điểm cũ; lùi về trước -> lật.
 * Trả số lần lật / 20 cặp ảnh (cộng mọi bậc Tuần), như M5 trong mẫu.
 */
export function liveStability(snaps: V4Snapshot[]): { pairs: number; flips: number; per20: number | null } {
  const s = [...snaps].sort((a, b) => (a.asOf < b.asOf ? -1 : 1));
  let flips = 0, pairs = 0;
  for (let k = 1; k < s.length; k++) {
    if (s[k].asOf === s[k - 1].asOf) continue;
    pairs++;
    for (const a of s[k - 1].rows.filter((r) => r.frame === "Tuần")) {
      const b = s[k].rows.find((r) => r.degree === a.degree);
      if (!b) { flips++; continue; }
      if (b.start === a.start) { if (b.token !== a.token) flips++; continue; }
      const natural = (a.token && NEXT[a.token] === b.token) || b.start > a.start;
      if (!natural) flips++;
    }
  }
  return { pairs, flips, per20: pairs ? Math.round((flips / pairs) * 20 * 1000) / 1000 : null };
}

export interface V4Scenario { id: string; symbol: string; loggedAt: string; degree: Degree; token: Token; text: string; dir: 1 | -1; start: string; entry: number; target1: number; invalidation: number }

/**
 * Kịch bản của ảnh chụp: sóng đang chạy ở bậc Tuần NHỎ nhất có mục tiêu phía trước. Mức dừng = mức vô hiệu của cách đếm nếu nó nằm
 * phía ngược mục tiêu; nếu không (VD sóng B đi lên: vô hiệu là vượt gốc A, cùng phía mục tiêu) thì dùng điểm bắt đầu của sóng đang chạy
 * (thủng điểm này = sóng trước còn kéo dài, cách đếm hiện tại sai). Null nếu mục tiêu và mức dừng không ở hai phía giá ghi sổ.
 */
export function scenarioOf(s: V4Snapshot): V4Scenario | null {
  const r = [...s.rows].reverse().find((x) => x.frame === "Tuần" && x.token && x.dir && x.target1 != null && (x.invalidation != null || x.startPrice != null));
  if (!r) return null;
  const up = r.dir! > 0;
  const opposite = (p: number | null | undefined) => p != null && (up ? p < s.close : p > s.close);
  const stop = opposite(r.invalidation) ? r.invalidation! : opposite(r.startPrice) ? r.startPrice! : null;
  if (stop == null || !(up ? r.target1! > s.close : r.target1! < s.close)) return null;
  return { id: `${s.symbol}|${V4_LEDGER_VERSION}|${r.degree}|${r.start}|${r.token}`, symbol: s.symbol, loggedAt: s.asOf, degree: r.degree, token: r.token!, text: r.text ?? "",
    dir: r.dir!, start: r.start, entry: s.close, target1: r.target1!, invalidation: stop };
}

/** Bỏ qua chênh lệch do làm tròn giá (r4) khi so cơ sở giá; sự kiện quyền thật (cổ tức tiền ≥ 0,2%, chia tách…) vượt ngưỡng này. */
export const ADJ_TOLERANCE = 0.002;

/**
 * Hệ số đưa giá đã lưu của kịch bản về CƠ SỞ GIÁ của chuỗi nến hiện tại (T-003 #2, 04/12/2026).
 * Cổ phiếu dùng giá điều chỉnh: sau sự kiện quyền Gateway dựng lại cả chuỗi, các nến cũ đổi giá nhưng kịch bản vẫn giữ giá lúc ghi sổ.
 * k = giá đóng cửa của nến ngày ghi sổ (nến cuối ≤ loggedAt) trong chuỗi hiện tại / entry. Không có nến / giá đóng cửa -> 1.
 */
export function basisFactor(sc: V4Scenario, bars: { date: string; close?: number }[]): number {
  let ref: number | undefined;
  for (const b of bars) { if (b.date > sc.loggedAt) break; ref = b.close; }
  if (!(ref != null && Number.isFinite(ref) && ref > 0 && sc.entry > 0)) return 1;
  const k = ref / sc.entry;
  return Math.abs(k - 1) < ADJ_TOLERANCE ? 1 : k;
}

/**
 * Kết quả chỉ bằng nến SAU ngày ghi sổ: "hit" đạt MT1 trước vô hiệu; "miss" vô hiệu trước (cùng nến chạm cả hai = miss); null = chưa xong.
 * MT1 và mức dừng được nhân với basisFactor để cùng cơ sở giá với nến (nến phải sắp ngày tăng dần, như elliottHistory trả về).
 * `adj` chỉ có khi đã quy đổi cơ sở giá (≠ 1).
 */
export function outcomeOf(sc: V4Scenario, bars: { date: string; high: number; low: number; close?: number }[]): { outcome: "hit" | "miss" | null; at: string | null; adj?: number } {
  const k = basisFactor(sc, bars);
  const target = sc.target1 * k, stop = sc.invalidation * k;
  const tag = k === 1 ? {} : { adj: Math.round(k * 1e6) / 1e6 };
  for (const b of bars) {
    if (b.date <= sc.loggedAt) continue;
    const hitT = sc.dir > 0 ? b.high >= target : b.low <= target;
    const hitI = sc.dir > 0 ? b.low <= stop : b.high >= stop;
    if (hitI) return { outcome: "miss", at: b.date, ...tag };
    if (hitT) return { outcome: "hit", at: b.date, ...tag };
  }
  return { outcome: null, at: null, ...tag };
}

/** Tóm tắt sổ theo cổng EW6 (chỉ "hit"/"miss" là đã kết thúc). */
export function scoreV4Ledger(rows: { outcome: "hit" | "miss" | null }[]) {
  const closed = rows.filter((r) => r.outcome === "hit" || r.outcome === "miss");
  const hits = closed.filter((r) => r.outcome === "hit").length;
  const hitRate = closed.length ? hits / closed.length : null;
  const verdict = closed.length < EW6_PREREG.minClosed ? "chưa đủ mẫu" : hitRate! >= EW6_PREREG.minHitRate ? "ĐẠT" : "KHÔNG ĐẠT";
  return { total: rows.length, closed: closed.length, hits, hitRate, verdict, prereg: EW6_PREREG };
}

/**
 * So cách đếm tay với cách đếm của máy (thẻ "Của tôi"): mỗi điểm tay có nhãn (1…5, A…C) được so với các nhãn máy trong ±tolDays ngày
 * ở MỌI bậc; khớp nếu cùng ký hiệu. Trả số điểm khớp / số điểm có nhãn (bỏ điểm gốc "0").
 */
export function compareManual(points: { date: string; label: string }[], machine: { time: string; token: Token; degree?: string }[], tolDays = 5, /** EW-57: chỉ so với sóng cùng bậc. */ degree: string | null = null): { matched: number; total: number } {
  const day = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`) / 86_400_000;
  let matched = 0, total = 0;
  for (const p of points) {
    const t = p.label.trim().toUpperCase();
    if (!t || t === "0") continue;
    total++;
    if (machine.some((m) => m.token === t && (!degree || m.degree === degree) && Math.abs(day(m.time) - day(p.date)) <= tolDays)) matched++;
  }
  return { matched, total };
}
