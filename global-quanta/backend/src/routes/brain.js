// Bộ não AI Thần đèn (B1): GET /api/brain/status (sức khoẻ kho + lượt ghi chép gần nhất), GET /api/brain/note?path=… (đọc một ghi chú .md).
// Chỉ đọc. Nội dung kho dựng từ dữ liệu vốn đã công khai qua /api/elite, /api/catalysts, /api/genie.
// T-076 (20/12/2026), mặc định tắt = y như main:
//   FEATURE_BRAIN_ALERTS  → GET /api/brain/health (200 ok/warn, 503 fail) và mục `health` trong /status.
//   FEATURE_BRAIN_PRIVATE → /note và /list cần đăng nhập (Authorization), 70-Hoi-dap không bao giờ trả qua API.
//   FEATURE_BRAIN_STATE_V2 → /status thêm `stateFiles` (kích thước tệp trạng thái / trần).
// T-099: thẻ tài liệu tải lên (60-Tai-lieu) luôn cần đăng nhập, kể cả khi FEATURE_BRAIN_PRIVATE tắt (tài liệu riêng của dự án).
import express from "express";
import { BRAIN_ROOT } from "../market/brain/md.js";
import { safeRel } from "../market/brain/vault.js";
import { brainHealth, STATE_FILES } from "../market/brain/health.js";

const QA_PREFIX = `${BRAIN_ROOT}/70-Hoi-dap/`;
const DOCS_PREFIX = `${BRAIN_ROOT}/60-Tai-lieu/`;
// T-105: thẻ kiến thức từ sách (85-Kien-thuc) và ghi chú chủ lưu (80-Thu-hoach) cũng là nội dung riêng: cần đăng nhập như 60-Tai-lieu.
const PRIVATE_PREFIXES = [DOCS_PREFIX, `${BRAIN_ROOT}/80-Thu-hoach/`, `${BRAIN_ROOT}/85-Kien-thuc/`];
const isPrivate = (rel) => PRIVATE_PREFIXES.some((p) => rel.startsWith(p));

export function createBrainRouter({ getScribe, getVault, getSyncer = null, getFeatures = () => null, verifyUser = null, getLibrarian = null, bootAt = Date.now(), now = Date.now }) {
  const router = express.Router();
  const flag = (k) => { try { return getFeatures()?.[k] === true; } catch { return false; } };
  const readBoth = () => Promise.all([getScribe().status(), getSyncer ? getSyncer().status().catch(() => null) : null]);

  async function health() {
    const [st, sync] = await readBoth();
    const vault = getVault();
    const sizes = vault.stateSizes ? await vault.stateSizes(STATE_FILES) : {};
    const limit = vault.stateLimit?.() ?? 256 * 1024;
    return { st, sync, sizes, limit, h: brainHealth({ scribe: st, sync, stateSizes: sizes, stateLimit: limit, now: now(), bootAt }) };
  }

  /** FEATURE_BRAIN_PRIVATE: trả true nếu đã chặn (đã gửi lỗi), false = cho qua. */
  async function blocked(req, res, rel = null) {
    if (!flag("brainPrivate")) return false;
    res.set("Cache-Control", "private, no-store");
    const user = verifyUser ? await verifyUser(req.get("authorization")).catch(() => null) : null;
    if (typeof user !== "string" || !user) { res.status(401).json({ error: "Cần đăng nhập để đọc kho bộ não." }); return true; }
    if (rel && rel.startsWith(QA_PREFIX)) { res.status(404).json({ error: "Không có ghi chú này." }); return true; }
    return false;
  }

  const signedIn = async (req) => { try { const u = verifyUser ? await verifyUser(req.get("authorization")) : null; return typeof u === "string" && Boolean(u); } catch { return false; } };

  router.get("/status", async (req, res) => {
    try {
      res.set("Cache-Control", "no-store");
      // T-078 FEATURE_BRAIN_INDEX: thống kê chỉ mục (số mục, số lần đọc lại, câu tìm trả thiếu).
      const lib = flag("brainIndex") && getLibrarian ? { librarian: await getLibrarian().stats().catch(() => null) } : {};
      if (!flag("brainAlerts") && !flag("brainStateV2")) {
        const [st, sync] = await readBoth();
        return res.json(getSyncer ? { ...st, sync, ...lib } : { ...st, ...lib });
      }
      const { st, sync, sizes, limit, h } = await health();
      res.json({
        ...st, ...(getSyncer ? { sync } : {}),
        ...(flag("brainStateV2") ? { stateFiles: { limit, sizes } } : {}),
        ...(flag("brainAlerts") ? { health: h } : {}),
        ...lib,
      });
    } catch (e) { res.status(500).json({ error: `Lỗi đọc kho: ${e.message}` }); }
  });
  router.get("/health", async (req, res, next) => {
    if (!flag("brainAlerts")) return next(); // tắt → không có route (404 như main)
    res.set("Cache-Control", "no-store");
    try {
      const { h } = await health();
      res.status(h.level === "fail" ? 503 : 200).json(h);
    } catch (e) {
      res.status(503).json({ version: "brain-health-1", level: "fail", reasons: [{ level: "fail", code: "error", vi: `Lỗi đọc kho: ${e.message}` }] });
    }
  });
  router.get("/note", async (req, res) => {
    const raw = String(req.query.path ?? "");
    const rel = safeRel(raw.startsWith(`${BRAIN_ROOT}/`) ? raw : `${BRAIN_ROOT}/${raw}`);
    if (!rel || !rel.endsWith(".md")) return res.status(400).json({ error: "Đường dẫn ghi chú không hợp lệ." });
    if (await blocked(req, res, rel)) return;
    if (isPrivate(rel) && !(await signedIn(req))) { res.set("Cache-Control", "private, no-store"); return res.status(401).json({ error: "Cần đăng nhập để đọc tài liệu dự án." }); }
    const text = await getVault().read(rel);
    if (text == null) return res.status(404).json({ error: "Không có ghi chú này." });
    res.set("Cache-Control", flag("brainPrivate") || isPrivate(rel) ? "private, no-store" : "public, max-age=60");
    res.type("text/markdown; charset=utf-8").send(text);
  });
  router.get("/list", async (req, res) => {
    if (await blocked(req, res)) return;
    const prefix = String(req.query.prefix ?? "").replace(/\.\./g, "");
    let notes = await getVault().list(prefix);
    if (flag("brainPrivate")) notes = notes.filter((n) => !n.startsWith(QA_PREFIX));
    else if (notes.some(isPrivate)) {
      res.set("Cache-Control", "private, no-store");
      if (!(await signedIn(req))) notes = notes.filter((n) => !isPrivate(n));
    } else res.set("Cache-Control", "public, max-age=60");
    res.json({ root: BRAIN_ROOT, notes: notes.slice(0, 2000) });
  });
  return router;
}
