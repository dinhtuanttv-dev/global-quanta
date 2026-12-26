// T-257 (cờ timeSeasonCheck) — SỔ KIỂM MÙA của khối E, phần thuần, chạy trong worker cùng mô hình v2.
// Khối E có hai câu hỏi khác nhau, mỗi câu một thước đo:
//   - 12 thẻ tháng (seasonTimeV2): "tháng này thường đi bao nhiêu?" — lợi suất từng tháng dương lịch.
//   - Sổ kiểm (tệp này): "khoảng ngày nào hay lặp lại, và có lặp lại ở năm khác không?" — vùng tương đồng (seasonPath.ts, cùng cách tìm với lớp Mùa vụ
//     trên chart), chấm lại trên năm KHÔNG dùng để chọn. Vùng được CHỌN vì đẹp nên "5/5 năm" luôn bị thổi phồng: chuỗi ngẫu nhiên năm sau chỉ đúng ~49%.
// Cách tính (luật SKM-1; đổi hằng số nào cũng là phiên bản luật mới, không so được với sổ cũ):
//   - Năm kiểm lại: tối đa 10 năm trọn vẹn liền trước 5 năm chọn + năm nay nếu vùng đã đi hết.
//   - Mức thường: tỷ lệ các đoạn CÙNG ĐỘ DÀI, bắt đầu ngày bất kỳ, đi cùng chiều, trên mọi năm trọn vẹn đang xét của chính mã.
//   - Ước tính = (đúng + K × mức thường) / (số năm + K), Beta-Binomial, khoảng 90%. Khoảng còn trùm mức thường = "chưa khác".
//   - Thành tích: đầu mỗi năm khoá vùng bằng 5 năm trước rồi chấm chính năm đó, đặt cạnh đoạn bất kỳ cùng năm.
// Nguồn giá = chuỗi tham chiếu đã đối chiếu của khối E (chỉ nến đã đóng), nên mọi số trong khối E dùng chung một chuỗi và một ngày cuối.
// MÔ TẢ: SEAS-prereg-v2 không đạt. Sổ KHÔNG góp mốc vào hội tụ (khối H) và không đổi số nào sẵn có.
import { betaBinomialPosterior } from "../cotuc/beta-binomial";
import { SLOTS, currentCurve, findZones, pickMode, slotOf, slotText, yearCurves, yearOf, type SeasonBar, type YearCurve, type Zone } from "../ta-command-center/season/seasonPath";
import type { TimeAnswer } from "./answers";
import type { TimeContext } from "./types";

export const LEDGER = Object.freeze({ rule: "SKM-1", mode: 5, minYears: 4, checkBefore: 10, recordYears: 10, prior: 10, level: 0.9, maxSpan: 6 } as const);

/** pick = năm dùng để chọn vùng; before = năm kiểm lại nằm trước mẫu; after = năm nay, đến sau khi chọn. */
export type LedgerRole = "pick" | "before" | "after";
export type LedgerVerdict = "none" | "same" | "above" | "below";
export interface LedgerEstimate { readonly mean: number; readonly lo: number; readonly hi: number }
export interface LedgerYear { readonly year: number; readonly role: LedgerRole; /** % từ đầu tới cuối vùng. */ readonly pct: number; readonly hit: boolean }
export interface LedgerZone extends Zone {
  readonly years: readonly LedgerYear[];
  /** Năm kiểm lại: số năm đúng chiều / số năm. */ readonly hits: number; readonly checks: number;
  /** Tỷ lệ đoạn bất kỳ cùng độ dài đi cùng chiều (0–1). */ readonly base: number;
  readonly est: LedgerEstimate | null; readonly verdict: LedgerVerdict;
  /** Năm nay chưa đi hết vùng. */ readonly pending: boolean;
  /** Tháng dương lịch nằm phần lớn trong vùng: dùng để đối chiếu với thẻ tháng. */ readonly months: readonly number[];
}
/** Một khoảng tháng trọn vẹn trong cùng năm, vd tháng 4 đến 5: từ giá cuối tháng 3 tới giá cuối tháng 5. */
export interface LedgerSpan { readonly from: number; readonly to: number; readonly up: number; readonly down: number; readonly n: number; readonly mid: number; readonly base: number; readonly est: LedgerEstimate; readonly verdict: LedgerVerdict }
export interface LedgerRecord { readonly hits: number; readonly n: number; readonly from: number; readonly to: number; /** Tỷ lệ đúng của đoạn bất kỳ cùng độ dài, cùng năm (0–1). */ readonly base: number }
export type LedgerPlace = { readonly when: "now" | "next"; readonly i: number; /** Số ngày lịch tới cuối vùng (now) hoặc tới đầu vùng (next). */ readonly days: number } | { readonly when: "done" } | { readonly when: "none" };
export interface SeasonLedger {
  readonly current: number; readonly through: string | null; readonly picked: readonly number[]; readonly missing: readonly number[]; readonly zones: readonly LedgerZone[];
  readonly place: LedgerPlace; readonly spanYears: readonly number[]; readonly spans: readonly LedgerSpan[]; readonly record: LedgerRecord | null;
}

