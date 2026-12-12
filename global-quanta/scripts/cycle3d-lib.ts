// cycle3d v1.3 · phần dùng chung của các script kiểm định (đọc tệp, tham số dòng lệnh, hash dữ liệu). Không gọi mạng.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { Cong0Bar } from "../src/lib/quant-core/cong0/types";
import { toBars, type FetchedFile } from "../src/lib/quant-core/cycle3d/validate/data";
import type { RegimeLabel } from "../src/lib/quant-core/cycle3d/validate/collect";

export const args = process.argv.slice(2);
export const opt = (k: string): string | undefined => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
export const flag = (k: string) => args.includes(`--${k}`);
export const need = (k: string): string => { const v = opt(k); if (!v) { console.error(`thiếu --${k}=…`); process.exit(2); } return v; };

export const readJson = <T,>(p: string): T => JSON.parse(fs.readFileSync(p, "utf8")) as T;
export const writeJson = (p: string, v: unknown) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(v, null, 2)); };
export const sha256File = (p: string) => createHash("sha256").update(fs.readFileSync(p)).digest("hex");

/** Danh sách mã: --symbols=A,B hoặc mọi tệp trong <data>/d, sắp xếp; --shard=i/n lấy phần thứ i (0-based). */
export function symbolList(dataDir: string): string[] {
  const s = opt("symbols");
  let all = s ? s.split(",").map((x) => x.trim().toUpperCase()).filter(Boolean) : fs.readdirSync(path.join(dataDir, "d")).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
  all = [...new Set(all)].sort();
  const sh = opt("shard");
  if (sh) { const [i, n] = sh.split("/").map(Number); if (!(n > 0 && i >= 0 && i < n)) { console.error("--shard=i/n sai"); process.exit(2); } all = all.filter((_, k) => k % n === i); }
  return all;
}

export function loadSymbol(dataDir: string, ma: string, to: string | null): Cong0Bar[] {
  return toBars(readJson<FetchedFile>(path.join(dataDir, "d", `${ma}.json`)), { to });
}

/** VN-Index: cùng khuôn {bars} (giá điểm, không nhân). */
export const loadIndex = (p: string, to: string | null) => toBars(readJson<FetchedFile>(p), { priceScale: 1, to });

/** Nhãn chế độ HMM {date: "GIU" | "BO"} do backend/scripts/cycle3d-regime.mjs ghi. */
export function loadRegime(p: string | undefined): Map<string, RegimeLabel> | null {
  if (!p) return null;
  const j = readJson<{ labels: Record<string, string> }>(p);
  const m = new Map<string, RegimeLabel>();
  for (const [d, v] of Object.entries(j.labels ?? {})) if (v === "GIU" || v === "BO") m.set(d, v);
  return m;
}

/** Hash của tập dữ liệu dùng cho tập khóa: sha256 từng tệp (đã sắp) + chỉ số + chế độ. */
export function dataHash(dataDir: string, symbols: readonly string[], indexPath: string, regimePath?: string): string {
  const h = createHash("sha256");
  for (const ma of symbols) h.update(`${ma}:${sha256File(path.join(dataDir, "d", `${ma}.json`))}\n`);
  h.update(`index:${sha256File(indexPath)}\n`);
  if (regimePath) h.update(`regime:${sha256File(regimePath)}\n`);
  return `sha256:${h.digest("hex")}`;
}
