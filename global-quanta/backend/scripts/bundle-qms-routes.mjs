// Đóng gói các route HTTP của Project A (tuan-quant-scanner) chạy trên Gateway (Railway, Node thuần), thành HAI tệp ESM:
//   vendor/qmsRoutes.mjs    — route chỉ cần mạng/KV/Gemini (đợt 1, 2a).            Cấm: Prisma, Supabase, @vercel/kv, next.
//   vendor/qmsCronsDb.mjs   — route CRON/ghi (đợt 2c), chạy trong worker theo lịch, KHÔNG gắn vào HTTP. Cần ghi Neon (QMS_DATABASE_RW_URL).
//   vendor/qmsRoutesDb.mjs  — route cần CSDL Neon qua Prisma 7 (đợt 2b). Nạp lười, chỉ khi có người gọi route CSDL (+~46 MB RSS).
//                                                                                   Cấm: Supabase, @vercel/kv, next.
// Mã nguồn route + thư viện nằm trong backend/qms-src/ (chép từ quant-macro-scanner 484bf38) để dựng lại được SAU KHI repo A bị xoá.
// Dùng (từ thư mục global-quanta):  QMS_NODE_MODULES=<node_modules có @upstash/redis, @google/genai, prisma, @prisma/adapter-pg, pg> node backend/scripts/bundle-qms-routes.mjs
// Thêm route: thêm vào qms-routes-list.mjs + chép tệp nguồn vào qms-src/. Client Prisma được SINH lúc dựng (qms-src/lib/generated, không commit).
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { writeFileSync, existsSync, statSync, mkdtempSync, mkdirSync, cpSync, symlinkSync, rmSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROUTES, DB_ROUTES, CRON_JOBS } from "./qms-routes-list.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, "../qms-src");
const vendor = path.resolve(here, "../src/market/vendor");
const nodeModules = process.env.QMS_NODE_MODULES;

