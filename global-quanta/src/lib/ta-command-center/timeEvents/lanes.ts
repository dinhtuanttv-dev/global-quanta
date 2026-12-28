// T-292 — vị trí nến của các mốc và bộ vẽ ba làn: quyền và tiền · kết quả kinh doanh · vào hàng. Vẽ bằng primitive của thư viện nên luôn dính theo nến khi kéo, phóng.
import type { IChartApi, IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesPrimitive, Logical, SeriesAttachedParameter, Time } from "lightweight-charts-v5";
import type { CanvasRenderingTarget2D } from "fancy-canvas";
import { inSpans, arrivalOf, OPEN_END } from "../../time-center/corpFacts";
import { day, entryTone, lastEntry, rightFrom, sessions, shift, gets, type EntryTone, type SessionCalendar, type TimeEvents } from "./model";

export type LaneTf = "D" | "W";
const monday = (d: string) => { const t = new Date(`${d}T00:00:00Z`), w = t.getUTCDay(); t.setUTCDate(t.getUTCDate() + (w === 0 ? -6 : 1 - w)); return t.toISOString().slice(0, 10); };
/** Ngày -> vị trí nến (nến cuối = n − 1). Tương lai nối tiếp theo phiên. Ngày không có nến (nghỉ, tạm ngừng) nằm giữa hai nến kề; trước nến đầu = null. */
export function positioner(dates: readonly string[], tf: LaneTf, cal: SessionCalendar): (d: string) => number | null {
  const n = dates.length, at = new Map(dates.map((d, i) => [d.slice(0, 10), i])), open = (d: string) => cal.isTradingDay(Date.parse(`${d}T00:00:00Z`) / 864e5);
  return (d) => {
    if (!n) return null;
    if (tf === "W") { const m = monday(d), last = monday(dates[n - 1]); if (m > last) return n - 1 + Math.round((Date.parse(m) - Date.parse(last)) / 6048e5); if (m < monday(dates[0])) return null; const hit = at.get(m); if (hit != null) return hit; }
    else { const hit = at.get(d); if (hit != null) return hit; }
    const last = dates[n - 1].slice(0, 10);
    if (d > last) return n - 1 + sessions(cal, last, d) + (open(d) ? 0 : 0.5);
    let lo = 0, hi = n - 1, k = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (dates[m].slice(0, 10) <= d) { k = m; lo = m + 1; } else hi = m - 1; }
    return k < 0 ? null : k + 0.5;
  };
}

export interface LaneRight { a: number; entry: number | null; entryHalted: boolean; cum: number; ex: number; pay: number | null; label: string; payLabel: string; active: boolean; conflict: boolean }
export interface LaneBand { a: number; b: number; mid: number; label: string; overdue: boolean }
export interface LaneScene {
  names: [string, string, string | null]; now: number; rights: LaneRight[]; bands: LaneBand[]; reported: number[]; halts: { a: number; b: number; label: string }[];
  cells: { p: number; tone: EntryTone }[]; bridge: { a: number; b: number; label: string } | null; held: { from: number; free: number; cum: number | null } | null;
  sel: number | null; ticks: { p: number; label: string }[]; message: string | null; /** Số nến cần chừa bên phải để thấy các mốc. */ room: number;
}

