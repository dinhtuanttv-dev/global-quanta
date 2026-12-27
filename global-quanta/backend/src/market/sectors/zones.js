// Vùng giá ngành SZ-v1 (T-262, docs/nganh-vung-gia) — thuần, chỉ dùng dữ liệu tới hết phiên t. MÔ TẢ, không phải khuyến nghị.
//   z = (ln giá − ln giá 20 phiên trước) / (độ lệch chuẩn lợi suất ngày 120 phiên × √20) trên chỉ số ngành (buildSectorIndex)
//   b = tỷ lệ mã của ngành (GTGD TB60 ≥ 300 triệu, cần ≥ 3 mã) đóng cửa trên MA50 của chính mã đó
//   VÙNG MUA   mở khi z vượt lên ≥ 1,5; đóng khi z < 0 hoặc đủ 40 phiên.
//   VÙNG TRÁNH mở khi b rơi xuống ≤ 30% và z < 0; đóng khi b > 60% hoặc vùng mua mở.
// Tham số KHOÁ theo bản kiểm (không chỉnh trên dữ liệu từ 2025). Vùng tránh KHÔNG phải tín hiệu bán: lúc kiểm, giá sau đó vẫn tăng nhiều hơn giảm.
import { INDEX_PARAMS } from "./rrg.js";

export const ZONES_ENGINE = "sector-zones/SZ-v1";
export const SECTOR_ZONES_KV = "sectors:zones";
export const ZONE_PARAMS = Object.freeze({ lookback: 20, sdWindow: 120, open: 1.5, close: 0, maxAge: 40, avoidOpen: 0.3, avoidClose: 0.6, ma: 50, minMembers: 3, horizon: 20 });

/** Ngành không in tỷ lệ (rổ quá ít mã khi kiểm) và ngành ít dữ liệu. */
export const NO_RATE_CODES = Object.freeze(["5500", "6500"]);
export const LOW_DATA_CODES = Object.freeze(["5300", "5700", "8500"]);

/**
 * Kết quả kiểm trên RỔ NGHIÊN CỨU (giá CafeF), không phải rổ của dự án; gộp mọi ngành. Không sửa tay, chỉ đổi khi chạy lại bản kiểm.
 * up/base = tỷ lệ lần giá ngành cao hơn sau 20 phiên (vào ở phiên kế tiếp): khi vùng mua vừa mở / phiên bất kỳ.
 * buy.up đã CO về mức nền (đếm thô 61%), vì lợi thế thật thường nhỏ hơn số đếm được. avoid đo riêng giai đoạn 2019 trở đi, đếm thô.
 */
export const ZONE_RESEARCH = Object.freeze({
  source: "CafeF", basket: "research", from: "2009-01", to: "2026-08-14", horizon: 20,
  buy: Object.freeze({ up: 0.58, base: 0.52, range: Object.freeze([0.54, 0.63]), n: 639, nIndependent: 200 }),
  avoid: Object.freeze({ up: 0.58, base: 0.55, from: "2019-01" }),
  hold: Object.freeze({ zonePct: 5.9, zoneDrawdown: 18, indexPct: 9.1, indexDrawdown: 40 }),
});

/** Đà giá chuẩn hoá theo biến động; null khi chưa đủ 120 lợi suất. */
export function zSeries(closes, p = ZONE_PARAMS) {
  const L = closes.map((c) => (c > 0 ? Math.log(c) : NaN)), out = new Array(closes.length).fill(null);
  for (let t = p.sdWindow; t < closes.length; t++) {
    let s = 0, q = 0;
    for (let k = t - p.sdWindow + 1; k <= t; k++) s += L[k] - L[k - 1];
    const m = s / p.sdWindow;
    for (let k = t - p.sdWindow + 1; k <= t; k++) q += (L[k] - L[k - 1] - m) ** 2;
    const sd = Math.sqrt(q / (p.sdWindow - 1)), z = (L[t] - L[t - p.lookback]) / (sd * Math.sqrt(p.lookback));
    if (sd > 1e-12 && Number.isFinite(z)) out[t] = z;
  }
  return out;
}

/** Tỷ lệ mã trên MA50 theo từng phiên của `dates`; null khi < 3 mã đủ thanh khoản. */
export function breadthSeries(members, dates, p = ZONE_PARAMS) {
  const at = new Map(dates.map((d, i) => [d, i])), up = new Array(dates.length).fill(0), n = new Array(dates.length).fill(0);
  const W = INDEX_PARAMS.valueWindow;
  for (const { bars } of members) {
    let c50 = 0, v60 = 0;
    const val = (b) => (Number(b.value) > 0 ? Number(b.value) : b.close * (b.volume ?? 0));
    for (let i = 0; i < bars.length; i++) {
      c50 += bars[i].close; v60 += val(bars[i]);
      if (i >= p.ma) c50 -= bars[i - p.ma].close;
      if (i >= W) v60 -= val(bars[i - W]);
      const d = at.get(bars[i].date);
      if (d == null || i + 1 < W || v60 / W < INDEX_PARAMS.minAvgValue) continue;
      n[d]++; if (bars[i].close > c50 / p.ma) up[d]++;
    }
  }
  return n.map((k, d) => (k >= p.minMembers ? up[d] / k : null));
}

/**
 * Máy trạng thái (khớp từng phiên với bản kiểm; test đối chiếu backend/test/fixtures/sector-zones-golden.json).
 * @returns { states: (1 | -1 | 0 | null)[], opens: { t, kind }[] }  1 = vùng mua, -1 = vùng tránh, 0 = ngoài vùng, null = thiếu dữ liệu
 */
