// Đóng gói các route HTTP của Project A (tuan-quant-scanner) thành MỘT tệp ESM chạy trên Gateway (Railway, Node thuần).
// Mã nguồn route + thư viện được giữ trong backend/qms-src/ (chép từ quant-macro-scanner commit 484bf38) để dựng lại được SAU KHI
// repo A bị xoá. Dùng: node backend/scripts/bundle-qms-routes.mjs   (chạy từ thư mục global-quanta)
//
// Đợt 1 = 18 route chỉ gọi mạng công khai (không CSDL, không KV, không Supabase). Thêm route: thêm vào ROUTES + chép tệp nguồn vào qms-src/.
// Không đưa vào gói: next/* (thay bằng qms-src/_shim/next-server.js). Kiểm cuối: gói không chứa prisma/supabase/kv/next.
import { build } from "esbuild";
import { writeFileSync, existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROUTES } from "./qms-routes-list.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, "../qms-src");
const out = path.resolve(here, "../src/market/vendor/qmsRoutes.mjs");



const entry = ROUTES.map((r, i) => {
  const f = path.join(src, "app", "api", r.slice("/api/".length), "route.ts");
  if (!existsSync(f)) throw new Error(`Thiếu tệp nguồn: ${f}`);
  return `import * as r${i} from ${JSON.stringify(f.replace(/\\/g, "/"))};`;
}).join("\n") + "\nexport const routes = {\n" +
  ROUTES.map((r, i) => `  ${JSON.stringify(r)}: { GET: r${i}.GET },`).join("\n") + "\n};\n";

const aliasPlugin = {
  name: "qms-alias",
  setup(b) {
    b.onResolve({ filter: /^next\/server$/ }, () => ({ path: path.join(src, "_shim", "next-server.js") }));
    b.onResolve({ filter: /^@\// }, (a) => {
      const base = path.join(src, a.path.slice(2));
      for (const s of ["", ".ts", ".tsx", ".js", "/index.ts", "/index.js"]) {
        const f = base + s;
        if (existsSync(f) && statSync(f).isFile()) return { path: f };
      }
      return { errors: [{ text: `Không phân giải được ${a.path}` }] };
    });
  },
};


const r = await build({
  stdin: { contents: entry, resolveDir: src, loader: "ts", sourcefile: "qms-routes-entry.ts" },
  bundle: true, format: "esm", platform: "node", target: "node20", write: false, metafile: true, legalComments: "none", logLevel: "warning",
  plugins: [aliasPlugin],
  // @upstash/redis và @google/genai không nằm trong repo: trỏ QMS_NODE_MODULES tới node_modules có chúng (VD của quant-macro-scanner, hoặc npm i trong thư mục tạm).
  nodePaths: process.env.QMS_NODE_MODULES ? [process.env.QMS_NODE_MODULES] : [],
  banner: { js: `// FILE SINH TỰ ĐỘNG — KHÔNG SỬA TAY. Nguồn: backend/qms-src (quant-macro-scanner 484bf38), ${ROUTES.length} route. Tạo lại: node backend/scripts/bundle-qms-routes.mjs (từ global-quanta).\nimport { createRequire as __qmsCreateRequire } from "node:module"; const require = __qmsCreateRequire(import.meta.url);` },
});
const inputs = Object.keys(r.metafile.inputs);
const bad = inputs.filter((i) => /node_modules[\\/](next|@prisma|@supabase|@vercel[\\/]kv|prisma)[\\/]/.test(i) || /lib[\\/](prisma|supabase)/.test(i));
if (bad.length) { console.error("Gói kéo theo CSDL/KV/Supabase/next:", bad.slice(0, 8)); process.exit(1); }
writeFileSync(out, r.outputFiles[0].text);
console.log(`Đã ghi ${out}: ${(r.outputFiles[0].text.length / 1024).toFixed(0)} KB, ${inputs.length} tệp đầu vào, ${ROUTES.length} route.`);
