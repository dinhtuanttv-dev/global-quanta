import { describe, expect, it } from "vitest";
import { trajectory3d } from "../../trajectory";
import { analyzeStructure } from "../engine";
import { compactStructure, structureView } from "../compact";
import { STRUCTURE_VERSION } from "../version";
import { cycleBars, flatIndex } from "../__fixtures__/synth";

const bars = cycleBars(3), index = flatIndex(bars);

describe("cycle3d · lớp cấu trúc · bản gọn cho giao diện", () => {
  it("chỉ gửi tuần đã đóng, trùng ngày với quỹ đạo 3D, có đủ 4 giai đoạn và pha con trên một chu kỳ trọn", () => {
    // Cắt giữa tuần: tuần cuối chưa đóng phải bị bỏ (quỹ đạo 3D cũng bỏ).
    const cut = bars.slice(0, bars.length - 2);
    const v = structureView({ symbol: "SYN", daily: cut, index, weeks: 400 })!;
    const traj = trajectory3d(cut, { weeks: 400 });
    expect(v.version).toBe(STRUCTURE_VERSION);
    expect(v.evidence).toBe("MÔ TẢ");
    expect(v.hasIndex).toBe(true);
    expect(v.weeks[v.weeks.length - 1].date).toBe(traj.lastClosed);
    const td = new Set(traj.points.map((p) => p.date));
    const overlap = v.weeks.filter((w) => td.has(w.date)).length;
    expect(overlap).toBe(traj.points.length);
    const stages = new Set(v.weeks.map((w) => w.stage));
    for (const s of [1, 2, 3, 4]) expect(stages.has(s as 1)).toBe(true);
    expect(v.weeks.some((w) => w.sub !== null)).toBe(true);
  });

  it("lastClosed: cắt đúng tại tuần đã đóng cuối của quỹ đạo 3D khi chuỗi kết thúc ngay phiên cuối tuần", () => {
    // Chuỗi dừng đúng phiên cuối tuần: lõi v1.2 coi tuần đó đã đóng, quỹ đạo 3D có thể chưa. Hai lớp phải cùng mốc.
    const r = analyzeStructure({ symbol: "SYN", bars, index });
    const all = compactStructure(r, { weeks: 50 });
    const prev = all.weeks[all.weeks.length - 2].date;
    const v = compactStructure(r, { weeks: 50, lastClosed: prev });
    expect(v.weeks[v.weeks.length - 1].date).toBe(prev);
    expect(v.weeks.length).toBe(50);
    expect(v.latest!.date).toBe(prev);
    expect(v.scenario).toBeNull();
    expect(v.zones.every((z) => z.openedDate <= prev)).toBe(true);
  });

  it("không vẽ lại: tuần cũ trên chuỗi cắt sớm giống hệt cùng tuần trên chuỗi đầy đủ", () => {
    const full = compactStructure(analyzeStructure({ symbol: "SYN", bars, index }), { weeks: 1000 });
    const byDate = new Map(full.weeks.map((w) => [w.date, w]));
    for (const k of [520, 760, 1000, 1200]) {
      const early = compactStructure(analyzeStructure({ symbol: "SYN", bars: bars.slice(0, k), index: index.slice(0, k) }), { weeks: 1000 });
      expect(early.weeks.length).toBeGreaterThan(50);
      for (const w of early.weeks) {
        const f = byDate.get(w.date)!;
        expect(f).toBeDefined();
        expect([w.date, w.stage, w.sub, w.conf, w.age, w.quad, w.y, w.z, w.rs, w.vr]).toEqual([f.date, f.stage, f.sub, f.conf, f.age, f.quad, f.y, f.z, f.rs, f.vr]);
      }
    }
  });

  it("tuổi giai đoạn đếm từ tuần đổi giai đoạn; điều kiện tuần cuối thuộc đúng pha con đang gán", () => {
    const v = compactStructure(analyzeStructure({ symbol: "SYN", bars, index }), { weeks: 1000 });
    for (let i = 1; i < v.weeks.length; i++) {
      const a = v.weeks[i - 1], b = v.weeks[i];
      if (b.stage === 0) expect(b.age).toBe(0);
      else expect(b.age).toBe(a.stage === b.stage ? a.age + 1 : 1);
    }
    const l = v.latest!;
    expect(l.date).toBe(v.weeks[v.weeks.length - 1].date);
    if (l.sub === null) throw new Error("chuỗi giả lập phải có pha con ở tuần cuối");
    expect(l.checks.length).toBeGreaterThan(0);
    const okShare = l.checks.filter((c) => c.ok).length / l.checks.length;
    expect(Math.abs(okShare - l.conf)).toBeLessThan(1e-3);
  });

  it("vùng củng cố: chỉ vùng đã được nhận ra trước tuần đã đóng cuối, biên đáy < đỉnh", () => {
    const v = compactStructure(analyzeStructure({ symbol: "SYN", bars, index }), { weeks: 1000 });
    expect(v.zones.length).toBeGreaterThan(0);
    const last = v.weeks[v.weeks.length - 1].date;
    for (const z of v.zones) {
      expect(z.openedDate <= last).toBe(true);
      expect(z.bottom).toBeLessThan(z.top);
      expect(z.startDate <= z.endDate).toBe(true);
      if (z.exitDate) expect(z.exitDate <= last).toBe(true);
    }
  });

  it("không có chỉ số: RS null, vẫn gán giai đoạn", () => {
    const v = structureView({ symbol: "SYN", daily: bars, weeks: 200 })!;
    expect(v.hasIndex).toBe(false);
    expect(v.weeks.every((w) => w.rs === null)).toBe(true);
    expect(v.weeks.some((w) => w.stage !== 0)).toBe(true);
  });
});
