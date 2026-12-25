// T-236 PR B — chữ và nhãn của Bản tin (L3, L7–L14, L17–L21, S5, N5, N6). Luật tầng 1 không đổi: chỉ câu chữ hiển thị.
import { describe, expect, it } from "vitest";
import type { NoteModel, PatternNotesDoc } from "../../../hooks/usePatternNotes";
import type { OhlcvBar } from "../types";
import { adxBriefLabel, briefTexts, composeBrief, NOTE_SOURCE_IDS, vsaLine, type BriefInput } from "./composeBrief";
import { computeTier1, coverageNote, divergenceLine, DOW_ARROW, type GroupVerdict, type Tier1 } from "./tier1";
import { elliottBriefParts, elliottBriefText } from "./elliott";
import { bannedIn, vnIndexPoints, vnPct } from "./wording";

function series(n: number, drift = 0.0006, seed = 7): OhlcvBar[] {
  let s = seed, p = 20_000; const rnd = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const out: OhlcvBar[] = [];
  for (let i = 0, day = 0; i < n; day++) {
    const dt = new Date(Date.UTC(2019, 0, 2) + day * 86_400_000); if (dt.getUTCDay() === 0 || dt.getUTCDay() === 6) continue;
    const o = p, c = o * (1 + drift + (rnd() - 0.5) * 0.02);
    out.push({ date: dt.toISOString().slice(0, 10), open: o, high: Math.max(o, c) * 1.004, low: Math.min(o, c) * 0.996, close: c, volume: 1e6 * (0.6 + rnd()) });
    p = c; i++;
  }
  return out;
}
const model = (o: Partial<NoteModel>): NoteModel => ({
  id: "m", source: "patterns", sourceLabel: "Pattern Scanner", template: "SYM_TRIANGLE", title: "Tam giác đối xứng", family: "triangle", timeframe: "D",
  dir: "bull", status: "FORMING", statusLabel: "Đang hình thành", score: null, window: { from: "2026-10-01", to: "2026-12-20" },
  points: [], lines: [], zones: [], levels: [], ratios: [], checks: [], plan: null, evidence: null, ...o,
});
const doc = (models: NoteModel[], hits: PatternNotesDoc["hits"] = []): PatternNotesDoc => ({ symbol: "SAB", engine: "x", dataAsOf: "2026-12-25", priceBasis: null, hits, models, bars: { daily: [], weekly: [] }, disclaimer: "" });
const bars = series(700);
const t1 = computeTier1(bars);
const base = (o: Partial<BriefInput> = {}): BriefInput => ({
  ticker: "SAB", timeframe: "D", tier1: t1, forming: false, notes: null, pinnedId: null, snV3: false,
  obMap: [], displayBars: bars, vsa: [], rsi: 55, macdHist: 25.26, adx: 15.33, volRatio: 2.2, atrPct: 2.1,
  eliteGroup: null, priceAdjusted: true, eventsSkipped: 0, ...o,
});
const g = (id: GroupVerdict["id"], name: string, dir: GroupVerdict["dir"]): GroupVerdict => ({ id, name, dir, text: "", age: null });
const tierOf = (groups: GroupVerdict[]): Tier1 => ({ ...t1, groups });

