import { describe, expect, it } from "vitest";
import { analyze3 } from "../../quant-core/mtf3/frame";
import { wyckoffProScreen } from "../../quant-core/wyckoffPro/screen";
import type { NoteModel, PatternNotesDoc } from "../../../hooks/usePatternNotes";
import type { OhlcvBar } from "../types";
import { computeTier1, countLine, MIN_BARS, priceVolAt, stageDir, wyDir } from "./tier1";
import { briefTexts, composeBrief, noteClusterKey, type BriefInput } from "./composeBrief";
import { consensusCount, dependencyGroup } from "./consensus";
import { bannedIn, BRIEF_BANNED_RE, BRIEF_FOOTER, BRIEF_LABEL, BRIEF_NO_EDGE } from "./wording";
// @ts-expect-error — mô-đun JS của Gateway, chỉ dùng để đối chiếu luật
import { dependencyGroup as dgJs, filterConsensus } from "../../../../backend/src/market/strategies/pring/consensus.js";
// @ts-expect-error — mô-đun JS của Gateway
import { BANNED_RE } from "../../../../backend/src/market/strategies/patternExplain.js";
import { noteClusterKey as blockKey } from "../../../components/MainTabs/TaVnIndex/smartnote/PatternNotesBlock";

// Chuỗi nến ngày giả lập có xu hướng đổi pha (ngẫu nhiên có seed) — đủ dài để có MA200 + Wyckoff.
function series(n: number, seed = 7): OhlcvBar[] {
  let s = seed, p = 20_000;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const out: OhlcvBar[] = [];
  const d0 = Date.UTC(2015, 0, 5);
  for (let i = 0, day = 0; i < n; day++) {
    const dt = new Date(d0 + day * 86_400_000);
    if (dt.getUTCDay() === 0 || dt.getUTCDay() === 6) continue;
    const drift = Math.sin(i / 90) * 0.004;
    const o = p, c = Math.max(1000, o * (1 + drift + (rnd() - 0.5) * 0.03));
    const h = Math.max(o, c) * (1 + rnd() * 0.01), l = Math.min(o, c) * (1 - rnd() * 0.01);
    out.push({ date: dt.toISOString().slice(0, 10), open: o, high: h, low: l, close: c, volume: Math.round(1e6 * (0.5 + rnd()) * (1 + Math.max(0, drift) * 80)) } as OhlcvBar);
    p = c; i++;
  }
  return out;
}

// Luật ĐÚNG như docs/ta-brief-t235/bt/measure.mjs (mapStruct / mapWy / mom) — viết lại độc lập để đối chiếu.
function measureRule(bars: OhlcvBar[]) {
  const a = analyze3(bars), t = bars.length - 1;
  const st = a.D.stage.stage[t];
  const f = wyckoffProScreen(bars)?.D;
  const wy = !f || f.status === "failed" ? 0 : f.side === "long" ? 1 : f.side === "short" ? -1 : 0;
  const vol = bars.map((b) => Number(b.volume) || 0), cs = [0]; for (const v of vol) cs.push(cs[cs.length - 1] + v);
  const avg = (k: number) => (t + 1 >= k ? (cs[t + 1] - cs[t + 1 - k]) / k : NaN);
  const e50 = a.D.r.ema50[t], c = bars[t].close, vr = avg(20) / avg(60);
  const mom = !Number.isFinite(e50) || !Number.isFinite(vr) ? 0 : vr >= 1 && c > e50 ? 1 : vr >= 1 && c < e50 ? -1 : 0;
  return [st === "S2" ? 1 : st === "S4" ? -1 : 0, wy, mom];
}
const sign = (d: string) => (d === "up" ? 1 : d === "down" ? -1 : 0);

