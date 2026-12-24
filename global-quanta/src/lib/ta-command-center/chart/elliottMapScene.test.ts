// Elliott Pro v5 · T-227 — lớp chart của thẻ Bản đồ: tắt = không vẽ gì; mỗi lớp vẽ đúng loại, đúng đơn vị giá, neo vào nến có thật.
import { describe, expect, it } from "vitest";
import { hardInvalidation, type StructNode, type WaveCount } from "../../quant-core/elliott/v5";
import type { OhlcvBar } from "../types";
import { elliottMapItems, MAP_LAYERS_OFF, mapLayersAny, type MapOverlay } from "./elliottMapScene";

const day = (i: number) => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10);
const bars: OhlcvBar[] = Array.from({ length: 80 }, (_, i) => ({ date: day(i), open: 130, high: 131, low: 129, close: 130, volume: 1 }));
const leg = (a: [number, number], b: [number, number], token: string, complete = true): StructNode => ({ level: 0, degree: "minor", kind: "leg", pattern: null, label: token, token: null,
  dir: b[1] >= a[1] ? 1 : -1, start: { time: day(a[0]), price: a[1] }, end: { time: day(b[0]), price: b[1] }, complete, children: [] });
// Xung lực tăng: 0 = 100 (nến 5), 1 = 150 (nến 20), 2 = 120 (nến 40), sóng 3 đang chạy tới 130 (nến 79).
const P: [number, number][] = [[5, 100], [20, 150], [40, 120], [79, 130]];
const s: StructNode = { level: 1, degree: "intermediate", kind: "motive", pattern: "IM", label: "", token: null, dir: 1, start: { time: day(5), price: 100 }, end: { time: day(79), price: 130 }, complete: false,
  children: [leg(P[0], P[1], "1"), leg(P[1], P[2], "2"), leg(P[2], P[3], "3", false)] };
const c0: WaveCount = { id: "X|eng|intermediate|IM|x", symbol: "X", frame: "D", source: "engine", title: "Xung lực", rootDegree: "intermediate", structure: s, createdAt: day(40), keptAt: day(79),
  status: "developing", rank: 1, pinned: false, hardInvalidation: null, projections: [] };
const count: WaveCount = { ...c0, hardInvalidation: hardInvalidation(c0) };
const ov = (show: Partial<MapOverlay["show"]>, px = 1000, projections: MapOverlay["projections"] = []): MapOverlay => ({ count, px, projections, show: { ...MAP_LAYERS_OFF, ...show } });

describe("elliottMapItems", () => {
  it("mặc định tắt: không lớp nào bật / overlay null / px không hợp lệ -> không vẽ gì", () => {
    expect(mapLayersAny(MAP_LAYERS_OFF)).toBe(false);
    expect(elliottMapItems(ov({}), bars)).toEqual([]);
    expect(elliottMapItems(null, bars)).toEqual([]);
    expect(elliottMapItems(ov({ inv: true }, 0), bars)).toEqual([]);
  });
  it("vô hiệu cứng: một đường ngang đỏ ở mức vô hiệu của engine (sóng 3 đang chạy -> đáy sóng 2) × px, từ nến đầu cấu trúc", () => {
    const it0 = elliottMapItems(ov({ inv: true }), bars);
    expect(it0).toHaveLength(1);
    expect(it0[0]).toMatchObject({ kind: "hline", t1: day(5), t2: null, price: 120_000 });
    expect((it0[0] as { label: { text: string } }).label.text).toMatch(/Mức vô hiệu cứng của cách đếm · thủng 120\.000/);
  });
  it("nhãn sóng: một nhãn mỗi điểm cuối sóng con, neo vào nến có thật, giá × px", () => {
    const it0 = elliottMapItems(ov({ labels: true }), bars);
    const dates = new Set(bars.map((b) => b.date));
    expect(it0.map((x) => (x as { label: { text: string } }).label.text)).toEqual(["1", "2", "3"]);
    for (const x of it0) { expect(x.kind).toBe("text"); expect(dates.has((x as { t: string }).t)).toBe(true); }
    expect((it0[1] as { price: number }).price).toBe(120_000);
  });
  it("dải 25–75%: vùng từ nến cuối tới mép phải, nằm trong dải VN của sóng 3 (W3/W1) × px", () => {
    const it0 = elliottMapItems(ov({ band: true }), bars);
    expect(it0).toHaveLength(1);
    const z = it0[0] as { kind: string; t1: string; t2: string | null; top: number; bottom: number };
    expect([z.kind, z.t1, z.t2]).toEqual(["zone", day(79), null]);
    expect(z.bottom).toBeGreaterThan(120_000); expect(z.top).toBeGreaterThan(z.bottom); // sóng 3 đi lên từ gốc 120
  });
  it("đường chiếu: chỉ phương án được truyền (đang 👁), đứt nét từ giá đóng cửa cuối tới mức chiếu × px; sai sóng làm việc -> bỏ", () => {
    const proj = [{ id: "p1", workStart: day(5), steps: [{ wave: "3", price: 201, ratio: 1.62 }] }, { id: "p2", workStart: "1999-01-01", steps: [{ wave: "3", price: 300, ratio: 3.6 }] }];
    const it0 = elliottMapItems(ov({ proj: true }, 1000, proj), bars);
    expect(it0).toHaveLength(1);
    const f = it0[0] as { kind: string; from: string; dash: number[]; points: { k: number; price: number }[] };
    expect([f.kind, f.from]).toEqual(["future", day(79)]);
    expect(f.dash.length).toBeGreaterThan(0);
    expect(f.points[0]).toEqual({ k: 0, price: 130 });   // giá đóng cửa của biểu đồ (đã đúng đơn vị)
    expect(f.points[1].price).toBe(201_000);
    expect(f.points[1].k).toBe(15);                      // thời gian = độ dài sóng 1 (15 ngày = 15 nến ngày)
  });
});
