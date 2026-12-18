// C6 (kế hoạch "ngôi sao phát sáng"): backtest lực và độ bền trước khi bật cờ watchlistPulse.
//
// Chạy lại từng phút như phiên thật, bằng ĐÚNG các hàm đang chạy thật:
// - dòng lệnh theo phút: buildFlowState của Gateway (C4/C5), gọi lại ở mỗi phút với nến đã đóng tới phút đó,
//   ghép như tin delta mà trình duyệt nhận;
// - số nền: dailyBaseline và exchangeCurves của Gateway (C3), chỉ từ phiên TRƯỚC ngày đang chạy lại;
// - lực và độ bền: stepPulse của C5 (src/lib/watchlistPulse.ts).
// Ngưỡng nằm trong tệp đăng ký trước (docs/watchlist-pulse/prereg-wp-1.0.0.json); bộ chạy từ chối nếu ngưỡng trong code khác tệp.
// Báo cáo chỉ đo trạng thái có giữ hay không (giá còn cùng phía P̄), không đo lời lỗ và không phải khuyến nghị mua bán.

import { buildFlowState } from '../../backend/src/market/watchlists/watchlistFlow.js';
import { dailyBaseline, exchangeCurves } from '../../backend/src/market/watchlists/watchlistBaseline.js';
import {
  PULSE_CFG, applyFlowMessage, minutesElapsedAt, stepPulse, toVnd,
  type FlowMessage, type FlowSeries, type PulseBaseline, type PulseState, type VolumeCurve,
} from './watchlistPulse';

export interface DailyBar { date: string; open?: number; high: number; low: number; close: number; volume: number; value?: number | null }
export interface MinuteBar { date: string; open?: number; high: number; low: number; close: number; volume: number }
export interface LrMinute { date: string; minute: number; buy: number; sell: number; unknown?: number }
export interface SymbolData { symbol: string; exchange: string; daily: DailyBar[]; minutes: MinuteBar[]; leeReady?: LrMinute[] }

export interface Prereg {
  id: string;
  pulse: Record<string, unknown>;
  data: {
    sessions: number; devSessions: number; testSessions: number; minMedianValueVnd: number; valueWindow: number;
    curveSessions: number; curveSamplePerExchange: number; priceBand: Record<string, number>;
  };
  questions: { q1: { horizons: number[]; rvolBuckets: number[] }; q2: { maxShareForce2: number; maxMedianFlipsPerSession: number }; q3: { minCorrelation: number } };
  verdict: { horizon: number; ci: number; bootstrap: { resamples: number; seed: number }; minObservationsD2: number; minSessionsWithD2: number };
}

/** Một phút đã chạy lại của một mã. */
export interface ReplayRow {
  minute: number;
  elapsed: number;
  direction: PulseState['direction'];
  force: number;
  durability: number;
  rvol: number | null;
  ofi15: number | null;
  ofiLr: number | null;
  close: number;
  vwap: number;
}

