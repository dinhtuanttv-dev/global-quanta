// T-097 (20/12/2026) — bản vẽ RIÊNG cho cây Elliott v4 (ew-v4.2): Fibonacci theo mục tiêu v4, kênh, bậc nhỏ, kịch bản minh hoạ.
// Mọi thứ lấy từ CÙNG cây v4 (V4Model) — không dùng engine sách (GET). Mặc định TẮT (opts rỗng = hành vi cũ của lớp v4).
// MÔ TẢ, chưa kiểm định: EW-r1 KHÔNG ĐẠT; kênh/kịch bản chỉ là hình học minh hoạ, không phải tín hiệu.
import type { V4Model, V4Row } from "../../quant-core/elliott/v4/panelModel";
import type { TreePivot, WaveNode } from "../../quant-core/elliott/v3/waveTree";
import type { OhlcvBar } from "../types";
import { GQ_COLORS, rgba, type SceneItem } from "./scene";
import { barDateAt } from "./elliottV4Scene";

export interface V4Opts { fib: boolean; channel: boolean; sub: boolean; proj: boolean; /** EW-59: tắt hẳn đường nối sóng, chỉ giữ nhãn (cờ elliottClear) */ noLine?: boolean }
export type V4OptKey = Exclude<keyof V4Opts, "noLine">;
export const V4_OPTS_OFF: V4Opts = { fib: false, channel: false, sub: false, proj: false };
export const V4_OPTS_KEY = "gq:elliott:v4opts";
export const V4_OPT_LABEL: Record<V4OptKey, string> = { fib: "Fibonacci", channel: "Kênh & mốc", sub: "Bậc nhỏ", proj: "Kịch bản" };
export const V4_OPT_TITLE: Record<V4OptKey, string> = {
  fib: "Các mức mục tiêu Fibonacci của sóng đang chạy (Tuần và Ngày), kèm tỉ lệ sách",
  channel: "Kênh Base / Final / Corrective từ các đỉnh-đáy của cây v4 và điểm kích hoạt (nến ĐÓNG CỬA phá kênh)",
  sub: "Nhãn sóng con bậc nhỏ bên trong sóng đang chạy",
  proj: "Đường kịch bản minh hoạ tới mục tiêu gần nhất (thời gian ước theo độ dài sóng cùng chiều trước đó)",
};
export const V4_OPTS_ANY = (o: V4Opts) => o.fib || o.channel || o.sub || o.proj;
export function parseV4Opts(raw: string | null): V4Opts {
  try { const j = JSON.parse(raw ?? "{}") as Partial<V4Opts>; return { fib: j.fib === true, channel: j.channel === true, sub: j.sub === true, proj: j.proj === true, ...(j.noLine === true ? { noLine: true } : {}) }; } catch { return V4_OPTS_OFF; }
}

const fmt = (v: number) => Math.round(v).toLocaleString("vi-VN");
const isStruct = (n: WaveNode) => n.kind === "motive" || n.kind === "corrective";
const SKIP_CHANNEL = new Set(["LD", "ED", "TR", "RTR", "ETR"]); // nêm / tam giác: kênh song song không có nghĩa
const day = (t: unknown) => String(t).slice(0, 10);
const pts = (n: WaveNode): TreePivot[] => [n.children[0].start, ...n.children.map((c) => c.end)];

/** Hệ số đổi đơn vị giá từ lịch sử dài (nghìn đồng) sang biểu đồ: so giá đóng cửa cuối hai nguồn, chỉ nhận 1 / 10 / 100 / 1000 (±25%). null = không khớp -> KHÔNG vẽ (không vẽ sai chỗ). */
export function v4PriceUnit(historyClose: number | null | undefined, chartClose: number | null | undefined): number | null {
  if (!historyClose || !chartClose || !(historyClose > 0) || !(chartClose > 0)) return null;
  const r = chartClose / historyClose;
  for (const u of [1, 1000, 10, 100]) if (Math.abs(r / u - 1) < 0.25) return u;
  return null;
}

/**
 * Mô hình v4 với mọi mức giá HIỂN THỊ đổi sang đơn vị biểu đồ (đồng). Lịch sử dài tính bằng nghìn đồng, nên thiếu bước này thì khoảng cách
 * tới giá ra −99,9% và cảnh báo đặt sai mức 1.000 lần. `rows[].node` giữ nguyên đơn vị gốc (chỉ dùng để đọc luật, không in giá).
 */
