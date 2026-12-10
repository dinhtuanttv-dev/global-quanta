import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { WishTray } from "./WishTray";
import { LedgerPanel, MoodPanel } from "./panels";
import type { LedgerDoc, MoodDoc, WishesDoc } from "../core/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const render = (ui: ReactElement) => { const container = document.createElement("div"); document.body.appendChild(container); act(() => { createRoot(container).render(ui); }); return { container }; };
const byTestId = (c: HTMLElement, id: string) => c.querySelector(`[data-testid="${id}"]`) as HTMLElement;
const buttons = (c: HTMLElement, re: RegExp) => [...c.querySelectorAll("button")].filter((b) => re.test(b.textContent ?? ""));
const count = (c: HTMLElement, re: RegExp) => (c.textContent?.match(new RegExp(re.source, "g")) ?? []).length;

// Dữ liệu dạng Gateway trả về cho phiên 10/12/2026 (rút gọn từ prod).
const DOC: WishesDoc = {
  version: "WISH-v1", status: "OK", date: "2026-12-10", reasonVi: null, label: "THĂM DÒ", labelKind: "exploratory",
  disclaimer: "Thông tin tham khảo từ quy tắc Elite HL, không phải khuyến nghị đầu tư.", baseline: ["VPL", "VPI", "NAF", "IDC"], cash: 0.0482,
  market: { source: "Elite HL", regime: "WEAK", regimeVi: "Thị trường yếu", breadthAboveMa20Pct: 30.9, guard: false },
  wishes: [
    { symbol: "VPL", origin: "inZone", hlRank: 2, cls: "T1_SECTOR_AGAINST", close: 103100, zone: { low: 97970, high: 106050, since: "2026-12-09" }, stop: 89685,
      thesisVi: "Hạng HL 2, mạnh nhưng ngành đang ngược.", sources: [{ id: "hl", labelVi: "Elite HL hạng 2", kind: "exploratory" }, { id: "zone", labelVi: "Vùng mua PZ-v2", kind: "descriptive" }, { id: "legal", labelVi: "Pháp lý", kind: "evidence" }],
      keyRiskVi: "Pháp lý: Không đủ điều kiện ký quỹ", riskKind: "legal", stopGap: 0.13, stopVi: "Mức dừng 89.685 (cách giá 13,0%)", warnings: [] },
    { symbol: "NAF", origin: "inZone", hlRank: 10, cls: "CONFLUENCE", close: 52100, zone: null, stop: 46863, thesisVi: "Hạng HL 10.", sources: [], keyRiskVi: "Mức dừng 46.863 (cách giá 10,1%)", riskKind: "stop", stopGap: 0.101, stopVi: null, warnings: [] },
  ],
};

describe("WishTray (R2–R8)", () => {
  it("thẻ có mã, luận điểm, rủi ro, miễn trừ, phiên — KHÔNG có % tin cậy (R5)", () => {
    const onOpen = vi.fn();
    const { container } = render(<WishTray doc={DOC} onOpen={onOpen} onDecision={() => {}} />);
    expect(byTestId(container, "genie-wish-VPL")).toBeTruthy();
    expect(container.textContent).toMatch(/Không đủ điều kiện ký quỹ/);
    expect(container.textContent).toMatch(/Mức dừng 89\.685/);
    expect(byTestId(container, "genie-disclaimer").textContent).toMatch(/phiên đóng cửa 10\/12.*không phải khuyến nghị/);
    expect(container.textContent).not.toMatch(/tin cậy|confidence|xác suất/i);
    // NAF: rủi ro = mức dừng -> không lặp dòng mức dừng
    expect(count(container, /Mức dừng 46\.863/)).toBe(1);
    act(() => { buttons(container, /Xem phân tích/)[0].click(); });
    expect(onOpen).toHaveBeenCalledWith("VPL");
  });
  it("ngày 0 điều ước: hiện lý do + nút mở tab Quyết định", () => {
    const onDecision = vi.fn();
    const { container } = render(<WishTray doc={{ ...DOC, status: "NO_ZONE", wishes: [], reasonVi: "Không mã nào của Elite HL đang ở vùng mua. Hôm nay điều ước tốt nhất là không ước gì." }} onOpen={() => {}} onDecision={onDecision} />);
    expect(byTestId(container, "genie-zero").textContent).toMatch(/không ước gì/);
    act(() => { buttons(container, /Mở tab Quyết định/)[0].click(); });
    expect(onDecision).toHaveBeenCalled();
  });
});

describe("Đèn nhớ (R14) + Khói nói gì (R12–R13)", () => {
  const ledger = (show: boolean): LedgerDoc => ({ version: "WISH-r1", updatedAt: null, recent: [{ id: "W|VPL|2026-12-10", ticker: "VPL", session: "2026-12-10", results: {} }],
    summary: { version: "WISH-r1", total: 10, wishes: 3, verdict: show ? "KHÔNG ĐẠT" : "CHƯA ĐỦ MẪU", show, labelVi: show ? "KHÔNG ĐẠT — WISH-r1" : "CHƯA ĐỦ MẪU — cần ≥ 30 điều ước đã chấm ở T+20 (hiện 0).", methodVi: "m",
      horizons: { 20: { n: show ? 64 : 0, sessions: 20, meanExcessNet: -0.01, tCluster: -1.2, beat: 25, vsBaseline: { sessions: 20, meanDiff: -0.004, t: -0.5 } }, 5: { n: 0, sessions: 0, meanExcessNet: null, tCluster: null, beat: 0, vsBaseline: { sessions: 0, meanDiff: null, t: null } } } } });
  it("chưa đủ mẫu: không nêu tỷ lệ; bản ghi chưa chấm ghi 'chờ chấm'", () => {
    const { container } = render(<LedgerPanel doc={ledger(false)} />);
    expect(container.textContent).toMatch(/CHƯA ĐỦ MẪU/);
    expect(container.textContent).not.toMatch(/vượt VN-Index ·/);
    expect(count(container, /chờ chấm/)).toBe(2);
  });
  it("đủ mẫu: nêu cả kết quả xấu", () => {
    const { container } = render(<LedgerPanel doc={ledger(true)} />);
    expect(container.textContent).toMatch(/25\/64 điều ước vượt/);
    expect(container.textContent).toMatch(/-1,00%/);
  });
  it("khói: ba thước đo kèm tên + nhãn MÔ TẢ", () => {
    const mood: MoodDoc = { version: "MOOD-v1", label: "MÔ TẢ", updatedAt: "", hue: 36, turbulence: 1.058, density: 0.805, motion: 0.5, state: "closed",
      inputs: { breadth: { value: 0.46, advances: 132, declines: 155, measureVi: "Tỷ lệ mã tăng / (tăng + giảm) trong phiên, HOSE" }, turbulence: { value: 1.058, measureVi: "σ20 VN-Index / trung vị σ20 của 250 phiên" }, density: { value: 0.805, cutoff: "10:30", deviationPct: -19.5, measureVi: "GTGD đến 10:30 / TB 20 phiên cùng mốc" } } };
    const { container } = render(<MoodPanel mood={mood} />);
    expect(container.textContent).toMatch(/132 tăng \/ 155 giảm/);
    expect(container.textContent).toMatch(/-19,5%/);
    expect(container.textContent).toMatch(/chậm một nửa/);
    expect(container.textContent).toMatch(/MÔ TẢ/);
  });
});
