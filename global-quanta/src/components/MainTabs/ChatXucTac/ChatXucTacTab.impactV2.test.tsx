// A2: công tắc impactV2 — tắt = y như main (ImpactBoard + CatalystImpactSection, URL không đổi); bật = ImpactWorkspace + URL.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../test/rtl-lite";

const F = vi.hoisted(() => ({ impactV2: false, sel: null as unknown }));
vi.mock("../../../hooks/useMarketFeatures", () => ({ useMarketFeatures: () => ({ impactV2: F.impactV2 }) }));
vi.mock("./macroHub/MacroHub", () => ({ default: () => <div data-testid="macro-hub" /> }));
vi.mock("./CatalystChatPanel", () => ({ default: () => <div data-testid="chat-panel" /> }));
vi.mock("./EventRadarWorkspace", () => ({ default: ({ initialTicker }: { initialTicker?: string | null }) => <div data-testid="radar-ws">{initialTicker ?? ""}</div> }));
vi.mock("./ImpactBoard", () => ({ default: () => <div data-testid="impact-board" /> }));
vi.mock("./CatalystSections", () => ({ CatalystImpactSection: () => <div data-testid="catalyst-impact" />, CatalystEventsSection: () => null, MacroCalendarFull: () => null }));
vi.mock("./ImpactWorkspace", () => ({ default: ({ sel, onSel, onOpenRadar }: { sel: unknown; onSel: (s: unknown) => void; onOpenRadar?: () => void }) => { F.sel = sel; return <><button data-testid="impact-workspace" onClick={() => onSel({ ticker: "FPT", icb: null, query: "" })} /><button data-testid="open-radar" onClick={onOpenRadar} /></>; } }));

import ChatXucTacTab from "./ChatXucTacTab";

const setUrl = (s: string) => window.history.replaceState(null, "", `/${s}`);
beforeEach(() => setUrl("?tab=phan-tich-vi-mo"));
afterEach(() => { cleanup(); F.impactV2 = false; F.sel = null; });

describe("ChatXucTacTab × impactV2 (A2)", () => {
  it("tắt: tab con Tác động y như main, URL không bị đổi kể cả khi có tham số", () => {
    setUrl("?tab=phan-tich-vi-mo&macroView=impact&impactTicker=HPG");
    render(<ChatXucTacTab />);
    expect(screen.getByTestId("macro-hub")).toBeTruthy(); // không đọc URL khi tắt
    fireEvent.click(document.getElementById("chat-xuc-tac-impact-tab")!);
    expect(screen.getByTestId("impact-board")).toBeTruthy();
    expect(screen.getByTestId("catalyst-impact")).toBeTruthy();
    expect(screen.queryByTestId("impact-workspace")).toBeNull();
    expect(window.location.search).toBe("?tab=phan-tich-vi-mo&macroView=impact&impactTicker=HPG");
  });

  it("bật: mở từ URL vào Tác động với mã đã chọn; đổi mã thì ghi URL; giữ lựa chọn khi sang tab con khác rồi quay lại", () => {
    F.impactV2 = true;
    setUrl("?tab=phan-tich-vi-mo&macroView=impact&impactTicker=HPG");
    render(<ChatXucTacTab />);
    expect(screen.getByTestId("impact-workspace")).toBeTruthy();
    expect(F.sel).toEqual({ ticker: "HPG", icb: null, query: "" });
    fireEvent.click(screen.getByTestId("impact-workspace"));
    expect(window.location.search).toBe("?tab=phan-tich-vi-mo&macroView=impact&impactTicker=FPT");
    fireEvent.click(document.getElementById("chat-xuc-tac-radar-tab")!);
    expect(window.location.search).toBe("?tab=phan-tich-vi-mo&macroView=radar");
    fireEvent.click(document.getElementById("chat-xuc-tac-impact-tab")!);
    expect(F.sel).toEqual({ ticker: "FPT", icb: null, query: "" });
    expect(window.location.search).toBe("?tab=phan-tich-vi-mo&macroView=impact&impactTicker=FPT");
  });

  it("bật: chỉ nút Xem mọi tin của mã mới điền sẵn mã cho Radar; mở tab Radar thường thì không", () => {
    F.impactV2 = true;
    setUrl("?tab=phan-tich-vi-mo&macroView=impact&impactTicker=HPG");
    render(<ChatXucTacTab />);
    fireEvent.click(document.getElementById("chat-xuc-tac-radar-tab")!);
    expect(screen.getByTestId("radar-ws").textContent).toBe("");
    fireEvent.click(document.getElementById("chat-xuc-tac-impact-tab")!);
    fireEvent.click(screen.getByTestId("open-radar"));
    expect(screen.getByTestId("radar-ws").textContent).toBe("HPG");
  });

  it("bật: tham số lạ -> tab mặc định, không lựa chọn", () => {
    F.impactV2 = true;
    setUrl("?tab=phan-tich-vi-mo&macroView=zzz&impactTicker=<script>");
    render(<ChatXucTacTab />);
    expect(screen.getByTestId("macro-hub")).toBeTruthy();
    expect(window.location.search).toBe("?tab=phan-tich-vi-mo");
  });
});
