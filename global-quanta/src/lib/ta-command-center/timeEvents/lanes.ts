// T-292 — vị trí nến của các mốc và bộ vẽ ba làn: quyền và tiền · kết quả kinh doanh · vào hàng. Vẽ bằng primitive của thư viện nên luôn dính theo nến khi kéo, phóng.
import type { AutoscaleInfo, IChartApi, ISeriesApi, IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesPrimitive, Logical, SeriesAttachedParameter, Time } from "lightweight-charts-v5";
import type { CanvasRenderingTarget2D } from "fancy-canvas";
import { inSpans, arrivalOf, OPEN_END } from "../../time-center/corpFacts";
import type { SeasonCell, TetBreak } from "./season";
import { shareBars, type Issue, type ShareBar } from "./shares";
import type { Rail } from "./plan";
import { cashShare, day, entryTone, lastEntry, rightFrom, sessions, shift, gets, type EntryTone, type SessionCalendar, type TimeEvents } from "./model";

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

export interface LaneRight { a: number; entry: number | null; entryHalted: boolean; cum: number; ex: number; pay: number | null; label: string; payLabel: string; active: boolean; conflict: boolean; /** T-312: cổ tức tiền dưới 5%, chữ xám. */ dim?: boolean; /** T-314: phần mới một nguồn, chữ xám nối sau nhãn. */ ask?: string; one?: boolean }
export interface LaneBand { a: number; b: number; mid: number; label: string; overdue: boolean }
export interface LaneScene {
  names: [string, string, string | null]; now: number; rights: LaneRight[]; bands: LaneBand[]; reported: number[]; halts: { a: number; b: number; label: string }[];
  cells: { p: number; tone: EntryTone }[]; bridge: { a: number; b: number; label: string } | null; held: { from: number; free: number; cum: number | null } | null;
  sel: number | null; ticks: { p: number; label: string }[]; message: string | null; /** Số nến cần chừa bên phải để thấy các mốc. */ room: number;
  /** T-293: dải bối cảnh ngành. */ sector: { label: string; segs: { a: number; b: number; kind: "buy" | "avoid" | "none" }[] } | null;
  /** T-297: ô mùa vụ theo tháng, thay chỗ dải ngành. */ season: { a: number; b: number; texts: string[]; future: boolean }[] | null; /** Kỳ nghỉ Tết sắp tới. */ tet: { p: number; label: string; far: string } | null;
  /** T-294: khung vùng giá THĂM DÒ trên pane giá. */ zone: { a: number; b: number; from: number; lo: number; hi: number; pivot: number; stop: number } | null;
  /** T-301: phiên đang hỏi là phiên đã ghim; `lines` = có vẽ vạch hôm nay, ghim, Tết không. */ pinned: boolean; lines: boolean;
  /** T-302: cổ phiếu mới của các đợt phát hành. */ shares: ShareBar[]; /** T-303: ray Timeline. */ rail: { a: number; b: number; exit: number | null; label: string; short: string; proven: boolean } | null;
  /** T-306 (cờ taTimeOnchart): bảng màu mới và chỗ cho câu trên chart. null = vẽ y như trước. */ v2: { /** Mép phải của câu ở hàng ngày. */ clear: number; okLabel: string; /** T-312: nhãn chỉ gắn với các ô trước đợt quyền này. */ okTo?: number; stop: { from: number; v: number; /** T-312: mức sai cũ, không còn so được. */ old?: boolean } | null } | null; /** T-312: kho lịch quyền quá lâu chưa nạp. */ stale?: boolean; /** T-314: nhãn cảnh báo / kiểm soát. */ status?: string;
}
export interface LaneExtras { v2?: { clear: number; stop: number | null; old?: boolean } | null; /** T-312: giá đóng cửa mới nhất. */ price?: number | null; stale?: boolean; lines?: boolean; issues?: readonly Issue[] | null; rail?: Rail | null;  sector?: { name: string; state?: string | null; asOf: string; zones: readonly { kind: "buy" | "avoid"; from: string; to: string | null }[] } | null; zone?: { lo: number; hi: number; pivot: number; stop: number } | null; season?: readonly SeasonCell[] | null; tet?: TetBreak | null }

