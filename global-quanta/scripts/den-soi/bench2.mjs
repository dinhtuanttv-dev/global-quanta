// Đèn soi — bộ TEST2 (22/12/2026): nguồn CHƯA dùng ở DEV/TEST, chọn trước khi chạy v2.1 trên chúng. Cùng máy sinh ca (bench.mjs, không sửa).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildCases, docProse } from "./bench.mjs";
const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../backend/test/fixtures");
const J = (f) => JSON.parse(fs.readFileSync(path.join(FIX, f), "utf8"));
export function test2Sources() {
  return [
    { id: "vnd-hpg-annual", data: J("vnd-hpg-annual.json"), entity: "HPG" },
    { id: "vnd-vcb-annual", data: J("vnd-vcb-annual.json"), entity: "VCB" },
    { id: "vnindex-daily-2019h2", data: J("vnindex-daily-2019h2.json"), entity: "VNINDEX" },
    { id: "abnormal-reaction-oracle", data: J("abnormal-reaction-oracle.json") },
    { id: "seasonality-oracle", data: J("seasonality-oracle.json") },
  ];
}
// perKey 40 (không phải 6): các nguồn này ít khoá, cần đủ câu đúng để đo chặn nhầm; chốt trước khi chạy.
export const test2Cases = () => buildCases(test2Sources(), { perKey: 40 });
export const test2Prose = () => [...docProse("pring", 200), ...docProse("wyckoff-pro", 200)];
