import { renderPanel } from "./patternFinderMarketUI.mjs";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const root = process.argv[2];
assert.match(root, /^tests\/node_modules\/pf-preview-\d+$/);
const out = root + "/.vercel/output";
await mkdir(out + "/static/assets", { recursive: true });
await mkdir(root + "/global-quanta", { recursive: true });
await writeFile(out + "/config.json", JSON.stringify({ version: 3 }));
const writes = [];
await renderPanel(
  {
    get(path, fn) {
      assert.match(path, /^\/[a-zA-Z0-9_./-]*$/);
      assert.ok(!path.includes(".."));
      fn(null, {
        type() {
          return this;
        },
        send(content) {
          if (path === "/")
            content = content.replace(
              "<main>",
              "<title>PF · Staging</title><div>Railway staging · Kiểm thử dữ liệu 30/12/2026 · Chỉ dành cho tài khoản thử</div><main>",
            );
          writes.push(writeFile(out + "/static" + (path === "/" ? "/index.html" : path), content));
        },
      });
    },
  },
  "https://pf-acceptance-staging.up.railway.app",
);
await Promise.all(writes);
console.log("Static files", writes.length);
