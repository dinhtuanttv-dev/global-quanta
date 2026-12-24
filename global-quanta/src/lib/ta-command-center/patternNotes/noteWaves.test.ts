import { describe, expect, it } from "vitest";
import type { NoteModel } from "../../../hooks/usePatternNotes";
import { ewTemplate, noteWaves } from "./noteWaves";
import { orientTemplate, templateFor } from "./templates";

const note = (template: string, dir: "bull" | "bear", prices: number[], extra: Partial<NoteModel> & { role?: string } = {}): NoteModel => ({
  id: `patterns:D:${template}:x`, source: "patterns", sourceLabel: "Pattern Scanner v2", template, title: template, family: null, timeframe: "D", dir,
  status: "FORMING", statusLabel: "Đang hình thành", score: 50, window: { from: "2020-01-01", to: "2020-03-01" },
  points: prices.map((price, k) => ({ label: k % 2 ? `Đáy ${(k + 1) / 2}` : `Đỉnh ${k / 2 + 1}`, date: `2020-01-${String(1 + k * 5).padStart(2, "0")}`, price })),
  lines: [], zones: [], levels: [], ratios: [], checks: [], plan: null, evidence: null, ...extra,
} as NoteModel);
// y của điểm có nhãn trong mẫu
const yOf = (t: { path: [number, number, string?][] }, l: string) => t.path.find((p) => p[2] === l)![1];

describe("orientTemplate — sửa lỗi mẫu luôn vẽ phá lên", () => {
  it("tam giác đối xứng phá xuống: lật dọc, breakout down; phá lên giữ nguyên", () => {
    const t = templateFor("SYM_TRIANGLE")!;
    expect(orientTemplate(t, "bull")).toBe(t);
    const d = orientTemplate(t, "bear");
    expect(d.breakout).toBe("down");
    expect(d.path[d.path.length - 1][1]).toBeCloseTo(1 - t.path[t.path.length - 1][1]);
  });
  it("mẫu không có hướng phá vỡ: giữ nguyên", () => {
    const t = { name: "x", rule: "", path: [[0, 0] as [number, number]] };
    expect(orientTemplate(t, "bear")).toBe(t);
  });
});

describe("noteWaves — thẻ Smart Note", () => {
  it("tam giác đối xứng khớp luật: nhãn theo ngày, điểm gốc trống", () => {
    const n = noteWaves(note("SYM_TRIANGLE", "bull", [100, 80, 95, 84, 91, 87]));
    expect(n.waves!.tag).toBe("TR");
    expect([...n.byDate.values()]).toEqual(["", "A", "B", "C", "D", "E"]);
    expect(n.mismatch).toBeNull();
  });
  it("không khớp luật: không nhãn, có giải thích", () => {
    const n = noteWaves(note("SYM_TRIANGLE", "bear", [1582, 1933, 1776, 1895, 1651, 1874, 1677]));
    expect(n.waves).toBeNull();
    expect(n.byDate.size).toBe(0);
    expect(n.mismatch!.failed.length).toBeGreaterThan(0);
  });
  it("nguồn khác Pattern Scanner: không đếm", () => {
    const n = noteWaves(note("SYM_TRIANGLE", "bull", [100, 80, 95, 84, 91, 87], { source: "camslim" }));
    expect(n.waves).toBeNull();
    expect(n.mismatch).toBeNull();
  });
  it("nêm tăng có role đảo chiều -> nêm chéo kết thúc", () => {
    const n = noteWaves(note("RISING_WEDGE", "bear", [80, 92, 85, 95, 90, 97], { role: "reversal" }));
    expect(n.waves!.tag).toBe("ED");
  });
});

describe("ewTemplate — sơ đồ mẫu Elliott hai chiều (ảnh 55)", () => {
  const w = (type: string, dir: "bull" | "bear", prices: number[]) => noteWaves(note(type, dir, prices)).waves!;
  it("thị trường tăng · tam giác giảm: A, C, E trên đáy ngang, cú đẩy lên", () => {
    const t = ewTemplate("DESC_TRIANGLE", w("DESC_TRIANGLE", "bear", [100, 80, 95, 80.5, 90, 80.2]))!;
    expect(t.breakout).toBe("up");
    expect(yOf(t, "A")).toBe(yOf(t, "C"));
    expect(yOf(t, "C")).toBe(yOf(t, "E"));
  });
  it("thị trường giảm · tam giác tăng: A, C, E trên đỉnh ngang, cú đẩy xuống", () => {
    const t = ewTemplate("ASC_TRIANGLE", w("ASC_TRIANGLE", "bull", [80, 100, 85, 99.8, 90, 99.5]))!;
    expect(t.breakout).toBe("down");
    expect(yOf(t, "A")).toBe(yOf(t, "C"));
    expect(yOf(t, "A")).toBeGreaterThan(yOf(t, "B"));
  });
  it("thị trường tăng · tam giác tăng: B, D trên đỉnh ngang", () => {
    const t = ewTemplate("ASC_TRIANGLE", w("ASC_TRIANGLE", "bull", [100, 82, 99.6, 87, 99.9, 92]))!;
    expect(t.breakout).toBe("up");
    expect(yOf(t, "B")).toBe(yOf(t, "D"));
  });
  it("thị trường giảm · tam giác giảm: B, D trên đáy ngang", () => {
    const t = ewTemplate("DESC_TRIANGLE", w("DESC_TRIANGLE", "bear", [80, 98, 81, 96, 80.6, 92]))!;
    expect(t.breakout).toBe("down");
    expect(yOf(t, "B")).toBe(yOf(t, "D"));
    expect(yOf(t, "B")).toBeLessThan(yOf(t, "A"));
  });
  it("tam giác đối xứng thị trường giảm: cú đẩy xuống", () => {
    expect(ewTemplate("SYM_TRIANGLE", w("SYM_TRIANGLE", "bear", [80, 100, 85, 96, 89, 93]))!.breakout).toBe("down");
  });
  it("nêm chéo kết thúc sau xu hướng tăng: đảo chiều xuống", () => {
    const n = noteWaves(note("RISING_WEDGE", "bear", [80, 92, 85, 95, 90, 97], { role: "reversal" }));
    const t = ewTemplate("RISING_WEDGE", n.waves!)!;
    expect(t.breakout).toBe("down");
    expect(yOf(t, "5")).toBeGreaterThan(yOf(t, "3"));
  });
});
