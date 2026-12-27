// T-267: phát hiện web có bản mới khi thẻ còn chạy bản cũ.
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../test/rtl-lite";
import NewVersionBar from "../components/shared/NewVersionBar";
import { CHECK_MS, createWatcher, mainAsset, type WatchDeps } from "./newVersion";

const page = (h: string) => `<html><script type="module" crossorigin src="/assets/index-${h}.js"></script><link href="/assets/index-Zz9.css"></html>`;
const setup = (o: Partial<WatchDeps> & { live?: string } = {}) => {
  const s = { t: 1e12, live: o.live ?? "New_1-a", mem: new Map<string, string>(), typing: false }, load = vi.fn(async () => page(s.live)), reload = vi.fn();
  const w = createWatcher({ own: "/assets/index-Old1.js", load, now: () => s.t, reload, typing: () => s.typing, storage: { getItem: (k) => s.mem.get(k) ?? null, setItem: (k, v) => { s.mem.set(k, v); } }, ...o });
  return { s, w, load, reload };
};
afterEach(cleanup);

describe("newVersion (T-267)", () => {
  it("đọc đúng gói chính, bỏ qua tệp kiểu dáng; máy phát triển không có gói thì không hỏi máy chủ", async () => {
    expect(mainAsset(page("Cz0bT_pi"))).toBe("/assets/index-Cz0bT_pi.js"); expect(mainAsset('<script src="/src/main.tsx">')).toBeNull();
    const { w, load } = setup({ own: null }); expect(await w.check(true)).toBe("same"); expect(load).not.toHaveBeenCalled();
  });
  it("cùng bản: không nhắc, hỏi thưa nhất 5 phút; đổi bản: nhắc và thôi hỏi", async () => {
    const { s, w, load } = setup({ live: "Old1" }), seen: string[] = []; w.onChange((x) => seen.push(x));
    await w.check(); await w.check(); expect(load).toHaveBeenCalledTimes(1);
    s.t += CHECK_MS; s.live = "New2"; expect(await w.check()).toBe("new"); expect(seen).toEqual(["new"]);
    s.t += CHECK_MS; await w.check(); expect(load).toHaveBeenCalledTimes(2);
  });
  it("thiếu tệp vì đã có bản mới: tự tải lại đúng một lần trong 10 phút", async () => {
    const { s, w, reload } = setup(); await w.chunkFailed(); await w.chunkFailed(); expect(reload).toHaveBeenCalledTimes(1);
    s.t += 11 * 60_000; await w.chunkFailed(); expect(reload).toHaveBeenCalledTimes(2);
  });
  it("thiếu tệp nhưng cùng bản, mất mạng, trang lạ, đang gõ, hoặc bộ nhớ bị chặn: không tự tải lại", async () => {
    for (const o of [{ live: "Old1" }, { load: async () => { throw new TypeError("mất mạng"); } }, { load: async () => "<html>bảo trì</html>" }, { typing: () => true }, { storage: { getItem: () => { throw new Error("chặn"); }, setItem: () => undefined } }]) { const { w, reload } = setup(o); await w.chunkFailed(); expect(reload).not.toHaveBeenCalled(); }
  });
  it("thanh nhắc: chỉ hiện khi có bản mới; bấm Tải lại; Để sau thì ẩn", async () => {
    const { w } = setup(), reload = vi.fn(); render(<NewVersionBar watcher={w} reload={reload} />);
    expect(screen.queryByTestId("new-version")).toBeNull();
    await act(async () => { await w.check(); });
    fireEvent.click(screen.getByText("Tải lại")); expect(reload).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText("Để sau")); expect(screen.queryByTestId("new-version")).toBeNull();
  });
});