describe("T-236 L3 / N6: mô hình đầu bảng phải còn hiệu lực", () => {
  it("không ghim, mọi mô hình đã thất bại → không có mô hình đầu bảng, không lấy mức giá từ mô hình thất bại", () => {
    const b = composeBrief(base({ notes: doc([model({ id: "a", status: "FAILED", statusLabel: "Thất bại", levels: [{ label: "p", kind: "pivot", price: 1 }] })]) }));
    expect(b.pattern.top).toBeNull();
    expect(b.pattern.inactiveOnly).toBe(1);
    expect(b.levels.pivot).toBeNull();
  });
  it("ghim mô hình thất bại: vẫn hiện (bậc 2) nhưng mức giá không lấy từ nó", () => {
    const ms = [model({ id: "a", levels: [{ label: "p", kind: "pivot", price: 24500 }] }), model({ id: "z", template: "CUP", status: "FAILED", statusLabel: "Thất bại", window: { from: "2025-01-01", to: "2025-06-01" }, levels: [{ label: "p", kind: "pivot", price: 99 }] })];
    const b = composeBrief(base({ notes: doc(ms), pinnedId: "z" }));
    expect(b.pattern.top).toMatchObject({ id: "z", pinned: true, tier: 2 });
    expect(b.levels.pivot).toBeNull();
  });
  it("N6: dòng 'Khác' mang trạng thái của từng mô hình", () => {
    const b = composeBrief(base({ notes: doc([model({ id: "a" }), model({ id: "b", template: "CUP", status: "FAILED", statusLabel: "Thất bại", window: { from: "2025-01-01", to: "2025-06-01" } })]) }));
    expect(b.pattern.alternates[0]).toMatchObject({ id: "b", status: "Thất bại", tier: 2 });
  });
});

describe("T-236 L8: tiêu chí sách thay điểm khớp hình", () => {
  it("đếm tiêu chí có kết luận, nêu tiêu chí chưa đạt", () => {
    const checks = [{ label: "A", ok: true }, { label: "B", ok: true }, { label: "KL phá vỡ", ok: false }, { label: "C", ok: null }];
    const b = composeBrief(base({ snV3: true, notes: doc([model({ id: "a", checks })]) }));
    expect(b.pattern.top!.checks).toEqual({ ok: 2, total: 3, failed: ["KL phá vỡ"] });
  });
});

describe("T-236 L9: bộ lọc chỉ dò chiều tăng", () => {
  it("đếm trên đủ bộ lọc của Smart Note (khớp NOTE_SOURCES backend), không theo `hits`", async () => {
    // @ts-expect-error — mô-đun JS của Gateway, chỉ dùng để đối chiếu danh sách bộ lọc
    const { NOTE_SOURCES } = await import("../../../../backend/src/market/strategies/patternNotes.js");
    expect([...NOTE_SOURCE_IDS].sort()).toEqual(Object.keys(NOTE_SOURCES).sort());
    // SAB 25/12: hits chỉ có patterns + ihs → vẫn là 4/6, và 1 mô hình (IHS) đến từ bộ lọc chỉ dò tăng.
    const b = composeBrief(base({ notes: doc([model({ id: "a" }), model({ id: "h", source: "ihs", template: "IHS", window: { from: "2026-08-01", to: "2026-12-20" } })], [{ source: "patterns", label: "x", count: 1 }, { source: "ihs", label: "y", count: 1 }]) }));
    expect(b.pattern.scan).toEqual({ bullOnly: 4, total: 6, fromBullOnly: 1 });
  });
});

describe("T-236 L10 / L12 / L11 / L20: số trong khối", () => {
  it("L10: % khoảng cách từ giá mới nhất tới từng mức", () => {
    const ref = bars[bars.length - 1].close;
    const b = composeBrief(base({ notes: doc([model({ levels: [{ label: "p", kind: "pivot", price: ref * 1.02 }, { label: "i", kind: "invalid", price: ref * 0.98 }] })]) }));
    expect(b.levels.ref).toBe(ref);
    expect(b.levels.dist.pivot).toBeCloseTo(2, 6);
    expect(b.levels.dist.invalid).toBeCloseTo(-2, 6);
    expect(vnPct(-2.28)).toBe("−2,3%");
  });
  it("L12: MACD hist theo % giá (SAB 25,26 trên ~43.900 ≈ 0,06%)", () => {
    const x = [...bars.slice(0, -1), { ...bars[bars.length - 1], close: 43_900 }];
    expect(composeBrief(base({ displayBars: x })).momentum.macdPct).toBeCloseTo(0.0575, 3);
  });
  it("L11: ADX 15,33 là 'xu hướng yếu' (bản cũ in 'trung bình' theo thang 15/25/50)", () => {
    expect(adxBriefLabel(15.33)).toBe("xu hướng yếu");
    expect([19.9, 20, 24.9, 25, 49.9, 50].map(adxBriefLabel)).toEqual(["xu hướng yếu", "xu hướng đang hình thành", "xu hướng đang hình thành", "xu hướng mạnh", "xu hướng mạnh", "xu hướng rất mạnh"]);
    expect(composeBrief(base()).momentum.adxVi).toBe("xu hướng yếu");
  });
  it("L20: dòng KL ghi rõ nến D đã đóng", () => {
    expect(composeBrief(base()).pricevolSub).toContain(`KL nến D`);
    expect(composeBrief(base()).pricevolSub).toContain("2,20× TB20 phiên");
  });
});

