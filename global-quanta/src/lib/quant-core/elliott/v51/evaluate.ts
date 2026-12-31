// EW-51 — chấm vùng nghiên cứu và tiêu chí quyết định (02-Bo-dem "Diễn tiến sau khi khóa", 03 §4, 07 §4). Tách hẳn khỏi sổ v5.
export interface ZoneCase { dir: 1 | -1; trigger: number; invalid: number; zone: [number, number]; waitBars: number; runBars: number }
export type ZoneOutcome = "HIT" | "INVALID" | "EXPIRED" | "AMBIGUOUS" | "GAP" | "OPEN" | "WAITING" | "WAIT_EXPIRED" | "INVALID_WAITING" | "MISSING";
interface Ohlc { date: string; high: number; low: number; close: number }

/** `rows` chỉ gồm nến SAU lúc khoá, phần tử null = phiên phải có mà thiếu. Đích chỉ chấm từ nến sau nến kích hoạt. */
export function scoreZone(c: ZoneCase, rows: readonly (Ohlc | null)[]): { outcome: ZoneOutcome; at: string | null; triggeredAt: string | null } {
  const s = c.dir, [a, b] = s > 0 ? c.zone : [-c.zone[1], -c.zone[0]];
  let trig: string | null = null, waited = 0, run = 0, prevFar = -Infinity;
  const end = (outcome: ZoneOutcome, at: string | null = null) => ({ outcome, at, triggeredAt: trig });
  for (const r of rows) {
    if (!r) return end("MISSING");
    const l = s > 0 ? r.low : -r.high, h = s > 0 ? r.high : -r.low, dead = l <= s * c.invalid;
    if (!trig) {
      if (dead) return end("INVALID_WAITING", r.date);
      if (s * (r.close - c.trigger) > 0) { trig = r.date; prevFar = h; continue; }
      if (++waited > c.waitBars) return end("WAIT_EXPIRED", r.date);
      continue;
    }
    run++;
    const touch = l <= b && h >= a;
    if (dead && touch) return end("AMBIGUOUS", r.date);
    if (dead) return end("INVALID", r.date);
    if (touch) return end("HIT", r.date);
    if (l > b && prevFar < a) return end("GAP", r.date);
    prevFar = h;
    if (run > c.runBars) return end("EXPIRED", r.date);
  }
  return end(trig ? "OPEN" : "WAITING");
}

export function hitRates(outcomes: readonly ZoneOutcome[]) {
  const n = (k: ZoneOutcome) => outcomes.filter((o) => o === k).length;
  const H = n("HIT"), base = H + n("INVALID") + n("EXPIRED"), careful = base + n("AMBIGUOUS") + n("GAP");
  return { hits: H, scored: base, rate: base ? H / base : null, carefulRate: careful ? H / careful : null, ambiguous: n("AMBIGUOUS"), gap: n("GAP"), open: n("OPEN"),
    notTriggered: n("WAITING") + n("WAIT_EXPIRED") + n("INVALID_WAITING"), missing: n("MISSING"), all: outcomes.length };
}

/** Sai số điểm cuối chuẩn hoá theo độ dài sóng 1; mẫu thiếu L1 bị loại và đếm riêng. */
export function endpointError(rows: readonly { end: number; mid: number; l1: number }[]) {
  const e = rows.filter((r) => r.l1 > 0 && Number.isFinite(r.end) && Number.isFinite(r.mid)).map((r) => Math.abs(r.end - r.mid) / r.l1).sort((x, y) => x - y);
  const m = e.length >> 1;
  return { median: e.length ? (e.length % 2 ? e[m] : (e[m - 1] + e[m]) / 2) : null, n: e.length, dropped: rows.length - e.length };
}

/** So hai phiên bản trên CÙNG tập cơ hội: tăng tỷ lệ đúng có điều kiện nhưng giảm số đúng trên mọi cơ hội thì không gọi là cải thiện. */
export function compareCoverage(old: { hits: number; calls: number }, next: { hits: number; calls: number }, opportunities: number) {
  const conditional = next.hits / next.calls - old.hits / old.calls, overall = (next.hits - old.hits) / opportunities;
  return { conditional, overall, coverage: next.calls / opportunities - old.calls / opportunities, improved: conditional > 0 && overall > 0 };
}

export interface Registration { registeredAt: string | null; minGain: number | null; minBlocks: number | null; maxCoverageDrop: number | null }
/** Chỉ đề xuất đổi mặc định khi mọi ngưỡng đã khoá trước, đủ khối, cận dưới 95% vượt ngưỡng và độ phủ không giảm quá mức. */
export function decide(reg: Registration, r: { blocks: number; ciLow: number | null; coverageChange: number; leaks: number }) {
  if (!reg.registeredAt || reg.minGain == null || reg.minBlocks == null || reg.maxCoverageDrop == null) return { adopt: false, reason: "Chưa khoá tiêu chí trước khi kiểm" };
  if (r.leaks > 0) return { adopt: false, reason: "Có lỗi dùng dữ liệu tương lai" };
  if (r.blocks < reg.minBlocks) return { adopt: false, reason: `Chưa đủ khối thời gian (${r.blocks}/${reg.minBlocks})` };
  if (r.ciLow == null || r.ciLow <= reg.minGain) return { adopt: false, reason: "Cận dưới chưa vượt mức cải thiện đã khoá" };
  if (r.coverageChange < -reg.maxCoverageDrop) return { adopt: false, reason: "Độ phủ giảm quá giới hạn" };
  return { adopt: true, reason: "Đạt mọi tiêu chí đã khoá" };
}
