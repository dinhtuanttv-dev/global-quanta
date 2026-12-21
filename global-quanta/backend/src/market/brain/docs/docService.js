// Bộ não Obsidian (T-099, FEATURE_BRAIN_DOCS) — tải tài liệu lên: kiểm → chuyển → ghi thẻ 60-Tai-lieu → cất bản gốc.
// Một lượt chuyển đổi tại một thời điểm (hàng đợi) để tệp nặng không chiếm hết CPU của Gateway.
// Trùng nội dung (cùng SHA-256) → trả tài liệu cũ, không ghi lại. Xoá = xoá bản gốc + mọi phần thẻ (đồng bộ xoá trên GitHub).
import crypto from "node:crypto";
import { convertDoc, DOC_KINDS, DOC_LIMITS, DocError } from "./docConvert.js";
import { buildDocNotes, docTitle } from "./docNotes.js";

export const DOC_SERVICE_RULES = Object.freeze({ maxDocs: 500, maxTotalBytes: 2 * 1024 ** 3, warnRatio: 0.75, uploadsPerHour: 30 });
const TICKER = /^[A-Z][A-Z0-9]{2}$/;

/** Đầu ra công khai của một tài liệu (không lộ đường dẫn đĩa). */
const view = (m) => m && ({
  id: m.id, title: m.title, fileName: m.fileName, kind: m.kind, ticker: m.ticker ?? null, bytes: m.bytes, uploadedAt: m.uploadedAt,
  pages: m.pages ?? null, rows: m.rows ?? null, needsOcr: Boolean(m.needsOcr), warnings: m.warnings ?? [], notes: m.notes ?? [], storage: m.storage,
});

export function createDocService({ store, getVault, now = Date.now, limits = DOC_LIMITS, rules = DOC_SERVICE_RULES, convert = convertDoc, onChange = () => {}, onUpload = () => {} }) {
  let queue = Promise.resolve();
  const recent = new Map(); // userId -> [thời điểm tải lên]
  const serial = (fn) => { const run = queue.then(fn, fn); queue = run.catch(() => {}); return run; };

  function rateCheck(userId) {
    const t = now(), list = (recent.get(userId) ?? []).filter((x) => t - x < 3_600_000);
    if (list.length >= rules.uploadsPerHour) throw new DocError("rate", `Tối đa ${rules.uploadsPerHour} tệp mỗi giờ.`, 429);
    list.push(t); recent.set(userId, list);
  }

  async function usage() {
    const u = await store.usage();
    return { ...u, maxDocs: rules.maxDocs, maxTotalBytes: rules.maxTotalBytes, warn: u.bytes >= rules.maxTotalBytes * rules.warnRatio || u.docs >= rules.maxDocs * rules.warnRatio, storage: store.kind };
  }

  async function upload({ buf, fileName, title, ticker, userId }) {
    if (!Buffer.isBuffer(buf) || !buf.length) throw new DocError("empty", "Tệp trống.");
    const t = ticker ? String(ticker).trim().toUpperCase() : null;
    if (t && !TICKER.test(t)) throw new DocError("ticker", "Mã cổ phiếu không hợp lệ.");
    rateCheck(userId);
    return serial(async () => {
      const sha256 = crypto.createHash("sha256").update(buf).digest("hex"), id = sha256.slice(0, 16);
      const old = await store.meta(id);
      if (old) return { doc: view(old), duplicate: true };
      const u = await store.usage();
      if (u.docs >= rules.maxDocs || u.bytes + buf.length > rules.maxTotalBytes) throw new DocError("quota", "Kho tài liệu đã đầy. Xoá bớt tài liệu cũ rồi thử lại.", 507);
      const conv = await convert(buf, fileName, { limits });
      const uploadedAt = new Date(now()).toISOString();
      const doc = { id, title: docTitle(title, fileName), fileName: String(fileName ?? "").slice(0, 200), kind: conv.kind, ticker: t, uploadedAt, bytes: buf.length, sha256, storage: store.kind };
      const notes = buildDocNotes(doc, conv);
      // Bản gốc trước, thẻ sau: lỗi giữa chừng không để lại thẻ trỏ tới tệp không có.
      await store.put(id, buf, { ...doc, ext: DOC_KINDS[conv.kind].ext, pages: conv.stats?.pages ?? null, rows: conv.stats?.rows ?? null, needsOcr: Boolean(conv.needsOcr), warnings: conv.warnings ?? [], notes: notes.map((n) => n.rel), uploadedBy: userId });
      const vault = getVault();
      try { for (const n of notes) await vault.write(n.rel, n.text); }
      catch (e) { for (const n of notes) await vault.remove?.(n.rel); await store.remove(id); throw new DocError("write", `Không ghi được thẻ: ${e.message}`, 500); }
      onChange("tải tài liệu");
      const fresh = view(await store.meta(id));
      // T-105: Người học xếp hàng học tài liệu mới (bản trùng nội dung không học lại). Lỗi ở đây không làm hỏng lượt tải lên.
      try { onUpload(fresh); } catch { /* bỏ qua */ }
      return { doc: fresh, duplicate: false };
    });
  }

  async function remove(id) {
    const m = await store.meta(id);
    if (!m) return false;
    const vault = getVault();
    for (const rel of m.notes ?? []) await vault.remove?.(rel);
    await store.remove(id);
    onChange("xoá tài liệu");
    return true;
  }

  return {
    upload, remove, usage,
    async list() { return (await store.list()).map(view); },
    async get(id) { return view(await store.meta(id)); },
    async original(id) { const r = await store.get(id); return r ? { meta: view(r.meta), buf: r.buf, mime: DOC_KINDS[r.meta.kind]?.mime ?? "application/octet-stream", ext: r.meta.ext } : null; },
    kinds: () => Object.keys(DOC_KINDS),
    limits: () => ({ maxBytes: limits.maxBytes, maxPdfPages: limits.maxPdfPages, maxCsvRows: limits.maxCsvRows }),
  };
}
