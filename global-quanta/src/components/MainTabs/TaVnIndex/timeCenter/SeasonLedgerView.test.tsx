// T-257: sổ kiểm ở đầu khối E và câu "Đang ở đâu trong mùa vụ?" ở khối A; cờ tắt thì cả hai không có mặt.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { buildTimeCenterInWorker, closeTimestamp, type TimeCenterInput } from "../../../../lib/time-center";
import AnswersBlock from "./AnswersBlock";
import SeasonV2 from "./SeasonHeatmap";
import type { V2Model } from "./TimeV2Shared";
import type { TimeCenterProps, TimeCenterResult } from "./useTimeCenter";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
/** Tháng 5 tăng 2021–2025, giảm các năm khác. */
const bars: TimeCenterInput["bars"][number][] = [];
{ let p = 100; for (let t = Date.UTC(2013, 0, 1), k = 0; t <= Date.UTC(2026, 11, 24); t += 864e5) { const d = new Date(t), y = d.getUTCFullYear(); if (d.getUTCDay() % 6 === 0) continue; k++; p *= 1 + (d.getUTCMonth() === 4 ? (y >= 2021 && y <= 2025 ? 0.006 : -0.006) : 0.001 * Math.sin(k * 1.7 + y)); bars.push({ date: d.toISOString().slice(0, 10), open: p, high: p, low: p, close: p, volume: 1000 }); } }
const observedAt = closeTimestamp("2026-12-24");
const model = (seasonCheck: boolean) => buildTimeCenterInWorker({ ticker: "CEO", seriesTicker: "CEO", bars: bars.slice(-500), longDaily: bars, longProvenance: { ticker: "CEO", tf: "D" }, observedAt, priceBasis: "thử", exchange: "HNX", v2: true, seasonCheck, calendar: { from: "2013-01-01", to: "2027-12-31", holidays: new Set<string>(), knownAt: observedAt, version: "thử" } }) as V2Model;
const on = model(true), off = model(false);
let root: Root | null = null;
const mount = (el: ReactElement) => { const h = document.createElement("div"); document.body.appendChild(h); root = createRoot(h); act(() => root!.render(el)); return h; };
const answers = (m: V2Model) => <AnswersBlock model={m} data={{} as TimeCenterResult} props={{ priceBasis: null } as TimeCenterProps} />;
const q = (h: HTMLElement, id: string) => h.querySelector<HTMLElement>(`[data-testid="${id}"]`);
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

describe("T-257 khối E", () => {
  it("cờ tắt: không có sổ kiểm, không có tiêu đề phụ", () => {
    const h = mount(<SeasonV2 model={off} />);
    expect(q(h, "time-v2-season-ledger")).toBeNull(); expect(h.textContent).not.toContain("Từng tháng dương lịch");
  });
  it("cờ bật: sổ kiểm đứng trước thẻ tháng; vùng tháng 5 đẹp 5/5 nhưng 0/8 năm kiểm lại, có đối chiếu thẻ tháng 5", () => {
    const h = mount(<SeasonV2 model={on} />), box = q(h, "time-v2-season-ledger")!;
    expect(box.compareDocumentPosition(h.querySelector(".tv2-month-grid")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const z = [...h.querySelectorAll('[data-testid="time-v2-season-zone"]')][on.v2.seasonLedger!.zones.findIndex((v) => v.months.includes(5))];
    expect(z.textContent).toContain("Năm dùng để chọn 5/5 · năm kiểm lại 0/8");
    expect(z.textContent).toContain("Đối chiếu cả tháng 5");
    expect(z.querySelectorAll("li")).toHaveLength(13);
    expect(z.querySelectorAll('li[data-role="pick"][data-hit]')).toHaveLength(5);
  });
  it("hỏi khoảng tháng 4 đến 5: số khớp với sổ, và đổi tháng đầu thì tháng cuối không đứng trước nó", () => {
    const h = mount(<SeasonV2 model={on} />), card = q(h, "time-v2-season-span")!, pick = (i: number, v: number) => act(() => { const s = card.querySelectorAll("select")[i]; s.value = String(v); s.dispatchEvent(new Event("change", { bubbles: true })); });
    pick(0, 4); pick(1, 5);
    const s = on.v2.seasonLedger!.spans.find((x) => x.from === 4 && x.to === 5)!;
    expect(card.textContent).toContain(`Tháng 4 đến 5: tăng ${s.up}/${s.n} năm`);
    pick(0, 9); expect(card.querySelectorAll("select")[1].value).toBe("9");
  });
});

describe("T-257 khối A", () => {
  it("cờ tắt: đúng các câu cũ; cờ bật: thêm một câu mùa vụ ở cuối", () => {
    const before = mount(answers(off)).querySelectorAll("[data-answer]").length; act(() => root!.unmount()); document.body.innerHTML = "";
    const cards = [...mount(answers(on)).querySelectorAll<HTMLElement>("[data-answer]")];
    expect(cards).toHaveLength(before + 1); expect(cards[cards.length - 1].dataset.answer).toBe("season");
    expect(cards[cards.length - 1].textContent).toContain("Đang ở đâu trong mùa vụ?");
  });
});
