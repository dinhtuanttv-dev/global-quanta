import { build } from "vite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const tokens = readFileSync("src/styles/quanta-ui.css", "utf8");
const { chromium } = await import("playwright").catch(
  () => import(process.env.PF_PLAYWRIGHT_PATH ?? "../node_modules/.pa-tools/node_modules/playwright/index.mjs"),
);
export async function renderPanel(app, gateway = "") {
  const entry = `
 import React from "react";
 import {createRoot} from "react-dom/client";
 import Panel from "/src/components/MainTabs/TaVnIndex/AIPatternFinder/Panel.tsx";
 createRoot(document.querySelector("main")).render(React.createElement(Panel,{features:{finderImage:true,finderHistory:true,finderAdvanced:true,finderWatch:true},visible:true,open:(s,h)=>window.selected={s,h},vision:()=>{}}));`;
  const deps = {
    "services/api": 'export const getAccessToken=()=>window.localSession(),AUTH_SIGNOUT_EVENT="signedout"',
    "config/marketGateway":
      "export const getMarketGateway=()=>({enabled:true,baseUrl:'" + gateway + "'||location.origin});export const resolveMarketGatewayConfig=getMarketGateway",
    "hooks/useWatchlists": 'export const useWatchlists=()=>({active:{name:"P3",tickers:["FPT","MBB"]}})',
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
  const styles = output
    .filter((x) => x.fileName.endsWith(".css"))
    .map((x) => '<link rel="stylesheet" href="/' + x.fileName + '">')
    .join("");
  app.get("/", (_, res) =>
    res
      .type("html")
      .send(
        "<!doctype html><meta charset=utf-8><style>" + tokens + "body{background:#080c13;color:white;font:14px Arial}*{box-sizing:border-box}</style>" +
          styles +
          '<main></main><script type=module src="/pf-entry.js"></script>',
      ),
  );
  for (const item of output)
    app.get("/" + item.fileName, (_, res) => res.type(item.code ? "js" : "css").send(item.code || item.source));
}
export async function runBrowser(app, origin, owner, day, hits, lib, name) {
  await renderPanel(app);
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (const width of [1440, 390]) {
      const p = await browser.newPage({ viewport: { width, height: 950 } });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.setDefaultTimeout(12000);
      await p.route("**/*", (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
      await p.exposeFunction("localSession", () => owner);
      await p.goto(origin);
      const click = (name) => p.getByRole("button", { name, exact: true }).click();
      const tab = (name) => p.getByRole("tab", { name }).click();
      await tab("Mẫu có sẵn");
      await p.locator(".pf-rules button").first().waitFor();
      const cards = p.locator(".pf-rules button");
      assert.equal(await cards.count(), 15);
      for (let i = 0; i < 15; i++)
        assert.equal(await cards.nth(i).locator(".pf-row .pf-num").innerText(), lib.groups[i].rows.filter((x) => x.value20 >= 5e9).length + " mã");
      if (process.argv.includes("--evidence") && width === 1440)
        await p.screenshot({ path: "docs/PF-01-rules-" + day + ".png", fullPage: true });
      const i = lib.groups.findIndex((g) => g.rows.some((x) => x.value20 >= 5e9));
      assert.ok(i >= 0);
      await cards.nth(i).click();
      await p.getByText(lib.groups[i].rows.find((x) => x.value20 >= 5e9).symbol, { exact: true }).first().waitFor();
      await p.locator("article button").first().click();
      assert.equal((await p.evaluate(() => window.selected)).h.end, day);
      await tab("Tự thiết kế");
      await click(
        {
          vcp: "VCP",
          up: "Xu hướng tăng",
          down: "Xu hướng giảm",
          breakout: "Phá vỡ",
          double: "Hai đáy",
          recovery: "Hồi chữ V",
          round: "Đáy tròn",
          flag: "Cờ tăng",
          shoulders: "Vai đầu vai",
          cup: "Cốc tay cầm",
        }[name],
      );
      await click("Quét mô hình");
      await p.getByText(hits[name] + " mã khớp", { exact: true }).waitFor();
      await p
        .getByText("Phiên " + day.split("-").reverse().join("/"), { exact: false })
        .first()
        .waitFor();
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (process.argv.includes("--evidence"))
        await p.screenshot({ path: "docs/PF-01-market-" + day + "-" + width + ".png", fullPage: true });
      await click("Nến & khối lượng");
      await p.locator('[aria-label^="Giá và mẫu"]').first().waitFor();
      assert.ok((await p.locator(".pf-grid article").count()) > 0);
      assert.deepEqual(errors, []);
      console.log("BROWSER", width, "OK", day);
      await p.close();
    }
  } finally {
    await browser.close();
  }
}
