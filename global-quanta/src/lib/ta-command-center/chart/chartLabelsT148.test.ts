// @vitest-environment node
// T-148 (22/12/2026): nhãn mô hình / nến trên chart không gây rối và trung thực như hình Smart Note:
//   - tiêu đề mô hình nằm GIỮA, PHÍA TRÊN mô hình (trước ở điểm đầu, nền tối che "Đáy 3" / "Biên dưới" — VNINDEX tuần 22/12);
//   - không còn chữ EXPERIMENTAL trên chart; - nhãn nến hội tụ ra ngoài râu nến, không đè thân.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { patternFullSceneItems } from "./patternFullScene";
import { alertOverlayItems } from "./alertOverlayScene";
import { day, pattern } from "../patterns/fixtures";

const dates = Array.from({ length: 60 }, (_, i) => day(i));
const texts = (it: ReturnType<typeof patternFullSceneItems>) => it.flatMap((x) => ("text" in x && typeof x.text === "string" ? [x.text] : "label" in x && x.label ? [x.label.text] : []));

describe("T-148 — tiêu đề mô hình", () => {
  // Tam giác đối xứng VNINDEX khung tuần (số liệu Gateway 22/12/2026), rút gọn về ngày giả.
  const p = pattern({ label: "Tam giác đối xứng", stateLabel: "Pullback về điểm phá vỡ", dir: "bear", startDate: day(5), endDate: day(35),
    points: [{ name: "Đáy 1", i: 5, date: day(5), price: 1582 }, { name: "Đỉnh 1", i: 13, date: day(13), price: 1933 }, { name: "Đáy 2", i: 17, date: day(17), price: 1776 },
      { name: "Đỉnh 2", i: 18, date: day(18), price: 1895 }, { name: "Đáy 3", i: 23, date: day(23), price: 1651 }, { name: "Đỉnh 3", i: 29, date: day(29), price: 1874 }, { name: "Đáy 4", i: 35, date: day(35), price: 1677 }],
    lines: [{ name: "Biên trên", i0: 5, p0: 1962, i1: 35, p1: 1852, d0: day(5), d1: day(35) }, { name: "Biên dưới", i0: 5, p0: 1582, i1: 35, p1: 1677, d0: day(5), d1: day(35) }],
    breakout: { date: day(40), price: 1653.9, volRatio: 0.75, confirmDate: day(41) }, failLevel: 1764, targets: [1365] });
  const items = patternFullSceneItems(p, dates);
  it("đặt ở nến giữa, trên biên / điểm cao nhất, căn giữa; không có EXPERIMENTAL", () => {
    const notes = items.filter((x) => x.kind === "note") as Extract<(typeof items)[number], { kind: "note" }>[];
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ t: day(20), price: 1962, align: "center", text: "Tam giác đối xứng · Pullback về điểm phá vỡ" });
    expect((notes[0].dy ?? 0) < 0).toBe(true);
    expect(texts(items).some((t) => t.includes("EXPERIMENTAL"))).toBe(false);
  });
  it("đủ 7 điểm (có Đáy 3) và nhãn phá vỡ / dừng lỗ ghi giá như hình Smart Note", () => {
    expect(items.some((x) => x.kind === "poly" && x.nodeLabels?.join() === "Đáy 1,Đỉnh 1,Đáy 2,Đỉnh 2,Đáy 3,Đỉnh 3,Đáy 4")).toBe(true);
    expect(texts(items)).toEqual(expect.arrayContaining([expect.stringMatching(/^▼ Phá vỡ 1\.654 · \d{2}\/\d{2}$/), "Dừng lỗ · thất bại 50% 1.764"]));
  });
});

describe("T-148 — nhãn nến hội tụ", () => {
  const sig = { date: "2026-09-11", price: 1850, kind: "engulfing" as const, direction: "bear" as const, label: "Nhấn chìm giảm", level: "Đỉnh 3", levelPrice: 1874, where: "pivot" as const };
  it("có râu nến: vòng ở đỉnh râu (giảm) / đáy râu (tăng), chữ tách ra ngoài vòng", () => {
    const bear = alertOverlayItems({ confluence: [{ ...sig, high: 1880, low: 1840 }] });
    expect(bear[0]).toMatchObject({ kind: "ring", price: 1880 });
    expect("label" in bear[0] && bear[0].label).toBeFalsy();
    expect(bear[1]).toMatchObject({ kind: "text", price: 1880, label: { text: "Nhấn chìm giảm @ Đỉnh 3" } });
    expect((bear[1] as { dy: number }).dy < 0).toBe(true);
    const bull = alertOverlayItems({ confluence: [{ ...sig, direction: "bull", label: "Búa", high: 1880, low: 1840 }] });
    expect(bull[0]).toMatchObject({ kind: "ring", price: 1840 });
    expect((bull[1] as { dy: number }).dy > 0).toBe(true);
  });
  it("nguồn cũ không có râu: như trước (vòng tại giá, nhãn trên vòng)", () => {
    const old = alertOverlayItems({ confluence: [sig] });
    expect(old).toHaveLength(1);
    expect(old[0]).toMatchObject({ kind: "ring", price: 1850, label: { text: "Nhấn chìm giảm @ Đỉnh 3" } });
  });
});

describe("T-148 — chữ rối trên chart / Smart Note", () => {
  const read = (f: string) => readFileSync(path.resolve(process.cwd(), f), "utf8");
  it("bỏ chip 'Nến cuối đang hình thành'; Smart Note không in chữ nhãn kiểm định (chỉ ⓘ có title)", () => {
    expect(read("src/components/MainTabs/TaVnIndex/TVChartPanel.tsx")).not.toContain('data-testid="forming-chip"');
    const sn = read("src/components/MainTabs/TaVnIndex/smartnote/PatternNotesBlock.tsx");
    expect(sn).not.toContain("{m.evidence}</span>");
    expect(sn).toContain('data-testid="note-evidence"');
    for (const f of ["pringScene.ts", "cupHandleScene.ts", "patternFullScene.ts"]) expect(read(`src/lib/ta-command-center/chart/${f}`)).not.toMatch(/· EXPERIMENTAL`/);
  });
});