export function buildLanes(m: TimeEvents, dates: readonly string[], tf: LaneTf, o: { mode: "entry" | "hold"; sel: string | null; buy: string | null; compact: boolean }): LaneScene {
  const pos = positioner(dates, tf, m.cal), p0 = (d: string) => pos(d) ?? -1, now = pos(m.today) ?? dates.length - 1, daily = tf === "D";
  const base: LaneScene = { names: ["Quyền và tiền", "Kết quả kinh doanh", daily ? (o.mode === "hold" ? "Lô đang giữ" : "Nếu mua phiên này") : null], now, rights: [], bands: [], reported: [], halts: [], cells: [], bridge: null, held: null, sel: null, ticks: [], message: null, room: 0 };
  const oldest = dates[0]?.slice(0, 10) ?? m.today, next = m.rights.find((r) => r.ex > m.today) ?? null;
  if (m.missing.corp) base.message = m.missing.corp;
  else for (const r of m.rights) {
    if (r.ex < oldest) continue;
    const first = r.disclosed ? shift(m.cal, r.disclosed, 1) : null, entry = first && first < r.ex ? first : null;
    base.rights.push({ a: p0(r.disclosed ?? r.lastCum), entry: entry ? pos(entry) : null, entryHalted: Boolean(entry && inSpans(m.halts, entry)), cum: p0(r.lastCum), ex: p0(r.ex), pay: r.pay ? pos(r.pay) : null, active: r.ex > m.today, conflict: r.conflict,
      label: `${o.compact ? "" : "GDKHQ "}${day(r.ex)} · ${r.cash || !r.extra.length ? gets({ ...r, extra: [] }) : r.extra[0]}`, payLabel: r.pay && r.pay >= m.today ? `tiền về ${day(r.pay)}` : "" });
  }
  for (const e of m.earnings) if (e.reported) { const p = pos(e.reported); if (p != null) base.reported.push(p); } else base.bands.push({ a: p0(e.from), b: p0(e.to), mid: p0(e.expected), overdue: e.overdue, label: e.overdue ? "quá khoảng dự kiến, chưa công bố" : `≈ ${day(e.from)}–${day(e.to)}${o.compact ? "" : " ước tính"}` });
  for (const h of m.halts) if (h.to >= oldest) { const end = h.to === OPEN_END ? shift(m.cal, m.today, 5) : h.to; base.halts.push({ a: p0(h.from), b: p0(end), label: "tạm ngừng" }); }
  if (daily && !m.missing.corp) {
    const from = o.mode === "hold" ? o.buy : o.sel ?? m.next, v = from ? arrivalOf(m.cal, m.halts, from) : null, a = from ? pos(from) : null;
    if (o.mode === "entry") {
      const r = rightFrom(m, m.next), limit = r ? { r, last: lastEntry(m, r) } : undefined;
      for (let i = 0, d = m.next; i < 60; i++, d = shift(m.cal, d, 1)) base.cells.push({ p: p0(d), tone: entryTone(m, d, limit && d < limit.r.ex ? limit : undefined) });
    }
    if (v?.sellable && a != null) { const b = p0(v.sellable); base.bridge = { a, b, label: `${o.compact ? "bán từ " : "bán được từ "}${day(v.sellable)}` }; if (o.mode === "hold") base.held = { from: a, free: b, cum: next && v.sellable <= next.lastCum ? p0(next.lastCum) : null }; }
    if (o.sel && o.mode === "entry") base.sel = pos(o.sel);
  }
  // Nhãn ngày của phần tương lai: trục thời gian của thư viện chỉ có ngày tới nến cuối.
  const step = daily ? 5 : 4; for (let k = step; k <= 60; k += step) { const d = daily ? shift(m.cal, m.today, k) : new Date(Date.parse(m.today) + k * 6048e5).toISOString().slice(0, 10); base.ticks.push({ p: p0(d), label: day(d) }); }
  const last = dates.length - 1, far = [...base.rights.filter((r) => r.active).flatMap((r) => [r.ex + 6, r.pay ?? 0]), ...base.bands.map((b) => b.b)].map((p) => p - last + 2).filter((k) => k <= (daily ? 40 : 14));
  base.room = Math.max(daily ? 15 : 8, ...far); return base;
}

const C = { ink: "#f2f5f7", ink3: "#9aa5ae", lane: "rgba(255,255,255,0.035)", today: "#38bdf8", bar: "#8b98a5", hole: "#3a4550", cum: "#fbbf24", ex: "#f43f5e", pay: "#34d399", payText: "#6ee7b7", est: "#a78bfa", estText: "#c4b5fd", plate: "rgba(12,17,23,0.86)" };
const TONE: Record<EntryTone, string> = { ok: "rgba(56,189,248,0.36)", late: "rgba(251,191,36,0.36)", none: "rgba(255,255,255,0.08)", halt: "rgba(244,63,94,0.25)", unknown: "rgba(255,255,255,0.08)" };
const FONT = "500 11px Outfit, Inter, 'Segoe UI', sans-serif";

/** Đặt chữ trong một làn: thử lần lượt các vị trí, đụng chữ đã đặt hoặc tràn mép thì bỏ. Trả x trái đã đặt. */
export function placeText(taken: [number, number][], w: number, W: number, tries: readonly number[]): number | null {
  for (const x of tries) if (x >= 2 && x + w <= W - 2 && !taken.some(([a, b]) => x < b + 5 && x + w > a - 5)) { taken.push([x, x + w]); return x; }
  return null;
}
type Ctx = CanvasRenderingContext2D;
const box = (c: Ctx, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, Math.max(1, w), h, r); };
const dot = (c: Ctx, x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); };
const hatch = (c: Ctx, x: number, y: number, w: number, h: number) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.strokeStyle = "rgba(255,255,255,0.28)"; c.lineWidth = 1; c.beginPath(); for (let k = x - h; k < x + w; k += 5) { c.moveTo(k, y + h); c.lineTo(k + h, y); } c.stroke(); c.restore(); };

