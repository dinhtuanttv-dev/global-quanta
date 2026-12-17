// T-039 PR-05: điều hướng 4 + 1 tab; bỏ thanh neo 10 mục; URL cũ (macroView=macro|radar|impact|chat) vẫn mở đúng tab.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../test/rtl-lite";

const F = vi.hoisted(() => ({ impactV2: true }));
vi.mock("../../../hooks/useMarketFeatures", () => ({ useMarketFeatures: () => ({ impactV2: F.impactV2 }) }));
vi.mock("./macroHub/MacroHub", () => ({ default: ({ onOpenModel }: { onOpenModel?: () => void }) => <div data-testid="macro-hub"><button data-testid="hub-open-model" onClick={onOpenModel} /></div> }));
vi.mock("./macroHub/MacroModels", () => ({ default: () => <div data-testid="macro-models" /> }));
vi.mock("./CatalystChatPanel", () => ({ default: () => <div data-testid="chat-panel" /> }));
vi.mock("./EventRadarWorkspace", () => ({ default: () => <div data-testid="radar-ws" /> }));
vi.mock("./ImpactBoard", () => ({ default: () => <div data-testid="impact-board" /> }));
vi.mock("./CatalystSections", () => ({ CatalystImpactSection: () => null, CatalystEventsSection: () => null, MacroCalendarFull: () => null }));
vi.mock("./ImpactWorkspace", () => ({ default: () => <div data-testid="impact-ws" /> }));

import ChatXucTacTab from "./ChatXucTacTab";

const setUrl = (s: string) => window.history.replaceState(null, "", `/${s}`);
beforeEach(() => setUrl("?tab=phan-tich-vi-mo"));
afterEach(() => { cleanup(); F.impactV2 = true; });

describe("Vĩ mô 4 + 1 tab (T-039 PR-05)", () => {
  it("thứ tự và tên tab con", () => {
    render(<ChatXucTacTab />);
    const ids = ["macro", "radar", "model", "impact", "chat"];
    expect(ids.map((id) => document.getElementById(`chat-xuc-tac-${id}-tab`)?.textContent?.trim())).toEqual(["Tổng quan", "Sự kiện và tin", "Mô hình và giả thuyết", "Tác động ngành & cổ phiếu", "Hỏi đáp xúc tác"]);
  });

  it("macroView=model mở Mô hình và giả thuyết, giữ URL", () => {
    setUrl("?tab=phan-tich-vi-mo&macroView=model");
    render(<ChatXucTacTab />);
    expect(screen.getByTestId("macro-models")).toBeTruthy();
    expect(screen.queryByTestId("macro-hub")).toBeNull();
    expect(window.location.search).toBe("?tab=phan-tich-vi-mo&macroView=model");
  });

  for (const [view, tid] of [["radar", "radar-ws"], ["impact", "impact-ws"], ["chat", "chat-panel"]] as const) {
    it(`URL cũ macroView=${view} vẫn mở đúng tab`, () => {
      setUrl(`?tab=phan-tich-vi-mo&macroView=${view}`);
      render(<ChatXucTacTab />);
      expect(screen.getByTestId(tid)).toBeTruthy();
      expect(window.location.search).toBe(`?tab=phan-tich-vi-mo&macroView=${view}`);
    });
  }

  it("URL cũ không có macroView -> Tổng quan; nút ở Tổng quan mở tab Mô hình", () => {
    render(<ChatXucTacTab />);
    expect(screen.getByTestId("macro-hub")).toBeTruthy();
    fireEvent.click(screen.getByTestId("hub-open-model"));
    expect(screen.getByTestId("macro-models")).toBeTruthy();
    expect(window.location.search).toBe("?tab=phan-tich-vi-mo&macroView=model");
  });

  it("công tắc impactV2 tắt: tab Mô hình vẫn bấm được, URL không đổi", () => {
    F.impactV2 = false;
    render(<ChatXucTacTab />);
    fireEvent.click(document.getElementById("chat-xuc-tac-model-tab")!);
    expect(screen.getByTestId("macro-models")).toBeTruthy();
    expect(window.location.search).toBe("?tab=phan-tich-vi-mo");
  });

  it("Tổng quan không còn thanh neo 10 mục và không còn phần định lượng", () => {
    const hub = readFileSync(join(process.cwd(), "src/components/MainTabs/ChatXucTac/macroHub/MacroHub.tsx"), "utf8");
    expect(hub).not.toMatch(/macro-anchor-bar|q-anchor-bar/);
    expect(hub).not.toMatch(/<MacroCenterTab\b/);
  });
});
