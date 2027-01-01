// EW-57 — bảng chỉnh "Cách đếm của tôi" bản 2: nội dung theo bản nháp. Bấm và kéo thật được kiểm bằng trình duyệt.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ElliottMineEditor } from "./ElliottMineEditor";
import { EMPTY_DRAFT, withKind, type MineDraft } from "../../../lib/quant-core/elliott/mineCount";

const no = () => undefined;
const pts = (labels: string[], prices: number[]) => labels.map((label, k) => ({ label, price: prices[k], date: `2020-01-${String(k * 3 + 1).padStart(2, "0")}` }));
const html = (draft: MineDraft, machine: MineDraft[] = [], placing: number | null = null) => renderToStaticMarkup(
  <ElliottMineEditor draft={draft} onChange={no} bars={[]} placing={placing} onPlace={no} machine={machine} canUndo={false} canRedo={false} onUndo={no} onRedo={no} onSave={no} onCancel={no} syncing={false} cloudOk />);
const el = (h: string, id: string) => h.match(new RegExp(`<(\\w+)[^>]*data-testid="${id}"[^>]*>.*?</\\1>`, "s"))?.[0] ?? null;

describe("EW-57 — bảng chỉnh", () => {
  it("bản trống: chưa lưu được, mời lấy từ máy theo bậc; có điểm rồi thì ẩn lời mời và mở nút lưu", () => {
    const m: MineDraft = { kind: "motive", pattern: "IM", degree: "intermediate", points: pts(["0", "1", "2"], [100, 120, 110]) }, a = html(EMPTY_DRAFT, [m]), b = html(m, [m]);
    expect(el(a, "ew57-save")).toContain("disabled");
    expect(el(a, "ew57-from-intermediate")).toContain("Intermediate 0-(1)-(2)");
    expect(el(b, "ew57-machine")).toBeNull();
    expect(el(b, "ew57-save")).not.toContain("disabled");
    expect(el(b, "ew57-row-1")).toContain("(1)");
    expect(el(b, "ew57-add")).toContain("(3)");
    expect(el(b, "ew57-levels")).toContain("Sai nếu chạm 100");
  });
  it("W-X-Y và tam giác: nhãn, dạng tự nhận và số mốc", () => {
    const d = { ...EMPTY_DRAFT, degree: "minute" as const, points: pts(["0", "1", "2"], [100, 80, 96]) }, w = html(withKind(d, "wxy")), t = html(withKind(d, "tri"));
    expect(el(w, "ew57-row-2")).toContain("((x))");
    expect(el(w, "ew57-levels")).toContain("đóng cửa vượt 100: sóng X không vượt gốc sóng W");
    expect(el(t, "ew57-pattern")).toContain("Tự nhận: Tam giác thu hẹp");
    expect(el(t, "ew57-levels")!.match(/<li>/g)).toHaveLength(2);
  });
  it("trái luật vẫn lưu được nhưng nói rõ; chọn nêm thì hết lỗi; hai điểm cùng ngày thì chặn", () => {
    const d = { ...EMPTY_DRAFT, points: pts(["0", "1", "2", "3", "4"], [100, 120, 110, 150, 115]) };
    expect(el(html(d), "ew57-errors")).toContain("Sóng 4 lấn");
    expect(el(html(d), "ew57-save")).not.toContain("disabled");
    expect(el(html({ ...d, pattern: "LD" }), "ew57-errors")).toBeNull();
    expect(el(html({ ...d, points: d.points.slice(0, 2).map((p) => ({ ...p, date: "2020-01-01" })) }), "ew57-save")).toContain("disabled");
  });
});
