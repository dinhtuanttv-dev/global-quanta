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
    let x=100, seed=window.SEED??7
    const bars=Array.from({length:4200},(_,i)=>{
      const date=new Date(Date.UTC(2010,0,1+i))
      if(date.getUTCDay()===6 || date.getUTCDay()===0)return null
      const open=x
      seed=seed*16807%2147483647;x*=1+(seed/2147483647-.48)*.05
      return {open,close:x,low:Math.min(x,open)*.99,high:Math.max(x,open)*1.01,volume:5000,date:date.toISOString().slice(0,10)}
    }).filter(Boolean)
    createRoot(document.getElementById("app")).render(<Panel study ticker="SIM" bars={bars}/>)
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
    // Hạt 11: v5 chỉ cho cách đếm có sóng 2 là sóng vận động -> phải nêu lý do và không cho khóa.
    for (const [width, seed] of [[1440, 7], [390, 7], [1440, 11]]) {
      const p = await browser.newPage({ viewport: { width, height: 980 }, hasTouch: width < 600 });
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
      await p.evaluate((v) => { window.SEED = v; }, seed);
      for (const f of result.outputFiles) if (f.path.endsWith(".js")) await p.addScriptTag({ content: f.text });
      await p.getByTestId("ew5-tab-study").click();
      const study = p.getByTestId("ew51-study");
      await study.waitFor();
      const click = (name) => study.getByRole("button", { name, exact: true }).click();
      const tab = (name) => study.getByRole("tab", { name, exact: true }).click();
      const valid = async () => {
        assert.ok(await study.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
        assert.doesNotMatch(await study.innerHTML(), /NaN|Infinity/);
      };
      await valid();
      if (seed === 7 && process.argv.includes("--capture"))
        await study.screenshot({ path: path.join("docs", "elliott-pro-v5-wave-school", "study-" + width + ".png") });
      if (seed === 11) {
        await study.locator("aside").getByText("Sai luật", { exact: true }).waitFor();
        await tab("Nhật ký");
        await study.getByLabel("Ngưỡng").fill("110");
        await study.getByLabel("Lý do").fill("Không được lưu");
        assert.ok(await study.getByRole("button", { name: "Khóa bản mới", exact: true }).isDisabled());
        assert.deepEqual(errors, []);
        console.log("OK chặn cách đếm sai luật");
        await p.close();
        continue;
      }
      await click("Ngày");
      await click("Tuần");
      await click("Tháng");
      await click("Lùi kỳ");
      await click("Tiến kỳ");
      // Chọn hai neo ngay trên biểu đồ: chuột ở máy tính, chạm ở điện thoại.
      const anchors = async () => [await study.getByLabel("Neo A").inputValue(), await study.getByLabel("Neo B").inputValue()];
      const before = await anchors();
      await click("Chọn trên biểu đồ");
      const svg = study.getByRole("group", { name: /^Nến lịch sử/ });
      for (const f of [0.3, 0.6]) {
        const box = await svg.boundingBox();
        const position = { x: box.width * f, y: box.height / 2 };
        await (width < 600 ? svg.tap({ position }) : svg.click({ position }));
      }
      const after = await anchors();
      assert.notDeepEqual(after, before);
      assert.ok(after[0] < after[1], after.join());
      await tab("Kiểm luật");
      await tab("Kênh & vùng giá");
      await study.getByLabel("Dưới", { exact: true }).fill("100");
      await study.getByLabel("Trên", { exact: true }).fill("110");
      await study.getByText(/^Khóa vùng tại/).click();
      await tab("Phản chứng");
      await study.getByLabel("Trong kênh").check();
      await click("Khôi phục");
      await tab("Nhật ký");
      // Cách đếm sai luật thì không khóa được; tìm địa chỉ sóng còn đúng luật.
      const lock = study.getByRole("button", { name: "Khóa bản mới", exact: true });
      const options = (label) => study.getByLabel(label).locator("option").evaluateAll((o) => o.map((x) => x.value));
      search: for (const c of await options("Cách đếm nghiên cứu")) {
        await study.getByLabel("Cách đếm nghiên cứu").selectOption(c);
        for (const v of await options("Địa chỉ sóng")) {
          await study.getByLabel("Địa chỉ sóng").selectOption(v);
          if (await lock.isEnabled()) break search;
        }
      }
      await study.getByLabel("Ngưỡng").fill("110");
      await study.getByLabel("Lý do").fill("Bản nghiên cứu thử");
      await lock.click();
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
