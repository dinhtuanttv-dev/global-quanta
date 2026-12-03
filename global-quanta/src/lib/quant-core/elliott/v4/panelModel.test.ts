// Elliott Pro v4 · EW5: mô hình hiển thị (panelModel) + lớp chart v4 + danh sách kiểm hướng dẫn.
import { describe, expect, it } from "vitest";
import type { ElliottCandle } from "../elliottGet.js";
import { generateSynthetic } from "../eval/synthetic";
import type { TreePivot, WaveNode } from "../v3/waveTree";
import { guidelineDetails, guidelineFeatures } from "./guidelines";
import { buildJointV42 } from "./engineV42";
import { buildV4Model, invalidationOf, relativeWeights, targetsOf, tokenOf } from "./panelModel";
import { barDateAt, elliottV4Items } from "../../../ta-command-center/chart/elliottV4Scene";
import { buildScene } from "../../../ta-command-center/chart/buildScene";
import { DEFAULT_LAYER_STATE } from "../../../ta-command-center/LayerManager";
import { EMPTY_SMC } from "../../../ta-command-center/AnalysisController";
import type { OhlcvBar } from "../../../ta-command-center/types";

const P = (i: number, price: number, type: "H" | "L"): TreePivot => ({ i, price, time: `2026-01-${String(i + 1).padStart(2, "0")}`, type, confirmed: true, ci: null });
const leg = (a: TreePivot, b: TreePivot): WaveNode => ({ level: 0, kind: "leg", pattern: null, complete: true, provisional: false, dir: b.price >= a.price ? 1 : -1, start: a, end: b, children: [], childLabels: [], sig: 1, score: 0, fit: null });
function node(kind: "motive" | "corrective", pattern: WaveNode["pattern"], ps: TreePivot[], labels: string[]): WaveNode {
  const children = ps.slice(1).map((p, k) => leg(ps[k], p));
  return { level: 1, kind, pattern, complete: false, provisional: false, dir: 1, start: ps[0], end: ps[ps.length - 1], children, childLabels: labels, sig: children.length, score: 1, fit: null };
}
const long = (seed: number): ElliottCandle[] => {
  const out: ElliottCandle[] = [];
  for (let k = 0; k < 4; k++) out.push(...generateSynthetic({ seed: seed + k, noise: 0.01 }).candles);
  // nối các chuỗi thành một chuỗi liên tục theo ngày + giá
  let scale = 1, prev = out[0].close;
  const d0 = Date.UTC(2010, 0, 4);
  return out.map((c, i) => {
    if (i && c.time <= out[i - 1].time) scale = prev / c.open;
    const r = { time: new Date(d0 + i * 86_400_000).toISOString().slice(0, 10), open: c.open * scale, high: c.high * scale, low: c.low * scale, close: c.close * scale, volume: c.volume };
    prev = r.close;
    return r;
  });
};

