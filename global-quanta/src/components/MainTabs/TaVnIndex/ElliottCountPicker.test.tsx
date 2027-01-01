// EW-56 — ghim: lưu kèm phiên bản, gộp khi thiết bị khác vừa lưu, không nuốt lỗi; câu trạng thái ghim.
import { afterEach, describe, expect, it, vi } from "vitest";
import { MarketApiError } from "../../../services/marketDataClient";
const call = vi.hoisted(() => vi.fn());
vi.mock("../../../hooks/useElliottMapUser", () => ({ authCall: call, useElliottMapUser: () => ({ data: null, mutate: vi.fn() }) }));
import { pinNote, writePin } from "./ElliottCountPicker";
import type { OfficialCount } from "../../../lib/quant-core/elliott/v52/panel";
import type { PinSnap } from "../../../lib/quant-core/elliott/v52/pin";

const snap = { id: "FPT|e52|IM|2020-01-01", at: "2026-12-31", degree: "primary", level: 4, start: "2020-01-01", root: [2, "IM", 0, 0, 1, "2026-12-30", []] } as PinSnap;
const doc = (updatedAt: string, projections: unknown[] = []) => ({ symbol: "FPT", pins: ["cu"], projections, updatedAt });
const sent = (i: number) => JSON.parse(call.mock.calls[i][1].body);
afterEach(() => call.mockReset());

describe("lưu ghim", () => {
  it("mỗi mã một ghim: ghim mới thay ghim cũ, giữ phương án chiếu", async () => {
    call.mockResolvedValueOnce(doc("2"));
    await writePin("FPT", doc("1", [{ id: "p" }]) as never, { id: snap.id, snap });
    expect(sent(0)).toEqual({ pins: [snap.id], snap, projections: [{ id: "p" }], baseUpdatedAt: "1" });
  });
  it("409: đọc bản mới nhất rồi ghi lại một lần, không mất phương án chiếu của thiết bị kia", async () => {
    call.mockRejectedValueOnce(Object.assign(Object.create(MarketApiError.prototype), { status: 409 })).mockResolvedValueOnce(doc("9", [{ id: "khac" }])).mockResolvedValueOnce(doc("10"));
    await writePin("FPT", doc("1") as never, { id: snap.id, snap });
    expect(sent(2)).toMatchObject({ baseUpdatedAt: "9", projections: [{ id: "khac" }], pins: [snap.id] });
  });
  it("bỏ ghim xoá cả ảnh chụp; lỗi khác và phiên hết hạn đều ném lỗi để báo người dùng", async () => {
    call.mockResolvedValueOnce(doc("2"));
    await writePin("FPT", doc("1") as never, null);
    expect(sent(0)).toMatchObject({ pins: [], snap: null });
    call.mockRejectedValueOnce(new Error("500"));
    await expect(writePin("FPT", doc("1") as never, null)).rejects.toThrow("500");
    call.mockResolvedValue(null);
    await expect(writePin("FPT", doc("1") as never, null)).rejects.toThrow("hết hạn");
  });
});
it("câu trạng thái: mất ghim thì nói lý do, máy đếm khác thì nói rõ, giống thì im", () => {
  const note = (pin: OfficialCount["pin"]) => pinNote({ pin } as OfficialCount);
  expect(note({ ok: false, reason: "giá thủng 32,6" })).toContain("giá thủng 32,6");
  expect(note({ ok: true, by: "extend", same: false, top: null })).toContain("Máy nay đếm khác");
  expect(note({ ok: true, by: "engine", same: true, top: null })).toBeNull();
  expect(note(undefined)).toBeNull();
});