/** Ô −1 = giá cuối năm trước (gốc của đường năm). */
const at = (c: YearCurve, s: number) => (s < 0 ? 0 : c.log[s]);
const move = (c: YearCurve, from: number, to: number) => at(c, to) - at(c, from);
/** Tỷ lệ đoạn dài `len` ngày, bắt đầu ngày bất kỳ, đi theo chiều `dir`. Đứng giá không tính là đúng. Ô chưa có dữ liệu của năm nay bị bỏ. */
export function windowRate(curves: readonly YearCurve[], len: number, dir: 1 | -1): number {
  let hit = 0, n = 0;
  for (const c of curves) for (let s = -1; s + len <= Math.min(c.last, SLOTS - 1); s++) { n++; if (move(c, s, s + len) * dir > 0) hit++; }
  return n ? hit / n : 0.5;
}
function estimate(hits: number, n: number, base: number): LedgerEstimate {
  const p = Math.min(0.98, Math.max(0.02, base)), post = betaBinomialPosterior(hits, n - hits, LEDGER.prior * p, LEDGER.prior * (1 - p), LEDGER.level);
  return { mean: post.mean, lo: post.ci[0], hi: post.ci[1] };
}
const verdictOf = (e: LedgerEstimate, base: number): LedgerVerdict => (e.lo > base ? "above" : e.hi < base ? "below" : "same");

const MONTH_END = Array.from({ length: 12 }, (_, m) => (m === 11 ? SLOTS - 1 : slotOf(`2024-${String(m + 2).padStart(2, "0")}-01`) - 1));
const monthsIn = (from: number, to: number): number[] => MONTH_END.flatMap((end, m) => (Math.min(to, end) - Math.max(from, m ? MONTH_END[m - 1] : -1) >= 15 ? [m + 1] : []));

function judge(z: Zone, picked: readonly YearCurve[], before: readonly YearCurve[], now: YearCurve | null): LedgerZone {
  const row = (c: YearCurve, role: LedgerRole): LedgerYear => { const r = move(c, z.from, z.to); return { year: c.year, role, pct: Math.expm1(r) * 100, hit: r * z.dir > 0 }; };
  const done = now != null && now.last >= z.to;
  const years = [...before.map((c) => row(c, "before")), ...picked.map((c) => row(c, "pick")), ...(done ? [row(now, "after")] : [])];
  const check = years.filter((y) => y.role !== "pick"), hits = check.filter((y) => y.hit).length;
  const base = windowRate([...before, ...picked], z.to - z.from, z.dir), est = check.length ? estimate(hits, check.length, base) : null;
  return { ...z, years, hits, checks: check.length, base, est, verdict: est ? verdictOf(est, base) : "none", pending: !done, months: monthsIn(z.from, z.to) };
}

/** Mọi khoảng 1 đến 6 tháng trong cùng năm. Không dính tới việc chọn vùng nên dùng được tất cả các năm. */
function spansOf(full: readonly YearCurve[], now: YearCurve | null): LedgerSpan[] {
  if (full.length < LEDGER.minYears) return [];
  const out: LedgerSpan[] = [];
  for (let a = 0; a < 12; a++) for (let b = a; b < Math.min(12, a + LEDGER.maxSpan); b++) {
    const s = a ? MONTH_END[a - 1] : -1, e = MONTH_END[b], r = [...full, ...(now && now.last >= e ? [now] : [])].map((c) => move(c, s, e)).sort((x, y) => x - y), n = r.length, h = n >> 1;
    const up = r.filter((x) => x > 0).length, base = windowRate(full, e - s, 1), est = estimate(up, n, base);
    out.push({ from: a + 1, to: b + 1, up, down: r.filter((x) => x < 0).length, n, mid: Math.expm1(n % 2 ? r[h] : (r[h - 1] + r[h]) / 2) * 100, base, est, verdict: verdictOf(est, base) });
  }
  return out;
}

/** Cuốn chiếu: vùng của năm Y chỉ học từ Y−5…Y−1. Vùng của năm nay chưa đi hết thì chưa chấm. */
export function trackRecord(curves: ReadonlyMap<number, YearCurve>, now: YearCurve | null, current: number): LedgerRecord | null {
  let hits = 0, n = 0, base = 0, from = Infinity, to = -Infinity;
  for (let y = current - LEDGER.recordYears + 1; y <= current; y++) {
    const c = y === current ? now : curves.get(y);
    if (!c) continue;
    for (const z of findZones(pickMode(curves, y, LEDGER.mode).years.map((v) => v.log))) {
      if (c.last < z.to) continue;
      n++; if (move(c, z.from, z.to) * z.dir > 0) hits++;
      base += windowRate([c], z.to - z.from, z.dir);
      from = Math.min(from, y); to = Math.max(to, y);
    }
  }
  return n ? { hits, n, from, to, base: base / n } : null;
}