export function scaleV4Model(m: V4Model, px: number): V4Model {
  if (px === 1) return m;
  const lv = <X extends { price: number } | null>(x: X): X => (x ? { ...x, price: Math.round(x.price * px * 100) / 100 } : x);
  return { ...m, rows: m.rows.map((r) => ({ ...r, invalidation: lv(r.invalidation), targets: r.targets.map(lv) })),
    cards: m.cards.map((c) => ({ ...c, invalidation: lv(c.invalidation) })), labels: m.labels.map(lv) };
}

/** Chỉ số nến cuối có ngày ≤ date (−1 nếu trước nến đầu). */
export function barIndexAt(bars: OhlcvBar[], date: string): number {
  let lo = 0, hi = bars.length - 1, hit = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (bars[m].date <= date) { hit = m; lo = m + 1; } else hi = m - 1; }
  return hit;
}

/** Chỉ số (có thể ÂM) của một ngày: trong khung nến = chỉ số thật; trước nến đầu = ngoại suy theo mật độ nến/ngày của khung đang xem.
 *  Dùng để kênh của sóng bắt đầu trước cửa sổ nến vẫn vẽ đúng độ dốc (đường được cắt ở mép trái, không bỏ cả kênh). */
export function barPosAt(bars: OhlcvBar[], date: string): number {
  const i = barIndexAt(bars, date);
  if (i >= 0) return i;
  const span = (Date.parse(bars[bars.length - 1].date) - Date.parse(bars[0].date)) / 86_400_000;
  if (!(span > 0)) return -1;
  return -((Date.parse(bars[0].date) - Date.parse(date)) / 86_400_000) * ((bars.length - 1) / span);
}

/** Hàng đang chạy sâu nhất của mỗi khung (Tuần, Ngày): nơi sóng con hiện hành nằm. */
export function focusRows(m: V4Model): V4Row[] {
  const out: V4Row[] = [];
  for (const frame of ["Tuần", "Ngày"] as const) {
    const r = [...m.rows].reverse().find((x) => x.frame === frame && x.current);
    if (r) out.push(r);
  }
  return out;
}

/** Fibonacci: mỗi mục tiêu của hàng đang chạy là một đường ngang có nhãn tỉ lệ sách (đã lọc: còn ở phía trước giá). */
export function v4FibItems(m: V4Model, bars: OhlcvBar[], px = 1): SceneItem[] {
  const out: SceneItem[] = []; const first = bars[0].date;
  for (const r of focusRows(m)) for (const t of r.targets) {
    const from = barDateAt(bars, day(r.node.children[r.node.children.length - 1].start.time)) ?? first;
    out.push({ kind: "hline", t1: from, t2: null, price: t.price * px, color: rgba(GQ_COLORS.cyan, 0.55), dash: [1, 4], width: 1,
      label: { text: `${r.frame === "Tuần" ? "T" : "N"} · ${t.label} · ${fmt(t.price * px)}`, color: GQ_COLORS.cyan, priority: 60 } });
  }
  return out.slice(0, 8);
}

/** Một kênh: đường chính qua hai điểm cùng loại + đường song song qua điểm giữa; kích hoạt = nến ĐÓNG CỬA đầu tiên vượt. */
function channelFor(px: number, bars: OhlcvBar[], a: TreePivot, b: TreePivot, mid: TreePivot, trigFrom: TreePivot, dir: 1 | -1, trigOn: "parallel" | "main", label: string, color: string, note: string): SceneItem[] {
  const ia = barPosAt(bars, day(a.time)), ib = barPosAt(bars, day(b.time)), im = barPosAt(bars, day(mid.time));
  if (!Number.isFinite(ia + ib + im) || ib <= ia) return [];
  const slope = ((b.price - a.price) * px) / (ib - ia);
  const main = (i: number) => a.price * px + slope * (i - ia);
  const par = (i: number) => mid.price * px + slope * (i - im);
  const last = bars.length - 1;
  const out: SceneItem[] = [];
  const i0 = Math.max(0, Math.ceil(ia)); // cắt ở mép trái cửa sổ nến
  for (const fn of [main, par])
    out.push({ kind: "segment", a: { t: bars[i0].date, price: fn(i0) }, b: { t: bars[last].date, price: fn(last) }, color: rgba(color, 0.55), width: 1, dash: [4, 3] });
  out.push({ kind: "text", t: bars[i0].date, price: par(i0), dy: -6, label: { text: label, color, priority: 58 } });
  const line = trigOn === "parallel" ? par : main;
  for (let i = Math.max(0, Math.floor(Math.max(ib, barPosAt(bars, day(trigFrom.time))))) + 1; i <= last; i++)
    if (dir * (bars[i].close - line(i)) > 0) { out.push({ kind: "ring", t: bars[i].date, price: bars[i].close, color, r: 5, label: { text: note, color, priority: 62 } }); break; }
  return out;
}

