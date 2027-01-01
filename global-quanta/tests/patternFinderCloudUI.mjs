import { execFileSync } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
const { chromium } = await import(process.env.PF_PLAYWRIGHT_PATH ?? "playwright");
export async function check({ base, origin, preview, passwords, row }) {
  const files = new Map();
  const root = preview + "/.vercel/output/static";
  assert.match(origin, /^https:\/\/dinhtuan-[a-z0-9]+-dinhtuanttv-devs-projects\.vercel\.app$/);
  for (const file of await readdir(root, { recursive: true })) {
    if (!/^(index\.html|pf-entry\.js|assets[\\/]pf-entry-[\w-]+\.css)$/.test(file)) continue;
    const url = file === "index.html" ? "/" : "/" + file.replaceAll("\\", "/");
    const dst = "download-" + file.split(/[\\/]/).at(-1);
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        "vercel.cmd curl " +
          url +
          " --deployment " +
          origin +
          " -- --silent --fail --output " +
          dst +
          "; exit $LASTEXITCODE",
      ],
      { cwd: preview, stdio: "ignore", timeout: 45000 },
    );
    const data = await readFile(preview + "/" + dst);
    const expected = await readFile(root + "/" + file);
    const extra = data.subarray(expected.length).toString();
    assert.ok(
      data.subarray(0, expected.length).equals(expected) &&
        (!extra || (url === "/" && extra.includes("vercel.live") && extra.includes("feedback"))),
      "preview bytes " + url,
    );
    files.set(url, data);
  }
  assert.equal(files.size, 3);
  console.log("PREVIEW 3/3");
  const endpoint = base + "/api/market/pattern-finder/";
  assert.equal((await fetch(endpoint + "saved")).status, 401);
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  let saved;
  try {
    for (const [i, password] of passwords.entries()) {
      const login = await fetch(base + "/session", {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      assert.equal(login.status, 200, "login " + login.status);
      const { access } = await login.json();
      const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
      p.setDefaultTimeout(20000);
      await p.route("**/*", (route) => {
        const u = new URL(route.request().url());
        if (u.origin === base) return route.continue();
        if (u.origin !== origin || !files.has(u.pathname)) return route.abort();
        return route.fulfill({
          body: files.get(u.pathname),
          contentType:
            u.pathname === "/"
              ? "text/html; charset=utf-8"
              : u.pathname.endsWith("css")
                ? "text/css"
                : "application/javascript",
        });
      });
      await p.exposeFunction("localSession", () => access);
      p.on("response", (r) => {
        if (r.url().startsWith(endpoint))
          console.log(i, r.request().method(), r.url().split("/").at(-1), r.status());
      });
      p.on("pageerror", (e) => console.log("page", e.name));
      await p.goto(origin);
      const click = (name) => p.getByRole("button", { name, exact: true }).click();
      const tab = (name) => p.getByRole("tab", { name }).click();
      const response = (part, method = "GET") =>
        p.waitForResponse((r) => r.url() === endpoint + part && r.request().method() === method, {
          timeout: 55000,
        });
      if (i === 0 && !row) {
        await tab("Tự thiết kế");
        await click("Hồi chữ V");
        const [scan] = await Promise.all([response("search", "POST"), click("Quét mô hình")]);
        assert.ok(scan.ok());
        const r = await scan.json();
        console.log("SCAN", r.asOf, r.scanned, r.total, r.recovery);
        assert.equal(r.asOf, "2026-12-30");
        assert.ok(r.total > 0);
        assert.equal(r.scanned, 244); // TIN 19/11 chỉ khớp 12 cổ phiếu: lô lẻ, không tạo nến
        assert.ok(r.version === "pf-3.0" && r.rows.every((x) => x.end === r.asOf));
        assert.equal(r.recovery.unavailable, 0);
        await p.getByText(r.total + " mã khớp", { exact: true }).waitFor();
        await p.locator("summary").filter({ hasText: "Lưu, theo dõi" }).click();
        await p.getByPlaceholder("Tên mẫu").fill("PF-P3-Railway");
        await p.getByText("Quét lại sau mỗi phiên", { exact: false }).first().click();
        const [post] = await Promise.all([response("saved", "POST"), click("Lưu mẫu")]);
        assert.ok(post.ok());
        saved = (await post.json())[0];
        assert.ok(saved.id && saved.watch && saved.query.preset === "recovery");
      } else {
        const [res] = await Promise.all([response("saved"), tab("Đã lưu")]);
        assert.ok(res.ok());
        const list = await res.json();
        if (i === 1) assert.deepEqual(list, []);
        else
          assert.deepEqual(
            list.find((x) => x.id === row.id),
            row,
          );
      }
      if (i === 0) await p.getByText("PF-P3-Railway", { exact: true }).first().waitFor();
      await p.close();
    }
    console.log("ISOLATED", row ? "after" : "before");
    return saved;
  } finally {
    await browser.close();
  }
}
