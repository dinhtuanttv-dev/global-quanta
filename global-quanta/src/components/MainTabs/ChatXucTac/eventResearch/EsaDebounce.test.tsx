// T-039 PR-07: ESA (nến phút, nặng trên Gateway) chỉ gọi sau khi người dùng ngừng gõ ESA_DEBOUNCE_MS = 700ms, không theo từng ký tự.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "../../../../test/rtl-lite";

const R = vi.hoisted(() => ({ esa: [] as (string | null)[], setSymbol: null as null | ((s: string) => void) }));
vi.mock("../../../../store/useAppStore", () => ({ useAppStore: (f: (s: { selectedTicker: string | null }) => unknown) => f({ selectedTicker: null }) }));
vi.mock("./EsaPanel", () => ({ default: ({ symbol }: { symbol: string | null }) => { R.esa.push(symbol); return null; } }));
vi.mock("./EventReactionStudyPanel", () => ({ default: ({ onSymbolChange }: { onSymbolChange: (s: string) => void }) => { R.setSymbol = onSymbolChange; return null; } }));
vi.mock("./LeadershipPanel", () => ({ default: () => null }));
vi.mock("./MacroEventsPanel", () => ({ default: () => null }));

import EventResearchWorkspace, { ESA_DEBOUNCE_MS } from "./EventResearchWorkspace";

beforeEach(() => { vi.useFakeTimers(); R.esa = []; });
afterEach(() => { cleanup(); vi.useRealTimers(); });
const last = () => R.esa[R.esa.length - 1];

describe("ESA debounce (T-039 PR-07)", () => {
  it("giữ đúng 700ms", () => { expect(ESA_DEBOUNCE_MS).toBe(700); });

  it("chưa gọi trước 700ms; gõ liên tục thì chỉ mã cuối được gọi", () => {
    render(<EventResearchWorkspace seed={null} />);
    expect(last()).toBeNull();
    act(() => { vi.advanceTimersByTime(699); });
    expect(last()).toBeNull();
    act(() => { vi.advanceTimersByTime(1); });
    expect(last()).toBe("FPT");
    act(() => { R.setSymbol!("H"); });
    act(() => { vi.advanceTimersByTime(300); R.setSymbol!("HP"); });
    act(() => { vi.advanceTimersByTime(300); R.setSymbol!("HPG"); });
    act(() => { vi.advanceTimersByTime(699); });
    expect(R.esa).not.toContain("HPG");
    expect(R.esa.filter((s) => s !== null && s !== "FPT")).toEqual([]);
    act(() => { vi.advanceTimersByTime(1); });
    expect(last()).toBe("HPG");
  });

  it("mã không hợp lệ -> không gọi ESA", () => {
    render(<EventResearchWorkspace seed={null} />);
    act(() => { R.setSymbol!("12"); });
    act(() => { vi.advanceTimersByTime(ESA_DEBOUNCE_MS * 2); });
    expect(last()).toBeNull();
  });
});
