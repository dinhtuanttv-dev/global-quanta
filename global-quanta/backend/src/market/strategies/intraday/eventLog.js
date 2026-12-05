// IA2 (05/12/2026): sổ sự kiện cảnh báo trong phiên — tệp JSON mỗi ngày trên volume Railway, sống qua khởi động lại Gateway.
// Thư mục: INTRADAY_EVENTS_DIR | <RAILWAY_VOLUME_MOUNT_PATH>/intraday-events | null (chỉ RAM, chạy local / test).
// Không dùng KV (KV có thể nhân bản ra Supabase) — ghi mỗi phút chỉ khi có thay đổi, giữ 30 ngày.
// Một ngày: { date, events: [...], fired: { "ngày|trigger|trạng thái": true }, states: { triggerId: trạng thái gần nhất } }.
import fs from "node:fs";
import path from "node:path";

export const EVENT_KEEP_DAYS = 30;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function intradayEventsDirFromEnv(env = process.env) {
  if (env.INTRADAY_EVENTS_DIR) return path.resolve(env.INTRADAY_EVENTS_DIR);
  if (env.RAILWAY_VOLUME_MOUNT_PATH) return `${env.RAILWAY_VOLUME_MOUNT_PATH.replace(/\/+$/, "")}/intraday-events`;
  return null;
}

const emptyDay = (date) => ({ date, events: [], fired: {}, states: {} });

export function createIntradayEventLog({ dir = null, keepDays = EVENT_KEEP_DAYS, log = console } = {}) {
  const mem = new Map();
  if (dir) { try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { log.warn?.(`[intraday-events] không tạo được ${dir}: ${e.message}`); dir = null; } }
  const file = (date) => path.join(dir, `${date}.json`);

  function load(date) {
    if (!DAY_RE.test(date)) throw new Error(`ngày không hợp lệ: ${date}`);
    if (mem.has(date)) return mem.get(date);
    let day = emptyDay(date);
    if (dir) {
      try {
        const raw = JSON.parse(fs.readFileSync(file(date), "utf8"));
        if (raw?.date === date) day = { ...emptyDay(date), ...raw };
      } catch (e) { if (e.code !== "ENOENT") log.warn?.(`[intraday-events] đọc ${date} lỗi: ${e.message}`); }
    }
    mem.set(date, day);
    for (const k of mem.keys()) if (k !== date) mem.delete(k); // chỉ giữ ngày đang dùng trong RAM
    return day;
  }

  /** Đọc không giữ trong RAM (xem ngày khác mà không đẩy ngày đang dùng ra khỏi bộ nhớ). */
  function peek(date) {
    if (!DAY_RE.test(date)) throw new Error(`ngày không hợp lệ: ${date}`);
    if (mem.has(date)) return mem.get(date);
    if (!dir) return emptyDay(date);
    try { const raw = JSON.parse(fs.readFileSync(file(date), "utf8")); return raw?.date === date ? { ...emptyDay(date), ...raw } : emptyDay(date); }
    catch { return emptyDay(date); }
  }

  function save(day) {
    if (!dir) return;
    const tmp = `${file(day.date)}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(day));
    fs.renameSync(tmp, file(day.date));
  }

  /** Xoá tệp cũ hơn keepDays ngày (theo tên tệp). */
  function prune(today) {
    if (!dir) return 0;
    const cut = new Date(Date.parse(`${today}T00:00:00Z`) - keepDays * 86_400_000).toISOString().slice(0, 10);
    let n = 0;
    for (const f of fs.readdirSync(dir)) {
      const d = f.replace(/\.json$/, "");
      if (DAY_RE.test(d) && f.endsWith(".json") && d < cut) { fs.rmSync(path.join(dir, f), { force: true }); n++; }
    }
    return n;
  }

  /** Các ngày có trong sổ (mới nhất trước) — để đọc bù. */
  function days() {
    if (!dir) return [...mem.keys()];
    return fs.readdirSync(dir).map((f) => f.replace(/\.json$/, "")).filter((d) => DAY_RE.test(d)).sort().reverse();
  }

  return { load, peek, save, prune, days, persistent: Boolean(dir), dir };
}
