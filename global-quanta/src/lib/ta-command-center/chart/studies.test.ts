// T-147 (Chart Pro C4): mô hình bản thêm — đọc dữ liệu không tin cậy, thêm / sửa / xoá, tính bằng ĐÚNG hàm của chỉ báo gốc.
import { describe, expect, it } from "vitest";
import { MAX_STUDIES, addStudy, computeStudy, removeStudy, sanitizeStudies, studyLabel, studyValueAt, updateStudy, type Study } from "./studies";
import { ema, sma } from "../detectors/movingAverages";
import { calculateRSI } from "../detectors/technicalOscillators";
import { bollingerBands } from "../detectors/bandsTrend";
import { stochastic, williamsR } from "../detectors/extraIndicators";

const bars = Array.from({ length: 80 }, (_, i) => ({ date: `2026-${String(1 + Math.floor(i / 28)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`,
  open: 100 + Math.sin(i / 3) * 5, high: 104 + Math.sin(i / 3) * 5 + (i % 4), low: 96 + Math.sin(i / 3) * 5 - (i % 3), close: 100 + Math.sin(i / 2.5) * 6, volume: 1000 + 37 * i }));

describe("sanitizeStudies", () => {
  it("bỏ loại lạ, khoá lạ / trùng; kẹp chu kỳ, hệ số; màu sai -> màu mặc định; tối đa 6", () => {
    const out = sanitizeStudies([
      { id: "st1", type: "ma", period: 9999, kind: "hull", color: "#ff0000" },
      { id: "st1", type: "rsi", period: 14, color: "#00ff00" },
      { id: "st9", type: "rsi", period: 14 },
      { id: "st2", type: "xyz", period: 14 },
      { id: "st3", type: "bb", period: 1, mult: 99, color: "red" },
      { id: "st4", type: "rsi", period: "14", hidden: true },
      "rác", null,
    ]);
    expect(out).toEqual([
      { id: "st1", type: "ma", period: 500, kind: "ema", color: "#ff0000" },
      { id: "st3", type: "bb", period: 2, mult: 5, color: "#E91E63" },
      { id: "st4", type: "rsi", period: 21, color: "#00BCD4", hidden: true },
    ]);
    expect(sanitizeStudies(null)).toEqual([]);
    const many = Array.from({ length: 9 }, (_, i) => ({ id: `st${(i % 6) + 1}`, type: "rsi", period: 10 + i }));
    expect(sanitizeStudies(many)).toHaveLength(MAX_STUDIES);
  });
});

describe("addStudy / updateStudy / removeStudy", () => {
  it("khoá trống nhỏ nhất, màu chưa dùng; đủ 6 thì không thêm; sửa giữ miền; bỏ hidden=false", () => {
    let l: Study[] = [];
    l = addStudy(l, "ma"); l = addStudy(l, "rsi");
    expect(l.map((s) => [s.id, s.type, s.period, s.color])).toEqual([["st1", "ma", 34, "#FF9800"], ["st2", "rsi", 21, "#E91E63"]]);
    l = removeStudy(l, "st1");
    l = addStudy(l, "bb");
    expect(l.map((s) => s.id)).toEqual(["st2", "st1"]);
    expect(l[1]).toMatchObject({ type: "bb", period: 20, mult: 2, color: "#FF9800" });
    for (let i = 0; i < 6; i++) l = addStudy(l, "cci");
    expect(l).toHaveLength(6);
    expect(addStudy(l, "atr")).toBe(l);
    l = updateStudy(l, "st2", { period: 1000, hidden: true });
    expect(l.find((s) => s.id === "st2")).toMatchObject({ period: 100, hidden: true });
    l = updateStudy(l, "st2", { hidden: false });
    expect("hidden" in l.find((s) => s.id === "st2")!).toBe(false);
  });
});

describe("computeStudy — cùng công thức chỉ báo gốc", () => {
  const close = bars.map((b) => b.close);
  const st = (x: Partial<Study> & Pick<Study, "type">): Study => sanitizeStudies([{ id: "st1", color: "#FF9800", ...x }])[0];
  it("MA / EMA / BB / RSI / Stoch / Williams %R trùng hàm gốc từng giá trị", () => {
    expect(computeStudy(st({ type: "ma", period: 34, kind: "ema" }), bars).lines[0].values).toEqual(ema(close, 34));
    expect(computeStudy(st({ type: "ma", period: 10, kind: "sma" }), bars).lines[0].values).toEqual(sma(close, 10));
    const bb = bollingerBands(bars, { period: 20, mult: 2.5 });
    expect(computeStudy(st({ type: "bb", period: 20, mult: 2.5 }), bars).lines.map((l) => l.values)).toEqual([bb.upper, bb.mid, bb.lower]);
    expect(computeStudy(st({ type: "rsi", period: 7 }), bars).lines[0].values).toEqual(calculateRSI(bars, 7).series);
    const sk = stochastic(bars, { length: 9, smoothK: 1, smoothD: 3 });
    expect(computeStudy(st({ type: "stoch", period: 9 }), bars).lines.map((l) => l.values)).toEqual([sk.k, sk.d]);
    expect(computeStudy(st({ type: "willr", period: 21 }), bars).lines[0].values).toEqual(williamsR(bars, 21));
    // có số thật (không phải toàn null)
    expect(computeStudy(st({ type: "rsi", period: 7 }), bars).lines[0].values.filter((v) => v != null).length).toBeGreaterThan(60);
  });
  it("nhãn + giá trị chú giải", () => {
    expect(studyLabel(st({ type: "ma", period: 89, kind: "wma" }))).toBe("WMA 89");
    expect(studyLabel(st({ type: "bb", period: 20, mult: 2.5 }))).toBe("BB 20 · 2,5");
    expect(studyLabel(st({ type: "rsi", period: 7 }))).toBe("RSI 7");
    const d = { lines: [{ id: "a", values: [null, 1.234] }, { id: "b", values: [null, null] }] };
    expect(studyValueAt(d, 0, (v) => v.toFixed(1))).toBe("—");
    expect(studyValueAt(d, 1, (v) => v.toFixed(1))).toBe("1.2 / —");
  });
});
