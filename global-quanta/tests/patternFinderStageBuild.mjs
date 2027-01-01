// Build only the isolated one-shot acceptance job, never the production server.
import { build } from "esbuild";
import { readFile, mkdir, writeFile, readdir } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";
const file = process.argv[2];
assert.match(file, /^tests\/pf-market-2026-12-30-\d+\.log$/);
const root = "tests/node_modules/pf-stage-" + Date.now();
await mkdir(root, { recursive: true });
const conf = {
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  banner: {
    js: 'import {createRequire as nodeRequire} from "node:module";const require=nodeRequire(import.meta.url);',
  },
};
const entry = (await readFile("tests/patternFinderMarket.mjs", "utf8"))
  .replace(/const express = createRequire.*;/, 'import express from "./backend/node_modules/express/index.js";')
  .replace(/if\s*\(process.argv.includes\("--(?:browser|full-app)"\)\)\s*\{[\s\S]*?\n  \}/g, "");
assert.ok(!entry.includes("patternFinderMarketUI") && !entry.includes("patternFinderFullApp"));
await build({
  ...conf,
  stdin: { contents: entry, resolveDir: process.cwd() + "/tests", sourcefile: "market.mjs" },
  alias: { express: process.cwd() + "/backend/node_modules/express/index.js" },
  plugins: [
    {
      name: "isolated-http",
      setup(b) {
        b.onResolve({ filter: /^\.\/backend\/node_modules\/express\/index.js$/ }, () => ({
          path: process.cwd() + "/backend/node_modules/express/index.js",
        }));
      },
    },
  ],
  outfile: root + "/runner.mjs",
});
await build({ ...conf, entryPoints: ["backend/src/market/patternFinder/worker.js"], outfile: root + "/worker.js" });
const out = (name, value) => writeFile(root + "/" + name, value, { flag: "wx" });
await out("package.json", JSON.stringify({ type: "module", private: true }));
await out(
  "railway.json",
  JSON.stringify({
    build: { builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    deploy: { restartPolicyType: "NEVER" },
  }),
);
await out(
  "Dockerfile",
  `FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json worker.js runner.mjs ./
COPY market.gz controls.gz ./tests/
RUN node --input-type=module -e "import fs from 'node:fs';import {gunzipSync} from 'node:zlib';for(const [name,file] of [['market','pf-market-2026-12-30-1'],['controls','pf-controls-2026-12-30']])fs.writeFileSync('tests/'+file+'.log',gunzipSync(fs.readFileSync('tests/'+name+'.gz')))"
USER node
CMD ["node","runner.mjs","tests/pf-market-2026-12-30-1.log"]
`,
);
const lines = (await readFile(file, "utf8")).trim().split("\n").map(JSON.parse);
const header = lines.shift(),
  end = lines.pop();
const pick = (row, keys) => Object.fromEntries(keys.split(" ").map((k) => [k, row[k]]));
assert.equal(header.day, "2026-12-30");
assert.equal(header.universe.length, 252);
assert.equal(end.errors, 0);
const safe = [
  { day: header.day, universe: header.universe.map((u) => pick(u, "ticker exchange")) },
  ...lines.map((r) => ({
    ...pick(r, "ticker basis source asOf stale warnings repairs"),
    bars: r.bars.map((b) => pick(b, "date open high low close volume value partial")),
  })),
  {
    finished: end.finished,
    errors: end.errors,
    controls: end.controls.map((c) => pick(c, "ticker date close volume")),
  },
];
await out("market.gz", gzipSync(safe.map((x) => JSON.stringify(x)).join("\n")));
const { before, after, checks } = JSON.parse(await readFile("tests/pf-controls-2026-12-30.log", "utf8"));
const floors = (a) => a.map((x) => pick(x, "code floor"));
await out(
  "controls.gz",
  gzipSync(
    JSON.stringify({
      before: floors(before),
      after: floors(after),
      checks: checks.map((x) => ({
        code: x.code,
        other: x.other.map((r) => pick(r, "code date floor adOpen adHigh adLow adClose nmVolume nmValue")),
      })),
    }),
  ),
);
assert.deepEqual((await readdir(root)).sort(), [
  "Dockerfile",
  "controls.gz",
  "market.gz",
  "package.json",
  "railway.json",
  "runner.mjs",
  "worker.js",
]);
console.log(root);
