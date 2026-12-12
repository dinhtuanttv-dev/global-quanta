// Cổng 0 v0.4 · sinh JSON Schema cho bản ghi đầu ra (mục 13) từ lược đồ zod, để backend và bên thứ ba kiểm hợp lệ.
//   npx vite-node scripts/cong0-schema.ts            ghi src/lib/quant-core/cong0/schema/cong0-output.schema.json
//   npx vite-node scripts/cong0-schema.ts --check    chỉ so sánh, thoát mã 1 nếu tệp đã lưu khác bản sinh
import fs from "node:fs";
import path from "node:path";
import { cong0JsonSchema } from "../src/lib/quant-core/cong0/output";

const out = path.resolve("src/lib/quant-core/cong0/schema/cong0-output.schema.json");
const text = JSON.stringify(cong0JsonSchema(), null, 2) + "\n";
if (process.argv.includes("--check")) {
  // so theo nội dung, bỏ khác biệt xuống dòng: bản checkout Windows (core.autocrlf) ghi CRLF dù kho lưu LF
  const cur = fs.existsSync(out) ? fs.readFileSync(out, "utf8").replace(/\r\n/g, "\n") : "";
  if (cur !== text) { console.error("cong0-output.schema.json đã cũ; chạy lại scripts/cong0-schema.ts"); process.exit(1); }
  console.log("schema khớp");
} else {
  fs.writeFileSync(out, text);
  console.log(`đã ghi ${path.relative(process.cwd(), out)}`);
}
