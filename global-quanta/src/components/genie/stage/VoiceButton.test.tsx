// A4 (docs/than-den/07 C8, R49): nút micro với bộ nhận dạng giả.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VoiceButton } from "./VoiceButton";
import { VOICE_CONSENT_KEY, type Recognizer } from "../core/voice";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
const render = (ui: ReactElement) => { const c = document.createElement("div"); document.body.appendChild(c); root = createRoot(c); act(() => { root!.render(ui); }); return c; };
const $ = (c: HTMLElement, id: string) => c.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const click = (el: HTMLElement | null) => { expect(el).not.toBeNull(); act(() => { el!.click(); }); };

let made: FakeRec[] = [];
class FakeRec implements Recognizer {
  lang = ""; interimResults = false; continuous = true; maxAlternatives = 5;
  onresult: Recognizer["onresult"] = null; onerror: Recognizer["onerror"] = null; onend: Recognizer["onend"] = null;
  start = vi.fn(); stop = vi.fn(() => this.onend?.()); abort = vi.fn();
  constructor() { made.push(this); }
  say(t: string, isFinal: boolean) { act(() => { this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal })] }); }); }
  fail(error: string) { act(() => { this.onerror?.({ error }); this.onend?.(); }); }
}

beforeEach(() => { made = []; localStorage.clear(); });
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

describe("VoiceButton", () => {
  it("trình duyệt không hỗ trợ -> không có nút", () => {
    const c = render(<VoiceButton ctor={null} onDraft={() => {}} />);
    expect($(c, "genie-mic")).toBeNull();
  });

  it("lần đầu: hiện lời báo, CHƯA ghi; đồng ý -> lưu đồng ý và bắt đầu nghe tiếng Việt", () => {
    const onStart = vi.fn();
    const c = render(<VoiceButton ctor={FakeRec} onDraft={() => {}} onStart={onStart} />);
    click($(c, "genie-mic"));
    expect($(c, "genie-mic-consent")?.textContent).toContain("Google");
    expect(made).toHaveLength(0);
    click($(c, "genie-mic-agree"));
    expect(localStorage.getItem(VOICE_CONSENT_KEY)).toBe("1");
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ lang: "vi-VN", interimResults: true, continuous: false, maxAlternatives: 1 });
    expect(made[0].start).toHaveBeenCalledTimes(1);
    expect(onStart).toHaveBeenCalledTimes(1);
    expect($(c, "genie-mic")?.getAttribute("data-state")).toBe("listening");
    expect($(c, "genie-mic-consent")).toBeNull();
  });

  it("đã đồng ý: bấm là nghe ngay; chữ nghe được -> bản nháp đã chuẩn hoá mã; bấm lần nữa -> dừng", () => {
    localStorage.setItem(VOICE_CONSENT_KEY, "1");
    const onDraft = vi.fn();
    const c = render(<VoiceButton ctor={FakeRec} onDraft={onDraft} />);
    click($(c, "genie-mic"));
    expect($(c, "genie-mic-consent")).toBeNull();
    made[0].say("ép pê tê", false);
    made[0].say("ép pê tê thế nào", true);
    expect(onDraft).toHaveBeenNthCalledWith(1, "FPT", false);
    expect(onDraft).toHaveBeenLastCalledWith("FPT thế nào", true);
    click($(c, "genie-mic"));
    expect(made[0].stop).toHaveBeenCalledTimes(1);
    expect($(c, "genie-mic")?.getAttribute("data-state")).toBe("idle");
  });

  it("bị chặn quyền micro -> ẩn nút (C8)", () => {
    localStorage.setItem(VOICE_CONSENT_KEY, "1");
    const c = render(<VoiceButton ctor={FakeRec} onDraft={() => {}} />);
    click($(c, "genie-mic"));
    made[0].fail("not-allowed");
    expect($(c, "genie-mic")).toBeNull();
  });

  it("lỗi tạm (không nghe thấy) -> báo bằng chữ, nút vẫn còn", () => {
    localStorage.setItem(VOICE_CONSENT_KEY, "1");
    const c = render(<VoiceButton ctor={FakeRec} onDraft={() => {}} />);
    click($(c, "genie-mic"));
    made[0].fail("no-speech");
    expect($(c, "genie-mic-err")?.textContent).toContain("Chưa nghe thấy");
    expect($(c, "genie-mic")?.getAttribute("data-state")).toBe("idle");
  });

  it("gỡ nút khi đang nghe (đóng sân khấu) -> huỷ phiên nghe", () => {
    localStorage.setItem(VOICE_CONSENT_KEY, "1");
    const c = render(<VoiceButton ctor={FakeRec} onDraft={() => {}} />);
    click($(c, "genie-mic"));
    act(() => root?.unmount()); root = null;
    expect(made[0].abort).toHaveBeenCalledTimes(1);
  });
});