export function buildLanes(m: TimeEvents, dates: readonly string[], tf: LaneTf, o: { mode: "entry" | "hold"; sel: string | null; buy: string | null; compact: boolean; pinned?: boolean }, extra: LaneExtras = {}): LaneScene {
  const pos = positioner(dates, tf, m.cal), p0 = (d: string) => pos(d) ?? -1, now = pos(m.today) ?? dates.length - 1, daily = tf === "D";
  const base: LaneScene = { names: ["Quyền và tiền", "Kết quả kinh doanh", daily ? (o.mode === "hold" ? "Lô đang giữ" : "Nếu mua phiên này") : null], now, rights: [], bands: [], reported: [], halts: [], cells: [], bridge: null, held: null, sel: null, ticks: [], message: null, room: 0, sector: null, zone: null, season: null, tet: null, pinned: false, lines: extra.lines !== false, shares: [], rail: null, v2: extra.v2 ? { clear: extra.v2.clear, okLabel: "", stop: o.mode === "hold" && o.buy && extra.v2.stop ? { from: p0(o.buy), v: extra.v2.stop, ...(extra.v2.old ? { old: true } : {}) } : null } : null };
  if (m.fix && extra.stale && !m.missing.corp) { base.stale = true; base.names[0] = STALE; }
  if (m.status?.length && !m.missing.corp) base.status = m.status[0].short;
  const oldest = dates[0]?.slice(0, 10) ?? m.today, next = m.rights.find((r) => r.ex > m.today) ?? null;
  if (m.missing.corp) base.message = m.missing.corp;
  else for (const r of m.rights) {
    if (r.ex < oldest) continue;
    const first = r.disclosed ? shift(m.cal, r.disclosed, 1) : null, entry = first && first < r.ex ? first : null;
    const pc = cashShare(m, r, extra.price), tail = !r.extra.length ? "" : !o.compact ? ` và ${r.extra.join(" và ")}` : ` + ${[...new Set(r.extra.map((x) => (x.startsWith("quyền mua") ? "quyền mua" : "cổ phiếu")))].join(" + ")}`;
    const ask = r.one ? "mới CafeF ghi" : r.ask ? r.ask.map((x) => `${x.startsWith("quyền mua") && o.compact ? "quyền mua" : x} ?`).join(" · ") : "";
    base.rights.push({ ...(pc?.small || r.one ? { dim: true } : {}), ...(ask ? { ask } : {}), ...(r.one ? { one: true } : {}), a: p0(r.disclosed ?? r.lastCum), entry: entry ? pos(entry) : null, entryHalted: Boolean(entry && inSpans(m.halts, entry)), cum: p0(r.lastCum), ex: p0(r.ex), pay: r.pay ? pos(r.pay) : null, active: r.ex > m.today, conflict: r.conflict,
      label: r.ask && o.compact && !r.cash ? `${day(r.ex)} · ${r.extra.map((x) => x.replace(/^cổ (tức cổ phiếu|phiếu thưởng) /, "+")).join(" · ")}` : m.fix && r.cash ? `${o.compact ? "" : "GDKHQ "}${day(r.ex)} · ${gets({ ...r, extra: [] })}${pc ? ` · ${pc.text}` : ""}${tail}` : `${o.compact ? "" : "GDKHQ "}${day(r.ex)} · ${r.cash && r.extra.length && o.compact ? `${gets({ ...r, extra: [] })} + cổ phiếu` : gets(r)}`, payLabel: r.pay && r.pay >= m.today ? `tiền về ${day(r.pay)}` : "" });
  }
  for (const e of m.earnings) if (e.reported) { const p = pos(e.reported); if (p != null) base.reported.push(p); } else base.bands.push({ a: p0(e.from), b: p0(e.to), mid: p0(e.expected), overdue: e.overdue, label: e.overdue ? "quá khoảng dự kiến, chưa công bố" : `≈ ${day(e.from)}–${day(e.to)}${o.compact ? "" : " ước tính"}` });
  for (const h of m.halts) if (h.to >= oldest) { const end = h.to === OPEN_END ? shift(m.cal, m.today, 5) : h.to; base.halts.push({ a: p0(h.from), b: p0(end), label: "tạm ngừng" }); }
  if (daily && !m.missing.corp) {
    const from = o.mode === "hold" ? o.buy : o.sel ?? m.next, v = from ? arrivalOf(m.cal, m.halts, from) : null, a = from ? pos(from) : null;
    if (o.mode === "entry") {
      const r = rightFrom(m, m.next), limit = r ? { r, last: lastEntry(m, r) } : undefined;
      for (let i = 0, d = m.next; i < 60; i++, d = shift(m.cal, d, 1)) base.cells.push({ p: p0(d), tone: entryTone(m, d, limit && d < limit.r.ex ? limit : undefined) });
      if (m.fix && base.v2) {
        // Đợt đầu tiên còn hạn mua: đợt gần hơn đã hết hạn thì nhãn của nó không được đứng cạnh ô xanh của đợt sau.
        for (const q of m.exit ? [] : m.rights) { const z = q.ex > m.next && !q.conflict ? lastEntry(m, q) : null; if (z && z >= m.next) { base.v2.okLabel = `${o.compact ? "" : "còn "}kịp tới ${day(z)}`; base.v2.okTo = p0(q.ex); break; } }
      } else if (base.v2 && limit?.last && !limit.r.conflict) base.v2.okLabel = `${o.compact ? "" : "còn "}kịp tới ${day(limit.last)}`;
    }
    if (v?.sellable && a != null) { const b = p0(v.sellable); base.bridge = { a, b, label: `${o.compact ? "bán từ " : "bán được từ "}${day(v.sellable)}` }; if (o.mode === "hold") base.held = { from: a, free: b, cum: next && v.sellable <= next.lastCum ? p0(next.lastCum) : null }; }
    if (o.sel && o.mode === "entry") { base.sel = pos(o.sel); base.pinned = Boolean(o.pinned); if (o.pinned && base.bridge) base.bridge.label = `ghim ${day(o.sel)} · ${base.bridge.label}`; }
    if (extra.rail && o.mode === "entry") { const r = extra.rail; base.rail = { a: p0(r.from), b: p0(r.to), exit: r.exit ? pos(r.exit) : null, label: r.label, short: r.short, proven: r.proven }; }
  }
  if (extra.issues?.length && !m.missing.corp) base.shares = shareBars(m, extra.issues, oldest, pos, o.compact);
  if (extra.sector) {
    const end = pos(extra.sector.asOf) ?? now, segs = extra.sector.zones.flatMap((z) => { const a = z.from <= oldest ? 0 : p0(z.from), b = z.to ? p0(shift(m.cal, z.to, -1)) : end; return b >= a && b >= 0 ? [{ a, b, kind: z.kind }] : []; });
    const st = extra.v2 ? { buy: ": đà mạnh", avoid: ": đà yếu" }[extra.sector.state ?? ""] ?? "" : "";
    base.sector = { label: `Ngành ${extra.sector.name}${st}`, segs: [{ a: 0, b: end, kind: "none" as const }, ...segs] };
  }
  if (extra.season?.length) base.season = extra.season.flatMap((s) => { const a = s.from <= oldest ? 0 : Math.ceil(p0(s.from)), b = Math.ceil(p0(s.next)) - 1; return b >= a && b >= 0 ? [{ a, b, texts: s.texts, future: s.from > m.today }] : []; });
  if (extra.tet) { const q = pos(extra.tet.before); if (q != null) base.tet = { p: q + 0.5, label: extra.tet.label, far: extra.tet.far }; }
  if (extra.zone && daily && o.mode === "entry") {
    // Khung dừng ở phiên cuối còn quyền: qua GDKHQ giá đổi gốc nên mức cũ không dùng được. Dưới 1 phiên thì không vẽ.
    const b = Math.min(now + 10, next ? p0(next.lastCum) : Infinity) + 0.5; if (b - now >= 1.5) base.zone = { a: now + 0.5, b, from: now - 12, ...extra.zone };
  }
  // Nhãn ngày của phần tương lai: trục thời gian của thư viện chỉ có ngày tới nến cuối.
  const step = daily ? 5 : 4; for (let k = step; k <= 60; k += step) { const d = daily ? shift(m.cal, m.today, k) : new Date(Date.parse(m.today) + k * 6048e5).toISOString().slice(0, 10); base.ticks.push({ p: p0(d), label: day(d) }); }
  const last = dates.length - 1, far = [...base.rights.filter((r) => r.active).flatMap((r) => [r.ex + 6, r.pay ?? 0]), ...base.bands.map((b) => b.b), ...base.shares.filter((s) => !s.faded).flatMap((s) => s.ends.map((e) => e.p + 2)), base.rail?.b ?? 0].map((p) => p - last + 2).filter((k) => k <= (daily ? 40 : 14));
  base.room = Math.max(daily ? 15 : 8, ...far); return base;
}

