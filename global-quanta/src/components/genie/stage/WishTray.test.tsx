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
  it("nhãn nguồn theo bảng chung (A3, R44): heuristic / failed không bị ghi thành THĂM DÒ", () => {
    const doc = { ...DOC, wishes: [{ ...DOC.wishes[1], sources: [{ id: "q", labelVi: "Mức dừng", kind: "heuristic" as const }, { id: "f", labelVi: "Cổng tiền mặt", kind: "failed" as const }] }] };
    const { container } = render(<WishTray doc={doc} onOpen={() => {}} onDecision={() => {}} />);
    const chips = [...container.querySelectorAll(".genie-chip")].map((x) => x.textContent ?? "");
    expect(chips[0]).toContain("QUY TẮC KINH NGHIỆM");
    expect(chips[1]).toContain("KHÔNG ĐẠT");
    expect(chips.join(" ")).not.toContain("THĂM DÒ");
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

describe("LedgerPanel — sổ tiến + lịch dự kiến + hồi cứu (R20–R22)", () => {
  const H = (n: number, show: boolean, m: number | null) => ({ show, n, sessions: n ? 13 : 0, meanExcessNet: m, tCluster: n ? -0.13 : null, beat: n ? 22 : 0, vsBaseline: { sessions: n ? 13 : 0, meanDiff: n ? -0.00075 : null, t: n ? -0.35 : null } });
  const LED: LedgerDoc = {
    version: "WISH-r1", updatedAt: null, forwardFrom: "2026-12-10",
    summary: { version: "WISH-r1", total: 10, wishes: 3, horizons: { "5": H(0, false, null), "20": H(0, false, null) }, verdict: "CHƯA ĐỦ MẪU", show: false, labelVi: "CHƯA ĐỦ MẪU — cần ≥ 30 điều ước đã chấm ở T+20 (hiện 0).", methodVi: "Vào ở đóng cửa phiên kế tiếp." },
    recent: [{ id: "W|VPL|2026-12-10", ticker: "VPL", session: "2026-12-10", results: {} }],
    schedule: { perSession: 3, recordedSessions: 1, firstSession: "2026-12-10", show: { need: 30, recordSessions: 10, lastRecordSession: "2026-12-23", scoredOn: "2027-01-22" }, verdict: { need: 60, recordSessions: 20, lastRecordSession: "2027-01-07", scoredOn: "2027-02-12" }, noteVi: "Ước tính theo lịch phiên." },
    retro: { version: "WISH-r1h", builtAt: null, sessions: [{ date: "2026-11-12", status: "LATE_BUILD" }, { date: "2026-11-13", status: "OK" }],
      summary: { version: "WISH-r1h", total: 140, wishes: 52, sessions: 18, horizons: { "5": H(37, true, -0.000508), "20": H(0, false, null) }, verdict: "HỒI CỨU", show: true, labelVi: "HỒI CỨU — chỉ mô tả, không dùng cho phán quyết WISH-r1. Đủ 30 mẫu ở T+5.", methodVi: "Dựng lại từ tài liệu Elite HL đã khoá." },
      recent: [{ id: "RW|VPI|2026-12-09", ticker: "VPI", session: "2026-12-09", results: { "5": { excess: 0.012 } } }] },
  };
  it("sổ tiến dưới 30 mẫu: không số liệu kết quả, có lịch dự kiến có năm và thanh tiến độ", () => {
    const { container } = render(<LedgerPanel doc={LED} />);
    expect(byTestId(container, "genie-ledger-forward")).toBeNull();
    // T+5 sổ tiến đủ 30 nhưng T+20 chưa → vẫn không nêu tỷ lệ (R14)
    const early = { ...LED, summary: { ...LED.summary, horizons: { ...LED.summary.horizons, "5": H(33, true, 0.01) } } };
    const e2 = render(<LedgerPanel doc={early} />).container;
    expect(byTestId(e2, "genie-ledger-forward")).toBeNull();
    const t = container.textContent ?? "";
    expect(t).toContain("22/01/2027"); expect(t).toContain("12/02/2027"); expect(t).toContain("Ước tính");
    expect(byTestId(container, "genie-ledger-progress").getAttribute("aria-valuenow")).toBe("0");
  });
  it("hồi cứu tách riêng, nhãn HỒI CỨU, chỉ hiện kỳ hạn đủ mẫu (T+5), nêu phiên bị loại", () => {
    const { container } = render(<LedgerPanel doc={LED} />);
    const r = byTestId(container, "genie-ledger-retro");
    expect(r.textContent).toContain("không dùng cho phán quyết");
    expect(r.textContent).toContain("Loại 1 phiên");
    const stats = byTestId(container, "genie-retro-stats").textContent ?? "";
    expect(stats).toContain("T+5 sau phí"); expect(stats).not.toContain("T+20 sau phí"); expect(stats).toContain("-0,05%");
    expect(count(container, /ĐẠT/)).toBe(0);
  });
});