describe("panelModel v4", () => {
  it("ký hiệu nhãn cây -> 1…5 / A…E / W X Y", () => {
    expect(["(3)", "iv", "[B]", "{5}", "w", "c", "?"].map(tokenOf)).toEqual(["3", "4", "B", "5", "W", "C", null]);
  });

  it("mức vô hiệu theo luật cứng của sóng đang chạy (tăng: phía dưới; giảm: phía trên)", () => {
    const up = [P(0, 100, "L"), P(1, 120, "H"), P(2, 110, "L"), P(3, 160, "H"), P(4, 145, "L")];
    expect(invalidationOf(node("motive", "IM", up.slice(0, 3), ["1", "2"]))).toMatchObject({ price: 100, side: "below" });
    expect(invalidationOf(node("motive", "IM", up.slice(0, 4), ["1", "2", "3"]))).toMatchObject({ price: 110, side: "below" });
    expect(invalidationOf(node("motive", "IM", up, ["1", "2", "3", "4"]))).toMatchObject({ price: 120, side: "below" });
    expect(invalidationOf(node("motive", "LD", up, ["1", "2", "3", "4"]))).toMatchObject({ price: 110 });
    const dn = [P(0, 200, "H"), P(1, 170, "L"), P(2, 185, "H")];
    expect(invalidationOf(node("corrective", "ZZ", dn, ["A", "B"]))).toMatchObject({ price: 200, side: "above" });
    expect(invalidationOf(node("corrective", "ZZ", [...dn, P(3, 150, "L")], ["A", "B", "C"]))).toMatchObject({ price: 185, side: "above" });
  });

  it("vùng mục tiêu Fibonacci: sóng 3 = 161,8% / 261,8% sóng 1 từ đáy sóng 2", () => {
    const t = targetsOf(node("motive", "IM", [P(0, 100, "L"), P(1, 120, "H"), P(2, 110, "L"), P(3, 130, "H")], ["1", "2", "3"]));
    expect(t.map((x) => Math.round(x.price * 10) / 10)).toEqual([142.4, 162.4]);
  });

  it("tỉ trọng: phần dương chuẩn hoá tổng = 1; toàn âm -> chia đều", () => {
    expect(relativeWeights([3, 1])).toEqual([0.75, 0.25]);
    expect(relativeWeights([-1, -2])).toEqual([0.5, 0.5]);
  });

  it("dựng trên chuỗi dài: thang vị trí từ bậc lớn xuống, ô kịch bản tổng 100%, Ngày lồng trong Tuần, nhãn theo bậc", () => {
    const m = buildV4Model(long(3))!;
    expect(m).not.toBeNull();
    expect(m.version).toBe("ew-v4.2");
    expect(m.rows.length).toBeGreaterThan(1);
    for (let k = 1; k < m.rows.length; k++) expect(m.rows[k].level).toBeLessThan(m.rows[k - 1].level);
    expect(m.cards[0].id).toBe("primary");
    expect(m.cards.reduce((s, c) => s + c.weight, 0)).toBeCloseTo(1);
    expect(m.nested).toBe(true);
    expect(m.labels.length).toBeGreaterThan(5);
    expect(buildV4Model(long(3).slice(0, 50))).toBeNull();
  });

  it("danh sách kiểm: giá trị lấy nguyên từ guidelineFeatures", () => {
    const c = long(5);
    const m = buildV4Model(c)!;
    expect(m.guide).not.toBeNull();
    const t = buildJointV42(c).daily!;
    const all = t.levels.flat().filter((n) => (n.kind === "motive" || n.kind === "corrective") && n.complete && n.children.length >= 3);
    expect(all.length).toBeGreaterThan(3);
    for (const n of all) {
      const f = guidelineFeatures(c.slice(c.length - m.barCount), n);
      for (const it of guidelineDetails(c.slice(c.length - m.barCount), n)) expect(it.value).toBe(f[it.key] ?? 0);
    }
  });
});

describe("lớp chart Elliott v4", () => {
  const bars: OhlcvBar[] = long(3).map((c) => ({ date: String(c.time), open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume ?? 0 }));
  const m = buildV4Model(long(3))!;
  const base = { bars, smc: EMPTY_SMC, wyckoff: null, primitives: [], draft: null, elliottDraft: [], fibExtension: false, highlight: null };

  it("barDateAt: nến cuối có ngày ≤ thời điểm (nến Tuần gắn Thứ Hai vẫn đúng)", () => {
    const wk: OhlcvBar[] = ["2026-11-23", "2026-11-30"].map((date) => ({ date, open: 1, high: 1, low: 1, close: 1, volume: 0 }));
    expect(barDateAt(wk, "2026-12-03")).toBe("2026-11-30");
    expect(barDateAt(wk, "2026-11-27")).toBe("2026-11-23");
    expect(barDateAt(wk, "2026-11-01")).toBeNull();
  });

  it("mặc định tắt; bật thì có nhãn bậc (tối đa 3 bậc), đường vô hiệu chính, ghim vào nến có thật", () => {
    expect(DEFAULT_LAYER_STATE.elliottV4).toBe(false);
    expect(buildScene({ ...base, layers: DEFAULT_LAYER_STATE, elliottV4: m }).items).toHaveLength(0);
    const items = elliottV4Items(m, bars);
    const texts = items.filter((x) => x.kind === "text");
    expect(texts.length).toBeGreaterThan(0);
    const dates = new Set(bars.map((b) => b.date));
    for (const x of texts) if (x.kind === "text") expect(dates.has(x.t)).toBe(true);
    expect(new Set(texts.map((x) => (x.kind === "text" ? x.label.color : ""))).size).toBeLessThanOrEqual(3);
    expect(items.some((x) => x.kind === "hline" && x.label?.text.includes("Vô hiệu (chính)"))).toBe(true);
    const on = buildScene({ ...base, layers: { ...DEFAULT_LAYER_STATE, elliottV4: true }, elliottV4: m });
    expect(on.items.length).toBe(items.length);
  });
});
