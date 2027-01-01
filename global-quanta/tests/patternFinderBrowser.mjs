import { scanCatalog } from "../backend/src/market/patternFinder/catalog.js";
import { isSessionDate } from "../backend/src/market/calendar.js";
import { exchangeClosures } from "../backend/src/market/patternFinder/sessions.js";
function fixtureDates(n) {
  const a = [];
  for (let i = 1; a.length < n; i++) {
    const d = new Date(Date.UTC(2025, 0, i)).toISOString().slice(0, 10);
    if (isSessionDate(d) && !exchangeClosures.includes(d)) a.push(d);
  }
  return a;
}
const days = fixtureDates(560);
import assert from "node:assert/strict";
import { build } from "vite";
import { templates, prepare } from "../backend/src/market/patternFinder/engine.js";
import { search, indexMarket } from "../backend/src/market/patternFinder/search.js";
const { chromium } = await import("playwright").catch(
  () => import(process.env.PF_PLAYWRIGHT_PATH ?? "../node_modules/.pa-tools/node_modules/playwright/index.mjs"),
);
const entry = `
import React from "react";
import {createRoot} from "react-dom/client";
import Panel from "/src/components/MainTabs/TaVnIndex/AIPatternFinder/Panel.tsx";
createRoot(document.querySelector("main")).render(React.createElement(Panel,{features:{finderImage:true,finderHistory:true,finderAdvanced:true,finderWatch:true},visible:true,open:(s,h)=>window.opened=h,vision:()=>{}}));`;
const deps = {
  "services/api": 'export const getAccessToken=async()=>"fixture",AUTH_SIGNOUT_EVENT="signedout"',
  "services/marketDataClient":
    'export const fetchMarketJson=(path,_,options)=>path.endsWith("status")?Promise.resolve({templates:' +
    JSON.stringify(templates) +
    "}):window.fail?Promise.reject(Error('Máy chủ bận')):window.scan(path,options.body?JSON.parse(options.body):null)",
  "hooks/useSectorRotation":
    'export const useSectorTaxonomy=()=>null;export const useSectorRrg=()=>({data:{sectors:[{level:2,quadrant:"LEADING",name:"Ngân hàng",constituents:[{ticker:"AAA"}]}]}})',
  "hooks/useStructure": 'export const useStructureSummary=()=>({byTicker:new Map([["AAA",{s3:{st:"S2",dow:"UP"}}]])})',
  "hooks/useWatchlists": 'export const useWatchlists=()=>({active:{name:"Test",tickers:["AAA"]}})',
  "hooks/elite10/useEliteCenter": "export const useEliteDecision=()=>({})",
  EliteHlStrip: "export const eliteStripGroups=()=>({portfolio:[]})",
};
const { output } = await build({
  configFile: false,
  envFile: false,
  logLevel: "error",
  esbuild: { jsx: "automatic" },
  css: { postcss: { plugins: [] } },
  build: { write: false, rollupOptions: { input: "/pf-entry.js", output: { entryFileNames: "pf-entry.js" } } },
  plugins: [
    {
      name: "pf",
      enforce: "pre",
      resolveId(id) {
        if (id === "/pf-entry.js") return id;
        const k = Object.keys(deps).find((s) => id.endsWith("/" + s));
        if (k) return k;
      },
      load(id) {
        return id === "/pf-entry.js" ? entry : deps[id];
      },
    },
  ],
});
const tokens = (await import("node:fs")).readFileSync("src/styles/quanta-ui.css", "utf8");
const ref = prepare(templates.vcp);
const bars = Array.from({ length: 63 }, (_, i) => {
  const close = 100 + 30 * ref.x[Math.round((i * 127) / 62)];
  return {
    date: days[i],
    open: close + Math.sin(i),
    close,
    high: close + 2,
    low: close - 2,
    volume: 100 + i,
  };
});
const universe = ["AAA", "BBB", "CCC", "DDD", "EEE", "FFF"].map((ticker) => ({ ticker, exchange: "HOSE" }));
const idx = indexMarket(
  { universe, seriesOf: new Map(universe.map((u) => [u.ticker, bars])), benchBars: bars },
  bars.at(-1).date,
);
const extended = bars.concat(days.slice(63, 83).map((date) => ({ ...bars.at(-1), date })));
const historical = indexMarket(
  { universe, seriesOf: new Map(universe.map((u) => [u.ticker, extended])), benchBars: extended },
  extended.at(-1).date,
);
const shot = (name, width) => (process.env.PF_SHOTS ?? "tests/node_modules") + "/pf-" + name + "-" + width + ".png";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1440, 390]) {
    const p = await browser.newPage({ viewport: { width, height: 950 } });
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on("pageerror", (e) => {
      console.error(e.message);
      errors.push(e.message);
    });
    let saved = [];
    await p.exposeFunction("scan", (path, q) => {
      if (path.endsWith("catalog")) return scanCatalog(idx, q);
      if (path.endsWith("saved")) {
        if (q?.query) saved = [{ id: "demo", ...q }];
        if (q?.toggle) saved[0].watch = q.enabled;
        return saved;
      }
      return search(q.proOptions && q.where === "history" ? historical : idx, q);
    });
    const url = "http://127.0.0.1:5199/";
    await p.route("**/*", (route) => {
      const u = route.request().url();
      if (!u.startsWith(url)) return route.abort();
      if (u === url)
        return route.fulfill({
          contentType: "text/html",
          body:
            '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><style>' + tokens + 'body{background:#080c13;color:white;font:14px Arial}*{box-sizing:border-box}</style><main></main><script type=module src="/pf-entry.js"></script>' +
            output
              .filter((x) => x.fileName.endsWith(".css"))
              .map((x) => '<link rel=stylesheet href="/' + x.fileName + '">')
              .join(""),
        });
      const item = output.find((x) => url + x.fileName === u);
      return item
        ? route.fulfill({ contentType: item.code ? "text/javascript" : "text/css", body: item.code || item.source })
        : route.abort();
    });
    await p.goto(url);
    const click = (name) => p.getByRole("button", { name, exact: true }).click();
    const tab = (name) => p.getByRole("tab", { name }).click();
    await tab("Mẫu có sẵn");
    await p.locator(".pf-rules button").first().waitFor();
    assert.equal(await p.locator(".pf-rules button").count(), 15);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.screenshot({ path: shot("rules", width), fullPage: true });
    await tab("Tự thiết kế");
    await click("VCP");
    await click("Đảo chiều");
    await click("1T");
    await click("Hoàn tác");
    assert.equal(await p.getByRole("button", { name: "1T", exact: true }).getAttribute("aria-pressed"), "true");
    await click("3T");
    await p.getByText("Lưu, theo dõi và chia sẻ", { exact: true }).click();
    await p.getByPlaceholder("Tên mẫu").fill("Watch");
    await p.getByLabel("Quét lại sau mỗi phiên").check();
    await click("Lưu mẫu");
    await click("Dừng theo dõi");
    await click("Bật theo dõi");
    await click("Mở mẫu");
    await click("Quét mô hình");
    await p.getByText("6 mã khớp", { exact: true }).waitFor();
    assert.equal(await p.locator(".pf-grid article").count(), 6);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await p.locator('[aria-label="Vùng khớp AAA"]').count(), 1);
    await click("Nến & khối lượng");
    assert.equal(await p.locator('[aria-label="Giá và mẫu AAA"]').count(), 1);
    await click("So sánh AAA");
    await click("So sánh BBB");
    await p.getByText(/AAA \/ BBB/).waitFor();
    await click("Trong năm qua");
    await click("Quét mô hình");
    await p.getByText("6 mã khớp", { exact: true }).waitFor();
    await p.getByText("Nâng cao", { exact: true }).click();
    await p.getByLabel("Thêm vòng quay ngành và dải 20 phiên").check();
    await p.getByText(/Bạn đã đổi mẫu hoặc điều kiện/).waitFor();
    assert.equal(await p.locator(".pf-stale article").count(), 6); // kết quả cũ còn đó, chỉ mờ đi
    await p.getByLabel("Quét cả mẫu ngắn và dài hơn 25%").check();
    await click("Quét mô hình");
    await p
      .getByText(/Ngành Ngân hàng · /)
      .first()
      .waitFor();
    await p
      .getByText(/Thuận khung ngày/)
      .first()
      .waitFor();
    await p
      .getByText(/hơn VN-Index/)
      .first()
      .waitFor();
    await p.getByRole("button", { name: /Xem biểu đồ/ }).first().click();
    assert.equal(await p.evaluate(() => window.opened.fan), undefined); // mẫu đã kết thúc: không vẽ dải từ giá hôm nay
    await p.getByText("Xem căn cứ").first().click();
    assert.ok(!/UNKNOWN|PASS|FAIL|MAE|MFE|P25|COILING|pf-\d/.test(await p.locator("main").innerText()), "còn mã kỹ thuật trên màn hình");
    await p.screenshot({ path: shot("history", width), fullPage: true });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await click("Đang hình thành");
    await p.getByLabel("Chấm điểm nén sớm").check();
    await click("Quét mô hình");
    await p
      .getByText(/Nén (chặt )?\d+\/100/)
      .first()
      .waitFor();
    await p
      .getByText(/Khối lượng khớp/)
      .first()
      .waitFor();
    const slider = p.getByLabel("Trọng số khối lượng");
    await slider.fill("60");
    await p.getByText("Trọng số khối lượng 60%").waitFor();
    await p.evaluate(() => (window.fail = true));
    await click("Quét mô hình");
    await p.locator(".pf-action [role=alert]").waitFor(); // lỗi hiện ngay trên nút quét
    await p.evaluate(() => (window.fail = false));
    await tab("Mẫu có sẵn");
    await p.getByLabel("Hiện vòng quay ngành").check();
    await p.getByLabel("Hiện vòng quay ngành").uncheck();
    await tab("Tự thiết kế");
    await p.getByText(/^Nâng cao/).click();
    assert.equal(await slider.inputValue(), "60");
    assert.ok(await p.getByLabel("Chấm điểm nén sớm").isChecked());
    assert.ok(await p.getByLabel("Quét cả mẫu ngắn và dài hơn 25%").isChecked());
    await p.getByLabel("Thêm vòng quay ngành và dải 20 phiên").uncheck();
    const before = await p.locator(".pf-pad polyline").last().getAttribute("points");
    await p.locator(".pf-pad").focus();
    await p.keyboard.press("ArrowRight");
    await p.keyboard.press("ArrowUp");
    assert.notEqual(await p.locator(".pf-pad polyline").last().getAttribute("points"), before);
    if (width < 800) {
      const small = await p.evaluate(() => [...document.querySelectorAll(".pf button, .pf select")].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 40).map((b) => b.textContent));
      assert.deepEqual(small, []);
    }
    const png = await p.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 400;
      c.height = 180;
      const g = c.getContext("2d");
      g.fillStyle = "#00cc77";
      for (let i = 0; i < 18; i++) g.fillRect(6 + i * 22, 125 - 5 * i, 12, 22);
      return c.toDataURL().split(",")[1];
    });
    await p
      .locator("input[type=file]")
      .setInputFiles({ name: "chart.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
    await click("Trích xuất đường giá");
    const confirm = p.getByRole("button", { name: "Xác nhận và dùng mẫu" });
    await confirm.waitFor();
    assert.ok(await confirm.isDisabled());
    await p.getByLabel("Đã kiểm tra đường giá").check();
    await confirm.click();
    await p.locator(".pf-pad").waitFor();
    assert.deepEqual(errors, []);
    console.log("OK", width);
    await p.close();
  }
} finally {
  await browser.close();
}