const day = (s: string) => String(s).slice(0, 10);
const minuteOf = (iso: string) => { const m = String(iso).match(/T(\d{2}):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const sign = (d: PulseState['direction']) => (d === 'up' ? 1 : d === 'down' ? -1 : 0);
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };

/** Ngưỡng trong code phải trùng tệp đăng ký trước. */
export function assertPreregMatches(prereg: Prereg): void {
  const code = JSON.parse(JSON.stringify(PULSE_CFG));
  const diff = Object.keys({ ...code, ...prereg.pulse }).filter((k) => JSON.stringify(code[k]) !== JSON.stringify(prereg.pulse[k]));
  if (diff.length) throw new Error(`Ngưỡng trong code khác tệp đăng ký trước ${prereg.id}: ${diff.join(', ')}. Lập đăng ký trước mới, không sửa tệp cũ.`);
}

/** Trần/sàn ước từ tham chiếu và biên độ sàn, làm tròn theo bước giá (HOSE 10/50/100 đồng, HNX/UPCOM 100 đồng). */
export function priceLimits(refPrice: number, exchange: string, band: Record<string, number>) {
  const ex = exchange in band ? exchange : 'HOSE';
  const k = refPrice < 500 ? 1000 : 1; // giá nghìn đồng -> đồng để làm tròn
  const ref = refPrice * k;
  const tick = (p: number) => (ex !== 'HOSE' ? 100 : p < 10_000 ? 10 : p < 50_000 ? 50 : 100);
  const up = ref * (1 + band[ex]), dn = ref * (1 - band[ex]);
  const ceiling = Math.floor(up / tick(up) + 1e-9) * tick(up);
  const floor = Math.ceil(dn / tick(dn) - 1e-9) * tick(dn);
  return { ceiling: ceiling / k, floor: floor / k };
}

/** Phiên có nến phút, theo thứ tự. */
export function sessionDates(data: SymbolData[]): string[] {
  const set = new Set<string>();
  for (const s of data) for (const b of s.minutes) set.add(day(b.date));
  return [...set].sort();
}

const dailyValue = (b: DailyBar) => (Number.isFinite(b.value) && (b.value as number) > 0 ? (b.value as number) : toVnd(b.close) * (b.volume || 0));

interface Prepared { symbol: string; exchange: string; daily: DailyBar[]; byDay: Map<string, MinuteBar[]>; lrByDay: Map<string, LrMinute[]> }

export function prepare(data: SymbolData[]): Prepared[] {
  return data.map((s) => {
    const byDay = new Map<string, MinuteBar[]>();
    for (const b of [...s.minutes].sort((a, b) => a.date.localeCompare(b.date))) {
      const d = day(b.date);
      if (!byDay.has(d)) byDay.set(d, []);
      byDay.get(d)!.push(b);
    }
    const lrByDay = new Map<string, LrMinute[]>();
    for (const m of s.leeReady ?? []) { if (!lrByDay.has(m.date)) lrByDay.set(m.date, []); lrByDay.get(m.date)!.push(m); }
    return { symbol: s.symbol, exchange: s.exchange, daily: [...s.daily].sort((a, b) => day(a.date).localeCompare(day(b.date))), byDay, lrByDay };
  });
}

/** Đường cong F(m) theo sàn cho ngày `date`: mẫu = N mã có GT lớn nhất phiên trước, nến phút của tối đa `curveSessions` phiên trước. */
export function curvesFor(prepared: Prepared[], dates: string[], date: string, prereg: Prereg) {
  const prior = dates.filter((d) => d < date).slice(-prereg.data.curveSessions);
  if (!prior.length) return { HOSE: null, HNX: null, UPCOM: null } as Record<string, VolumeCurve | null>;
  const prev = prior[prior.length - 1];
  const byEx: Record<string, { p: Prepared; v: number }[]> = {};
  for (const p of prepared) {
    const bar = p.daily.find((b) => day(b.date) === prev);
    if (!bar) continue;
    (byEx[p.exchange] ??= []).push({ p, v: dailyValue(bar) });
  }
  const perTicker = Object.entries(byEx).flatMap(([exchange, rows]) => rows.sort((a, b) => b.v - a.v).slice(0, prereg.data.curveSamplePerExchange)
    .map(({ p }) => ({ exchange, bars: prior.flatMap((d) => p.byDay.get(d) ?? []) })));
  return exchangeCurves(perTicker, { closedThrough: prev }) as Record<string, VolumeCurve | null>;
}

/** Mã đủ thanh khoản ở ngày `date`: GT trung vị của `valueWindow` phiên trước ≥ ngưỡng. */
export function eligible(p: Prepared, date: string, prereg: Prereg): boolean {
  const prior = p.daily.filter((b) => day(b.date) < date).slice(-prereg.data.valueWindow);
  if (prior.length < prereg.data.valueWindow) return false;
  return (median(prior.map(dailyValue)) ?? 0) >= prereg.data.minMedianValueVnd;
}

const ofiOf = (rows: { buy: number; sell: number }[]) => {
  let b = 0, s = 0;
  for (const r of rows) { b += r.buy; s += r.sell; }
  return b + s > 0 ? (b - s) / (b + s) : null;
};

/**
 * Chạy lại một phiên của một mã từng phút. Ở phút m chỉ thấy nến có phút ≤ m (như Gateway gửi tin sau khi phút đóng);
 * phút mới được ghép vào chuỗi như tin delta, rồi stepPulse từng phút.
 */
export function replaySession(args: {
  date: string; bars: MinuteBar[]; refPrice: number; exchange: string; baseline: PulseBaseline; band: Record<string, number>; leeReady?: LrMinute[];
}): ReplayRow[] {
  const { date, bars, refPrice, exchange, baseline } = args;
  const { ceiling, floor } = priceLimits(refPrice, exchange, args.band);
  const minutes = [...new Set(bars.map((b) => minuteOf(b.date)).filter((m): m is number => m !== null))].sort((a, b) => a - b);
  const lr = (args.leeReady ?? []).filter((m) => m.minute >= PULSE_CFG.continuousStart + 1 && m.minute < PULSE_CFG.atcStart);
  const out: ReplayRow[] = [];
  let series: FlowSeries | undefined;
  let state: PulseState | null = null;
  let through = -1;
  for (const m of minutes) {
    if (m < PULSE_CFG.continuousStart + 1 || m >= PULSE_CFG.atcStart) continue;
    const st = buildFlowState({ date, bars, refPrice, tickFlow: null, closedThrough: m });
    if (!st) continue;
    const fresh = st.minutes.filter((x: { minute: number }) => x.minute > through);
    if (!fresh.length) continue;
    const msg: FlowMessage = { symbol: '', date, through: st.through, mode: series ? 'delta' : 'snapshot', source: st.source, coverage: st.coverage, vwap: st.vwap, minutes: series ? fresh : st.minutes };
    series = applyFlowMessage(series, msg);
    through = st.through;
    for (const f of fresh) {
      state = stepPulse(state, { minute: f.minute, series, baseline, refPrice, ceiling, floor });
      const row = series.minutes.find((x) => x.minute === f.minute);
      if (!row || row.close === null || row.vwap === null) continue;
      const lrWin = lr.filter((x) => x.minute <= f.minute && x.minute > f.minute - PULSE_CFG.ofiWindow);
      out.push({
        minute: f.minute, elapsed: minutesElapsedAt(exchange, f.minute + 1), direction: state.direction, force: state.force, durability: state.durability,
        rvol: state.rvol, ofi15: state.ofi15, ofiLr: lrWin.length ? ofiOf(lrWin) : null, close: row.close, vwap: row.vwap,
      });
    }
  }
  return out;
}

export interface SessionResult { date: string; symbol: string; rows: ReplayRow[] }

/** Chạy lại mọi mã đủ điều kiện ở mọi phiên chạy được (có số nền và đường cong từ phiên trước). */
export function runReplay(data: SymbolData[], prereg: Prereg, { onProgress }: { onProgress?: (date: string) => void } = {}): { dates: string[]; results: SessionResult[] } {
  const prepared = prepare(data);
  const all = sessionDates(data);
  const results: SessionResult[] = [];
  const usable: string[] = [];
  for (const date of all) {
    const curves = curvesFor(prepared, all, date, prereg);
    let any = false;
    for (const p of prepared) {
      const bars = p.byDay.get(date);
      const curve = curves[p.exchange] ?? null;
      if (!bars?.length || !curve || !eligible(p, date, prereg)) continue;
      const priorDaily = p.daily.filter((b) => day(b.date) < date);
      const prev = priorDaily[priorDaily.length - 1];
      if (!prev) continue;
      const b = dailyBaseline(priorDaily, { closedThrough: day(prev.date) });
      if (!b.avgVol20 || !b.atr14Pct) continue;
      const baseline: PulseBaseline = { avgVol20: b.avgVol20, atr14Pct: b.atr14Pct, exchange: p.exchange, curve };
      // Giá tham chiếu: giá đóng nến phút cuối của phiên trước (cùng cơ sở giá danh nghĩa với nến phút); thiếu thì dùng nến ngày.
      const prevDay = all.filter((d) => d < date).reverse().find((d) => p.byDay.has(d));
      const prevBars = prevDay === day(prev.date) ? p.byDay.get(prevDay) : undefined;
      const refPrice = prevBars?.length ? prevBars[prevBars.length - 1].close : prev.close;
      const rows = replaySession({ date, bars, refPrice, exchange: p.exchange, baseline, band: prereg.data.priceBand, leeReady: p.lrByDay.get(date) });
      if (rows.length) { results.push({ date, symbol: p.symbol, rows }); any = true; }
    }
    if (any) usable.push(date);
    onProgress?.(date);
  }
  return { dates: usable, results };
}

/** Tách phiên: lấy `sessions` phiên chạy được cuối cùng, phần đầu để chỉnh, phần sau để kiểm tra. */
export function splitSessions(dates: string[], prereg: Prereg) {
  const used = dates.slice(-prereg.data.sessions);
  const dev = used.slice(0, Math.max(0, used.length - prereg.data.testSessions));
  const test = used.slice(dev.length);
  return { dev: dev.slice(-prereg.data.devSessions), test, enough: used.length >= prereg.data.sessions };
}

interface Obs { date: string; force: number; durability: number; bucket: number; held: Record<number, boolean> }

/** Quan sát cho câu 1: phút có hướng, cùng kết quả "giá còn cùng phía P̄ sau h phút giao dịch". */
export function observations(results: SessionResult[], prereg: Prereg): Obs[] {
  const hs = prereg.questions.q1.horizons, buckets = prereg.questions.q1.rvolBuckets;
  const out: Obs[] = [];
  for (const r of results) {
    const rows = r.rows;
    for (let i = 0; i < rows.length; i++) {
      const s = sign(rows[i].direction);
      if (!s) continue;
      const held: Record<number, boolean> = {};
      let ok = true;
      for (const h of hs) {
        let j = i + 1;
        while (j < rows.length && rows[j].elapsed < rows[i].elapsed + h) j++;
        if (j >= rows.length) { ok = false; break; }
        held[h] = Math.sign(rows[j].close - rows[j].vwap) === s;
      }
      if (!ok) continue;
      const rv = rows[i].rvol ?? 0;
      out.push({ date: r.date, force: rows[i].force, durability: rows[i].durability, bucket: buckets.filter((b) => rv >= b).length, held });
    }
  }
  return out;
}

const rate = (xs: Obs[], h: number) => (xs.length ? xs.filter((o) => o.held[h]).length / xs.length : null);

/** Chênh lệch tỷ lệ còn giữ của bền 2 so với bền 0 cùng mức lực (trọng số theo số quan sát bền 2 ở từng mức lực). */
export function matchedDiff(obs: Obs[], h: number): { p2: number | null; p0: number | null; pRand: number | null; diff: number | null; diffRand: number | null; n2: number; n0: number } {
  const d2 = obs.filter((o) => o.force >= 1 && o.durability === 2);
  const d0 = obs.filter((o) => o.force >= 1 && o.durability === 0);
  const p2 = rate(d2, h);
  let p0 = 0, w = 0, pR = 0, wR = 0;
  for (const f of [1, 2, 3]) {
    const n = d2.filter((o) => o.force === f).length;
    const r0 = rate(d0.filter((o) => o.force === f), h);
    if (n && r0 !== null) { p0 += n * r0; w += n; }
  }
  for (const b of new Set(d2.map((o) => o.bucket))) {
    const n = d2.filter((o) => o.bucket === b).length;
    const rr = rate(obs.filter((o) => o.bucket === b), h);
    if (n && rr !== null) { pR += n * rr; wR += n; }
  }
  const p0w = w ? p0 / w : null, pRw = wR ? pR / wR : null;
  return { p2, p0: p0w, pRand: pRw, diff: p2 !== null && p0w !== null ? p2 - p0w : null, diffRand: p2 !== null && pRw !== null ? p2 - pRw : null, n2: d2.length, n0: d0.length };
}

/** PRNG cố định để khoảng tin cậy lặp lại được. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Khoảng tin cậy bootstrap theo cụm phiên (rút lại cả phiên, vì các phút trong một phiên phụ thuộc nhau). */
export function bootstrapDiff(obs: Obs[], h: number, { resamples, seed, ci }: { resamples: number; seed: number; ci: number }) {
  const byDate = new Map<string, Obs[]>();
  for (const o of obs) { if (!byDate.has(o.date)) byDate.set(o.date, []); byDate.get(o.date)!.push(o); }
  const dates = [...byDate.keys()];
  if (!dates.length) return null;
  const rnd = mulberry32(seed);
  const diffs: number[] = [];
  for (let k = 0; k < resamples; k++) {
    const sample: Obs[] = [];
    for (let i = 0; i < dates.length; i++) sample.push(...byDate.get(dates[Math.floor(rnd() * dates.length)])!);
    const d = matchedDiff(sample, h).diff;
    if (d !== null) diffs.push(d);
  }
  if (diffs.length < resamples * 0.9) return null;
  diffs.sort((a, b) => a - b);
  const lo = diffs[Math.floor(((1 - ci) / 2) * (diffs.length - 1))], hi = diffs[Math.ceil((1 - (1 - ci) / 2) * (diffs.length - 1))];
  return { lo, hi };
}

/** Câu 2: tỷ lệ phút có lực ≥ 2 (trung vị theo mã) và số lần đổi hướng mỗi phiên (trung vị). */
export function noise(results: SessionResult[]) {
  const bySym = new Map<string, { f2: number; n: number }>();
  const flips: number[] = [];
  for (const r of results) {
    const s = bySym.get(r.symbol) ?? { f2: 0, n: 0 };
    let last = 0, n = 0;
    for (const row of r.rows) {
      s.n++;
      if (row.force >= 2) s.f2++;
      const d = sign(row.direction);
      if (d) { if (last && d !== last) n++; last = d; }
    }
    bySym.set(r.symbol, s);
    flips.push(n);
  }
  const shares = [...bySym.values()].filter((s) => s.n).map((s) => s.f2 / s.n);
  return { medianShareForce2: median(shares), symbols: shares.length, medianFlipsPerSession: median(flips), sessions: flips.length };
}

/** Câu 3: tương quan Pearson giữa OFI15 theo BVC và theo Lee–Ready, trên các phút có cả hai. */
export function bvcVsLr(results: SessionResult[]) {
  const xs: number[] = [], ys: number[] = [];
  for (const r of results) for (const row of r.rows) if (row.ofi15 !== null && row.ofiLr !== null) { xs.push(row.ofi15); ys.push(row.ofiLr); }
  const n = xs.length;
  if (n < 30) return { n, r: null };
  const mx = xs.reduce((a, v) => a + v, 0) / n, my = ys.reduce((a, v) => a + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return { n, r: sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null };
}

export type Verdict = 'DAT' | 'KHONG_DAT' | 'KHONG_DU_DU_LIEU';

export function evaluate(results: SessionResult[], dates: string[], prereg: Prereg) {
  const split = splitSessions(dates, prereg);
  const part = (ds: string[]) => {
    const set = new Set(ds);
    const res = results.filter((r) => set.has(r.date));
    const obs = observations(res, prereg);
    const q1 = Object.fromEntries(prereg.questions.q1.horizons.map((h) => [h, matchedDiff(obs, h)]));
    const d1 = Object.fromEntries(prereg.questions.q1.horizons.map((h) => [h, rate(obs.filter((o) => o.force >= 1 && o.durability === 1), h)]));
    return { sessions: ds.length, symbolSessions: res.length, observations: obs.length, q1, d1, q2: noise(res), q3: bvcVsLr(res), obs };
  };
  const dev = part(split.dev), test = part(split.test);
  const h = prereg.verdict.horizon;
  const ci = bootstrapDiff(test.obs, h, { resamples: prereg.verdict.bootstrap.resamples, seed: prereg.verdict.bootstrap.seed, ci: prereg.verdict.ci });
  const sessionsWithD2 = new Set(test.obs.filter((o) => o.force >= 1 && o.durability === 2).map((o) => o.date)).size;
  const t = test.q1[h];
  let verdict: Verdict;
  const reasons: string[] = [];
  if (!split.enough) reasons.push(`chỉ có ${split.dev.length + split.test.length} phiên chạy được, cần ${prereg.data.sessions}`);
  if (t.n2 < prereg.verdict.minObservationsD2) reasons.push(`bền mức 2 chỉ có ${t.n2} quan sát ở phần kiểm tra, cần ${prereg.verdict.minObservationsD2}`);
  if (sessionsWithD2 < prereg.verdict.minSessionsWithD2) reasons.push(`bền mức 2 chỉ xuất hiện ở ${sessionsWithD2} phiên kiểm tra, cần ${prereg.verdict.minSessionsWithD2}`);
  if (reasons.length || t.diff === null || !ci) verdict = 'KHONG_DU_DU_LIEU';
  else verdict = t.diff > 0 && ci.lo > 0 ? 'DAT' : 'KHONG_DAT';
  const strip = ({ obs: _obs, ...rest }: typeof dev) => rest;
  return {
    prereg: prereg.id, verdict, reasons, horizon: h, ci, sessionsWithD2,
    split: { dev: [split.dev[0] ?? null, split.dev[split.dev.length - 1] ?? null], test: [split.test[0] ?? null, split.test[split.test.length - 1] ?? null] },
    dev: strip(dev), test: strip(test),
    targets: {
      q2ShareForce2: test.q2.medianShareForce2 !== null ? test.q2.medianShareForce2 <= prereg.questions.q2.maxShareForce2 : null,
      q2Flips: test.q2.medianFlipsPerSession !== null ? test.q2.medianFlipsPerSession <= prereg.questions.q2.maxMedianFlipsPerSession : null,
      q3BvcOk: test.q3.r !== null ? test.q3.r >= prereg.questions.q3.minCorrelation : null,
    },
  };
}

export type BacktestReport = ReturnType<typeof evaluate>;

const pct = (x: number | null | undefined) => (x === null || x === undefined ? '—' : `${(x * 100).toFixed(1).replace('.', ',')}%`);
const pp = (x: number | null | undefined) => (x === null || x === undefined ? '—' : `${x >= 0 ? '+' : '−'}${(Math.abs(x) * 100).toFixed(1).replace('.', ',')} điểm %`);

/** Báo cáo dạng chữ (Markdown) để đọc và dán vào kế hoạch. */
export function reportMarkdown(r: BacktestReport): string {
  const label = { DAT: 'ĐẠT', KHONG_DAT: 'KHÔNG ĐẠT', KHONG_DU_DU_LIEU: 'KHÔNG ĐỦ DỮ LIỆU' }[r.verdict];
  const q1 = (p: BacktestReport['dev']) => Object.entries(p.q1).map(([h, x]) =>
    `| ${h} phút | ${pct(x.p2)} (${x.n2}) | ${pct(p.d1[Number(h)])} | ${pct(x.p0)} (${x.n0}) | ${pct(x.pRand)} | ${pp(x.diff)} | ${pp(x.diffRand)} |`).join('\n');
  const part = (name: string, p: BacktestReport['dev']) => [
    `### ${name}: ${p.sessions} phiên, ${p.symbolSessions} lượt mã-phiên, ${p.observations} phút có hướng`,
    '',
    '| Sau | Bền 2 (số phút) | Bền 1 | Bền 0 cùng lực (số phút) | Phút bất kỳ cùng nhóm RVOL | Bền 2 − bền 0 | Bền 2 − phút bất kỳ |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    q1(p),
    '',
    `Độ nhiễu: trung vị tỷ lệ phút có lực ≥ 2 theo mã ${pct(p.q2.medianShareForce2)} (${p.q2.symbols} mã); trung vị số lần đổi hướng mỗi phiên ${p.q2.medianFlipsPerSession === null ? '—' : String(p.q2.medianFlipsPerSession).replace('.', ',')}.`,
    `BVC so với Lee–Ready: ${p.q3.r === null ? `chưa đủ phút có cả hai (${p.q3.n})` : `tương quan OFI15 ${p.q3.r.toFixed(2).replace('.', ',')} trên ${p.q3.n} phút`}.`,
  ].join('\n');
  return [
    `# Backtest ngôi sao Danh mục (${r.prereg}): ${label}`,
    '',
    r.reasons.length ? `Lý do: ${r.reasons.join('; ')}.` : `Bền mức 2 so với bền mức 0 cùng lực, sau ${r.horizon} phút, phần kiểm tra: ${pp(r.test.q1[r.horizon].diff)}, khoảng tin cậy 95% ${r.ci ? `${pp(r.ci.lo)} tới ${pp(r.ci.hi)}` : '—'}.`,
    '',
    `Phần chỉnh: ${r.split.dev[0] ?? '—'} → ${r.split.dev[1] ?? '—'}. Phần kiểm tra: ${r.split.test[0] ?? '—'} → ${r.split.test[1] ?? '—'}.`,
    '',
    part('Phần kiểm tra', r.test),
    '',
    part('Phần chỉnh (chỉ để tham khảo, không dùng kết luận)', r.dev),
    '',
    'Báo cáo chỉ đo trạng thái có giữ hay không, không đo lời lỗ, và không dùng để nói sao giúp kiếm tiền.',
  ].join('\n');
}
