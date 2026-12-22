// T-206: mục "Thư viện setup" trong Nhật ký tín hiệu — mặc định chỉ hiện dòng đã kiểm, có nhãn mô tả, bật ô thì hiện cả dòng chưa kiểm.
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SetupLibraryList } from "./SetupLibraryLog";
import { parseMarketFeatures } from "../../../hooks/useMarketFeatures";
import { analyzePriceAction } from "../../../lib/price-action/index.ts";
import { paParityBars } from "../../../lib/price-action/paParityFixture.ts";
import { scanSetupLibrary, SETUP_LIBRARY, type SetupHit } from "../../../lib/setup-library/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function fixtureHits(): SetupHit[] {
  const bars = paParityBars(7);
  const res = analyzePriceAction(bars, { symbol: "TST", timeframe: "D", priceBasis: "TEST", source: "fixture", asOf: bars[bars.length - 1].date, isIndex: false, limitPct: 0.07 });
  return scanSetupLibrary({ bars, priceAction: res });
}

let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

function Harness({ hits }: { hits: SetupHit[] }) {
  const [on, setOn] = useState(false);
  return <SetupLibraryList hits={hits} includeUntested={on} onToggle={setOn} />;
}

describe("Thư viện setup trong Nhật ký tín hiệu (T-206)", () => {
  it("cờ taSetupLibrary chỉ bật khi Gateway báo === true", () => {
    expect(parseMarketFeatures({}).taSetupLibrary).toBe(false);
    expect(parseMarketFeatures({ taSetupLibrary: "1" }).taSetupLibrary).toBe(false);
    expect(parseMarketFeatures({ taSetupLibrary: true }).taSetupLibrary).toBe(true);
  });

  it("mặc định chỉ hiện dòng đã kiểm; bật ô thì hiện đủ, kèm nhãn mô tả", () => {
    const hits = fixtureHits();
    const tested = hits.filter((h) => h.evidence !== "untested").length;
    expect(tested).toBeGreaterThan(0);
    expect(tested).toBeLessThan(hits.length);
    act(() => root.render(<Harness hits={hits} />));
    const rows = () => [...host.querySelectorAll<HTMLElement>("[data-testid=setup-library-row]")];
    expect(rows().length).toBe(tested);
    expect(rows().every((r) => r.dataset.evidence !== "untested")).toBe(true);
    expect(host.querySelector("[data-testid=setup-library-label]")?.textContent).toMatch(/Chưa setup nào đạt kiểm định/);
    expect(host.textContent).toMatch(/Không đạt \(PA-VOL-r1\)/);
    const box = host.querySelector<HTMLInputElement>("[data-testid=setup-library-untested]")!;
    act(() => { box.click(); });
    expect(rows().length).toBe(hits.length);
    expect(rows().some((r) => r.dataset.evidence === "untested")).toBe(true);
    // Không điểm, không xác suất.
    expect(host.textContent).not.toMatch(/xác suất|\d+\/99/);
  });

  it("bảng luật liệt kê đủ setup, trang sách VSA và phần chưa mã hoá", () => {
    act(() => root.render(<Harness hits={[]} />));
    expect(host.textContent).toMatch(/Không có setup nào trong 20 phiên gần nhất/);
    const defs = host.querySelector("[data-testid=setup-library-defs]")!;
    for (const d of SETUP_LIBRARY) expect(defs.textContent).toContain(d.nameVi);
    expect(defs.textContent).toContain("Muhammad Uneeb, tr. 30");
    expect(defs.textContent).toContain("Chưa vào thư viện");
  });
});