/** Chỉ xét trong năm nay: sang năm mới, vùng được khoá lại bằng năm năm khác nên không được hẹn trước vùng của năm sau. */
function placeOf(zones: readonly Zone[], today: string): LedgerPlace {
  if (!zones.length) return { when: "none" };
  const t = slotOf(today), i = zones.findIndex((z) => t < z.to);
  return i < 0 ? { when: "done" } : t >= zones[i].from ? { when: "now", i, days: zones[i].to - t } : { when: "next", i, days: zones[i].from - t };
}

export function buildSeasonLedger(ref: Pick<TimeContext, "closedDaily" | "today" | "dataThrough">): SeasonLedger {
  const bars: readonly SeasonBar[] = ref.closedDaily, current = yearOf(ref.today), curves = yearCurves(bars, current), { years: picked, missing } = pickMode(curves, current, LEDGER.mode), now = currentCurve(bars, current);
  const first = current - LEDGER.mode, before = [...curves.values()].filter((c) => c.year < first && c.year >= first - LEDGER.checkBefore).sort((x, y) => x.year - y.year), full = [...before, ...picked];
  const zones = findZones(picked.map((c) => c.log)).map((z) => judge(z, picked, before, now));
  return { current, through: ref.dataThrough, picked: picked.map((c) => c.year), missing, zones, place: placeOf(zones, ref.today), spanYears: full.map((c) => c.year), spans: spansOf(full, now), record: trackRecord(curves, now, current) };
}

// ---- Chữ ----
export const VERDICT_TEXT: Record<LedgerVerdict, string> = { none: "Chưa có năm kiểm lại", same: "Chưa khác mức thường", above: "Hơn mức thường", below: "Kém mức thường" };
const p0 = (x: number) => `${Math.round(x * 100)}%`;
const range = (ys: readonly number[]) => (ys.length ? `${ys[0]} đến ${ys[ys.length - 1]}` : "");
export const zoneText = (z: Zone): string => `vùng ${z.dir > 0 ? "tăng" : "giảm"} ${slotText(z.from)} đến ${slotText(z.to)}`;
export const estimateText = (e: LedgerEstimate | null, base: number): string => (e ? `Ước tính ${p0(e.mean)} (${p0(e.lo)} đến ${p0(e.hi)}) · mức thường ${p0(base)}` : `Mức thường ${p0(base)}`);
export const recordText = (r: LedgerRecord | null): string => (r ? `Đầu mỗi năm khoá vùng bằng 5 năm trước rồi chấm chính năm đó: đúng ${r.hits}/${r.n} vùng (${r.from === r.to ? r.from : `${r.from} đến ${r.to}`}). Đoạn ngày bất kỳ trong cùng các năm: ${p0(r.base)}.` : "Chưa đủ năm để chấm cách khoá vùng này trên mã.");
/** Hôm nay đứng ở đâu so với các vùng của năm nay. */
export function placeText(l: SeasonLedger): string {
  const { place: p, zones, current, picked } = l;
  if (picked.length < LEDGER.minYears) return `Cần ít nhất ${LEDGER.minYears} năm trọn vẹn trong 5 năm gần nhất để tìm vùng, mã này có ${picked.length}.`;
  if (p.when === "none") return `Không có khoảng nào từ bốn tuần trở lên mà các năm ${range(picked)} đều đi cùng chiều.`;
  if (p.when === "done") return `Các vùng của năm ${current} đã đi qua. Vùng của năm ${current + 1} được tính lại sau phiên cuối năm ${current}.`;
  const z = zones[p.i], name = zoneText(z);
  return p.when === "now" ? `Đang trong ${name}, còn ${p.days} ngày.` : `Đang ngoài vùng. Gần nhất là ${name}, còn ${p.days} ngày.`;
}
/** Thẻ thứ bảy của khối A; chỉ ghép khi cờ bật. */
export function seasonAnswer(l: SeasonLedger, quality: TimeAnswer["quality"]): TimeAnswer {
  const p = l.place, z = p.when === "now" || p.when === "next" ? l.zones[p.i] : null, checks = z ? z.checks : l.zones.reduce((a, v) => a + v.checks, 0), odd = l.zones.filter((v) => v.verdict === "above" || v.verdict === "below").length;
  const tail = z ? (z.checks ? ` Năm kiểm lại đúng ${z.hits}/${z.checks}. ${estimateText(z.est, z.base)}. ${VERDICT_TEXT[z.verdict]}.` : ` ${VERDICT_TEXT.none}.`)
    : l.zones.length ? ` ${l.zones.map((v) => `${zoneText(v)[0].toUpperCase()}${zoneText(v).slice(1)}: năm kiểm lại đúng ${v.hits}/${v.checks}`).join(". ")}. ${odd ? `${odd} vùng khác mức thường` : "Chưa vùng nào khác mức thường"}.` : "";
  return { id: "season", text: placeText(l) + tail, n: checks, quality: l.picked.length < LEDGER.minYears ? "na" : quality === "ok" && checks < 10 ? "partial" : quality, basis: `Luật ${LEDGER.rule}. Vùng chọn từ ${range(l.picked) || "chưa đủ năm"}, chấm lại trên năm khác. Số liệu chi tiết ở khối E` };
}