describe("T-236 L18: VSA có chiều, không che tín hiệu ngược", () => {
  it("tín hiệu cuối kèm mũi tên chiều và các tín hiệu khác", () => {
    expect(vsaLine([{ type: "Selling Climax", dir: "bullish", ago: 2 }, { type: "Upthrust", dir: "bearish", ago: 1 }]))
      .toBe("VSA gần nhất ▼ Upthrust, 1 phiên trước (+1 tín hiệu khác trong 10 phiên: ▲ Selling Climax)");
    expect(vsaLine([])).toBe("VSA: không có tín hiệu trong 10 phiên");
  });
});

describe("T-236 L7 / L21 / L13 / L19 / L14: tầng 1 (chỉ chữ)", () => {
  it("L7: có cả lên lẫn xuống → nêu cặp lệch; không lệch → null", () => {
    expect(divergenceLine(tierOf([g("structure", "Cấu trúc", "neutral"), g("wyckoff", "Pha Wyckoff", "down"), g("pricevol", "Giá–KL", "up")]))).toBe("Lệch: Giá–KL ▲ ngược Pha Wyckoff ▼");
    expect(divergenceLine(tierOf([g("structure", "Cấu trúc", "up"), g("wyckoff", "Pha Wyckoff", "neutral"), g("pricevol", "Giá–KL", "up")]))).toBeNull();
  });
  it("L21: đủ 3/3 không ghi độ phủ; thiếu thì nêu tên nhóm", () => {
    expect(coverageNote(tierOf([g("structure", "Cấu trúc", "up"), g("wyckoff", "Pha Wyckoff", "neutral"), g("pricevol", "Giá–KL", "down")]))).toBeNull();
    expect(coverageNote(tierOf([g("structure", "Cấu trúc", "up"), g("wyckoff", "Pha Wyckoff", "neutral"), g("pricevol", "Giá–KL", "none")]))).toBe("thiếu dữ liệu: Giá–KL");
  });
  it("L13: dòng Dow cục bộ không còn khung tháng", () => {
    expect(t1.dowLine).not.toMatch(/tháng/);
    expect(t1.dowLine).toMatch(/^Dow D \S/);
  });
  it("L19: trạng thái chuyển tiếp có chữ riêng, chỉ UP / DOWN có mũi tên", () => {
    expect(["UP", "DOWN", "UP_WEAK", "BROKEN_UP", "DOWN_WEAK", "BROKEN_DOWN", "RANGE"].map((s) => DOW_ARROW(s as never)))
      .toEqual(["▲", "▼", "tăng yếu", "tăng đã gãy", "giảm yếu", "giảm đã gãy", "đi ngang"]);
  });
  it("L14: giai đoạn 1 ghi 'chưa vào 2/3/4' kèm Trend Template n/7; templateScore khớp chuỗi", () => {
    // Tìm một chuỗi đi ngang cho ra S1 (không phụ thuộc may rủi: duyệt tới khi gặp, rồi kiểm bắt buộc).
    let hit: Tier1 | null = null;
    for (let seed = 1; seed < 60 && !hit; seed++) { const x = computeTier1(series(500, 0, seed)); if (x.dStage === "S1") hit = x; }
    expect(hit).not.toBeNull();
    expect(hit!.groups[0].text).toBe(`giai đoạn 1 (Weinstein · nền) · chưa vào giai đoạn 2/3/4 (Trend Template ${hit!.templateScore}/7)`);
    expect(hit!.templateScore).toBeGreaterThanOrEqual(0);
    expect(hit!.templateScore).toBeLessThan(7);
  });
});

