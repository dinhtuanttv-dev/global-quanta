// AC-23: 14 ô được phép đều có kịch bản tổng hợp kích hoạt; 16 ô cấm giữ pha và bật BAT_THUONG. Kịch bản đặt thẳng điều kiện W1.
import { describe, expect, it } from "vitest";
import { CAU_HINH_V04, SWITCHES_CONG1 } from "../config";
import { allowedCells, allowedRules, countChanges, episodes, forbiddenCells, runPhaseMachine, type WObs } from "../phase";
import type { Phase } from "../types";

const cfg = CAU_HINH_V04, CB = cfg.CONFIRM_BARS;
let day = 0;
const o = (p: Partial<WObs> = {}): WObs => ({ date: `w${day++}`, trend: "NGANG", slope: 0, aboveMa: false, belowMa: false, breakHigh: false, breakLow: false, d1Weak: false, d1Strong: false, stuck: false, ...p });
const rep = (n: number, p: Partial<WObs>) => Array.from({ length: n }, () => o(p));

const NEUTRAL: Record<Exclude<Phase, "P0">, Partial<WObs>> = {
  P1: { trend: "NGANG" }, P2: { trend: "TANG", aboveMa: true }, P3: { trend: "TANG", d1Weak: true },
  P4: { trend: "NGANG" }, P5: { trend: "NGANG", belowMa: true, breakLow: true }, P6: { trend: "GIAM", belowMa: true },
};
/** Chuỗi đưa máy về pha p rồi giữ MIN_HOLD nến. */
function reach(p: Exclude<Phase, "P0">): WObs[] {
  const init: Record<string, WObs[]> = {
    P1: [o({ trend: "NGANG", slope: -0.1 })], P2: [o({ trend: "TANG", aboveMa: true })], P4: [o({ trend: "NGANG", slope: 0.1 })], P6: [o({ trend: "GIAM", belowMa: true })],
  };
  const seq = p === "P3" ? [...init.P2, o({ trend: "TANG", d1Weak: true })] : p === "P5" ? [...init.P4, ...rep(CB, NEUTRAL.P5)] : init[p];
  return [...seq, ...rep(cfg.MIN_HOLD + 1, NEUTRAL[p])];
}
const finalPhase = (obs: WObs[], sw = SWITCHES_CONG1) => { const r = runPhaseMachine(obs, cfg, sw); return { r, p: r.steps[r.steps.length - 1].phase }; };

const TRIGGER: Record<string, WObs[]> = {
  "P1>P2": rep(CB, { trend: "TANG", aboveMa: true, breakHigh: true }),
  "P2>P3": [o({ trend: "TANG", d1Weak: true })],
  "P2>P4": rep(CB, { trend: "NGANG" }),
  "P3>P4": rep(CB, { trend: "NGANG" }),
  "P3>P2": [o({ trend: "TANG", aboveMa: true, d1Strong: true })],
  "P4>P5": rep(CB, NEUTRAL.P5),
  "P5>P6": rep(CB, { trend: "GIAM", belowMa: true }),
  "P6>P1": rep(CB, { trend: "NGANG" }),
  "P1>P6": rep(CB, { trend: "GIAM" }),
  "P3>P5": rep(CB, { trend: "GIAM", belowMa: true, breakLow: true }),
  "P4>P2": rep(CB, { trend: "TANG", aboveMa: true }),
  "P5>P4": rep(CB, { trend: "NGANG", aboveMa: true }),
  "P2>P5": rep(2 * CB, { trend: "GIAM", belowMa: true, breakLow: true }),
  "P6>P2": rep(2 * CB, { trend: "TANG", aboveMa: true, breakHigh: true }),
};

const CHAR: Record<string, WObs[]> = {
  "P1>P3": [o({ trend: "TANG", d1Weak: true })],
  "P1>P4": [o({ trend: "TANG" }), o({ trend: "NGANG" })],
  "P1>P5": [o({ trend: "NGANG", belowMa: true, breakLow: true })],
  "P2>P1": [o({ trend: "GIAM", aboveMa: true }), o({ trend: "NGANG", aboveMa: true })],
  "P2>P6": [o({ trend: "GIAM" })],
  "P3>P1": [o({ trend: "GIAM", aboveMa: true }), o({ trend: "NGANG", aboveMa: true })],
  "P3>P6": [o({ trend: "GIAM" })],
  "P4>P1": [o({ trend: "GIAM" }), o({ trend: "NGANG" })],
  "P4>P3": [o({ trend: "TANG", d1Weak: true })],
  "P4>P6": [o({ trend: "GIAM" })],
  "P5>P1": [o({ trend: "GIAM", belowMa: true }), o({ trend: "NGANG", belowMa: true })],
  "P5>P2": [o({ trend: "TANG", aboveMa: true })],
  "P5>P3": [o({ trend: "TANG", d1Weak: true })],
  "P6>P3": [o({ trend: "TANG", d1Weak: true })],
  "P6>P4": [o({ trend: "TANG" }), o({ trend: "NGANG" })],
  "P6>P5": [o({ trend: "NGANG", belowMa: true, breakLow: true })],
};

