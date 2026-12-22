// Đóng gói engine Price Action (TS) cho Gateway (Node thuần): src/lib/price-action/gateway.ts -> backend/src/market/vendor/priceAction.mjs.
// Dùng bởi Hội đồng phương pháp (T-202). Tất định (không dấu thời gian). Chạy: npm run bundle:price-action
import { build } from "esbuild";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const BUNDLE_OUT = fileURLToPath(new URL("../backend/src/market/vendor/priceAction.mjs", import.meta.url));
export const BANNER = "// FILE SINH TỰ ĐỘNG — KHÔNG SỬA TAY. Nguồn: src/lib/price-action (gateway.ts). Tạo lại: npm run bundle:price-action";

export async function bundlePriceAction({ write = true } = {}) {
  const r = await build({
    entryPoints: [fileURLToPath(new URL("../src/lib/price-action/gateway.ts", import.meta.url))],
    bundle: true, format: "esm", platform: "node", target: "node20", write: false, legalComments: "none",
    banner: { js: BANNER }, logLevel: "silent",
  });
  const code = r.outputFiles[0].text;
  if (write) writeFileSync(BUNDLE_OUT, code);
  return code;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await bundlePriceAction();