describe("T-236 L17: dòng Elliott theo hướng sóng con đang chạy", () => {
  const pv = (i: number, price: number) => ({ i, time: `2026-12-${String(i).padStart(2, "0")}`, price }) as never;
  const leaf = (dir: 1 | -1) => ({ level: 0, kind: "leg", pattern: null, complete: true, provisional: false, dir, start: pv(1, 1), end: pv(2, 1), children: [], childLabels: [], sig: 1, score: 0, fit: null });
  const zz = { level: 1, kind: "corrective", pattern: "ZZ", complete: false, provisional: true, dir: 1, start: pv(1, 40_000), end: pv(20, 43_750), children: [leaf(1), leaf(-1)], childLabels: ["a", "b"], sig: 3, score: 1, fit: null };
  const tree = { version: "v3", basePct: 3, pivots: [], levels: [[], [zz]], position: [zz], dualLabel: null, asOf: "2026-12-25" } as never;
  it("SAB: zigzag TĂNG nhưng sóng b đang đi XUỐNG (bản cũ: 'B của ZZ ↑'), có nhãn đếm tạm, không có mục tiêu", () => {
    const parts = elliottBriefParts(tree, []);
    expect(parts.position).toBe("Sóng b của zigzag tăng · sóng b đang đi xuống (đếm tạm, gồm đỉnh/đáy chưa xác nhận)");
    expect(parts.scenario).toBeNull();
    const sc = { sc: { title: "Xu hướng mới sau điều chỉnh", dir: -1, provisional: false, role: "primary", trigger: { price: 43_150 }, invalidation: { price: 45_500 }, targets: [{ price: 40_000 }] }, lc: { state: "waiting" } } as never;
    const txt = elliottBriefText(elliottBriefParts(tree, [sc]), "D")!;
    expect(txt).toContain("Kịch bản đã xác nhận: Xu hướng mới sau điều chỉnh ▼");
    expect(txt).toContain("kích hoạt 43.150 · vô hiệu 45.500");
    expect(txt).not.toMatch(/40\.000|MT|mục tiêu/);
    expect(txt.startsWith("Elliott v3 (chưa đo, khung D): ")).toBe(true);
  });
  it("không có cây → không có dòng", () => {
    expect(elliottBriefText(elliottBriefParts(null, []), "D")).toBeNull();
  });
});

describe("T-236 S5 / N5", () => {
  it("S5: điểm chỉ số giữ 2 chữ số lẻ", () => {
    expect(vnIndexPoints(1254.37)).toBe("1.254,37");
    const idx = series(700).map((b) => ({ ...b, open: b.open / 16, high: b.high / 16, low: b.low / 16, close: b.close / 16 }));
    const ob = { date: idx[600].date, confirmedDate: idx[601].date, type: "bullish", top: 1254.37, bottom: 1240.11, mitigated: false, mitigatedAt: null, status: "active", kind: "BOS", endDate: null, broken: false };
    const b = composeBrief(base({ displayBars: idx, obMap: [ob as never], indexPoints: true }));
    expect(b.levels.ob?.text).toContain("1.240,11–1.254,37");
  });
  it("N5: chuỗi mới (nhãn ADX, tiêu chí chưa đạt, dòng lệch, Elliott) cũng qua kiểm cụm cấm", () => {
    const b = composeBrief(base({ snV3: true, notes: doc([model({ id: "a", checks: [{ label: "KL phá vỡ", ok: false }] })]), vsa: [{ type: "Upthrust", dir: "bearish", ago: 1 }] }));
    const texts = briefTexts(b, [divergenceLine(t1), coverageNote(t1), "Elliott v3 (chưa đo, khung D): Sóng b của zigzag tăng · sóng b đang đi xuống"]);
    expect(texts).toContain("xu hướng yếu");
    expect(texts).toContain("KL phá vỡ");
    expect(bannedIn(texts)).toEqual([]);
  });
});