const STALE = "Lịch quyền có thể chưa mới";
const C = { ink: "#f2f5f7", ink3: "#9aa5ae", lane: "rgba(255,255,255,0.035)", today: "#38bdf8", bar: "#8b98a5", hole: "#3a4550", cum: "#fbbf24", ex: "#f43f5e", pay: "#34d399", payText: "#6ee7b7", est: "#a78bfa", estText: "#c4b5fd", plate: "rgba(12,17,23,0.86)", share: "#d6a77a", shareText: "#e7c39f" };
const TONE: Record<EntryTone, string> = { ok: "rgba(56,189,248,0.36)", late: "rgba(251,191,36,0.36)", none: "rgba(255,255,255,0.08)", halt: "rgba(244,63,94,0.25)", unknown: "rgba(255,255,255,0.08)" };
const SECTOR = { buy: "rgba(45,212,191,0.75)", avoid: "rgba(192,132,87,0.9)", none: "rgba(255,255,255,0.10)" } as const;
// T-306: xanh dương chỉ còn một nghĩa là "kịp bán trước ngày quyền", luôn đi kèm gạch đáy; "không kịp" luôn kèm gạch chéo. Hôm nay, lô đang giữ và vùng giá chuyển trung tính.
const TONE2: Record<EntryTone, string> = { ok: "rgba(56,189,248,0.34)", late: "rgba(251,191,36,0.13)", none: "rgba(255,255,255,0.05)", halt: "rgba(244,63,94,0.22)", unknown: "rgba(255,255,255,0.10)" };
const SECTOR2 = { buy: "rgba(45,212,191,0.75)", avoid: "rgba(148,163,184,0.14)", none: "rgba(255,255,255,0.10)" } as const;
const N = { okEdge: "#7dd3fc", okText: "#bae6fd", late: "rgba(251,191,36,0.75)", held: "rgba(226,232,240,0.5)", weak: "rgba(203,213,225,0.6)", today: "#dbe3ea" };
/** Chiều cao hàng ngày. Bản v2 chừa chỗ cho câu trên chart; pane thấp hơn thì không có hàng này và câu chuyển lên pane giá. */
export const footOf = (H: number, n: number, v2: boolean) => (v2 ? (H >= n * 15 + 24 ? 26 : 0) : H >= n * 18 + 16 ? 14 : 0);
/** T-308: chiều cao vừa đủ cho các làn, dải ngành / mùa vụ và câu. Pane cao hơn mức này chỉ sinh khoảng trống, nên phần dư trả cho pane giá. */
export const fitOf = (s: Pick<LaneScene, "names" | "sector" | "season">) => 3 + (s.names[2] ? 3 : 2) * 33 + (s.season ? 18 : s.sector ? 13 : 0) + 26 + 4;
const FONT = "500 11px Outfit, Inter, 'Segoe UI', sans-serif";

