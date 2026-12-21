// @vitest-environment node
// T-108: Gateway có bản JS của buildEpisodes / journalStats (backend/src/journal/journalEpisodes.js) cho công cụ journal_* của bậc D.
// Hai bản phải cho CÙNG kết quả, nếu không AI Thần đèn sẽ nói lãi / lỗ khác với tab Nhật ký. Test chạy cả hai trên nhiều bộ lệnh ngẫu nhiên có hạt cố định.
import { describe, expect, it } from "vitest";
import { buildEpisodes, journalStats } from "../index";
import type { Fill } from "../types";
// @ts-expect-error — mô-đun JS của Gateway, không có khai báo kiểu
import { buildEpisodes as buildJs, journalStats as statsJs } from "../../../../../backend/src/journal/journalEpisodes.js";

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }
function fillsFor(seed: number): Fill[] {
  const r = rng(seed), out: Fill[] = [];
  const tickers = ["HPG", "VPL", "FPT"];
  for (let i = 0; i < 40; i++) {
    const d = new Date(Date.UTC(2026, 0, 2) + Math.floor(r() * 300) * 864e5).toISOString().slice(0, 10);
    out.push({ id: `f${String(i).padStart(3, "0")}`, ticker: tickers[Math.floor(r() * 3)], side: r() < 0.55 ? "B" : "S", date: d, time: r() < 0.5 ? `0${9 + Math.floor(r() * 1)}:${String(Math.floor(r() * 60)).padStart(2, "0")}` : null,
      qty: (1 + Math.floor(r() * 20)) * (r() < 0.9 ? 100 : 7), price: 10_000 + Math.floor(r() * 40_000), fee: r() < 0.5 ? Math.floor(r() * 50_000) : null, tax: r() < 0.3 ? Math.floor(r() * 20_000) : null,
      stop: r() < 0.5 ? 8_000 + Math.floor(r() * 30_000) : null, setup: r() < 0.3 ? "Nền phẳng" : null, tags: r() < 0.3 ? ["breakout"] : [] });
  }
  return out;
}

describe("Nhật ký: bản JS của Gateway khớp bản TS", () => {
  for (const settings of [{ feeRate: null, taxRate: 0.001 }, { feeRate: 0.0015, taxRate: 0.001 }]) {
    it(`20 bộ lệnh ngẫu nhiên, feeRate ${settings.feeRate}`, () => {
      for (let seed = 1; seed <= 20; seed++) {
        const fills = fillsFor(seed);
        const ts = buildEpisodes(fills, settings), js = buildJs(fills, settings);
        expect(js).toEqual(ts);
        expect(statsJs(js)).toEqual(journalStats(ts));
      }
    });
  }
});