describe("T-236 PR C: mức Pring đầy đủ từ Gateway (L4, L5, L15)", () => {
  const pr = { levelAtBreakout: 44_320.4, levelNow: 42_800, breakoutDate: "2026-11-24", breakoutClose: 44_900, failLevel: 43_160.71, invalidation: null, pullbackDate: "2026-12-02", pctFromBreakout: -0.95 };
  const lvSab = [{ label: "Phá vỡ", kind: "pivot" as const, price: 44_900 }, { label: "Dừng lỗ", kind: "stop" as const, price: 43_160.71 }];
  it("L4: ngưỡng là đường tại phiên phá vỡ (44.320), không phải giá đóng phiên đó (44.900)", () => {
    const b = composeBrief(base({ notes: doc([model({ status: "PULLBACK", levels: lvSab, pring: pr })]) }));
    expect(b.levels.pivot).toBe(44_320.4);
    expect(b.levels.basis!.pivot).toBe("ngưỡng đường tại phiên phá vỡ 24/11/2026 (giá đóng phiên đó 44.900)");
  });
  it("L5: sau phá vỡ, mức vô hiệu là mức gần giá hơn giữa 50% thân và mức vô hiệu hình học (theo chiều)", () => {
    const bull = composeBrief(base({ notes: doc([model({ status: "PULLBACK", levels: lvSab, pring: { ...pr, invalidation: 42_000 } })]) }));
    expect(bull.levels.invalid).toBe(43_160.71);
    const bear = composeBrief(base({ notes: doc([model({ dir: "bear", status: "CONFIRMED", levels: [], pring: { ...pr, failLevel: 50_000, invalidation: 48_000 } })]) }));
    expect(bear.levels.invalid).toBe(48_000);
    expect(bull.levels.basis!.invalid).toBe("đóng cửa vượt mức này thì mô hình thất bại");
  });
  it("L5b: trước phá vỡ chỉ có mức vô hiệu hình học; không có thì ghi rõ (không lấy 50% thân của kế hoạch)", () => {
    const b = composeBrief(base({ notes: doc([model({ levels: lvSab, plan: { entry: 44_500, stop: 43_160.71, target: null, rr: null }, pring: { ...pr, levelAtBreakout: null, breakoutDate: null, breakoutClose: null, failLevel: null, pullbackDate: null, pctFromBreakout: null } })]) }));
    expect(b.levels.pivot).toBe(42_800);
    expect(b.levels.invalid).toBeNull();
    expect(b.levels.basis).toEqual({ pivot: "đường biên tại phiên cuối", invalid: "trước phá vỡ chưa có mức vô hiệu" });
  });
  it("L15: ngày pullback + giá so với NGƯỠNG phá vỡ", () => {
    const b = composeBrief(base({ notes: doc([model({ status: "PULLBACK", levels: lvSab, pring: pr })]) }));
    expect(b.levels.pullback).toBe("Đã pullback 02/12/2026 · giá −1,0% so với ngưỡng phá vỡ");
  });
  it("Gateway chưa bật cờ (không có pring): như PR B", () => {
    const b = composeBrief(base({ notes: doc([model({ levels: lvSab })]) }));
    expect(b.levels).toMatchObject({ pivot: 44_900, invalid: 43_160.71, basis: null, pullback: null });
  });
  it("chuỗi mới không dính cụm cấm", () => {
    const b = composeBrief(base({ notes: doc([model({ status: "PULLBACK", levels: lvSab, pring: pr })]) }));
    expect(bannedIn(briefTexts(b))).toEqual([]);
  });
});
