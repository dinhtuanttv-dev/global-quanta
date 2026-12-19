// T-066 PR3: kiểm đột biến cho bộ đối chiếu. Sao chép bao đóng import của engine Pring vào thư mục tạm, gài MỘT lỗi bằng thay chuỗi, nạp bản đột biến.
// Bộ đối chiếu phải BẮT được đột biến (lỗi nhìn trước, đổi ngưỡng, dịch ngày); nếu không, bộ đối chiếu chỉ cho cảm giác chính xác.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const SRC = fileURLToPath(new URL("../../src/market/", import.meta.url));
function crawl(entry, seen = new Set()) {
  if (seen.has(entry)) return seen; seen.add(entry);
  const text = fs.readFileSync(entry, "utf8");
  for (const m of text.matchAll(/(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g)) crawl(path.resolve(path.dirname(entry), m[1]), seen);
  for (const m of text.matchAll(/require\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g)) crawl(path.resolve(path.dirname(entry), m[1]), seen); // .cjs (Base Breakout)
  return seen;
}
/** @param mutations [{ file: "strategies/pring/core.js", from: "chuỗi gốc (duy nhất)", to: "chuỗi đột biến" }]  @param entry tệp vào (mặc định engine Pring; truyền "strategies/cupHandleV2.js"… cho engine khác) */
export async function loadMutant(mutations, entry = "strategies/pring/index.js") {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pring-mutant-"));
  try {
    const files = crawl(path.join(SRC, entry));
    for (const f of files) { const dest = path.join(root, path.relative(SRC, f)); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(f, dest); }
    for (const m of mutations) {
      const p = path.join(root, m.file), t = fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
      if (t.split(m.from).length !== 2) throw new Error(`đột biến không áp được (khớp ${t.split(m.from).length - 1} lần): ${m.file}: ${m.from.slice(0, 50)}`);
      fs.writeFileSync(p, t.replace(m.from, m.to));
    }
    const href = pathToFileURL(path.join(root, entry)).href;
    return { engine: await import(href), cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
  } catch (e) { fs.rmSync(root, { recursive: true, force: true }); throw e; }
}