export function zoneMachine(z, b, p = ZONE_PARAMS) {
  const states = new Array(z.length).fill(null), opens = [];
  let s = 0, age = 0;
  for (let t = 1; t < z.length; t++) {
    const x = z[t], y = b[t];
    if (x == null || y == null) { s = 0; continue; }
    age++;
    if (s === 1 && (x < p.close || age >= p.maxAge)) s = 0;
    if (s === -1 && y > p.avoidClose) s = 0;
    if (s !== 1 && x >= p.open && z[t - 1] != null && z[t - 1] < p.open) { s = 1; age = 0; opens.push({ t, kind: 1 }); }
    else if (s !== -1 && y <= p.avoidOpen && b[t - 1] != null && b[t - 1] > p.avoidOpen && x < 0) { s = -1; age = 0; opens.push({ t, kind: -1 }); }
    states[t] = s;
  }
  return { states, opens };
}

const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : null);

/** Dựng vùng cho một ngành. `series` = [{date, close}] của chỉ số ngành; trả null khi rổ chưa đủ mã để tính độ rộng. */
export function buildSectorZones({ series, members, p = ZONE_PARAMS }) {
  const dates = series.map((x) => x.date), closes = series.map((x) => x.close);
  const z = zSeries(closes, p), b = breadthSeries(members, dates, p);
  const { states, opens } = zoneMachine(z, b, p);
  if (states.every((s) => s === null)) return null;
  const last = dates.length - 1;
  const zones = opens.map(({ t, kind }, i) => {
    let e = t; const stop = opens[i + 1]?.t ?? dates.length;
    while (e + 1 < stop && states[e + 1] === kind) e++;
    const open = e === last;
    return { kind: kind === 1 ? "buy" : "avoid", from: dates[t], to: open ? null : dates[Math.min(e + 1, last)], sessions: e - t + 1, ret: r4(closes[open ? last : Math.min(e + 1, last)] / closes[t] - 1) };
  });
  const s = states[last], cur = zones.at(-1);
  return {
    state: s === 1 ? "buy" : s === -1 ? "avoid" : s === 0 ? "none" : "missing",
    since: s === 1 || s === -1 ? cur.from : null, sessions: s === 1 || s === -1 ? cur.sessions : null,
    z: r4(z[last]), breadth: r4(b[last]), zones,
    series: series.map((x, i) => [x.date, Math.round(x.close * 100) / 100, b[i] == null ? null : Math.round(b[i] * 100)]),
    stats: forwardCounts(closes, z, opens.filter((o) => o.kind === 1).map((o) => o.t), p.horizon),
  };
}

/** Đếm số lần giá cao hơn sau `h` phiên, vào ở phiên kế tiếp: sau khi vùng mua mở, và ở mọi phiên đủ dữ liệu (mức nền). */
export function forwardCounts(closes, z, openIdx, h = ZONE_PARAMS.horizon) {
  const up = (t) => (t + 1 + h < closes.length ? (closes[t + 1 + h] > closes[t + 1] ? 1 : 0) : null);
  const tally = (idx) => { let n = 0, u = 0; for (const t of idx) { const x = up(t); if (x != null) { n++; u += x; } } return { n, up: u }; };
  return { buy: tally(openIdx), all: tally(z.map((x, t) => (x == null ? -1 : t)).filter((t) => t >= 0)) };
}

/** Gộp mọi ngành trên rổ CỦA DỰ ÁN (danh sách mã hôm nay, lịch sử đang có trong kho). Mẫu ngắn: chỉ để đối chiếu với rổ nghiên cứu. */
export function poolOwnBasket(built, dates) {
  const sum = (k, f) => built.reduce((a, s) => a + s.stats[k][f], 0);
  const n = sum("buy", "n"), all = sum("all", "n");
  return { basket: "project", sectors: built.length, from: dates[0] ?? null, to: dates.at(-1) ?? null, horizon: ZONE_PARAMS.horizon,
    n, up: n ? r4(sum("buy", "up") / n) : null, base: all ? r4(sum("all", "up") / all) : null };
}

/** Mức bằng chứng của một ngành: "none" = không in tỷ lệ, "low" = ít dữ liệu, "pooled" = dùng tỷ lệ chung của mọi ngành. */
export const evidenceLevel = (code, indexMembers) => (indexMembers < ZONE_PARAMS.minMembers || NO_RATE_CODES.includes(code) ? "none" : LOW_DATA_CODES.includes(code) ? "low" : "pooled");

/** Tài liệu KV cho mọi ngành ICB cấp 2 (bản kiểm chỉ làm ở cấp 2). `history` = lịch sử chỉ số của buildSectorRotation. */
export function buildZonesDoc({ universe, icb, seriesOf, history, now = Date.now }) {
  const sectors = {}, built = []; let span = [];
  for (const h of Object.values(history.sectors)) {
    if (h.level !== 2) continue;
    const members = universe.filter((u) => icb.symbols[u.ticker]?.l2 === h.code && seriesOf.get(u.ticker)?.length).map((u) => ({ ticker: u.ticker, bars: seriesOf.get(u.ticker) }));
    const doc = buildSectorZones({ series: h.index.map(([date, close]) => ({ date, close })), members });
    if (!doc) continue;
    const { stats, ...rest } = doc;
    built.push({ stats });
    if (h.index.length > span.length) span = h.index.map((x) => x[0]);
    sectors[h.code] = { code: h.code, name: h.name, evidence: evidenceLevel(h.code, h.index.at(-1)?.[2] ?? 0), ...rest };
  }
  return { engine: ZONES_ENGINE, generatedAt: new Date(now()).toISOString(), dataAsOf: history.dataAsOf, params: ZONE_PARAMS, own: poolOwnBasket(built, span), sectors };
}
