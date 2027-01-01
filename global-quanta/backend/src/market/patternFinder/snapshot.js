// PF-01: kho đã dựng của bộ quét, giữ đúng MỘT tệp nén trên Railway Volume để lần khởi động sau mở thẳng thay vì dựng lại từ đầu.
// Đọc/ghi chạy trong worker nên không chặn luồng chính. Tệp chỉ là bộ đệm: hỏng, thiếu hay cũ thì dựng lại như trước.
import fs from "node:fs";
import path from "node:path";
import { deserialize, serialize } from "node:v8";
import { gunzipSync, gzipSync } from "node:zlib";
export const FORMAT = 1;
const FILE = "market.bin";
/** Ổ phải còn ít nhất chừng này sau khi ghi; kho giá và mẫu đã lưu quan trọng hơn bộ đệm. */
export const KEEP_FREE_MB = 40;
const mb = (bytes) => bytes / 1048576;

/** PATTERN_FINDER_SNAPSHOT=off -> không lưu, dựng lại mỗi lần như bản đầu. Không có volume (chạy local) -> cũng không lưu. */
export function finderDirFromEnv(env = process.env) {
  if (String(env.PATTERN_FINDER_SNAPSHOT ?? "on").toLowerCase() === "off") return null;
  return env.PATTERN_FINDER_DIR || (env.RAILWAY_VOLUME_MOUNT_PATH ? `${env.RAILWAY_VOLUME_MOUNT_PATH.replace(/\/+$/, "")}/pattern-finder` : null);
}
function freeMb(dir) {
  const s = fs.statfsSync(dir);
  return mb(Number(s.bavail) * Number(s.bsize));
}
/** Ghi ra tệp tạm rồi đổi tên: tiến trình dừng giữa chừng không để lại tệp chính bị hỏng. */
export function writeSnapshot(dir, meta, data, { free = freeMb } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, FILE),
    tmp = file + ".tmp";
  const body = gzipSync(serialize({ format: FORMAT, meta, data }), { level: 6 });
  if (free(dir) - mb(body.length) < KEEP_FREE_MB) throw new Error("ổ gần đầy, không lưu kho bộ quét");
  try {
    fs.writeFileSync(tmp, body);
    fs.renameSync(tmp, file);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
  return Math.round(mb(body.length) * 10) / 10;
}
/** @returns {{ meta, data } | null} null: chưa có tệp hoặc tệp của phiên bản khác. */
export function readSnapshot(dir) {
  const file = path.join(dir, FILE);
  if (!fs.existsSync(file)) return null;
  const doc = deserialize(gunzipSync(fs.readFileSync(file)));
  return doc?.format === FORMAT && doc.meta && doc.data ? { meta: doc.meta, data: doc.data } : null;
}
/** Bản lưu dùng lâu dài được khi dựng sau 16:30 của chính phiên đó (nến đã về đủ) và chưa quá 24 giờ; ngoài ra chỉ dùng tạm. */
export function settledSnapshot(meta, now) {
  return meta.builtAt >= Date.parse(meta.day + "T16:30:00+07:00") && now - meta.builtAt < 24 * 3_600_000;
}