describe("Cổng 0 v0.4 · máy pha (AC-23)", () => {
  it("ma trận có 14 ô được phép và 16 ô cấm", () => {
    expect(allowedCells(SWITCHES_CONG1).size).toBe(14);
    expect(forbiddenCells(SWITCHES_CONG1).length).toBe(16);
    expect(Object.keys(TRIGGER).sort()).toEqual([...allowedCells(SWITCHES_CONG1)].sort());
    expect(Object.keys(CHAR).sort()).toEqual(forbiddenCells(SWITCHES_CONG1).sort());
  });

  for (const [cell, trig] of Object.entries(TRIGGER)) {
    it(`ô được phép ${cell} có kịch bản kích hoạt`, () => {
      const [from, to] = cell.split(">") as [Exclude<Phase, "P0">, Exclude<Phase, "P0">];
      const pre = reach(from);
      expect(finalPhase(pre).p).toBe(from);
      const { r, p } = finalPhase([...pre, ...trig]);
      expect(p).toBe(to);
      const t = r.transitions[r.transitions.length - 1];
      expect(`${t.from}>${t.to}`).toBe(cell);
      expect(t.kind).toBe(allowedRules(SWITCHES_CONG1).find((x) => `${x.from}>${x.to}` === cell)!.kind);
      expect(t.wIndex).toBe(pre.length + trig.length - 1); // kích hoạt đúng ở nến cuối của số nến yêu cầu
    });
  }

  for (const [cell, seq] of Object.entries(CHAR)) {
    it(`ô cấm ${cell}: giữ pha và bật BAT_THUONG`, () => {
      const [from] = cell.split(">") as [Exclude<Phase, "P0">];
      const { r, p } = finalPhase([...reach(from), ...seq]);
      expect(p).toBe(from);
      expect(r.anomalies.map((a) => a.cell)).toContain(cell);
      expect(r.steps[r.steps.length - 1].batThuong).toBe(true);
    });
  }

  it("chuyển H cần MIN_HOLD: P4→P2 không xảy ra ngay sau khi vào P4", () => {
    const obs = [o({ trend: "NGANG", slope: 0.1 }), ...rep(CB, { trend: "TANG", aboveMa: true })];
    expect(finalPhase(obs).p).toBe("P4");
  });

  it("chuyển E cần 2×CONFIRM_BARS: P2→P5 chưa xảy ra sau CONFIRM_BARS nến", () => {
    const obs = [...reach("P2"), ...rep(CB, { trend: "GIAM", belowMa: true, breakLow: true })];
    expect(finalPhase(obs).p).toBe("P2");
  });

  it("nến kẹt không tính vào số nến xác nhận", () => {
    const obs = [...reach("P1"), o({ trend: "TANG", aboveMa: true, breakHigh: true }), o({ trend: "TANG", aboveMa: true, breakHigh: true, stuck: true })];
    expect(finalPhase(obs).p).toBe("P1");
    expect(finalPhase([...obs, o({ trend: "TANG", aboveMa: true, breakHigh: true })]).p).toBe("P2");
  });

  it("thoát P0: TĂNG dưới MA xử lý như NGANG; độ dốc TB âm → P1, dương → P4", () => {
    expect(finalPhase([o({ trend: null }), o({ trend: "TANG", slope: -0.2 })]).p).toBe("P1");
    expect(finalPhase([o({ trend: "NGANG", slope: 0.2 })]).p).toBe("P4");
    expect(finalPhase([o({ trend: null }), o({ trend: null })]).p).toBe("P0");
  });

  it("Q-13 phương án B: P3→P5 thành E cần 2×CONFIRM_BARS", () => {
    const swB = { ...SWITCHES_CONG1, P3_P5_KIND: "E" as const };
    const base = [...reach("P3")];
    expect(finalPhase([...base, ...rep(CB, { trend: "GIAM", belowMa: true, breakLow: true })], swB).p).toBe("P3");
    expect(finalPhase([...base, ...rep(2 * CB, { trend: "GIAM", belowMa: true, breakLow: true })], swB).p).toBe("P5");
  });

  it("TC-2: đoạn pha, pha bị hủy và đếm đổi pha chính (P2 gộp P3)", () => {
    const obs = [...reach("P2"), o({ trend: "TANG", d1Weak: true }), o({ trend: "TANG", aboveMa: true, d1Strong: true }), ...rep(CB, { trend: "NGANG" }), ...rep(cfg.MIN_HOLD, { trend: "NGANG" }), ...rep(CB, { trend: "TANG", aboveMa: true })];
    const r = runPhaseMachine(obs, cfg, SWITCHES_CONG1);
    expect(r.transitions.map((t) => `${t.from}>${t.to}`)).toEqual(["P0>P2", "P2>P3", "P3>P2", "P2>P4", "P4>P2"]);
    expect(countChanges(r)).toEqual({ main: 2, p2p3: 2 });
    const ep = episodes(r, cfg);
    const p4 = ep.find((e) => e.phase === "P4")!;
    expect(p4.endKind).toBe("H");
    expect(p4.cancelled).toBe(true);
  });
});
