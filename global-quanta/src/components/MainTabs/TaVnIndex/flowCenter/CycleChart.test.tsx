import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { CycleChart } from "./CycleChart";
import { fixtureDetail } from "./pressureFixture";
import { SVG_BUDGET } from "./pressureModel";

let root: Root | null = null, host: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });
const mount = (el: React.ReactElement) => { host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); act(() => root!.render(el)); };
const q = (id: string) => host!.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe("hình chu kỳ trong phiên", () => {
  it("cột hôm nay trên dải hồ sơ, Σ cột = Σ KL khung, câu mô tả và mốc đổi chiều", () => {
    const d = fixtureDetail("2026-12-18");
    mount(<CycleChart detail={d} />);
    const svg = q("pressure-cycle-svg")!;
    const titles = [...svg.querySelectorAll("title")].map((t) => t.textContent ?? "");
    expect(titles).toHaveLength(17);
    const sum = titles.reduce((a, t) => a + Number((t.match(/: ([\d.]+) nghìn cp/)?.[1] ?? "0").replace(/\./g, "")), 0);
    expect(sum * 1000).toBe(d.slots.reduce((a, s) => a + (s?.volume ?? 0), 0));
    const lines = [...host!.querySelectorAll('[data-testid="pressure-cycle-line"]')].map((e) => e.textContent);
    expect(lines[1]).toBe("ATC chiếm 16% KL; 20 phiên trước thường 9%, mức p90 là 11%.");
    expect(host!.querySelectorAll('[data-testid="pressure-flip-mark"]').length).toBeGreaterThan(0);
    expect(q("pressure-cycle")!.textContent).toContain("Hồ sơ chỉ dùng 20 phiên trước 2026-12-18");
    expect(svg.querySelectorAll("*").length + q("pressure-cum-svg")!.querySelectorAll("*").length).toBeLessThanOrEqual(SVG_BUDGET);
  });

  it("ngày thiếu / lệch số sàn để trống: không có cột hôm nay, không có đường luỹ kế hôm nay", () => {
    mount(<CycleChart detail={{ ...fixtureDetail("2026-12-18"), recon: "MISMATCH" }} />);
    expect(q("pressure-cycle-svg")!.querySelectorAll("title")).toHaveLength(0);
    expect(q("pressure-cum-svg")!.querySelectorAll("polyline")).toHaveLength(1);
  });

  it("chưa đủ hồ sơ: không có dải, ghi rõ lý do", () => {
    const d = fixtureDetail("2026-12-18");
    mount(<CycleChart detail={{ ...d, profile: d.profile.map(() => null), profileSessions: 6, normal: null, normalSource: null }} />);
    expect(q("pressure-cycle")!.textContent).toContain("Chưa đủ 10 phiên nên không vẽ dải.");
    expect(q("pressure-cycle")!.textContent).toContain("chưa có đường bình thường");
  });

  it("khung đúng theo sàn: UPCoM 18 cột liên tục, không có ATC", () => {
    const d = fixtureDetail("2026-12-18", { exchange: "UPCOM" });
    const labels = [...d.layout.slice(0, 17).map((l) => ({ label: l!.label === "ATO" ? "09:00" : l!.label === "ATC" ? "14:30" : l!.label, phase: "LO" })), { label: "14:45", phase: "LO" }];
    const slots = [...d.slots.slice(0, 17).map((s) => s && { ...s, phase: "LO" as const, state: "NEUTRAL" as const }), { ...d.slots[1]!, slot: 17, label: "14:45" }];
    mount(<CycleChart detail={{ ...d, layout: labels, slots, profile: [...d.profile.slice(0, 17), { p10: 1, p50: 2, p90: 3 }], cumToday: [...d.cumToday.slice(0, 17), 1], atc: null }} />);
    expect(q("pressure-cycle-svg")!.querySelectorAll("title")).toHaveLength(18);
    expect(q("pressure-cycle")!.textContent).not.toContain("ATC chiếm");
  });
});