const aliasPlugin = {
  name: "qms-alias",
  setup(b) {
    b.onResolve({ filter: /^next\/server$/ }, () => ({ path: path.join(src, "_shim", "next-server.js") }));
    // dotenv/config chỉ đọc tệp .env cục bộ: trên Gateway biến môi trường đã có sẵn -> bỏ.
    b.onResolve({ filter: /^dotenv\/config$/ }, () => ({ path: "dotenv-stub", namespace: "qms-stub" }));
    b.onLoad({ filter: /.*/, namespace: "qms-stub" }, (a) => ({ contents: a.path === "no-supabase" ? 'const no = () => { throw new Error("Supabase không có trên Market Gateway"); }; export const createServiceClient = no; export const createBrowserClient = no;' : "export {};", loader: "js" }));
    // Supabase không dùng trên Gateway (hạn chế băng thông từ 18/10; Gateway không giữ khoá): client giả ném lỗi khi dùng, mã gọi đã có
    // nhánh dự phòng (giống bản qmsJobs trước đây). Gói không chứa @supabase/supabase-js.
    b.onResolve({ filter: /^@\/lib\/supabase\/client$/ }, () => ({ path: "no-supabase", namespace: "qms-stub" }));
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

async function bundle({ routes, outName, ban, label }) {
  const entry = routes.map((r, i) => {
    const f = path.join(src, "app", "api", r.slice("/api/".length), "route.ts");
    if (!existsSync(f)) throw new Error(`Thiếu tệp nguồn: ${f}`);
    return `import * as r${i} from ${JSON.stringify(f.replace(/\\/g, "/"))};`;
  }).join("\n") + "\nexport const routes = {\n" + routes.map((r, i) => `  ${JSON.stringify(r)}: { GET: r${i}.GET },`).join("\n") + "\n};\n";
  const r = await build({
    stdin: { contents: entry, resolveDir: src, loader: "ts", sourcefile: "qms-routes-entry.ts" },
    bundle: true, format: "esm", platform: "node", target: "node20", write: false, metafile: true, legalComments: "none", logLevel: "warning",
    plugins: [aliasPlugin], external: ["pg-native"], loader: { ".wasm": "binary" },
    nodePaths: nodeModules ? [nodeModules] : [],
    banner: { js: `// FILE SINH TỰ ĐỘNG — KHÔNG SỬA TAY. Nguồn: backend/qms-src (quant-macro-scanner 484bf38), ${routes.length} route (${label}). Tạo lại: node backend/scripts/bundle-qms-routes.mjs (từ global-quanta).\nimport { createRequire as __qmsCreateRequire } from "node:module"; const require = __qmsCreateRequire(import.meta.url);` },
  });
  const inputs = Object.keys(r.metafile.inputs);
  const bad = inputs.filter((i) => ban.test(i.replace(/\\/g, "/")));
  if (bad.length) { console.error(`Gói ${outName} kéo theo thư viện bị cấm:`, bad.slice(0, 8)); process.exit(1); }
  const out = path.join(vendor, outName);
  writeFileSync(out, r.outputFiles[0].text);
  console.log(`Đã ghi ${outName}: ${(r.outputFiles[0].text.length / 1024).toFixed(0)} KB, ${inputs.length} tệp đầu vào, ${routes.length} route.`);
}

await bundle({ routes: ROUTES, outName: "qmsRoutes.mjs", label: "mạng/KV/Gemini", ban: /node_modules\/(next|@prisma|@supabase|@vercel\/kv|prisma)\/|\/lib\/(prisma|supabase)/ });

if (DB_ROUTES.length) {
  if (!nodeModules) { console.error("Cần QMS_NODE_MODULES (có prisma, @prisma/adapter-pg) để dựng gói CSDL."); process.exit(1); }
  // Sinh client Prisma 7 từ schema đã chép. Prisma tìm @prisma/client theo vị trí schema -> chạy trong thư mục tạm có junction tới
  // node_modules; DATABASE_URL giả chỉ để cấu hình hợp lệ (không kết nối). Gỡ junction bằng rmdir (không xoá đệ quy node_modules).
  const tmp = mkdtempSync(path.join(tmpdir(), "qms-prisma-"));
  try {
    mkdirSync(path.join(tmp, "prisma"));
    cpSync(path.join(src, "prisma/schema.prisma"), path.join(tmp, "prisma/schema.prisma"));
    symlinkSync(nodeModules, path.join(tmp, "node_modules"), "junction");
    execFileSync(process.execPath, [path.join(tmp, "node_modules/prisma/build/index.js"), "generate", "--schema", path.join(tmp, "prisma/schema.prisma")],
      { env: { ...process.env, DATABASE_URL: "postgresql://u:p@localhost:5432/x" }, stdio: "pipe", cwd: tmp });
    rmSync(path.join(src, "lib/generated"), { recursive: true, force: true });
    cpSync(path.join(tmp, "lib/generated"), path.join(src, "lib/generated"), { recursive: true });
  } catch (e) { console.error("prisma generate lỗi:", String(e.stderr || e.stdout || e.message).slice(0, 600)); process.exit(1); }
  finally {
    const j = path.join(tmp, "node_modules");
    try { rmdirSync(j); } catch { /* chưa tạo */ }
    // CHỈ xoá đệ quy khi chắc chắn junction đã gỡ (tránh đi vào node_modules thật); lỗi dọn dẹp không nghiêm trọng.
    if (!existsSync(j)) { try { rmSync(tmp, { recursive: true, force: true }); } catch { console.warn("Không xoá được thư mục tạm", tmp); } }
    else console.warn("Junction chưa gỡ được, giữ nguyên", tmp);
  }
  await bundle({ routes: DB_ROUTES, outName: "qmsRoutesDb.mjs", label: "CSDL Neon qua Prisma", ban: /node_modules\/(next|@supabase|@vercel\/kv)\/|\/lib\/supabase/ });
}

if (CRON_JOBS.length) {
  // Cùng client Prisma đã sinh ở bước trên (DB_ROUTES luôn có); @vercel/kv được phép (cùng biến KV_REST_API_* với Upstash).
  await bundle({ routes: CRON_JOBS.map((j) => j.path), outName: "qmsCronsDb.mjs", label: "cron/ghi, chạy trong worker", ban: /node_modules\/(next|@supabase)\/|\/lib\/supabase/ });
}