/** Đặt chữ trong một làn: thử lần lượt các vị trí, đụng chữ đã đặt hoặc tràn mép thì bỏ. Trả x trái đã đặt. */
export function placeText(taken: [number, number][], w: number, W: number, tries: readonly number[]): number | null {
  for (const x of tries) if (x >= 2 && x + w <= W - 2 && !taken.some(([a, b]) => x < b + 5 && x + w > a - 5)) { taken.push([x, x + w]); return x; }
  return null;
}
type Ctx = CanvasRenderingContext2D;
const box = (c: Ctx, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, Math.max(1, w), h, r); };
const dot = (c: Ctx, x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); };
const hatch = (c: Ctx, x: number, y: number, w: number, h: number, ink = "rgba(255,255,255,0.28)", every = 5) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.strokeStyle = ink; c.lineWidth = 1; c.beginPath(); for (let k = x - h; k < x + w; k += every) { c.moveTo(k, y + h); c.lineTo(k + h, y); } c.stroke(); c.restore(); };

export function paintLanes(c: Ctx, W: number, H: number, s: LaneScene, xAt: (p: number) => number | null): void {
  const x = (p: number) => xAt(p) ?? -1e4, step = Math.max(1, x(s.now + 1) - x(s.now)), n = s.names[2] ? 3 : 2, v2 = s.v2, foot = footOf(H, n, Boolean(v2)), gap = 3, bar = s.season ? 18 : 13, band = (s.sector || s.season) && H - foot >= n * (v2 ? 14 : 16) + bar + 1 ? bar : 0, h = Math.min(30, (H - foot - band - gap * n) / n);
  if (h < 11) return;
  const top = (i: number) => gap + i * (h + gap), mid = (i: number) => top(i) + h / 2, taken: [number, number][][] = [[], [], []];
  c.save(); c.font = FONT; c.textBaseline = "middle";
  const text = (i: number, t: string, color: string, tries: number[], bold = false) => { if (!t) return null; c.font = bold ? FONT.replace("500", "600") : FONT; const w = c.measureText(t).width, at = placeText(taken[i], w, W, tries.map((k) => (k < 0 ? -k - w : k))); if (at == null) return null; c.fillStyle = C.plate; c.fillRect(at - 3, mid(i) - 7, w + 6, 14); c.fillStyle = color; c.fillText(t, at, mid(i) + 0.5); return at; };
  for (let i = 0; i < n; i++) { c.fillStyle = C.lane; c.fillRect(0, top(i), W, h); }
  for (const g of s.halts) { const a = x(g.a) - step / 2, w = Math.max(6, x(g.b) - x(g.a) + step); hatch(c, a, top(0), w, h); }
  // Làn 1: quyền và tiền
  if (s.message) text(0, s.message, C.cum, [W / 2 - c.measureText(s.message).width / 2]);
  const order = [...s.rights].sort((a, b) => Number(b.active) - Number(a.active) || b.ex - a.ex), y = mid(0);
  // T-302: thanh cổ phiếu mới nằm dưới các mốc khác. Ô vuông đặc = đã công bố, ô rỗng = ước tính; nấc dọc = hạn nộp tiền của quyền mua.
  for (const g of s.shares) {
    const a = x(g.ex), far = x(g.ends[g.ends.length - 1].p); if (far < -10 || a > W || !(far > a)) continue;
    const strong = g.ends.some((e) => e.strong), est = g.ends[g.ends.length - 1].est, tail = est ? Math.max(a, far - Math.max(24, (far - a) * 0.35)) : far;
    c.globalAlpha = g.faded ? 0.35 : 1; c.fillStyle = strong ? "rgba(214,167,122,0.34)" : "rgba(214,167,122,0.20)"; c.fillRect(a, y - 4, tail - a, 8);
    if (est && far > tail) { const f = c.createLinearGradient(tail, 0, far, 0); f.addColorStop(0, c.fillStyle); f.addColorStop(1, "rgba(214,167,122,0.04)"); c.fillStyle = f; c.fillRect(tail, y - 4, far - tail, 8); }
    c.strokeStyle = strong ? "rgba(214,167,122,0.75)" : "rgba(214,167,122,0.45)"; c.lineWidth = 1; c.beginPath(); for (const q of [y - 4, y + 4]) { c.moveTo(a, q); c.lineTo(tail, q); } c.stroke();
    for (const e of g.ends) {
      const q = x(e.p), u = e.due == null ? -1e4 : x(e.due); if (u > 0 && u < W) { c.fillStyle = C.share; c.fillRect(u - 0.5, y - 7, 1.5, 14); }
      if (q < -10 || q > W) continue; c.fillStyle = e.est ? C.plate : C.share; c.strokeStyle = C.share; c.lineWidth = 1.5; c.beginPath(); c.rect(q - 4, y - 4, 8, 8); c.fill(); c.stroke(); if (!g.faded) taken[0].push([q - 6, q + 6]);
    }
  }
  c.globalAlpha = 1;
  for (const r of [...order].reverse()) {
    c.globalAlpha = r.active ? 1 : 0.45; const a = x(r.a), cum = x(r.cum), ex = x(r.ex);
    if (ex > -50) {
      c.fillStyle = C.bar; c.fillRect(a, y - 2, Math.max(0, cum - a), 4);
      if (r.entry != null && r.entry < r.ex) { const e = x(r.entry), w = Math.max(4, Math.min(14, step - 2)); box(c, e - w / 2, y - 7, w, 14, 2); c.fillStyle = r.entryHalted ? C.hole : C.bar; c.fill(); if (r.entryHalted) { c.setLineDash([2, 2]); c.strokeStyle = C.bar; c.lineWidth = 1; c.stroke(); c.setLineDash([]); } }
      c.fillStyle = "#f8fafc"; dot(c, a, y, 4.5); c.fill();
      c.fillStyle = C.cum; c.beginPath(); c.moveTo(cum - 5, y - 9); c.lineTo(cum + 5, y - 9); c.lineTo(cum, y); c.fill();
      c.fillStyle = C.ex; if (r.one) for (let q = 0; q < h - 2; q += 6) c.fillRect(ex - 1.5, top(0) + 1 + q, 3, Math.min(3, h - 2 - q)); else c.fillRect(ex - 1.5, top(0) + 1, 3, h - 2);
      if (r.active) for (const [l, rr] of [[a - 5, cum + 5], [ex - 2, ex + 2]] as [number, number][]) taken[0].push([l, rr]);
    }
    if (r.pay != null) { const p = x(r.pay); if (p > -20 && p < W) { c.strokeStyle = C.pay; c.lineWidth = 2; dot(c, p, y, 4.5); c.stroke(); if (r.active || r.payLabel) taken[0].push([p - 6, p + 6]); } }
  }
  c.globalAlpha = 1;
  for (const r of order) if (r.active && r.ask) {
    // T-314: vẽ cả cụm bằng chữ xám rồi tô lại phần đã xác nhận, để hai phần luôn đi liền nhau. Không đủ chỗ thì giữ phần đã xác nhận.
    // Màn hẹp: bỏ ngày trước (vạch GDKHQ và thẻ đã có ngày), giữ được dấu hỏi.
    const tries = [x(r.ex) + 8, -(x(r.a) - 11)]; let known = r.label, at = text(0, `${known} · ${r.ask}`, C.ink3, tries, true);
    if (at == null && !r.one) { known = r.label.slice(r.label.indexOf(" · ") + 3); at = text(0, `${known} · ${r.ask}`, C.ink3, [...tries, 3], true); }
    if (at == null) text(0, r.one ? `${r.label} ?` : r.label, r.dim ? C.ink3 : C.ink, tries, true); else if (!r.dim) { const w = c.measureText(known).width; c.fillStyle = C.plate; c.fillRect(at - 1, mid(0) - 7, w + 1, 14); c.fillStyle = C.ink; c.fillText(known, at, mid(0) + 0.5); }
  } else if (r.active) text(0, r.conflict ? `${r.label} · lệch nguồn` : r.label, r.dim ? C.ink3 : C.ink, [x(r.ex) + 8, -(x(r.a) - 11)], true);
  // Mốc ngoài mép phải: nhãn nối tiếp nhau từ mép vào.
  let edge0 = W - 4, low = W; const off = (t: string, color: string, short = "") => { const at = text(0, `${t} ›`, color, [-edge0]) ?? text(0, short && `${short} ›`, color, [-edge0, -(low - 12)]); if (at != null) edge0 = at - 12; };
  for (const g of s.shares) if (!g.faded) for (const e of g.ends) { const p = x(e.p); if (p <= W - 4) { const tries = [p + 12, -(p - 12)], at = text(0, e.label, C.shareText, tries) ?? text(0, e.short, C.shareText, tries); low = Math.min(low, p - 8, at ?? W); } }
  for (const g of s.shares) if (!g.faded && x(g.ex) < W) for (const e of [...g.ends].reverse()) if (x(e.p) > W - 4) off(e.label, C.shareText, e.short);
  for (const r of order) if (r.payLabel && r.pay != null) { const p = x(r.pay); if (p <= W) text(0, r.payLabel, C.payText, [p + 12, -(p - 12)]); else off(r.payLabel, C.payText); }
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
    for (const q of s.cells) { const a = x(q.p); if (a > W + step) break; c.fillStyle = (v2 ? TONE2 : TONE)[q.tone]; c.fillRect(a - step / 2 + g, t, step - 2 * g, k); if (!v2) continue;
      if (q.tone === "ok") { c.fillStyle = N.okEdge; c.fillRect(a - step / 2, t + k - 2, step, 2); } else if (q.tone === "late") hatch(c, a - step / 2 + g, t, step - 2 * g, k, N.late, 4.5);
      else if ((q.tone === "unknown" || q.tone === "halt") && step >= 8) { const z = q.tone === "halt" ? "×" : "?"; c.font = FONT; c.fillStyle = q.tone === "halt" ? "#fda4af" : C.ink3; c.fillText(z, a - c.measureText(z).width / 2, t + k / 2 + 0.5); } }
    if (s.held) { const a = x(s.held.from) - step / 2, f = x(s.held.free) - step / 2; hatch(c, Math.max(0, a), t, Math.max(0, f - Math.max(0, a)), k); if (v2) { c.strokeStyle = N.held; c.lineWidth = 1; c.strokeRect(Math.max(-2, f) + 0.5, t + 0.5, W - f + 6, k - 1); } else { c.fillStyle = "rgba(56,189,248,0.16)"; c.fillRect(Math.max(0, f), t, W, k); } if (s.held.cum != null) { const q = x(s.held.cum); c.fillStyle = C.cum; c.beginPath(); c.moveTo(q - 5, t); c.lineTo(q + 5, t); c.lineTo(q, t + 9); c.fill(); taken[2].push([q - 6, q + 6]); } }
    if (s.bridge) { const a = x(s.bridge.a), b = x(s.bridge.b), r = mid(2); c.strokeStyle = "#f8fafc"; c.lineWidth = 2; c.beginPath(); c.moveTo(a, r); c.lineTo(b, r); c.stroke(); c.fillStyle = "#0d1218"; dot(c, a, r, 3.5); c.fill(); c.stroke(); c.fillStyle = "#f8fafc"; dot(c, b, r, 4.5); c.fill(); taken[2].push([a - 5, b + 5]); if (!v2 || s.held) text(2, s.bridge.label, C.ink, s.rail ? [-(a - 11), b + 11] : [b + 11, -(a - 11)], true); }
    // T-306: câu trên chart đã nói ngày hàng về, nên làn chỉ ghi hạn cuối còn kịp.
    if (v2?.okLabel && !s.held) { const near = v2.okTo == null ? s.cells : s.cells.filter((q) => q.p < v2.okTo!), ok = near.filter((q) => q.tone === "ok"), late = near.filter((q) => q.tone === "late"), e = Math.max(...[...ok, ...late].map((q) => x(q.p) + step / 2), s.bridge ? x(s.bridge.b) + 6 : 0); if (ok.length) text(2, v2.okLabel, N.okText, [e + 5, -(Math.min(x(ok[0].p), s.bridge ? x(s.bridge.a) : W) - 12)], true); }
    // T-301: phiên đang hỏi chỉ viền ô, không kẻ vạch qua chart.
    if (s.sel != null) { const a = x(s.sel); c.strokeStyle = s.pinned ? "rgba(248,250,252,0.9)" : "rgba(248,250,252,0.6)"; c.lineWidth = 1; c.strokeRect(Math.round(a - step / 2) + 0.5, t - 0.5, Math.max(3, Math.round(step) - 1), k + 1); }
    // T-303: ray Timeline sát đáy làn, không tô ô, không dùng màu mua bán.
    if (s.rail) {
      const a = x(s.rail.a) - step / 2, e = x(s.rail.b) + step / 2, r = t + k - 1.5, color = s.rail.proven ? "rgba(248,250,252,0.9)" : "rgba(203,213,225,0.75)";
      if (a > W - 8) text(2, `${s.rail.label} ›`, C.ink3, [-(W - 4)]);
      else if (e > 0) {
        const ink = s.rail.proven ? C.ink : "#cbd5e1", tries = [a + 2, e + 6, -(W - 4), ...(v2 && s.bridge ? [-(x(s.bridge.a) - 12)] : [])]; if (text(2, s.rail.label, ink, tries) == null) text(2, s.rail.short, ink, tries);
        c.strokeStyle = color; c.lineWidth = 2; c.setLineDash(s.rail.proven ? [6, 3] : [2, 3]); c.beginPath(); c.moveTo(a, r); c.lineTo(e, r); c.stroke(); c.setLineDash([]); c.lineWidth = 1; c.beginPath(); for (const q of [a, e]) { c.moveTo(q, r - 4); c.lineTo(q, r + 1); } c.stroke();
        if (s.rail.exit != null) { const q = x(s.rail.exit); if (q > 0 && q < W) { dot(c, q, r - 1, 2.5); c.stroke(); } }
      }
    }
  }
  // Tên làn: chỉ khi khung đủ rộng và không đè mốc.
  if (W >= 560) for (let i = 0; i < n; i++) text(i, s.names[i] ?? "", C.ink3, [8]);
  // T-314: chữ xám, không dùng vàng vì vàng đang nghĩa là "không kịp". Hết chỗ thì thôi, thẻ Mốc vẫn ghi đủ.
  // Cụm nút của pane (lên, xuống, thu gọn, đóng) đứng ở đầu làn, nên nhãn đứng sau cụm đó.
  if (s.status) text(0, s.status, C.ink3, W >= 560 ? [172, -(W - 4)] : [-(W - 4), 94]);
  // Màn hẹp, hoặc thanh một đã kín mốc: ghi nhờ thanh hai. Câu tự nói rõ là lịch quyền.
  if (s.stale && (W < 560 || !taken[0].some(([a]) => a === 8)) && text(0, STALE, C.ink3, [4, -(W - 4)]) == null) text(1, STALE, C.ink3, [4, -(W - 4), -(W - 100)]);
  if (band && s.season) {
    const t = gap + n * (h + gap) - 1; c.font = FONT;
    for (const q of s.season) {
      const a = Math.max(0, x(q.a) - step / 2 + 1), e = Math.min(W, x(q.b) + step / 2 - 1), w = e - a; if (w < 3) continue;
      box(c, a, t + 0.5, w, 14, 4); c.fillStyle = q.future ? "rgba(255,255,255,0.13)" : "rgba(255,255,255,0.06)"; c.fill(); c.strokeStyle = q.future ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.12)"; c.lineWidth = 1; c.stroke();
      const f = q.texts.find((z) => c.measureText(z).width + 10 <= w); if (f) { c.fillStyle = q.future ? C.ink : "#c9d1d8"; c.fillText(f, a + 5, t + 8); }
    }
  } else if (band && s.sector) {
    const t = gap + n * (h + gap), m0 = t + band / 2;
    for (const g of s.sector.segs) { const a = Math.max(0, x(g.a) - step / 2), e = Math.min(W, x(g.b) + step / 2); if (e > a) { c.fillStyle = (v2 ? SECTOR2 : SECTOR)[g.kind]; c.fillRect(a, m0 - 2.5, e - a, 5); if (v2 && g.kind === "avoid") hatch(c, a, m0 - 2.5, e - a, 5, N.weak); } }
    if (W >= 560) { c.font = FONT; const w = c.measureText(s.sector.label).width; c.fillStyle = C.plate; c.fillRect(5, t, w + 6, band); c.fillStyle = C.ink3; c.fillText(s.sector.label, 8, m0 + 0.5); }
  }
  if (foot) { const f = v2 ? H - 12 : H - 7, right = Math.max(x(s.now) + 30, v2 ? v2.clear + 14 : -1e9); let edge = right; c.font = FONT; c.fillStyle = C.ink3; for (const q of s.ticks) { const w = c.measureText(q.label).width, a = x(q.p) - w / 2; if (a < edge || a + w > W - 2) continue; c.fillText(q.label, a, f); edge = a + w + 14; } }
  c.restore();
}