export function paintLanes(c: Ctx, W: number, H: number, s: LaneScene, xAt: (p: number) => number | null): void {
  const x = (p: number) => xAt(p) ?? -1e4, step = Math.max(1, x(s.now + 1) - x(s.now)), n = s.names[2] ? 3 : 2, foot = H >= n * 18 + 16 ? 14 : 0, gap = 3, h = Math.min(30, (H - foot - gap * n) / n);
  if (h < 11) return;
  const top = (i: number) => gap + i * (h + gap), mid = (i: number) => top(i) + h / 2, taken: [number, number][][] = [[], [], []];
  c.save(); c.font = FONT; c.textBaseline = "middle";
  const text = (i: number, t: string, color: string, tries: number[], bold = false) => { if (!t) return; c.font = bold ? FONT.replace("500", "600") : FONT; const w = c.measureText(t).width, at = placeText(taken[i], w, W, tries.map((k) => (k < 0 ? -k - w : k))); if (at == null) return; c.fillStyle = C.plate; c.fillRect(at - 3, mid(i) - 7, w + 6, 14); c.fillStyle = color; c.fillText(t, at, mid(i) + 0.5); };
  for (let i = 0; i < n; i++) { c.fillStyle = C.lane; c.fillRect(0, top(i), W, h); }
  for (const g of s.halts) { const a = x(g.a) - step / 2, w = Math.max(6, x(g.b) - x(g.a) + step); hatch(c, a, top(0), w, h); }
  // Làn 1: quyền và tiền
  if (s.message) text(0, s.message, C.cum, [W / 2 - c.measureText(s.message).width / 2]);
  const order = [...s.rights].sort((a, b) => Number(b.active) - Number(a.active) || b.ex - a.ex), y = mid(0);
  for (const r of [...order].reverse()) {
    c.globalAlpha = r.active ? 1 : 0.45; const a = x(r.a), cum = x(r.cum), ex = x(r.ex);
    if (ex > -50) {
      c.fillStyle = C.bar; c.fillRect(a, y - 2, Math.max(0, cum - a), 4);
      if (r.entry != null && r.entry < r.ex) { const e = x(r.entry), w = Math.max(4, Math.min(14, step - 2)); box(c, e - w / 2, y - 7, w, 14, 2); c.fillStyle = r.entryHalted ? C.hole : C.bar; c.fill(); if (r.entryHalted) { c.setLineDash([2, 2]); c.strokeStyle = C.bar; c.lineWidth = 1; c.stroke(); c.setLineDash([]); } }
      c.fillStyle = "#f8fafc"; dot(c, a, y, 4.5); c.fill();
      c.fillStyle = C.cum; c.beginPath(); c.moveTo(cum - 5, y - 9); c.lineTo(cum + 5, y - 9); c.lineTo(cum, y); c.fill();
      c.fillStyle = C.ex; c.fillRect(ex - 1.5, top(0) + 1, 3, h - 2);
      if (r.active) for (const [l, rr] of [[a - 5, cum + 5], [ex - 2, ex + 2]] as [number, number][]) taken[0].push([l, rr]);
    }
    if (r.pay != null) { const p = x(r.pay); if (p > -20 && p < W) { c.strokeStyle = C.pay; c.lineWidth = 2; dot(c, p, y, 4.5); c.stroke(); if (r.active || r.payLabel) taken[0].push([p - 6, p + 6]); } }
  }
  c.globalAlpha = 1;
  for (const r of order) if (r.active) text(0, r.conflict ? `${r.label} · lệch nguồn` : r.label, C.ink, [x(r.ex) + 8, -(x(r.a) - 11)], true);
  for (const r of order) if (r.payLabel && r.pay != null) { const p = x(r.pay); if (p <= W) text(0, r.payLabel, C.payText, [p + 12, -(p - 12)]); else text(0, `${r.payLabel} ›`, C.payText, [-(W - 4)]); }
  // Làn 2: kết quả kinh doanh
  for (const p of s.reported) { c.fillStyle = C.est; dot(c, x(p), mid(1), 4); c.fill(); }
  for (const b of s.bands) {
    const a = x(b.a) - step / 2, e = x(b.b) + step / 2;
    if (a > W - 8) { text(1, `KQKD ${b.label} ›`, C.estText, [-(W - 4)], true); continue; }
    box(c, a, mid(1) - 6, e - a, 12, 3); c.fillStyle = "rgba(167,139,250,0.14)"; c.fill(); c.setLineDash([4, 3]); c.strokeStyle = C.est; c.lineWidth = 1; c.stroke(); c.setLineDash([]);
    if (b.mid >= b.a) { const q = x(b.mid), r = mid(1); c.fillStyle = C.est; c.beginPath(); c.moveTo(q, r - 4); c.lineTo(q + 4, r); c.lineTo(q, r + 4); c.lineTo(q - 4, r); c.fill(); }
    taken[1].push([a, Math.min(W, e)]); text(1, b.label, C.estText, [-(a - 6), e + 6]);
  }
  // Làn 3: vào hàng / lô đang giữ
  if (n === 3) {
    const t = top(2) + 2, k = h - 4, g = step >= 5 ? 0.8 : 0;
    for (const q of s.cells) { const a = x(q.p); if (a > W + step) break; c.fillStyle = TONE[q.tone]; c.fillRect(a - step / 2 + g, t, step - 2 * g, k); }
    if (s.held) { const a = x(s.held.from) - step / 2, f = x(s.held.free) - step / 2; hatch(c, Math.max(0, a), t, Math.max(0, f - Math.max(0, a)), k); c.fillStyle = "rgba(56,189,248,0.16)"; c.fillRect(Math.max(0, f), t, W, k); if (s.held.cum != null) { const q = x(s.held.cum); c.fillStyle = C.cum; c.beginPath(); c.moveTo(q - 5, t); c.lineTo(q + 5, t); c.lineTo(q, t + 9); c.fill(); taken[2].push([q - 6, q + 6]); } }
    if (s.bridge) { const a = x(s.bridge.a), b = x(s.bridge.b), r = mid(2); c.strokeStyle = "#f8fafc"; c.lineWidth = 2; c.beginPath(); c.moveTo(a, r); c.lineTo(b, r); c.stroke(); c.fillStyle = "#0d1218"; dot(c, a, r, 3.5); c.fill(); c.stroke(); c.fillStyle = "#f8fafc"; dot(c, b, r, 4.5); c.fill(); taken[2].push([a - 5, b + 5]); text(2, s.bridge.label, C.ink, [b + 11, -(a - 11)], true); }
  }
  // Tên làn: chỉ khi khung đủ rộng và không đè mốc.
  if (W >= 560) for (let i = 0; i < n; i++) text(i, s.names[i] ?? "", C.ink3, [8]);
  if (foot) { const f = H - 7, right = x(s.now) + 30; let edge = right; c.font = FONT; c.fillStyle = C.ink3; for (const q of s.ticks) { const w = c.measureText(q.label).width, a = x(q.p) - w / 2; if (a < edge || a + w > W - 2) continue; c.fillText(q.label, a, f); edge = a + w + 14; } }
  c.restore();
}