describe("T-235 tầng 1 — khớp luật đã đo", () => {
  const all = series(900);
  it("ba nhóm khớp measure.mjs tại nhiều điểm cắt", () => {
    let checked = 0;
    for (const n of [260, 333, 410, 505, 620, 700, 812, 900]) {
      const bars = all.slice(0, n);
      const t1 = computeTier1(bars);
      expect(t1.groups.map((g) => sign(g.dir))).toEqual(measureRule(bars));
      checked++;
    }
    expect(checked).toBe(8);
  });
  it("truyền sẵn wyScreen cho kết quả như tự tính", () => {
    const bars = all.slice(0, 640);
    expect(computeTier1(bars, wyckoffProScreen(bars)).groups).toEqual(computeTier1(bars).groups);
  });
  it("ít hơn 60 nến → thiếu dữ liệu, độ phủ 0", () => {
    const t1 = computeTier1(all.slice(0, MIN_BARS - 1));
    expect(t1.coverage).toBe(0);
    expect(t1.groups.every((g) => g.dir === "none")).toBe(true);
    expect(countLine(t1)).toMatch(/Chưa đủ nến/);
  });
  it("đếm hướng: up + down + neutral = độ phủ; câu không có nhãn tổng", () => {
    const t1 = computeTier1(all.slice(0, 700));
    expect(t1.up + t1.down + t1.neutral).toBe(t1.coverage);
    expect(countLine(t1)).not.toMatch(/thuận|mâu thuẫn|điểm/i);
  });
  it("ánh xạ giai đoạn và Wyckoff", () => {
    expect(["S1", "S2", "S3", "S4", "NA"].map((s) => stageDir(s as never))).toEqual(["neutral", "up", "neutral", "down", "none"]);
    expect(wyDir(null)).toBe("neutral");
    expect(wyDir({ D: { side: "long", status: "failed" } } as never)).toBe("neutral");
    expect(wyDir({ D: { side: "short", status: "active" } } as never)).toBe("down");
  });
  it("tuổi Giá–KL đếm đúng số nến liên tiếp cùng trạng thái", () => {
    const bars = all.slice(0, 700), t1 = computeTier1(bars), a = analyze3(bars);
    const cs = [0]; for (const b of bars) cs.push(cs[cs.length - 1] + b.volume);
    const cur = priceVolAt(a, cs, bars.length - 1);
    let n = 0; for (let j = bars.length - 1; j >= 0 && priceVolAt(a, cs, j) === cur; j--) n++;
    const age = t1.groups[2].age!;
    expect(age).toBe(n <= 1 ? "mới đổi (1 phiên)" : `giữ ${n} phiên`);
  });
});

const model = (o: Partial<NoteModel>): NoteModel => ({
  id: "m", source: "patterns", sourceLabel: "Pattern Scanner", template: "SYM_TRIANGLE", title: "Tam giác đối xứng", family: "triangle", timeframe: "D",
  dir: "bull", status: "FORMING", statusLabel: "Đang hình thành", score: null, window: { from: "2026-10-01", to: "2026-12-20" },
  points: [], lines: [], zones: [], levels: [], ratios: [], checks: [], plan: null, evidence: null, ...o,
});
const doc = (models: NoteModel[], dataAsOf = "2026-12-24"): PatternNotesDoc => ({ symbol: "VRE", engine: "x", dataAsOf, priceBasis: null, hits: [], models, bars: { daily: [], weekly: [] }, disclaimer: "" });
const base = (o: Partial<BriefInput> = {}): BriefInput => ({
  ticker: "VRE", timeframe: "D", tier1: computeTier1(series(700)), forming: false, notes: null, pinnedId: null, snV3: false,
  obMap: [], displayBars: series(700), lastVsa: null, rsi: 55, macdHist: 0.4, adx: 22, adxVi: "trung bình", volRatio: 1.2, atrPct: 2.1,
  eliteGroup: null, priceAdjusted: true, eventsSkipped: 0, ...o,
});

describe("T-235 khối Mô hình / Mức giá / cảnh báo", () => {
  it("không snV3: giữ thứ tự Gateway nhưng còn hiệu lực đứng trước", () => {
    const b = composeBrief(base({ notes: doc([model({ id: "a", status: "FAILED" }), model({ id: "b", template: "CUP", status: "FORMING" })]) }));
    expect(b.pattern.top?.id).toBe("b");
    expect(b.pattern.top?.shape).toBeNull();
  });
  it("snV3: gom 2 tam giác chồng nhau thành 1 cụm có biến thể", () => {
    const b = composeBrief(base({ snV3: true, notes: doc([model({ id: "a" }), model({ id: "b", dir: "bear" }), model({ id: "c", template: "CUP", window: { from: "2025-01-01", to: "2025-06-01" } })]) }));
    expect(b.pattern.top?.variants).toBe(1);
    expect(b.pattern.alternates.map((x) => x.id)).toEqual(["c"]);
  });
  it("mô hình ghim đứng đầu dù hết hiệu lực; ghim biến thể thì hiện đúng biến thể", () => {
    const ms = [model({ id: "a" }), model({ id: "z", template: "CUP", status: "FAILED", window: { from: "2025-01-01", to: "2025-06-01" } })];
    const b = composeBrief(base({ notes: doc(ms), pinnedId: "z" }));
    expect(b.pattern.top).toMatchObject({ id: "z", pinned: true });
    const v = composeBrief(base({ snV3: true, notes: doc([model({ id: "a" }), model({ id: "b", dir: "bear" })]), pinnedId: "b" }));
    expect(v.pattern.top).toMatchObject({ id: "b", pinned: true });
  });
  it("ghim không còn trong danh sách → bỏ qua", () => {
    const b = composeBrief(base({ notes: doc([model({ id: "a" })]), pinnedId: "gone" }));
    expect(b.pattern.top).toMatchObject({ id: "a", pinned: false });
  });
  it("Smart Note của mã khác → không dùng mô hình", () => {
    const d = { ...doc([model({ id: "a" })]), symbol: "VIC" };
    const b = composeBrief(base({ notes: d }));
    expect(b.pattern.top).toBeNull();
  });
  it("mức giá lấy từ mô hình đầu bảng", () => {
    const m = model({ id: "a", levels: [{ label: "p", kind: "pivot", price: 24500 }, { label: "s", kind: "invalid", price: 22800 }, { label: "t", kind: "target", price: 27900 }] });
    expect(composeBrief(base({ notes: doc([m]) })).levels).toMatchObject({ pivot: 24500, invalid: 22800, measured: 27900 });
  });
  it("cảnh báo: trong phiên, khác khung D, Smart Note cũ, giá chưa điều chỉnh", () => {
    const t1 = computeTier1(series(700));
    const b = composeBrief(base({ tier1: t1, forming: true, timeframe: "W", notes: doc([], "2000-01-01"), priceAdjusted: false }));
    expect(b.warnings).toHaveLength(4);
    expect(composeBrief(base()).warnings).toEqual([]);
  });
  it("khoá gom cụm khớp Smart Note", () => {
    const m = model({});
    expect(noteClusterKey(m)).toEqual(blockKey(m));
  });
});

