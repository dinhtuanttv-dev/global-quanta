// DA4 — vệt dẫn đường, biến hình thẻ, nhịp miệng theo từ.
import { describe, expect, it } from "vitest";
import { easeTrail, flipTransform, morphCard, runTrail, trailPoint, trapTarget, wordTimes } from "./fx";

describe("vệt dẫn đường", () => {
  const from = { x: 1500, y: 700 }, to = { x: 300, y: 40 };
  it("bắt đầu ở bàn tay, kết thúc đúng tab đích", () => {
    expect(trailPoint(from, to, 0)).toEqual(from);
    const e = trailPoint(from, to, 1); expect(e.x).toBeCloseTo(to.x); expect(e.y).toBeCloseTo(to.y);
  });
  it("lượn lên trên đường thẳng (vòng cung), không rời khung quá trần", () => {
    const mid = trailPoint(from, to, 0.5), straightY = (from.y + to.y) / 2;
    expect(mid.y).toBeLessThan(straightY);
    for (let t = 0; t <= 1; t += 0.05) expect(trailPoint(from, to, t).y).toBeGreaterThan(-250);
  });
  it("ease đơn điệu 0 -> 1", () => {
    let p = -1; for (let t = 0; t <= 1.0001; t += 0.1) { const v = easeTrail(t); expect(v).toBeGreaterThanOrEqual(p); p = v; }
    expect(easeTrail(0)).toBe(0); expect(easeTrail(1)).toBe(1);
  });
  it("runTrail tới đích rồi gỡ đầu vệt", async () => {
    await runTrail({ x: 10, y: 10 }, { x: 100, y: 50 }, { ms: 20 });
    expect(document.querySelector(".genie-ribbon")).toBeNull();
  });
});

describe("biến hình thẻ", () => {
  it("FLIP: dịch + co đúng tỷ lệ hộp đích", () => {
    expect(flipTransform({ left: 100, top: 600, width: 400, height: 300 }, { left: 20, top: 200, width: 800, height: 30 }))
      .toBe("translate(-80.0px,-400.0px) scale(2.0000,0.1000)");
  });
  it("tấm kính mang tên mã thay thẻ (thẻ gốc ẩn, không nhân data-testid), tự gỡ", { timeout: 4000 }, async () => {
    const card = document.createElement("article"); card.dataset.testid = "genie-wish-VPL"; card.innerHTML = '<b data-testid="x">VPL</b>';
    document.body.appendChild(card);
    morphCard(card, () => null, "VPL", 50);
    const ghost = document.querySelector(".gn-ghost")!;
    expect(ghost.textContent).toBe("VPL");
    expect(ghost.querySelector("[data-testid]")).toBeNull();
    expect(card.style.visibility).toBe("hidden");
    await new Promise((r) => setTimeout(r, 1400));
    expect(document.querySelector(".gn-ghost")).toBeNull();
    card.remove();
  });
});

describe("nhịp miệng theo từ", () => {
  it("một mốc cho mỗi từ, tăng dần, bắt đầu 0, trong tổng thời lượng", () => {
    const t = wordTimes("Đèn đã sáng. Dựa trên phiên đóng cửa", 3000);
    expect(t).toHaveLength(8); expect(t[0]).toBe(0);
    for (let i = 1; i < t.length; i++) expect(t[i]).toBeGreaterThan(t[i - 1]);
    expect(t[t.length - 1]).toBeLessThan(3000);
  });
  it("nghỉ lâu hơn sau dấu câu", () => {
    const t = wordTimes("ab. cd ef", 1000);
    expect(t[1] - t[0]).toBeGreaterThan(t[2] - t[1]);
  });
  it("chuỗi rỗng / thời lượng 0 -> không nhịp", () => {
    expect(wordTimes("   ", 1000)).toEqual([]); expect(wordTimes("a b", 0)).toEqual([]);
  });
});

describe("bẫy tiêu điểm (DA6)", () => {
  function dialog() {
    const root = document.createElement("div"); root.innerHTML = '<button id="a">A</button><input id="b" /><button id="c" disabled>C</button><button id="d">D</button>';
    document.body.appendChild(root);
    for (const e of root.querySelectorAll("*")) (e as HTMLElement).getClientRects = () => [{}] as unknown as DOMRectList; // jsdom không bố cục
    return root;
  }
  it("Tab ở cuối -> về đầu; Shift+Tab ở đầu -> về cuối; giữa -> để trình duyệt", () => {
    const r = dialog(), a = r.querySelector("#a")!, b = r.querySelector("#b")!, d = r.querySelector("#d")!;
    expect(trapTarget(r, d, false)).toBe(a);
    expect(trapTarget(r, a, true)).toBe(d);
    expect(trapTarget(r, b, false)).toBeNull();
    r.remove();
  });
  it("tiêu điểm đang ở ngoài hộp thoại -> kéo vào trong; nút disabled bị bỏ qua", () => {
    const r = dialog();
    expect(trapTarget(r, document.body, false)?.id).toBe("a");
    expect(trapTarget(r, document.body, true)?.id).toBe("d");
    r.remove();
  });
});