/** Vạch "hôm nay" và phiên đang hỏi: vẽ trên cả pane giá lẫn pane làn. */
export function paintGuides(c: Ctx, W: number, H: number, s: LaneScene, xAt: (p: number) => number | null, label: boolean): void {
  const line = (p: number, color: string, dash: number[], t: string) => { const a = xAt(p); if (a == null || a < 0 || a > W) return; c.setLineDash(dash); c.strokeStyle = color; c.lineWidth = 1; c.beginPath(); c.moveTo(Math.round(a) + 0.5, 0); c.lineTo(Math.round(a) + 0.5, H); c.stroke(); c.setLineDash([]); if (label && t) { c.font = FONT; c.textBaseline = "bottom"; const w = c.measureText(t).width, tx = a + 5 + w > W ? a - 5 - w : a + 5; c.fillStyle = C.plate; c.fillRect(tx - 2, H - 17, w + 4, 14); c.fillStyle = color; c.fillText(t, tx, H - 4); } };
  c.save(); line(s.now, C.today, [5, 4], "hôm nay"); if (s.sel != null && s.sel !== s.now) line(s.sel, "rgba(248,250,252,0.65)", [], ""); c.restore();
}

class Prim implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null; private ask: (() => void) | null = null; private views: IPrimitivePaneView[];
  constructor(private get: () => LaneScene | null, lanes: boolean) {
    const r: IPrimitivePaneRenderer = { draw: (target: CanvasRenderingTarget2D) => target.useMediaCoordinateSpace(({ context: c, mediaSize: z }) => { const s = this.get(), ts = this.chart?.timeScale(); if (!s || !ts) return; const xAt = (p: number) => { const i = Math.floor(p), a = ts.logicalToCoordinate(i as Logical), f = p - i; if (a == null || !f) return a; const b = ts.logicalToCoordinate((i + 1) as Logical); return b == null ? a : a + (b - a) * f; }; if (lanes) paintLanes(c, z.width, z.height, s, xAt); paintGuides(c, z.width, z.height, s, xAt, !lanes); }) };
    this.views = [{ zOrder: () => (lanes ? "normal" : "bottom"), renderer: () => r }];
  }
  attached(p: SeriesAttachedParameter<Time>) { this.chart = p.chart as IChartApi; this.ask = p.requestUpdate; }
  detached() { this.chart = null; this.ask = null; }
  paneViews() { return this.views; }
  update() { this.ask?.(); }
}
export const lanePrimitives = (get: () => LaneScene | null) => ({ price: new Prim(get, false), lanes: new Prim(get, true) });
