// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { ProResult, ProStructure } from "./engine";
import { closedWeeks, linkDayWeek, weekKey } from "./dw";

const st = (o: Partial<ProStructure>): ProStructure => ({
  id: "x", stopped: "down", climax: true, kind: "accumulation", side: "long", schematic: null, startIndex: 0, start: "2026-01-09", createdIndex: 1,
  endIndex: null, end: null, closedIndex: null, status: "active", support: 8, resistance: 12, phase: "B", phases: [{ phase: "A", fromIndex: 0, from: "2026-01-09" }], events: [], ...o,
});
const res = (structures: ProStructure[], tf: "D" | "W"): ProResult => ({ version: "wy-pro-1.0", tf, params: {} as ProResult["params"], structures, current: structures.find((s) => s.status === "active") ?? null });
const weeks = ["2026-01-09", "2026-01-16", "2026-01-23", "2026-01-30", "2026-02-06", "2026-02-13"].map((date) => ({ date }));

describe("Liên hệ Ngày ↔ Tuần", () => {
  it("khoá tuần = Thứ Hai; bỏ nến Tuần của tuần chưa đóng", () => {
    expect(weekKey("2026-01-09")).toBe("2026-01-05");
    expect(weekKey("2026-01-05")).toBe("2026-01-05");
    expect(weekKey("2026-01-11")).toBe("2026-01-05");
    const w = weeks.map((x) => ({ ...x, open: 1, high: 1, low: 1, close: 1, volume: 1 }));
    expect(closedWeeks(w, "2026-02-11")).toHaveLength(5); // Thứ Tư: tuần 09–13/02 chưa đóng
    expect(closedWeeks(w, "2026-02-13")).toHaveLength(6); // Thứ Sáu: đã đóng
  });

  it("gắn cấu trúc Ngày với cấu trúc Tuần chứa nó; pha Tuần tại tuần bắt đầu; cùng / ngược / chưa rõ phía / không có", () => {
    const W = res([st({ id: "W1", startIndex: 0, createdIndex: 1, phase: "C", phases: [{ phase: "A", fromIndex: 0, from: "2026-01-09" }, { phase: "B", fromIndex: 2, from: "2026-01-23" }, { phase: "C", fromIndex: 4, from: "2026-02-06" }] })], "W");
    const D = res([
      st({ id: "d1", start: "2026-01-27", side: "long" }),
      st({ id: "d2", start: "2026-02-04", side: "short", kind: "distribution", status: "done" }),
      st({ id: "d3", start: "2026-02-10", side: null, kind: "undetermined", status: "done" }),
      st({ id: "d0", start: "2025-12-01", side: "long", status: "done" }),
    ], "D");
    const L = Object.fromEntries(linkDayWeek(D, W, weeks).map((l) => [l.dayId, l]));
    expect(L.d1).toMatchObject({ relation: "same", week: { id: "W1", phaseAtStart: "B", phaseNow: "C" }, knownFrom: "2026-01-27" });
    expect(L.d2).toMatchObject({ relation: "opposite", week: { phaseAtStart: "C" } });
    expect(L.d3.relation).toBe("open");
    expect(L.d0).toMatchObject({ relation: "none", week: null });
  });
});
