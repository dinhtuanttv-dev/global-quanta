// IHS: phần thêm của thẻ Vai đầu vai ngược trong Smart Note — 4 mốc cảnh báo + đầu thẻ.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IhsAlertBar, IhsNoteHeader, ihsMilestones } from "./IhsAlertBar";
import { ihsGeometry } from "../../../../lib/ta-command-center/ihs/ihsFixture.test-helper";
import type { NoteModel } from "../../../../hooks/usePatternNotes";
import type { IhsGeometry } from "../../../../lib/ta-command-center/ihs/ihsTypes";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const note = (g: IhsGeometry): NoteModel => ({
  id: `ihs:${g.leftShoulder.date}`, source: "ihs", sourceLabel: "Vai đầu vai ngược", template: "IHS_BOTTOM", title: "Vai đầu vai ngược", family: "Tech Charts",
  timeframe: "D", dir: "bull", status: g.status, statusLabel: g.statusLabel, score: g.std, window: { from: g.leftShoulder.date, to: g.rightShoulder.date },
  points: [], lines: [], zones: [], levels: [], ratios: [], checks: [], plan: null, evidence: "Mô tả, chưa kiểm định", ihs: g,
});
const roots: ReturnType<typeof createRoot>[] = [];
afterEach(() => { act(() => { for (const r of roots.splice(0)) r.unmount(); }); document.body.innerHTML = ""; });
async function render(node: React.ReactNode) {
  const el = document.createElement("div"); document.body.appendChild(el);
  const root = createRoot(el); roots.push(root);
  await act(async () => { root.render(node); });
  return el;
}

describe("ihsMilestones", () => {
  it("đã phá vỡ: phá vỡ tắt; kiểm định đường cổ ở cổ tại phá vỡ; thủng LAST FULL DAY; mục tiêu chiều cao", () => {
    const g = ihsGeometry();
    const ms = ihsMilestones(note(g));
    expect(ms.map((m) => m.role)).toEqual(["breakout", "pullback", "fail", "target1"]);
    expect(ms[0].disabled).toBe("đã phá vỡ");
    expect(ms[1]).toMatchObject({ kind: "below", price: g.stops!.type2, disabled: null });
    expect(ms[2]).toMatchObject({ label: "Thủng LAST FULL DAY", kind: "below", price: g.stops!.type3, disabled: null });
    expect(ms[3]).toMatchObject({ kind: "above", price: g.target, disabled: null });
  });
  it("chưa phá vỡ: phá vỡ cổ +3% dùng được; kiểm định tắt; mốc thất bại = phủ nhận mẫu (đáy vai phải)", () => {
    const g = ihsGeometry({ status: "SETUP", breakout: null, stops: null });
    const ms = ihsMilestones(note(g));
    expect(ms[0]).toMatchObject({ price: g.trigger, disabled: null });
    expect(ms[1].disabled).toMatch(/chưa phá vỡ/);
    expect(ms[2]).toMatchObject({ label: "Phủ nhận mẫu (đáy vai phải)", price: g.rightShoulder.price, disabled: null });
  });
  it("không phải thẻ IHS -> không có mốc", () => {
    expect(ihsMilestones({ ...note(ihsGeometry()), ihs: undefined })).toEqual([]);
  });
});

describe("IhsNoteHeader / IhsAlertBar", () => {
  it("đầu thẻ: trạng thái, loại, độ chuẩn", async () => {
    const el = await render(<IhsNoteHeader m={note(ihsGeometry())} />);
    expect(el.querySelector('[data-testid="ihs-status"]')!.textContent).toBe("Phá vỡ");
    expect(el.querySelector('[data-testid="ihs-kind"]')!.textContent).toBe("Tiếp diễn");
    expect(el.textContent).toContain("độ chuẩn 100%");
  });
  it("bấm mốc -> onAdd với mốc đó; mốc đã gắn bị khoá", async () => {
    const onAdd = vi.fn();
    const el = await render(<IhsAlertBar m={note(ihsGeometry())} pinnedRoles={new Set(["target1"])} canConfirm={false} onAdd={onAdd} />);
    const btn = (role: string) => el.querySelector<HTMLButtonElement>(`[data-alert-role="${role}"]`)!;
    expect(btn("breakout").disabled).toBe(true);
    expect(btn("target1").disabled).toBe(true);
    await act(async () => { btn("fail").click(); });
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ role: "fail" }), false);
  });
});