/** Khung vùng giá. T-324 (người dùng chọn): bản v2 là một ô tô mờ, không viền, nhãn chỉ ghi "Vùng giá"; luật vẫn chưa đạt kiểm định (ghi ở thẻ Mốc, không ghi trên biểu đồ). */
export function paintZone(c: Ctx, W: number, z: NonNullable<LaneScene["zone"]>, xAt: (p: number) => number | null, yAt: (v: number) => number | null, v2 = false): void {
  const a = xAt(z.a), b = xAt(z.b), f = xAt(z.from), hi = yAt(z.hi), lo = yAt(z.lo), pv = yAt(z.pivot), st = yAt(z.stop); if (a == null || b == null || hi == null || lo == null || pv == null || st == null || a > W) return;
  c.save(); c.font = FONT; c.textBaseline = "middle"; c.lineWidth = 1;
  c.fillStyle = v2 ? "rgba(226,232,240,0.09)" : "rgba(56,189,248,0.06)"; c.fillRect(a, hi, b - a, lo - hi); if (!v2) { c.setLineDash([5, 4]); c.strokeStyle = C.today; c.strokeRect(a, hi, b - a, lo - hi); }
  const level = (y: number, color: string, dash: number[]) => { c.setLineDash(dash); c.strokeStyle = color; c.beginPath(); c.moveTo(Math.max(0, f ?? 0), y); c.lineTo(b, y); c.stroke(); }; level(pv, v2 ? "rgba(203,213,225,0.7)" : "#7dd3fc", [2, 3]); level(st, v2 ? "rgba(203,213,225,0.45)" : "#fb7185", [4, 3]); c.setLineDash([]);
  const num = (v: number) => Math.round(v).toLocaleString("vi-VN"), rows: [number, string, string][] = v2 ? [[hi + 8, "Vùng giá", C.ink], [pv, `điểm phá vỡ ${num(z.pivot)}`, "#cbd5e1"], [st, `đáy nền ${num(z.stop)}`, "#cbd5e1"]] : [[hi + 8, "Vùng xem xét · thăm dò", "#7dd3fc"], [pv, `điểm phá vỡ ${num(z.pivot)}`, "#7dd3fc"], [st, `đáy nền ${num(z.stop)}`, "#fda4af"]]; let edge = -1e9;
  for (const [y0, t, color] of rows) { const w = c.measureText(t).width, y = Math.max(y0, edge + 14), out = b + 6 + w <= W - 2, tx = out ? b + 6 : Math.max(2, Math.min(a + 4, W - w - 4)); c.fillStyle = C.plate; c.fillRect(tx - 2, y - 7, w + 4, 14); c.fillStyle = color; c.fillText(t, tx, y + 0.5); edge = y; }
  c.restore();
}

