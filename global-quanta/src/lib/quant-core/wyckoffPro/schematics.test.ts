// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { ProEvent, ProEventType } from "./engine";
import { WYCKOFF_SCHEMATICS, isEngineStep, matchSchematic, rankSchematics, schematicPath } from "./schematics";

const evs = (types: ProEventType[]): ProEvent[] => types.map((type, index) => ({ type, index, date: `2026-01-${String(index + 1).padStart(2, "0")}`, price: 1, confirmedIndex: index, confirmedDate: "" }));

describe("Thư viện cấu trúc mẫu Wyckoff", () => {
  it("mỗi mẫu: id duy nhất, có bước engine nhận ra được, pha không lùi", () => {
    const ids = WYCKOFF_SCHEMATICS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    const order = "ABCDE";
    for (const t of WYCKOFF_SCHEMATICS) {
      expect(t.steps.filter((x) => !x.optional && isEngineStep(x)).length).toBeGreaterThanOrEqual(4);
      for (let i = 1; i < t.steps.length; i++) expect(order.indexOf(t.steps[i].phase)).toBeGreaterThanOrEqual(order.indexOf(t.steps[i - 1].phase));
      const p = schematicPath(t);
      expect(p[0][0]).toBe(0);
      expect(p[p.length - 1][0]).toBe(1);
    }
  });

  it("chuỗi đúng sơ đồ tích luỹ #1 → khớp mẫu acc-1 đủ 100%", () => {
    const m = matchSchematic({ stopped: "down", side: "long", schematic: 1, events: evs(["SC", "AR", "ST", "ST-B", "Spring", "SOS", "LPS"]) });
    expect(m).toMatchObject({ id: "acc-1", score: 1 });
  });

  it("lọc cứng theo chiều điểm dừng, phía và số sơ đồ; bỏ sự kiện thất bại", () => {
    const r = rankSchematics({ stopped: "up", side: "short", schematic: 1, events: evs(["BC", "AR", "ST", "UTAD", "SOS-fail", "SOW", "LPSY"]) });
    expect(r.every((x) => ["dist-1"].includes(x.id))).toBe(true);
    expect(r[0].score).toBe(1);
    // Chưa rõ phía (Phase A/B): mọi mẫu cùng chiều điểm dừng đều được xét.
    expect(rankSchematics({ stopped: "up", side: null, schematic: null, events: evs(["BC", "AR"]) }).length).toBeGreaterThan(2);
    // Khớp quá ít → không gán mẫu.
    expect(matchSchematic({ stopped: "down", side: null, schematic: null, events: evs(["SC"]) })).toBeNull();
  });

  it("không gán mẫu khi còn Phase A/B; sự kiện thất bại huỷ SOS/Spring trước nó", () => {
    expect(matchSchematic({ stopped: "down", side: null, schematic: null, events: evs(["SC", "AR", "ST"]) })).toBeNull();
    // SOS rồi SOS-fail → coi như chưa có SOS → vẫn Phase A/B → không gán mẫu.
    expect(matchSchematic({ stopped: "down", side: null, schematic: null, events: evs(["SC", "AR", "ST", "SOS", "SOS-fail"]) })).toBeNull();
    const m = matchSchematic({ stopped: "down", side: "long", schematic: 2, events: evs(["SC", "AR", "ST", "SOS", "SOS-fail", "SOS", "LPS"]) });
    expect(m).toMatchObject({ id: "acc-2", matched: 5, total: 5 });
  });
});
