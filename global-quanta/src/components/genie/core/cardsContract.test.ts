// @vitest-environment node
// A2: thẻ Gateway (backend/src/market/genie/cards.js) dựng từ fixture prod 10/12/2026 phải lọt NGUYÊN VẸN bộ kiểm zod của trình duyệt.
// Gateway và trình duyệt lệch hợp đồng → thẻ bị bỏ âm thầm; test này bắt lỗi đó trước khi lên prod.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseCards } from "./cards";
// @ts-expect-error — mô-đun JS của Gateway, không có khai báo kiểu
import { marketCard, tickerCard } from "../../../../backend/src/market/genie/cards.js";
// @ts-expect-error — mô-đun JS của Gateway
import { buildWishes } from "../../../../backend/src/market/genie/wishRules.js";
// @ts-expect-error — mô-đun JS của Gateway
import { computeMood } from "../../../../backend/src/market/genie/moodRules.js";

const FX = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../../backend/test/fixtures/genie-prod-2026-12-10.json"), "utf8"));

describe("hợp đồng genie-card-1: Gateway ↔ trình duyệt", () => {
  it("mọi thẻ mã của fixture prod (danh mục, hàng chờ, theo dõi, ngược ngành) đều hợp lệ", () => {
    const d = FX.decision;
    const tickers = new Set<string>([...d.portfolio, ...["queue", "watch", "candidates", "queueIlliquid", "against"].flatMap((k) => d.hl[k] ?? [])].map((x: { ticker: string }) => x.ticker));
    const cards = [...tickers].map((t) => tickerCard(t, d)).filter(Boolean);
    expect(cards.length).toBeGreaterThanOrEqual(15);
    for (const c of cards) expect(parseCards([c]), (c as { ticker: string }).ticker).toHaveLength(1);
  });
  it("thẻ thị trường hợp lệ", () => {
    const c = marketCard({ topbar: FX.topbar, mood: computeMood({ topbar: FX.topbar, vnCloses: [] }), built: buildWishes(FX.decision) });
    expect(parseCards([c])).toHaveLength(1);
  });
});
