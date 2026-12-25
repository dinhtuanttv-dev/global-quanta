// SN-PIN: phần thuần — làm sạch ghim, gộp thao tác khi 409, quyết định khi mở chart (vẽ / chip khung khác / bỏ ghim / chờ).
import { describe, expect, it } from "vitest";
import type { NoteModel } from "../../../hooks/usePatternNotes";
import { applyOps, decidePin, pinOf, pushOp, sanitizePins, type NotePin } from "./notePins";

const model = (id: string, timeframe: "D" | "W" = "D") => ({ id, source: "patterns", timeframe, title: `MH ${id}` } as unknown as NoteModel);
const P = (id: string, timeframe: "D" | "W" = "D"): NotePin => ({ id, source: "patterns", timeframe, title: `MH ${id}`, pinnedAt: "2026-12-25T08:00:00.000Z" });

describe("notePins", () => {
  it("pinOf: chỉ khoá tham chiếu, không chép hình", () => {
    const m = { ...model("a", "W"), points: [{ label: "x", date: "2026-01-01", price: 1 }] } as unknown as NoteModel;
    expect(pinOf(m, new Date("2026-12-25T08:00:00Z"))).toEqual({ id: "a", source: "patterns", timeframe: "W", title: "MH a", pinnedAt: "2026-12-25T08:00:00.000Z" });
  });

  it("sanitizePins: mã viết hoa, bỏ mã sai dạng / nguồn lạ / khung lạ", () => {
    expect(sanitizePins({ vre: P("a"), "x!": P("b"), FPT: { ...P("c"), source: "hack" }, HPG: { ...P("d"), timeframe: "M" } })).toEqual({ VRE: P("a") });
    expect(sanitizePins(null)).toEqual({});
    expect(sanitizePins([1])).toEqual({});
  });

  it("applyOps: thao tác sau cùng của mỗi mã thắng; bỏ ghim xoá mã; không đụng mã khác của bản máy chủ", () => {
    const server = { VRE: P("server-vre"), FPT: P("server-fpt") };
    const out = applyOps(server, [{ sym: "vre", pin: P("local-vre") }, { sym: "FPT", pin: null }, { sym: "HPG", pin: P("h") }]);
    expect(out).toEqual({ VRE: P("local-vre"), HPG: P("h") });
    expect(server.FPT.id).toBe("server-fpt"); // không sửa bản gốc
  });

  it("pushOp: mỗi mã giữ một thao tác cuối", () => {
    const ops = pushOp(pushOp(pushOp([], { sym: "vre", pin: P("a") }), { sym: "FPT", pin: P("f") }), { sym: "VRE", pin: null });
    expect(ops).toEqual([{ sym: "FPT", pin: P("f") }, { sym: "VRE", pin: null }]);
  });

  it("decidePin: còn + đúng khung -> vẽ; khác khung -> chip; mất (dữ liệu đủ) -> bỏ ghim; dữ liệu chưa chắc -> chờ", () => {
    const doc = { models: [model("a", "D"), model("w", "W")], dataAsOf: "2026-12-24", warnings: [] as string[] };
    expect(decidePin(null, doc, "D")).toBeNull();
    expect(decidePin(P("a"), doc, "D")).toEqual({ kind: "draw", model: doc.models[0] });
    expect(decidePin(P("w", "W"), doc, "D")).toEqual({ kind: "other-tf", model: doc.models[1] });
    expect(decidePin(P("gone"), doc, "D")).toEqual({ kind: "gone" });
    expect(decidePin(P("gone"), null, "D")).toEqual({ kind: "wait" });
    expect(decidePin(P("gone"), { ...doc, dataAsOf: null }, "D")).toEqual({ kind: "wait" });
    expect(decidePin(P("gone"), { ...doc, warnings: ["SEPA: dữ liệu quét không đọc được"] }, "D")).toEqual({ kind: "wait" });
  });
});