/** T-306: mức sai người dùng đặt cho lô đang giữ. */
export function paintStop(c: Ctx, W: number, H: number, z: { from: number; v: number; old?: boolean }, xAt: (p: number) => number | null, yAt: (v: number) => number | null): void {
  const a = xAt(z.from), y = yAt(z.v); if (a == null || y == null || y < 0 || y > H || a > W) return;
  c.save(); c.font = FONT.replace("500", "600"); c.textBaseline = "middle"; c.lineWidth = 1; c.strokeStyle = z.old ? "rgba(154,165,174,0.5)" : "#fb7185"; c.setLineDash([6, 3]); c.beginPath(); c.moveTo(Math.max(0, a), y); c.lineTo(W, y); c.stroke();
  const t = `${z.old ? "mức sai cũ" : W < 420 ? "mức sai" : "mức sai của bạn"} ${z.v.toLocaleString("vi-VN")}`, w = c.measureText(t).width, ty = y > 24 ? y - 9.5 : y + 10; c.fillStyle = C.plate; c.fillRect(W - w - 9, ty - 7, w + 6, 14); c.fillStyle = z.old ? C.ink3 : "#fda4af"; c.fillText(t, W - w - 6, ty); c.restore();
}

/**
 * T-301: vạch dọc giữ thật nhỏ. Pane giá chỉ có một đoạn ngắn ở đáy; pane làn có vạch mảnh. Phiên đang rê không có vạch nào (ô viền ở làn 3 là đủ),
 * phiên đã ghim có một đoạn ngắn. `lines` tắt thì không vẽ gì.
 */
