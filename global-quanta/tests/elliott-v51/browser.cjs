// Smoke test the actual v5 + study component with an offline deterministic daily feed.
const { chromium } = require("../../node_modules/.pa-tools/node_modules/playwright");
const { build } = require("esbuild");
const assert = require("node:assert/strict");
const path = require("node:path");
(async () => {
  const result = await build({
    stdin: {
      contents: `
    import {createRoot} from "react-dom/client"
    import Panel from "./src/components/MainTabs/TaVnIndex/ElliottMapPanel"
    let x=100, seed=11
    const bars=Array.from({length:4200},(_,i)=>{
      const date=new Date(Date.UTC(2010,0,1+i))
      if(date.getUTCDay()===6 || date.getUTCDay()===0)return null
      const open=x
      seed=seed*16807%2147483647;x*=1+(seed/2147483647-.48)*.05
      return {open,close:x,low:Math.min(x,open)*.99,high:Math.max(x,open)*1.01,volume:5000,date:date.toISOString().slice(0,10)}
    }).filter(Boolean)
    createRoot(document.getElementById("app")).render(<Panel ticker="SIM" bars={bars}/>)
  `,
      loader: "tsx",
      resolveDir: process.cwd(),
    },
    jsx: "automatic",
    define: { "import.meta.env": '{ "VITE_MARKET_GATEWAY_ENABLED": "false" }', "process.env.NODE_ENV": '"production"' },
    bundle: true,
    write: false,
    outdir: "test-memory",
    logLevel: "error",
  });
  const browser = await chromium.launch();
  try {
    for (const width of [1440, 390]) {
      const p = await browser.newPage({ viewport: { width, height: 980 } });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.setDefaultTimeout(4000);
      await p.route("**/*", (route) =>
        route.request().url() === "http://localhost/"
          ? route.fulfill({
              contentType: "text/html",
              body: '<body style="background:#090f17;color:#dae6ef;font:14px Arial"><div id="app"></div></body>',
            })
          : route.abort(),
      );
      await p.goto("http://localhost/");
      for (const f of result.outputFiles) if (f.path.endsWith(".css")) await p.addStyleTag({ content: f.text });
      for (const f of result.outputFiles) if (f.path.endsWith(".js")) await p.addScriptTag({ content: f.text });
      await p.getByTestId("ew5-tab-study").click();
      const study = p.getByTestId("ew51-study");
      await study.waitFor();
      const click = (name) => study.getByRole("button", { name, exact: true }).click();
      const valid = async () => {
        assert.ok(await study.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
        assert.doesNotMatch(await study.innerHTML(), /NaN|Infinity/);
      };
      await valid();
      if (process.argv.includes("--capture"))
        await study.screenshot({ path: path.join("docs", "elliott-pro-v5-wave-school", "study-" + width + ".png") });
      await click("Ngày");
      await click("Tuần");
      await click("Tháng");
      await click("Lùi kỳ");
      await click("Tiến kỳ");
      await click("Kiểm luật");
      await click("Kênh & vùng giá");
      await study.getByLabel("Dưới", { exact: true }).fill("100");
      await study.getByLabel("Trên", { exact: true }).fill("110");
      await study.getByText(/^Khóa vùng tại/).click();
      await click("Phản chứng");
      await study.getByLabel("Trong kênh").check();
      await click("Khôi phục");
      await click("Nhật ký");
      await study.getByLabel("Ngưỡng").fill("110");
      await study.getByLabel("Lý do").fill("Bản nghiên cứu thử");
      await click("Khóa bản mới");
      await study.getByText(/Bản nghiên cứu thử/).waitFor();
      await valid();
      await p.getByTestId("ew5-tab-lib").click();
      await p.getByTestId("ew5-tree").waitFor();
      assert.deepEqual(errors, []);
      console.log("OK", width);
      await p.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
