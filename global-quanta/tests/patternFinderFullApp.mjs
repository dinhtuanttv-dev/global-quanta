import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const { chromium } = await import(process.env.PF_PLAYWRIGHT_PATH ?? "playwright");
const base = "https://gateway-production-1da0.up.railway.app/api/market/";
async function publicData(path) {
  const r = await fetch(base + path, { redirect: "error", signal: AbortSignal.timeout(20000) });
  assert.equal(r.status, 200);
  return await r.json();
}
export async function fullApp({ app, origin, express, features, auth, day, bench, seriesOf }) {
  const dir = process.argv[process.argv.indexOf("--full-app") + 1];
  assert.match(dir, /^tests\/node_modules\/pf-app-\d+$/);
  const [rrg, structure, taxonomy] = await Promise.all(
    ["sectors/rrg", "structure-summary", "sectors/taxonomy"].map(publicData),
  );
  console.log(
    "LIVE",
    rrg.closedThrough,
    rrg.sectors.length,
    structure.asOf,
    structure.rows.length,
    Object.keys(taxonomy.symbols).length,
  );
  const topbar = await publicData("topbar");
  app.get("/api/market/topbar", (_, res) => res.json(topbar));
  const email = "chart-test@example.org",
    password = randomUUID() + "Aa9!";
  await auth.createUser({ email, password });
  app.post("/api/auth/login", async (req, res) => {
    try {
      res.json(await auth.login({ email: req.body.email, password: req.body.password, ip: req.ip }));
    } catch {
      res.sendStatus(401);
    }
  });
  for (const [k, v] of Object.entries({
    features,
    "sectors/rrg": rrg,
    "structure-summary": structure,
    "sectors/taxonomy": taxonomy,
  }))
    app.get("/api/market/" + k, (_, res) => res.json(v));
  app.get("/api/market/ta-series", (req, res) => {
    const t = req.query.ticker,
      bars = t === "VNINDEX" ? bench.bars : seriesOf.get(t);
    if (!bars) return res.sendStatus(404);
    res.json({
      ticker: t,
      bars,
      priceBasis: t === "VNINDEX" ? "INDEX_POINTS" : "ADJUSTED_CUMULATIVE",
      provenance: { asOf: day, source: "SSI_FC_V2" },
    });
  });
  app.use("/api", (_, res) => res.status(404).json({ error: "outside acceptance scope" }));
  app.use(express.static(dir));
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const mobile = process.argv.includes("--phone"),
    suffix = mobile ? "-mobile" : "";
  const p = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1680, height: 1320 },
  });
  try {
    p.setDefaultTimeout(9000);
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.name);
      console.log("PAGE", e.message.slice(0, 120));
    });
    p.on("response", (r) => {
      if (/pattern-finder|sectors\/rrg|structure-summary|ta-series|auth\/login/.test(r.url()))
        console.log(r.status(), new URL(r.url()).pathname);
    });
    await p.route("**/*", (r) => (new URL(r.request().url()).origin === origin ? r.continue() : r.abort()));
    await p.goto(origin + "/?tab=phan-tich-ky-thuat");
    await p.locator("#login-email").fill(email);
    await p.locator("#login-password").fill(password);
    await p.locator("button[type=submit]").click();
    const click = (name) => p.getByRole("button", { name, exact: true }).click();
    await p
      .locator("button")
      .filter({ hasText: /Bộ Lọc/ })
      .first()
      .click();
    await p.locator('[data-subtab="pattern-finder"]').click();
    await click("Cốc tay cầm");
    await p.getByText("Nâng cao", { exact: true }).click();
    await p.getByLabel("Thêm vòng quay ngành và dải 20 phiên").check();
    await p.getByLabel("Quét cả mẫu ngắn và dài hơn 25%").check();
    const [resp] = await Promise.all([
      p.waitForResponse((r) => r.url().endsWith("/pattern-finder/search")),
      click("Quét mô hình"),
    ]);
    const scan = await resp.json();
    console.log("HITS", scan.total, scan.rows[0]?.fan?.count, scan.rows.map((x) => x.symbol).join(","));
    assert.ok(scan.total > 0 && scan.rows.every((x) => x.end === day && x.fan.horizons.length === 20));
    const cards = p.locator(".pf-grid article");
    await cards.first().waitFor();
    await p.getByTestId("pf-sector").filter({ hasNotText: "chưa có" }).first().waitFor();
    const labels = { LEADING: "Dẫn dắt", IMPROVING: "Cải thiện", WEAKENING: "Suy yếu", LAGGING: "Tụt hậu" };
    let selected,
      checked = 0;
    const seen = new Set();
    for (let page = 0; page < Math.ceil(scan.rows.length / 6); page++) {
      if (page) await click("Sau ›");
      for (const card of await cards.all()) {
        const symbol = await card.locator("strong").first().innerText();
        assert.ok(!seen.has(symbol));
        seen.add(symbol);
        const sector = rrg.sectors.find((s) => s.level === 2 && s.code === taxonomy.symbols[symbol]?.l2);
        if (!sector) {
          console.log("RRG missing", symbol);
          continue;
        }
        const body = await card.innerText();
        assert.ok(body.includes(labels[sector.quadrant]));
        assert.ok(body.includes(sector.name));
        checked++;
        if (!selected) selected = { symbol, sector, card };
      }
    }
    assert.equal(seen.size, scan.rows.length);
    for (let page = 1; page < Math.ceil(scan.rows.length / 6); page++) await click("‹ Trước");
    console.log("RRG verified", checked, seen.size);
    assert.ok(selected && checked === seen.size);
    const { card, symbol, sector } = selected;
    console.log("RRG", symbol, sector.name, sector.quadrant);
    await card.scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
    await p.screenshot({ path: "docs/PF-v3-rrg" + suffix + ".png" });
    await card.getByRole("button", { name: /Xem biểu đồ \+ dải 20 phiên/ }).click();
    const chip = p.getByTestId("highlight-chip");
    await chip.getByTestId("pf-fan").waitFor();
    await p.mouse.move(18, 130);
    await p.waitForTimeout(1600);
    if (mobile) {
      await chip.evaluate(el => {el.style.scrollMarginTop = "72px"; el.scrollIntoView({block:"start",behavior:"instant"});el.style.removeProperty("scroll-margin-top");});
      await p.waitForTimeout(400);
    }
    await p.screenshot({ path: "docs/PF-v3-fan" + suffix + ".png" });
    const chipRect = await chip.boundingBox(),
      plot = await p.locator(".ws-canvas:visible").first().boundingBox();
    assert.ok(chipRect.y + chipRect.height <= plot.y + 1, "Fan controls cover candles");
    await click("Phóng dải");
    await p.mouse.move(18, 130);
    await p.waitForTimeout(600);
    await p.screenshot({ path: "docs/PF-v3-fan-zoom" + suffix + ".png" });
    const fanPixels = () =>
      p.evaluate(() => {
        let max = 0;
        for (const c of document.querySelectorAll("canvas")) {
          if (c.clientWidth < 260 || !c.clientHeight) continue;
          const ctx = c.getContext("2d");
          if (!ctx) continue;
          const data = ctx.getImageData(0, 0, c.width, c.height).data;
          let count = 0;
          for (let i = 0; i < data.length; i += 4)
            if (data[i] === 203 && data[i + 1] === 213 && data[i + 2] === 225 && data[i + 3] > 150) count++;
          max = Math.max(max, count);
        }
        return max;
      });
    const drawn = await fanPixels();
    console.log("CHART", drawn, await chip.innerText());
    assert.ok(drawn > 5);
    await click("Xem cả mẫu");
    await p.waitForTimeout(500);
    await click("Bỏ khoanh vùng");
    await chip.waitFor({ state: "hidden" });
    await p.waitForTimeout(400);
    const cleared = await fanPixels();
    console.log("CHART cleared", cleared);
    assert.ok(cleared < drawn);
    // Nút trên biểu đồ: quét luôn, không phải bấm thêm.
    const [similar] = await Promise.all([
      p.waitForResponse((r) => r.url().endsWith("/pattern-finder/search")),
      p.getByTestId("pf-similar").click(),
    ]);
    assert.equal(similar.status(), 200);
    await p.locator(".pf-output h3").first().waitFor();
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.waitForTimeout(300);
    await p.screenshot({ path: "docs/PF-v3-similar" + suffix + ".png" });
    assert.deepEqual(errors, []);
  } catch (e) {
    console.log("UI", (await p.locator("body").innerText()).slice(0, 470));
    await p.screenshot({ path: dir + "/diagnostic" + suffix + ".png" });
    throw e;
  } finally {
    await browser.close();
  }
}