export function paintGuides(c: Ctx, W: number, H: number, s: LaneScene, xAt: (p: number) => number | null, price: boolean): void {
  if (!s.lines) return;
  const line = (p: number, color: string, dash: number[], tall: number) => { const a = xAt(p); if (a == null || a < 0 || a > W) return null; c.setLineDash(dash); c.strokeStyle = color; c.lineWidth = 1; c.beginPath(); c.moveTo(Math.round(a) + 0.5, price ? H - tall : 0); c.lineTo(Math.round(a) + 0.5, H); c.stroke(); c.setLineDash([]); return a; };
  c.save(); const v2 = s.v2, a = line(s.now, v2 ? (price ? "rgba(248,250,252,0.45)" : "rgba(248,250,252,0.22)") : price ? "rgba(56,189,248,0.55)" : "rgba(56,189,248,0.4)", price ? [] : [5, 4], 24);
  if (price && a != null) { const t = "hôm nay"; c.font = FONT; c.textBaseline = "bottom"; const w = c.measureText(t).width, tx = a + 5 + w > W ? a - 5 - w : a + 5; c.fillStyle = C.plate; c.fillRect(tx - 2, H - 17, w + 4, 14); c.fillStyle = v2 ? N.today : C.today; c.fillText(t, tx, H - 4); }
  if (s.pinned && s.sel != null && s.sel !== s.now) line(s.sel, price ? "rgba(248,250,252,0.35)" : "rgba(248,250,252,0.3)", [], 14);
  c.restore();
}

