// @vitest-environment node
// Bước 2 — lớp phủ cảnh báo: chuông theo trạng thái, vòng nét đứt Top-Fit, hội tụ nến phát sáng, nổi bật khi rê chuột;
// vùng bấm chuông khớp hình vẽ; vòng cũ (không trường mới) giữ nguyên dạng.
import { describe, expect, it } from "vitest";
import { alertOverlayItems, PIN_COLOR } from "./alertOverlayScene";
import { ALERT_TAG_H, BELL_BOX, BELL_STEM, alertTagRect, bellHitBox } from "./OverlayPrimitive";
import type { SceneItem } from "./scene";

type Ring = Extract<SceneItem, { kind: "ring" }>;

describe("lớp phủ cảnh báo trên chart", () => {
  it("SN2: cảnh báo = đường mức giá + thẻ chuông (không chồng ở nến cuối); trùng mức gộp ×n; mức thất bại màu đỏ", () => {
    const items = alertOverlayItems({ alerts: [
      { id: "a1", date: "2026-11-27", price: 13250, label: "Phá vỡ biên", role: "breakout", triggered: false },
      { id: "a3", date: "2026-11-27", price: 13280, label: "Pullback", role: "pullback", triggered: true },
      { id: "a2", date: "2026-11-27", price: 11725, label: "Thất bại 50%", role: "fail", triggered: true },
    ], emphasisIds: ["a2"] }) as Extract<SceneItem, { kind: "alertLine" }>[];
    expect(items.map((x) => [x.kind, x.ids, x.text, x.triggered, x.color, !!x.emphasis])).toEqual([
      ["alertLine", ["a1", "a3"], "13.250 ×2", true, PIN_COLOR.alert, false],
      ["alertLine", ["a2"], "11.725", true, PIN_COLOR.bear, true],
    ]);
    expect(items[0].title).toBe("Phá vỡ biên +1");
  });

  it("SN2: thẻ mép phải — vẽ và bấm cùng một hình chữ nhật, bám mép khi mức ra ngoài khung", () => {
    const r = alertTagRect(800, 400, 120, "13.250");
    expect(r.x1).toBe(796); expect(r.y1 - r.y0).toBe(ALERT_TAG_H); expect(r.cy).toBe(120);
    expect(alertTagRect(800, 400, -50, "1").y0).toBeGreaterThanOrEqual(0);
    expect(alertTagRect(800, 400, 900, "1").y1).toBeLessThanOrEqual(400);
  });

  it("Top-Fit: vòng nét đứt + chuông chờ; hội tụ nến: vòng phát sáng theo chiều; rê chuột -> emphasis", () => {
    const items = alertOverlayItems({
      topFit: { id: "fit:x", date: "2026-11-27", price: 1725.4, label: "Dự kiến phá vỡ" },
      confluence: [{ date: "2026-11-20", price: 1660, kind: "hammer", direction: "bull", label: "Búa / Pinbar tăng", level: "Thất bại 50%", levelPrice: 1660, where: "fail" }],
      emphasisId: "fit:x",
    }) as Ring[];
    expect(items.map((x) => [x.interactiveId, !!x.dashed, x.bell ?? null, !!x.glow, !!x.emphasis])).toEqual([
      ["cf:2026-11-20:hammer", false, null, true, false], ["fit:x", true, "armed", false, true],
    ]);
    expect(items[0].color).toBe(PIN_COLOR.bull);
  });

  it("vùng bấm chuông: khung 22×22 ngay trên nét đứt 18px", () => {
    expect(bellHitBox(100, 200, 5)).toEqual({ x0: 100 - BELL_BOX / 2, x1: 100 + BELL_BOX / 2, y0: 200 - 5 - BELL_STEM - BELL_BOX, y1: 200 - 5 - BELL_STEM });
  });

  it("không có gì -> rỗng", () => {
    expect(alertOverlayItems({})).toEqual([]);
  });
});