/** Kênh Base (0–2 ∥ qua 1) và Final (2–4 ∥ qua 3) của sóng đẩy; Corrective (đầu–B ∥ qua A) của sóng điều chỉnh. */
export function v4ChannelItems(m: V4Model, bars: OhlcvBar[], px = 1): SceneItem[] {
  const out: SceneItem[] = [];
  for (const r of focusRows(m)) {
    const n = r.node; if (!isStruct(n) || (n.pattern && SKIP_CHANNEL.has(n.pattern)) || !n.children.length) continue;
    const P = pts(n), d = n.children[0].dir;
    const tag = r.frame === "Tuần" ? "T" : "N";
    if (n.kind === "motive") {
      if (P.length >= 3) out.push(...channelFor(px, bars, P[0], P[2], P[1], P[2], d, "parallel", `${tag} · Base Channel`, GQ_COLORS.cyan, "kích hoạt (đóng cửa vượt kênh)"));
      if (P.length >= 5) out.push(...channelFor(px, bars, P[2], P[4], P[3], P[4], (-d) as 1 | -1, "main", `${tag} · Final Channel`, GQ_COLORS.amber, "phá kênh (đóng cửa)"));
    } else if (P.length >= 3) out.push(...channelFor(px, bars, P[0], P[2], P[1], P[2], (-d) as 1 | -1, "main", `${tag} · Corrective Channel`, GQ_COLORS.uv, "phá kênh (đóng cửa)"));
  }
  return out;
}

/** Bậc nhỏ: nhãn của các bậc DƯỚI ba bậc mặc định, chỉ trong sóng đang chạy (từ điểm đầu sóng con hiện hành). */
export function v4SubItems(m: V4Model, bars: OhlcvBar[], shownLevels: number[], px = 1): SceneItem[] {
  const rows = focusRows(m); if (!rows.length) return [];
  const top = rows[0];
  const from = day(top.node.children[top.node.children.length - 1].start.time);
  const sub = m.labels.filter((l) => l.time >= from && l.time >= bars[0].date && !shownLevels.includes(l.level));
  const out: SceneItem[] = [];
  for (const l of sub.slice(-30)) {
    const t = barDateAt(bars, l.time); if (!t) continue;
    out.push({ kind: "text", t, price: l.price * px, dy: (l.type === "H" ? -1 : 1) * 12, label: { text: l.text, color: GQ_COLORS.text2, priority: 40 } });
  }
  return out;
}

/** Kịch bản minh hoạ: từ giá đóng cửa cuối tới mục tiêu gần nhất của sóng đang chạy; thời gian = độ dài sóng cùng chiều trước đó. */
export function v4ProjItems(m: V4Model, bars: OhlcvBar[], px = 1): SceneItem[] {
  const out: SceneItem[] = []; const last = bars[bars.length - 1];
  if (bars.length < 3) return out;
  const msPerBar = (Date.parse(last.date) - Date.parse(bars[0].date)) / (bars.length - 1);
  if (!(msPerBar > 0)) return out;
  for (const r of focusRows(m)) {
    if (!r.current || !r.targets.length) continue;
    const k = r.node.children.length - 1;
    const ref = r.node.children[k - 2] ?? r.node.children[0];
    const days = (Date.parse(day(ref.end.time)) - Date.parse(day(ref.start.time))) / 86_400_000;
    const steps = Math.max(2, Math.min(120, Math.round((days * 86_400_000) / msPerBar)));
    const tgt = [...r.targets].sort((a, b) => Math.abs(a.price * px - last.close) - Math.abs(b.price * px - last.close))[0];
    const col = r.frame === "Tuần" ? rgba(GQ_COLORS.amber, 0.9) : rgba(GQ_COLORS.text2, 0.85);
    out.push({ kind: "future", from: last.date, points: [{ k: 0, price: last.close }, { k: steps, price: tgt.price * px }], color: col, width: 1.5, dash: [6, 3], arrow: true,
      label: { text: `(minh hoạ ${r.frame === "Tuần" ? "T" : "N"}) ${r.current.text} → ${fmt(tgt.price * px)}`, color: col, priority: 61 } });
  }
  return out;
}