/** Kỳ nghỉ Tết: hai nấc ngắn ở đáy pane giá, một vạch mờ qua các làn; ngoài khung nhìn thì ghi ở mép phải. */
export function paintTet(c: Ctx, W: number, H: number, s: LaneScene, xAt: (p: number) => number | null, price: boolean): void {
  if (!s.tet || !s.lines) return; const a = xAt(s.tet.p); if (a == null || a < 0) return;
  c.save(); const inside = a <= W - 6;
  if (inside) { c.strokeStyle = price ? "rgba(229,231,235,0.35)" : "rgba(229,231,235,0.18)"; c.lineWidth = 1; for (const k of price ? [-2, 2] : [0]) { c.beginPath(); c.moveTo(Math.round(a + k) + 0.5, price ? H - 10 : 0); c.lineTo(Math.round(a + k) + 0.5, H); c.stroke(); } }
  if (price) { const t = inside ? s.tet.label : s.tet.far; c.font = FONT; c.textBaseline = "middle"; const w = c.measureText(t).width, tx = inside ? (a - 8 - w >= 2 ? a - 8 - w : a + 8) : W - 4 - w, y = H - 28; c.fillStyle = C.plate; c.fillRect(tx - 3, y - 7, w + 6, 14); c.fillStyle = C.ink3; c.fillText(t, tx, y + 0.5); }
  c.restore();
}

class Prim implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null; private series: ISeriesApi<"Candlestick"> | null = null; private ask: (() => void) | null = null; private views: IPrimitivePaneView[];
  constructor(private get: () => LaneScene | null, private lanes: boolean) {
    const r: IPrimitivePaneRenderer = { draw: (target: CanvasRenderingTarget2D) => target.useMediaCoordinateSpace(({ context: c, mediaSize: z }) => { const s = this.get(), ts = this.chart?.timeScale(); if (!s || !ts) return; const xAt = (p: number) => { const i = Math.floor(p), a = ts.logicalToCoordinate(i as Logical), f = p - i; if (a == null || !f) return a; const b = ts.logicalToCoordinate((i + 1) as Logical); return b == null ? a : a + (b - a) * f; }; if (lanes) paintLanes(c, z.width, z.height, s, xAt); else if (s.zone) paintZone(c, z.width, s.zone, xAt, (v) => this.series?.priceToCoordinate(v) ?? null, Boolean(s.v2)); if (!lanes && s.v2?.stop) paintStop(c, z.width, z.height, s.v2.stop, xAt, (v) => this.series?.priceToCoordinate(v) ?? null); paintGuides(c, z.width, z.height, s, xAt, !lanes); paintTet(c, z.width, z.height, s, xAt, !lanes); }) };
    this.views = [{ zOrder: () => (lanes ? "normal" : "bottom"), renderer: () => r }];
  }
  attached(p: SeriesAttachedParameter<Time>) { this.chart = p.chart as IChartApi; this.series = p.series as ISeriesApi<"Candlestick">; this.ask = p.requestUpdate; }
  detached() { this.chart = null; this.series = null; this.ask = null; }
  paneViews() { return this.views; }
  /** Khung vùng giá luôn nằm trong thang giá khi đang thấy phiên hôm nay; không có khung thì không can thiệp thang. */
  autoscaleInfo(from: Logical, to: Logical): AutoscaleInfo | null { const s = this.lanes ? null : this.get(), z = s?.zone; return s && z && from <= s.now && to >= s.now ? { priceRange: { minValue: Math.min(z.stop, z.lo), maxValue: z.hi } } : null; }
  update() { this.ask?.(); }
}
export const lanePrimitives = (get: () => LaneScene | null) => ({ price: new Prim(get, false), lanes: new Prim(get, true) });
