// T-206 / T-208: mục "Thư viện setup" trong Nhật ký tín hiệu — khung chữ cái A–F; mặc định chỉ hiện dòng đã kiểm, có nhãn mô tả,
// bật ô thì hiện cả dòng chưa kiểm; mã chuẩn trên mỗi dòng; sao thị trường Việt Nam đủ 4 điều kiện mới bật.
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SetupLibraryList, SetupLibraryPanel } from "./SetupLibraryLog";
import { parseMarketFeatures } from "../../../hooks/useMarketFeatures";
import { analyzePriceAction } from "../../../lib/price-action/index.ts";
import { paParityBars } from "../../../lib/price-action/paParityFixture.ts";
import { scanSetupLibrary, SETUP_CODES, SETUP_LIBRARY, type SetupHit } from "../../../lib/setup-library/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function fixtureHits(): SetupHit[] {
  const bars = paParityBars(7);
  const res = analyzePriceAction(bars, { symbol: "TST", timeframe: "D", priceBasis: "TEST", source: "fixture", asOf: bars[bars.length - 1].date, isIndex: false, limitPct: 0.07 });
  return scanSetupLibrary({ bars, priceAction: res });
}

let host: HTMLDivElement;
let root: Root;
beforeEach(() => { localStorage.clear(); host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

function Harness({ hits }: { hits: SetupHit[] }) {
  const [on, setOn] = useState(false);
  return <SetupLibraryList hits={hits} includeUntested={on} onToggle={setOn} />;
}
const rows = () => [...host.querySelectorAll<HTMLElement>("[data-testid=setup-library-row]")];

describe("Thư viện setup trong Nhật ký tín hiệu (T-206, T-208)", () => {
  it("cờ taSetupLibrary chỉ bật khi Gateway báo === true", () => {
    expect(parseMarketFeatures({}).taSetupLibrary).toBe(false);
    expect(parseMarketFeatures({ taSetupLibrary: "1" }).taSetupLibrary).toBe(false);
    expect(parseMarketFeatures({ taSetupLibrary: true }).taSetupLibrary).toBe(true);
  });

  it("mặc định chỉ hiện dòng đã kiểm; bật ô thì hiện đủ, kèm nhãn mô tả và mã chuẩn đúng chiều", () => {
    const hits = fixtureHits();
    const tested = hits.filter((h) => h.evidence !== "untested").length;
    expect(tested).toBeGreaterThan(0);
    expect(tested).toBeLessThan(hits.length);
    act(() => root.render(<Harness hits={hits} />));
    expect(rows().length).toBe(tested);
    expect(rows().every((r) => r.dataset.evidence !== "untested")).toBe(true);
    expect(host.querySelector("[data-testid=setup-library-label]")?.textContent).toMatch(/Chưa setup nào đạt kiểm định/);
    expect(host.textContent).toMatch(/Không đạt \(PA-VOL-r1\)/);
    const box = host.querySelector<HTMLInputElement>("[data-testid=setup-library-untested]")!;
    act(() => { box.click(); });
    expect(rows().length).toBe(hits.length);
    expect(rows().some((r) => r.dataset.evidence === "untested")).toBe(true);
    for (const r of rows()) expect(r.dataset.code).toMatch(/^(PA|VSA|NN|DV)-[RC]\d{2}[↑↓]$/);
    // Các dòng cùng nến gộp chung một khối ngày.
    const days = host.querySelectorAll("[data-testid=setup-library-day]");
    expect(days.length).toBe(new Set(hits.map((h) => h.date)).size);
    // Không điểm, không xác suất.
    expect(host.textContent).not.toMatch(/xác suất|\d+\/99/);
  });

  it("khung chữ cái A–F: thư viện đủ 28 thẻ có mã và sao, bản đồ 20 mã, sao 0/28, danh sách chưa mã hoá", () => {
    act(() => root.render(<SetupLibraryPanel hits={[]} />));
    const nav = [...host.querySelectorAll("nav a")].map((a) => a.textContent);
    expect(nav.map((t) => t?.[0])).toEqual(["A", "B", "C", "D", "E", "F"]);
    expect(host.textContent).toMatch(/Không có setup nào trong 20 phiên gần nhất/);
    const defs = host.querySelector("[data-testid=setup-library-defs]")!;
    expect(defs.querySelectorAll("[data-testid=setup-library-card]").length).toBe(SETUP_LIBRARY.length);
    for (const d of SETUP_LIBRARY) expect(defs.textContent).toContain(d.nameVi);
    expect(defs.textContent).toContain("Muhammad Uneeb, tr. 30");
    expect(defs.textContent).toContain("VSA-R01↑");
    expect(defs.querySelectorAll("[data-testid=setup-library-star][data-star='0']").length).toBe(SETUP_LIBRARY.length);
    expect(host.querySelectorAll("[data-testid=setup-library-evidence-map] tbody tr").length).toBe(SETUP_CODES.length);
    expect(host.querySelector("[data-testid=setup-library-star-summary]")?.textContent).toMatch(/0\/28/);
    expect(host.querySelector("[data-testid=setup-library-backlog]")?.textContent).toContain("Chưa vào thư viện");
  });

  it("lọc họ phương pháp và thu gọn khối", () => {
    act(() => root.render(<SetupLibraryPanel hits={[]} />));
    const vsa = [...host.querySelectorAll<HTMLButtonElement>("[aria-label='Lọc theo họ phương pháp'] button")].find((b) => b.textContent?.startsWith("VSA"))!;
    act(() => { vsa.click(); });
    expect(vsa.getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelectorAll("[data-testid=setup-library-card]").length).toBe(14);
    const toggleC = host.querySelector<HTMLButtonElement>("[data-section=C] .sl-btn")!;
    act(() => { toggleC.click(); });
    expect(toggleC.getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelectorAll("[data-testid=setup-library-card]").length).toBe(0);
  });

  it("ô 'Chỉ setup có sao VN' ẩn mọi dòng khi chưa setup nào có sao", () => {
    act(() => root.render(<SetupLibraryPanel hits={fixtureHits()} />));
    act(() => { host.querySelector<HTMLInputElement>("[data-testid=setup-library-untested]")!.click(); });
    expect(rows().length).toBeGreaterThan(0);
    act(() => { host.querySelector<HTMLInputElement>("[data-testid=setup-library-only-star]")!.click(); });
    expect(rows().length).toBe(0);
    expect(host.textContent).toMatch(/Chưa có setup nào có sao VN/);
  });
});
