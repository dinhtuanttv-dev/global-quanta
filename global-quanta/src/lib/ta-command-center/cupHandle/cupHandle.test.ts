// CH4 (05/12/2026): lớp vẽ chart + nến hội tụ + mốc cảnh báo của cốc tay cầm v2 — fixture sinh từ engine Gateway thật
// (backend/src/market/strategies/cupHandleV2.js qua scanCanSlimV2 + fromCamslim) trên chuỗi tổng hợp.
import { describe, expect, it } from "vitest";
import fixtures from "./cupFixtures.json";
import type { NoteModel } from "../../../hooks/usePatternNotes";
import type { CompactBar } from "../../../hooks/usePatterns";
import { cupHandleSceneItems } from "../chart/cupHandleScene";
import { cupConfluence } from "./cupConfluence";
import { cupMilestones } from "../../../components/MainTabs/TaVnIndex/smartnote/CupAlertBar";
import { cupKeyOf, noteIdFromKey } from "../patterns/milestones";

const bo = fixtures.breakout as unknown as { note: NoteModel; bars: CompactBar[] };
const fm = fixtures.forming as unknown as { note: NoteModel; bars: CompactBar[] };
const dates = (b: CompactBar[]) => b.map((x) => x[0]);

describe("cupHandleSceneItems — vẽ đủ lớp như mô phỏng ở Bộ lọc", () => {
  const cup = bo.note.cup!;
  const items = cupHandleSceneItems(cup, dates(bo.bars), { stop: bo.note.plan!.stop, target: bo.note.plan!.target, buyZoneTop: bo.note.zones[0].high });
  const texts = items.flatMap((i) => ("label" in i && i.label ? [i.label.text] : i.kind === "note" ? [i.text] : []));

  it("4 dải giai đoạn + số ①–⑤ + đà tăng trước", () => {
    expect(items.filter((i) => i.kind === "band")).toHaveLength(4);
    for (const n of ["①", "②", "③", "④", "⑤"]) expect(texts.some((t) => t.startsWith(n))).toBe(true);
    expect(texts.find((t) => t.startsWith("①"))).toMatch(/Đà tăng trước \+\d+%/);
  });
  it("đường cốc chữ U đi qua môi trái → đáy → môi phải, kênh tay cầm 2 đường", () => {
    const curve = items.find((i) => i.kind === "poly" && i.width === 2) as Extract<(typeof items)[number], { kind: "poly" }>;
    expect(curve.points[0].t).toBe(cup.leftLip.date);
    expect(curve.points[curve.points.length - 1].t).toBe(cup.rightLip.date);
    expect(curve.points.some((p) => p.t === cup.cupLow.date && p.price === cup.cupLow.price)).toBe(true);
    expect(items.filter((i) => i.kind === "segment" && i.color === "#fbbf24")).toHaveLength(2);
  });
  it("pivot (+1 bước giá), vùng mua, đáy tay cầm (thất bại), mục tiêu +20%, giữa nền, phá vỡ", () => {
    expect(texts.some((t) => t.startsWith(`Pivot `) && t.includes("đỉnh tay cầm +"))).toBe(true);
    expect(items.some((i) => i.kind === "zone" && i.bottom === cup.pivot)).toBe(true);
    expect(texts.some((t) => t.startsWith("Đáy tay cầm (thất bại)"))).toBe(true);
    expect(texts.some((t) => t.startsWith("Mục tiêu +20%"))).toBe(true);
    expect(texts.some((t) => t.startsWith("Giữa nền"))).toBe(true);
    expect(items.some((i) => i.kind === "vline" && i.t === cup.breakout!.date)).toBe(true);
    // T-148: chữ EXPERIMENTAL không còn trên chart (nhãn kiểm định ở Smart Note ⓘ).
    expect(texts.some((t) => t.includes("EXPERIMENTAL"))).toBe(false);
  });
  it("ngày không có trên chart (khung khác) -> không vẽ phần đó, không lỗi", () => {
    const tail = dates(bo.bars).slice(-30);
    const part = cupHandleSceneItems(cup, tail, null);
    expect(part.filter((i) => i.kind === "band").map((i) => (i as { t1: string }).t1)).toEqual([cup.stages[3].from]); // chỉ còn dải tay cầm
    expect(part.some((i) => i.kind === "hline" && i.price === cup.pivot)).toBe(true);
  });
  it("cốc đang hình thành: pivot dự kiến, không vùng mua / mục tiêu / tay cầm", () => {
    const f = cupHandleSceneItems(fm.note.cup!, dates(fm.bars), null);
    const t2 = f.flatMap((i) => ("label" in i && i.label ? [i.label.text] : []));
    expect(t2.some((t) => t.startsWith("Pivot dự kiến"))).toBe(true);
    expect(f.some((i) => i.kind === "zone")).toBe(false);
    expect(t2.some((t) => t.startsWith("④"))).toBe(false);
  });
});

