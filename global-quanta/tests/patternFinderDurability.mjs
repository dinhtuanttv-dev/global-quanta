import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { mkdir, copyFile, writeFile } from "node:fs/promises";
import { randomUUID, createHash } from "node:crypto";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import path from "node:path";
const [capture, preview, origin] = process.argv.slice(2);
assert.match(capture, /^tests\/node_modules\/pf-stage-\d+$/);
assert.match(preview, /^tests\/node_modules\/pf-preview-\d+$/);
assert.match(origin, /^https:\/\/dinhtuan-[a-z0-9]+-dinhtuanttv-devs-projects\.vercel\.app$/);
const base = "https://pf-acceptance-staging.up.railway.app";
const cwd = path.resolve("tests/node_modules/pf-cloud-" + Date.now());
const passwords = [randomUUID() + "Aa7!", randomUUID() + "Aa7!"];
const runId = randomUUID();
const expires = Date.now() + 25 * 60000;
await mkdir(cwd);
for (const n of ["market.gz", "railway.json", "package.json"]) await copyFile(capture + "/" + n, cwd + "/" + n);
await writeFile(
  cwd + "/run.json",
  JSON.stringify({
    origin,
    runId,
    expires,
    digests: passwords.map((p) => createHash("sha256").update(p).digest("hex")),
  }),
);
await build({
  entryPoints: {
    runner: "tests/patternFinderPersistent.mjs",
    worker: "backend/src/market/patternFinder/worker.js",
  },
  outdir: cwd,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  banner: {
    js: 'import {createRequire as nodeRequire} from "node:module";const require=nodeRequire(import.meta.url);',
  },
});
await writeFile(
  cwd + "/Dockerfile",
  `FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json runner.js worker.js market.gz run.json ./
CMD ["sh","-c","chown node:node /data && exec su -s /bin/sh node -c 'node runner.js'"]
`,
);
function rail(action) {
  const args =
    "-p fa664c46-42f8-4a81-8edb-330d0b1ee55c -e 99064fef-a937-4b95-bacf-85be449b0622 -s 0623f4af-a22d-4dc4-9121-01c736080f91";
  const cmd =
    action === "restart"
      ? "railway.cmd restart " + args + " --yes --json"
      : "railway.cmd up . --path-as-root --no-gitignore " + args + " --detach --json";
  const out = execFileSync("powershell.exe", ["-NoProfile", "-Command", cmd], {
    cwd,
    encoding: "utf8",
    timeout: 120000,
  });
  console.log(action, out.match(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/g)?.slice(-2));
}
async function ready(old) {
  for (let n = 0; n < 65; n++) {
    try {
      const r = await fetch(base + "/ready", { signal: AbortSignal.timeout(5000) });
      if (r.ok) {
        const body = await r.json();
        if (body.runId === runId && body.boot && body.boot !== old) return body;
      }
    } catch {}
    await delay(3000);
  }
  throw Error("Gateway timeout");
}
rail("deploy");
const first = await ready();
console.log("BOOT", first);
const { check } = await import("./patternFinderCloudUI.mjs");
const run = (row) => check({ base, origin, preview, passwords, row });
const row = await run();
const result = await ready();
console.log("SAVED", row.id, result);
rail("restart");
const second = await ready(first.boot);
console.log("NEW BOOT", second);
await run(row);
console.log("PASS persistence", row.id, await ready());
assert.ok(result.live > 0 && result.failed === 0, "Secondary source incomplete");
