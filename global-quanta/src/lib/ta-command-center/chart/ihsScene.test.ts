// IHS: lớp vẽ Vai đầu vai ngược trên chart chính — đủ lớp như hình ở bảng bộ lọc, ghim theo ngày nến.
import { describe, expect, it } from "vitest";
import { ihsNeckAt, ihsSceneItems } from "./ihsScene";
import { ihsBars, ihsGeometry } from "../ihs/ihsFixture.test-helper";
import { ihsKeyOf, noteIdFromKey, cupKeyOf } from "../patterns/milestones";
import { templateFor } from "../patternNotes/templates";
import type { SceneItem } from "./scene";

const dates = ihsBars().map((b) => b.date);
const texts = (items: SceneItem[]) => items.flatMap((it) => ("label" in it && it.label ? [it.label.text] : it.kind === "note" ? [it.text] : []));

describe("ihsSceneItems", () => {
  it("phá vỡ: 3 giai đoạn, zigzag 6 điểm, đường cổ tới nến cuối + 2 vòng chạm, chiều cao, mức phá vỡ, vùng mua, LAST FULL DAY, phủ nhận, mục tiêu, phiên phá vỡ", () => {
    const g = ihsGeometry();
    const items = ihsSceneItems(g, dates);
    expect(items.filter((i) => i.kind === "band")).toHaveLength(3);
    const zig = items.find((i) => i.kind === "poly");
    expect(zig && zig.kind === "poly" ? zig.points.length : 0).toBe(6);
    const neck = items.find((i) => i.kind === "segment" && i.color === "#fbbf24");
    expect(neck && neck.kind === "segment" ? [neck.a.t, neck.b.t] : []).toEqual([g.neckline.from.date, dates[dates.length - 1]]);
    const rings = items.filter((i) => i.kind === "ring");
    expect(rings.filter((r) => r.kind === "ring" && g.neckline.touches.some((t) => t.date === r.t))).toHaveLength(2);
    const hl = items.filter((i) => i.kind === "hline").map((i) => (i.kind === "hline" ? i.price : 0));
    expect(hl).toEqual(expect.arrayContaining([g.trigger, g.stops!.type3, g.stops!.type4, g.target]));
    const zone = items.find((i) => i.kind === "zone");
    expect(zone && zone.kind === "zone" ? [zone.bottom, zone.top] : []).toEqual([g.trigger, g.buyZoneTop]);
    expect(items.some((i) => i.kind === "vline" && i.t === g.breakout!.date)).toBe(true);
    const t = texts(items).join(" | ");
    for (const s of ["VAI TRÁI", "ĐẦU", "VAI PHẢI", "Mức phá vỡ (cổ +3%)", "LAST FULL DAY", "Phủ nhận mẫu", "Mục tiêu chiều cao", "▲ MUA", "Chiều cao 20%", "2 lần chạm", "Mô tả, chưa kiểm định"]) expect(t).toContain(s);
  });
  it("chưa phá vỡ (SETUP): mức phá vỡ 'dự kiến', không vùng mua, không vạch phá vỡ; phủ nhận mẫu = đáy vai phải", () => {
    const g = ihsGeometry({ status: "SETUP", statusLabel: "Chờ phá vỡ", breakout: null, stops: null });
    const items = ihsSceneItems(g, dates);
    expect(items.some((i) => i.kind === "zone")).toBe(false);
    expect(items.some((i) => i.kind === "vline")).toBe(false);
    expect(texts(items).join(" | ")).toContain("Mức phá vỡ dự kiến");
    expect(items.some((i) => i.kind === "hline" && i.price === g.rightShoulder.price)).toBe(true);
  });
  it("ghim theo ngày: điểm không có trên chart bị bỏ, không vẽ lệch; chart rỗng -> không vẽ gì", () => {
    expect(ihsSceneItems(ihsGeometry(), [])).toEqual([]);
    const late = dates.slice(60); // chart bắt đầu sau vai trái
    const items = ihsSceneItems(ihsGeometry(), late);
    for (const it of items) if (it.kind === "text" || it.kind === "ring") expect(late).toContain(it.t);
    expect(items.some((i) => i.kind === "segment" && i.color === "#fbbf24")).toBe(false);
  });
  it("ihsNeckAt nội suy theo phiên giữa hai đầu mút", () => {
    const g = ihsGeometry({ neckline: { ...ihsGeometry().neckline, from: { date: dates[30], price: 100, idx: 30 }, to: { date: dates[120], price: 109, idx: 120 } } });
    expect(ihsNeckAt(g, dates, dates[75])).toBeCloseTo(104.5, 9);
    expect(ihsNeckAt(g, dates, "1999-01-01")).toBeNull();
  });
});

describe("IHS trong Smart Note: khoá cảnh báo + mẫu sơ đồ", () => {
  it("khoá cảnh báo D|IHS|<ngày> ↔ thẻ ihs:<ngày>; khoá cốc và Pring không đổi", () => {
    expect(ihsKeyOf({ id: "ihs:2026-02-10" })).toBe("D|IHS|2026-02-10");
    expect(noteIdFromKey("D|IHS|2026-02-10")).toBe("ihs:2026-02-10");
    expect(noteIdFromKey(cupKeyOf({ id: "camslim:2026-01-05" }))).toBe("camslim:2026-01-05");
    expect(noteIdFromKey("W|HS_BOTTOM|2025-03-01")).toBe("patterns:W:HS_BOTTOM:2025-03-01");
  });
  it("mẫu sơ đồ Kibar cho đáy và tiếp diễn, quy tắc khớp engine (cổ +3%, LAST FULL DAY)", () => {
    for (const id of ["IHS_BOTTOM", "IHS_CONT"]) {
      const t = templateFor(id)!;
      expect(t.path.map((p) => p[2]).filter(Boolean)).toEqual(["Vai trái", "Đầu", "Vai phải"]);
      expect(t.rule).toContain("1,03");
      expect(t.rule).toContain("LAST FULL DAY");
    }
  });
});
