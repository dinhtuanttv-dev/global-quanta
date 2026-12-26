// T-256: đường năm nay cùng cơ sở giá với lịch sử; bảng Mùa vụ vẽ được khi dữ liệu về sau lúc mở.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { pctAt, slotOf } from "../../../../lib/ta-command-center/season/seasonPath";
import SeasonPanel from "./SeasonPanel";
import { DEFAULT_SEASON_PREFS, buildSeason } from "./seasonModel";
import type { Season } from "./useSeason";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const days = (from: string, to: string) => { const out: string[] = []; for (let t = Date.parse(from); t <= Date.parse(to); t += 864e5) if (new Date(t).getUTCDay() % 6) out.push(new Date(t).toISOString().slice(0, 10)); return out; };

describe("buildSeason — T-256", () => {
  it("nến chart có bậc chưa điều chỉnh: lãi năm nay tính theo cơ sở của lịch sử", () => {
    // Lịch sử (đã điều chỉnh): 100 suốt 2025, 110 trong 2026. Chart: trước 01/07/2026 giữ giá gốc gấp đôi (quyền mua chưa điều chỉnh), sau đó trùng lịch sử.
    const history = days("2025-01-01", "2026-12-24").map((date) => ({ date, close: date < "2026-01-01" ? 100 : 110 }));
    const daily = days("2025-01-01", "2026-12-25").map((date) => ({ date, close: date < "2026-07-01" ? (date < "2026-01-01" ? 100 : 110) * 2 : 110 }));
    const now = buildSeason({ history, daily, today: "2026-12-26", mode: 5 }).now!;
    expect(now.last).toBe(slotOf("2026-12-25"));
    expect(pctAt(now, now.last)).toBeCloseTo(10, 6);
  });
});

describe("SeasonPanel — T-256", () => {
  it("mở lúc đang tải, dữ liệu về sau: vẫn đo được bề rộng và vẽ SVG", () => {
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 900 });
    const history = days("2019-01-01", "2026-12-25").map((date, i) => ({ date, close: 100 + i * 0.05 }));
    const data = buildSeason({ history, daily: history, today: "2026-12-26", mode: 5 });
    const s = (over: Partial<Season>): Season => ({ on: true, prefs: DEFAULT_SEASON_PREFS, set: () => {}, data: null, status: "Đang tải", today: "2026-12-26", items: [], ...over });
    const el = document.createElement("div"), root = createRoot(el);
    const show = (x: Season) => act(() => root.render(<SeasonPanel s={x} ticker="FPT" tv={null} compact={false} onClose={() => {}} />));
    show(s({}));
    expect(el.querySelector("[data-testid=season-status]")).not.toBeNull();
    show(s({ data, status: null }));
    expect(el.querySelector("[data-testid=season-svg]")).not.toBeNull();
    act(() => root.unmount());
  });
});
