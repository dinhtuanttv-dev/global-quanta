import assert from "node:assert/strict";
import { build } from "vite";
const { chromium } = await import("playwright").catch(
  () => import("../node_modules/.pa-tools/node_modules/playwright/index.mjs"),
);
const entry = `      import React from "react";
      import {createRoot} from "react-dom/client";
      import {SWRConfig} from "swr";
      import Panel from "/src/components/MainTabs/TaVnIndex/PriceActionPanel.tsx";
      import {paParityBars} from "/src/lib/price-action/paParityFixture.ts";
      const root=createRoot(document.querySelector("main"));
      window.showTicker=(ticker)=>root.render(React.createElement(SWRConfig,{value:{revalidateOnMount:false,fallback:{"market-universe-price-action":{tickers:[{ticker,exchange:"HOSE"}]}}}},
      React.createElement(Panel,{ticker,dailyBars:paParityBars(),timeframe:"D",priceBasis:"ADJUSTED_CUMULATIVE"})));
      window.showTicker("NAF");`;
const { output } = await build({
  configFile: false,
  envFile: false,
  logLevel: "error",
  build: { write: false, rollupOptions: { input: "/pa-entry.js", output: { entryFileNames: "pa-entry.js" } } },
  plugins: [
    {
      name: "test-entry",
      resolveId(id) {
        if (id === "/pa-entry.js") return id;
      },
      load(id) {
        if (id === "/pa-entry.js") return entry;
      },
    },
  ],
  esbuild: { jsx: "automatic" },
  css: { postcss: { plugins: [] } },
});
const sheets = output
  .filter((x) => x.fileName.endsWith(".css"))
  .map((x) => '<link rel="stylesheet" href="/' + x.fileName + '">')
  .join("");
let browser;
try {
  const url = "http://127.0.0.1:5199/";
  browser = await chromium.launch({ channel: "chrome", headless: true });
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message.split("?")[0]));
    page.on("worker", (w) => {
      if (w.url().includes("replay.worker")) console.log("Replay worker ready");
    });
    await page.route("**/*", (route) => {
      const u = route.request().url();
      if (!u.startsWith(url)) return route.abort();
      if (u === url)
        return route.fulfill({
          contentType: "text/html",
          body:
            sheets +
            `<body style="background:#090e14;font:13px system-ui"><main></main>
      <script type="module" src="/pa-entry.js"></script>`,
        });
      const file = output.find((x) => x.fileName === u.slice(url.length));
      if (!file) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({
        contentType: u.endsWith(".css") ? "text/css" : "application/javascript",
        body: file.code ?? file.source,
      });
    });
    await page.goto(url);
    const nav = page.locator(".pa-pro nav button");
    await nav.first().waitFor();
    assert.equal(await nav.count(), 8);
    await nav.nth(2).click();
    await page.locator(".pa-twins svg").first().waitFor();
    await page.getByRole("button", { name: "Doji", exact: true }).click();
    await page.locator(".pa-lab summary").first().click();
    await page.locator('[data-pa-block="2"] .pa-log button').first().click();
    await page.locator('[data-pa-block="3"] .pa-log button').first().click();
    const lab = page.locator('[data-pa-block="6"]');
    await lab.getByText("Bỏ KL", { exact: true }).click();
    await lab
      .getByText(/Thiếu xác nhận KL/)
      .first()
      .waitFor();
    await lab.getByText("Ẩn kết quả").click();
    assert.equal(await lab.locator(".pa-card").count(), 0);
    await lab.getByText("Ẩn kết quả").click();
    await lab.getByText("Cuối", { exact: true }).click();
    await lab.getByText("Bỏ KL", { exact: true }).waitFor();
    await lab.getByText("◀ Trước").click();
    await nav.nth(7).click();
    await page.getByLabel("Kỳ quan sát").selectOption("20");
    // Hồi quy: xoá trống ô trượt giá không được làm sập bảng (trước đây sinh NaN và eventStudy ném lỗi).
    await page.getByLabel(/Trượt giá/).fill("");
    await page.waitForTimeout(250);
    assert.ok((await page.locator('[data-pa-block="7"] .pa-card').count()) > 0, "xoá trống trượt giá làm sập bảng kiểm định");
    await page.getByLabel(/Trượt giá/).fill("12");
    assert.equal(await page.getByLabel(/Trượt giá/).inputValue(), "12");
    await page.getByText("Chỉ KL xác nhận", { exact: true }).click();
    await nav.nth(2).click();
    await page.waitForFunction(() => {
      const r = document.querySelector('[data-pa-block="2"]').getBoundingClientRect();
      return r.top >= 0 && r.top < 140;
    });
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    assert.equal(await nav.nth(2).getAttribute("aria-current"), "location");
    assert.ok(await page.locator(".pa-twins").evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
    await page.locator('[data-testid="pa-dock-pattern"]').first().click();
    await nav.first().click();
    await page.waitForFunction(() => window.scrollY < 20);
    await page.evaluate(() => window.showTicker("FPT"));
    await page.getByText("Price Action · FPT · D").waitFor();
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    assert.equal(
      await page.locator('[data-pa-block="2"] .pa-lab').count(),
      0,
      "old ticker kept its candle selection",
    );
    // Giao diện: chữ nhìn thấy trong bảng ≥ 11px (trừ SVG/canvas), không còn màu nền cứng ở các phần tử mới.
    const small = await page.evaluate(() => {
      const out = [];
      for (const e of document.querySelectorAll(".pa-pro *")) {
        if (e.closest("svg,canvas,[hidden]") || !e.childNodes.length || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        if (!e.getClientRects().length) continue;
        const fs = parseFloat(getComputedStyle(e).fontSize);
        if (fs < 11) out.push(fs + "px · " + e.tagName + "." + String(e.className).slice(0, 40) + " · " + e.textContent.trim().slice(0, 24));
      }
      return out;
    });
    assert.deepEqual(small.slice(0, 6), [], "chữ nhỏ hơn 11px trong bảng Price Action");
    if (process.env.PA_SHOTS) {
      for (const k of [0, 2, 3, 6, 7]) {
        await page.locator('[data-pa-block="' + k + '"]').scrollIntoViewIfNeeded();
        await page.locator('[data-pa-block="' + k + '"]').screenshot({ path: process.env.PA_SHOTS + "/pa-" + width + "-" + "ABCDEFGH"[k] + ".png" });
      }
    }
    assert.deepEqual(errors, []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    console.log("PASS", width);
    await page.close();
  }
} finally {
  await browser?.close();
}