describe("T-235 đồng thuận TS khớp consensus.js", () => {
  const ms = [
    model({ id: "1", source: "camslim", dir: "bull" }), model({ id: "2", source: "patterns", family: "cup", dir: "bear" }),
    model({ id: "3", source: "ihs", dir: "bull" }), model({ id: "4", source: "sepa", dir: "bull", status: "TARGET_HIT" }),
    model({ id: "5", source: "base-breakout", dir: "bull" }), model({ id: "6", source: "patterns", family: "hs", dir: "bull", status: "INVALID" }),
    model({ id: "7", source: "convergence", dir: "bear", status: "EXPIRED" }), model({ id: "8", source: "patterns", family: "triangle", dir: "bear", status: "BROKEN" }),
    model({ id: "9", source: "patterns", family: "rounding", dir: "bull", status: "FAIL" }), model({ id: "10", source: "convergence", dir: "bear" }),
  ];
  it("đếm bull / bear / mixed như filterConsensus (TARGET là hết hiệu lực)", () => {
    const js = filterConsensus(ms);
    expect(consensusCount(ms)).toEqual({ bull: js.bull, bear: js.bear, mixed: js.mixed });
    expect(js.bull + js.bear + js.mixed).toBeGreaterThan(1);
  });
  it("nhóm phụ thuộc khớp từng mô hình", () => {
    for (const m of ms) expect(dependencyGroup(m)).toBe(dgJs(m));
  });
});

describe("T-235 câu chữ", () => {
  it("cụm cấm bao trọn BANNED_RE của Gateway", () => {
    const src = String(BANNED_RE.source).split("|");
    for (const phrase of src) expect(BRIEF_BANNED_RE.test(phrase)).toBe(true);
    expect(BRIEF_BANNED_RE.test("Tin cậy 17%")).toBe(true);
  });
  it("không chặn nhầm thuật ngữ mô tả", () => {
    for (const ok of ["RSI quá bán", "RSI quá mua", "lực bán yếu", "cơ bản", "bên mua chủ động"]) expect(BRIEF_BANNED_RE.test(ok)).toBe(false);
  });
  it("nhãn và câu miễn trừ không dính cụm cấm", () => {
    expect(bannedIn([BRIEF_LABEL, BRIEF_NO_EDGE, BRIEF_FOOTER])).toEqual([]);
  });
  it("mọi chuỗi bản tin sinh ra không dính cụm cấm", () => {
    const ob = { date: "2026-11-01", confirmedDate: "2026-11-03", type: "bearish", top: 1e9, bottom: 9e8, mitigated: false, mitigatedAt: null, status: "active", kind: "BOS", endDate: null, broken: false };
    const b = composeBrief(base({ snV3: true, notes: doc([model({ id: "a" }), model({ id: "c", template: "CUP", window: { from: "2025-01-01", to: "2025-06-01" } })]), forming: true, timeframe: "W", lastVsa: { type: "No Supply", ago: 4 }, eliteGroup: "Hàng chờ (danh sách theo dõi)", obMap: [ob as never] }));
    const texts = briefTexts(b);
    expect(b.levels.ob).not.toBeNull();
    expect(texts.length).toBeGreaterThan(12);
    expect(bannedIn(texts)).toEqual([]);
  });
});