describe("cupConfluence — chỉ đáy tay cầm / phá vỡ pivot / kiểm định pivot", () => {
  it("mọi tín hiệu ở đúng vị trí, nến tăng, tối đa 3", () => {
    const s = cupConfluence(bo.note.cup!, bo.bars);
    expect(s.length).toBeLessThanOrEqual(3);
    for (const x of s) { expect(["pivot", "breakout", "retest"]).toContain(x.where); expect(x.direction).toBe("bull"); }
  });
  it("cốc đang hình thành (chưa tay cầm, chưa phá vỡ) -> không có nến hội tụ", () => {
    expect(cupConfluence(fm.note.cup!, fm.bars)).toEqual([]);
  });
});

describe("mốc cảnh báo + khoá cảnh báo", () => {
  it("đã phá vỡ: tắt 'Phá vỡ pivot', bật kiểm định / thủng đáy tay cầm / mục tiêu", () => {
    const ms = cupMilestones(bo.note);
    expect(ms.map((m) => [m.role, m.disabled == null])).toEqual([["breakout", false], ["pullback", true], ["fail", true], ["target1", true]]);
    expect(ms[2].price).toBe(bo.note.cup!.handleLow!.price);
  });
  it("đang hình thành: chỉ 'Vượt pivot dự kiến'", () => {
    const ms = cupMilestones(fm.note);
    expect(ms.filter((m) => !m.disabled).map((m) => m.label)).toEqual(["Vượt pivot dự kiến"]);
  });
  it("khoá D|CAMSLIM_CUP|ngày khớp định dạng Gateway và đổi ngược về id thẻ", () => {
    const key = cupKeyOf(bo.note);
    expect(key).toMatch(/^(D|W)\|[A-Z0-9_]{2,30}\|\d{4}-\d{2}-\d{2}$/);
    expect(noteIdFromKey(key)).toBe(bo.note.id);
    expect(noteIdFromKey("D|SYM_TRIANGLE|2026-01-02")).toBe("patterns:D:SYM_TRIANGLE:2026-01-02");
  });
});

describe("CH-r2 — nhãn bậc mẫu hình trên chart", () => {
  it("bậc Chuẩn O'Neil / Mở rộng hiện trong ghi chú; dữ liệu cũ không có bậc -> không nhãn", () => {
    const note = (c: NonNullable<NoteModel["cup"]>) => cupHandleSceneItems(c, dates(bo.bars), null).find((i) => i.kind === "note") as { text: string };
    expect(bo.note.cup!.tier).toBe("oneil");
    expect(note(bo.note.cup!).text).toContain("Cốc tay cầm (Chuẩn O'Neil)");
    expect(note({ ...bo.note.cup!, tier: "extended", tierLabel: "Mở rộng" }).text).toContain("Cốc tay cầm (Mở rộng)");
    expect(note({ ...bo.note.cup!, tier: undefined, tierLabel: undefined }).text).toMatch(/Cốc tay cầm · /);
  });
});
