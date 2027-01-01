// EW-58 — bảng nhiều bậc và nút ẩn/hiện: nội dung theo trạng thái. Bấm và kéo thật được kiểm bằng trình duyệt.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ElliottTreeEditor, MineViewToggles } from "./ElliottTreeEditor";
import { EMPTY_TREE, splitLeg, type MineTree } from "../../../lib/quant-core/elliott/mineTree";
import type { Degree } from "../../../lib/quant-core/elliott/eval/gold";

const no = () => undefined;
const root = (degree: Degree | null): MineTree => ({ ...EMPTY_TREE, degree, points: [100, 130, 112].map((price, k) => ({ date: `2020-0${k + 1}-01`, price, label: String(k) })) });
const html = (tree: MineTree, sel = 0) => renderToStaticMarkup(<ElliottTreeEditor tree={tree} sel={sel} onSelect={no} onChange={no} bars={[]} placing={null} onPlace={no} machine={[]} canUndo={false} canRedo={false} onUndo={no} onRedo={no} onSave={no} onCancel={no} syncing={false} cloudOk />);
const el = (h: string, id: string) => h.match(new RegExp(`<(\\w+)[^>]*data-testid="${id}"[^>]*>.*?</\\1>`, "s"))?.[0] ?? null;

describe("EW-58 — bảng", () => {
  it("một bậc: không có cây; chưa chọn bậc hoặc bậc nhỏ nhất thì nút chia nhỏ tắt và nói lý do", () => {
    expect(el(html(root("minor")), "ew58-tree")).toBeNull();
    expect(el(html(root("minor")), "ew58-split-1")).not.toContain("disabled");
    expect(el(html(root("minor")), "ew58-split-run")).toContain("Chia nhỏ sóng 3 đang chạy");
    expect(el(html(root(null)), "ew58-split-1")).toMatch(/disabled.*Chọn bậc trước/s);
    expect(el(html(root("minuette")), "ew58-split-1")).toMatch(/disabled.*bậc nhỏ nhất/s);
  });
  it("đang ở bậc con: nói rõ vị trí, điểm chung với bậc trên, và cách nhóm tự nối", () => {
    const t = splitLeg(root("minor"), 0, 1)!.tree, h = html(t, 1);
    expect(el(h, "ew58-here")).toContain("Đang chỉnh Minute trong sóng 1");
    expect(el(h, "ew57-row-0")).toContain("chung với bậc trên");
    expect(el(h, "ew58-open")).toContain("tự nối");
    expect(el(h, "ew57-degree")).toBeNull();
    expect(el(h, "ew58-group-0")).not.toContain("aria-current=\"true\"");
    expect(el(h, "ew58-group-1")).toContain("aria-current=\"true\"");
  });
  it("nút ẩn/hiện nói đúng trạng thái", () => {
    const h = renderToStaticMarkup(<MineViewToggles view={{ up: true, down: false, sub: true }} onChange={no} />);
    expect(el(h, "ew58-view-up")).toMatch(/aria-pressed="true".*Ẩn sóng tăng/s);
    expect(el(h, "ew58-view-down")).toMatch(/aria-pressed="false".*Hiện sóng giảm/s);
  });
});
