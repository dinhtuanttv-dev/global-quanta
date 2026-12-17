// Việc còn lại của C1 (#595): giới hạn ghim 10 mã; menu lật lên khi dòng sát đáy khung cuộn; điện thoại không bị đèn nổi che.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { MAX_PINNED, pinCount, resetWatchlistsForTest, watchlistActions, watchlistStore } from "../../../hooks/useWatchlists";
import WatchlistTickerMenu from "./WatchlistTickerMenu";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const active = () => watchlistStore.get().lists.find((l) => l.id === watchlistStore.get().activeId)!;
const roots: ReturnType<typeof createRoot>[] = [];
afterEach(() => { roots.splice(0).forEach((r) => act(() => r.unmount())); window.localStorage.clear(); resetWatchlistsForTest(); document.body.innerHTML = ""; });

const T = Array.from({ length: 12 }, (_, i) => `AA${String.fromCharCode(65 + i)}`);

describe("Giới hạn ghim", () => {
  it(`ghim tối đa ${MAX_PINNED} mã; mã thứ ${MAX_PINNED + 1} không ghim được; bỏ ghim rồi ghim lại được`, () => {
    expect(MAX_PINNED).toBe(10);
    watchlistActions.add(T);
    for (const t of T) watchlistActions.togglePin(t);
    expect(active().pinned).toEqual(T.slice(0, 10));
    expect(pinCount(active())).toBe(10);
    watchlistActions.togglePin(T[0]);
    watchlistActions.togglePin(T[11]);
    expect(active().pinned).toEqual([...T.slice(1, 10), T[11]]);
  });
  it("pinCount bỏ ghim ma (mã đã rời danh mục)", () => {
    expect(pinCount({ tickers: ["FPT"], pinned: ["FPT", "HPG"] })).toBe(1);
  });
});

function mount(props: Partial<Parameters<typeof WatchlistTickerMenu>[0]>, frame?: { top: number; bottom: number }, btnTop = 500, menuH = 180) {
  const host = document.createElement("div");
  if (frame) host.style.overflowY = "auto";
  document.body.appendChild(host);
  host.getBoundingClientRect = () => ({ top: frame?.top ?? 0, bottom: frame?.bottom ?? 2000, left: 0, right: 800, width: 800, height: 0, x: 0, y: 0, toJSON() {} }) as DOMRect;
  const proto = HTMLElement.prototype.getBoundingClientRect;
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    if (this.tagName === "BUTTON" && this.dataset.trigger) return { top: btnTop, bottom: btnTop + 24, left: 0, right: 24, width: 24, height: 24, x: 0, y: btnTop, toJSON() {} } as DOMRect;
    if (this.getAttribute("role") === "menu") return { top: btnTop + 30, bottom: btnTop + 30 + menuH, left: 0, right: 190, width: 190, height: menuH, x: 0, y: btnTop + 30, toJSON() {} } as DOMRect;
    return proto.call(this);
  };
  const root = createRoot(host); roots.push(root);
  act(() => root.render(<span><button data-trigger="1">★</button>
    <WatchlistTickerMenu ticker="FPT" listName="DM" inList pinned={false} note={null} full={false} onAdd={() => {}} onTogglePin={() => {}}
      onSaveNote={() => {}} onRemove={() => {}} onClose={() => {}} testId="m" {...props} /></span>));
  HTMLElement.prototype.getBoundingClientRect = proto;
  return host.querySelector<HTMLElement>('[data-testid="m"]')!;
}

describe("Menu: ghim đủ", () => {
  it("pinFull: mục Ghim bị khoá, ghi lý do; mã đã ghim vẫn Bỏ ghim được", () => {
    const m = mount({ pinFull: true });
    const pin = m.querySelector<HTMLButtonElement>('[role="menuitemcheckbox"]')!;
    expect(pin.disabled).toBe(true);
    expect(pin.textContent).toContain("Đã ghim đủ 10 mã");
    cleanupRoots();
    const m2 = mount({ pinFull: true, pinned: true });
    expect(m2.querySelector<HTMLButtonElement>('[role="menuitemcheckbox"]')!.disabled).toBe(false);
  });
});
function cleanupRoots() { roots.splice(0).forEach((r) => act(() => r.unmount())); document.body.innerHTML = ""; }

describe("Menu lật lên", () => {
  it("dòng sát đáy khung cuộn (menu tràn đáy, đủ chỗ phía trên) → data-place=up", () => {
    expect(mount({}, { top: 100, bottom: 600 }).getAttribute("data-place")).toBe("up");
  });
  it("còn đủ chỗ phía dưới → không lật", () => {
    expect(mount({}, { top: 100, bottom: 1200 }).getAttribute("data-place")).toBeNull();
  });
  it("không đủ chỗ phía trên → không lật", () => {
    expect(mount({}, { top: 400, bottom: 600 }).getAttribute("data-place")).toBeNull();
  });
});

describe("CSS điện thoại", () => {
  const css = readFileSync(join(process.cwd(), "src/components/MainTabs/SieuQuetAI/ScannerTables.css"), "utf8");
  it("menu lật lên có quy tắc; tấm menu điện thoại nằm trên đèn nổi (56px + 18px) và vùng an toàn", () => {
    expect(css).toMatch(/\.wl-pop\[data-place="up"\]\s*\{\s*top:\s*auto;\s*bottom:\s*calc\(100% \+ 6px\)/);
    const mobile = /@media \(max-width: 640px\)[^\n]*\.wl-pop, \.wl-pop\[data-place="up"\] \{[^}]*bottom: calc\((\d+)px \+ env\(safe-area-inset-bottom/.exec(css);
    expect(mobile).not.toBeNull();
    expect(Number(mobile![1])).toBeGreaterThanOrEqual(56 + 18);
  });
});
