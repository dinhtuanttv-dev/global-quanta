// @vitest-environment node
// Smart Note v2 N2 + N3 — thư viện mô hình mẫu đủ mọi mô hình bộ lọc trả về; vẽ lên chart / lưu thành hình vẽ / hình "Trên mã".
import { describe, expect, it } from "vitest";
import { DrawingManager, sanitizePrimitives } from "../DrawingManager";
import { TEMPLATES, templateFor } from "./templates";
import { actualSketch, notePrimitives, noteSceneItems } from "./noteScene";
import type { NoteBar, NoteModel } from "../../../hooks/usePatternNotes";

// 25 mô hình Pring (backend pring/patterns.js TYPE_VI) + SEPA (sepaTemplate) + Base Breakout + Hợp lưu.
const PRING = ["DOUBLE_TOP", "DOUBLE_BOTTOM", "TRIPLE_TOP", "TRIPLE_BOTTOM", "HS_TOP", "HS_BOTTOM", "HS_CONT_UP", "HS_CONT_DOWN", "RECTANGLE", "SYM_TRIANGLE",
  "ASC_TRIANGLE", "DESC_TRIANGLE", "RISING_WEDGE", "FALLING_WEDGE", "BROADENING", "BROAD_FLAT_TOP", "BROAD_FLAT_BOTTOM", "BROAD_WEDGE_UP", "BROAD_WEDGE_DOWN",
  "FLAG", "PENNANT", "ROUNDING_BOTTOM", "ROUNDING_TOP", "CUP_HANDLE", "ISLAND_TOP", "ISLAND_BOTTOM"];
const OTHERS = ["VCP", "FLAT_BASE", "THREE_C", "HIGH_TIGHT_FLAG", "BASE_BOX", "WYCKOFF_ACC", "WYCKOFF_DIST"];

const bars: NoteBar[] = Array.from({ length: 120 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 5, 1) + i * 864e5).toISOString().slice(0, 10), c = 100 + Math.sin(i / 9) * 10;
  return [d, c, c + 1, c - 1, c, 1000];
});
const cup: NoteModel = {
  id: "camslim:x", source: "camslim", sourceLabel: "CAMSLIM Cup & Handle", template: "CUP_HANDLE", title: "Cốc tay cầm", family: "CAN SLIM", timeframe: "D", dir: "bull",
  status: "SETUP", statusLabel: "Đang hình thành", score: 80, window: { from: bars[10][0], to: bars[100][0] },
  points: [{ label: "Môi trái", date: bars[10][0], price: 110 }, { label: "Đáy cốc", date: bars[50][0], price: 90 }, { label: "Môi phải", date: bars[95][0], price: 109 }, { label: "Đáy tay cầm", date: bars[100][0], price: 104 }],
  lines: [{ label: "Biên", a: { date: bars[10][0], price: 110 }, b: { date: bars[95][0], price: 109 } }],
  zones: [{ label: "Vùng mua", from: bars[100][0], to: null, low: 110, high: 115 }],
  levels: [{ label: "Pivot", kind: "pivot", price: 110 }, { label: "Dừng lỗ", kind: "stop", price: 100 }, { label: "Mục tiêu", kind: "target", price: 500 }],
  ratios: [], checks: [], plan: null, evidence: "B",
};

describe("Smart Note v2 — mô hình mẫu", () => {
  it("thư viện có đủ mọi mô hình bộ lọc trả về; toạ độ trong ô đơn vị; có quy tắc", () => {
    for (const id of [...PRING, ...OTHERS]) {
      const t = templateFor(id);
      expect(t, id).not.toBeNull();
      expect(t!.rule.length, id).toBeGreaterThan(20);
      expect(t!.path.length, id).toBeGreaterThanOrEqual(4);
      for (const [x, y] of t!.path) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(1); }
    }
    expect(templateFor("KHÔNG_CÓ")).toBeNull();
    // mẫu lật: đỉnh đôi có nhãn đỉnh, phân phối Wyckoff có UTAD / SOW
    expect(TEMPLATES.DOUBLE_TOP.path.map((p) => p[2]).filter(Boolean)).toEqual(["Đỉnh 1", "Đáy hồi", "Đỉnh 2"]);
    expect(TEMPLATES.WYCKOFF_DIST.path.map((p) => p[2]).filter(Boolean)).toContain("UTAD");
    expect(TEMPLATES.DOUBLE_TOP.breakout).toBe("down");
  });
});

describe("Smart Note v2 — vẽ lên chart / lưu / hình trên mã", () => {
  it("vẽ lên chart: vùng, đường, nét giá + nhãn điểm, mức giá, tiêu đề", () => {
    const k = noteSceneItems(cup).map((x) => x.kind);
    expect(k).toEqual(["zone", "segment", "poly", "poly", "hline", "hline", "hline", "note"]);
  });

  it("lưu thành hình vẽ: qua kiểm dữ liệu, một bước hoàn tác, có tên để nhận ra", () => {
    const prims = notePrimitives(cup, bars[119][0]);
    expect(prims.map((p) => (p.toolType === "shape" ? p.kind : p.toolType))).toEqual(["trendline", "rectangle", "brush", "text", "text", "text", "text", "hray", "hray"]);
    const m = new DrawingManager();
    const made = m.addPrimitives(prims);
    expect(made).toHaveLength(9);
    expect(new Set(made.map((p) => p.id)).size).toBe(9);
    expect(sanitizePrimitives(made)).toHaveLength(9);
    expect(made[1]).toMatchObject({ toolType: "rectangle", name: "Cốc tay cầm · Vùng mua", p2: { date: bars[119][0], price: 110 } });
    m.undo();
    expect(m.getPrimitives()).toHaveLength(0);
  });

  it("hình trên mã: cửa sổ quanh mô hình kéo tới nến cuối; x trong 0..1; mức quá xa (mục tiêu 500) bị loại khỏi khung", () => {
    const s = actualSketch(cup, bars)!;
    expect(s.to).toBe(bars[119][0]);
    expect(s.closes.length).toBeLessThanOrEqual(161);
    expect(s.points.every((p) => p.x >= 0 && p.x <= 1)).toBe(true);
    expect(s.levels.map((l) => l.kind)).toEqual(["pivot", "stop"]);
    expect(s.zones[0].x1).toBe(1);
    expect(actualSketch(cup, bars.slice(0, 3))).toBeNull();
  });
});
