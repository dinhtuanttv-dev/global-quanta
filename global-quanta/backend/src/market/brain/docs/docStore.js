// Bộ não Obsidian (T-099, FEATURE_BRAIN_DOCS) — kho BẢN GỐC của tài liệu tải lên.
// Vì sao tách khỏi kho ghi chú: kho ghi chú chỉ giữ Markdown (đồng bộ GitHub, MCPVault đọc được); tệp nhị phân nằm riêng ở đây.
// Giao diện nhỏ (put / get / remove / list / usage) để sau này thay bằng Supabase Storage hay S3 mà không đổi docService.
// Bố cục trên đĩa: <dir>/<id>/original.<ext> + <dir>/<id>/meta.json. Không có thư mục (chạy local / test) → giữ trong bộ nhớ.
import fs from "node:fs/promises";
import path from "node:path";

const ID = /^[a-f0-9]{16}$/;
const EXT = /^[a-z0-9]{1,5}$/;

/** Thư mục bản gốc: BRAIN_FILES_DIR, hoặc <volume>/brain-files; BRAIN_FILES_STORE=off → null (bộ nhớ). */
export function docsDirFromEnv(env = process.env) {
  if (String(env.BRAIN_FILES_STORE ?? "on").toLowerCase() === "off") return null;
  if (env.BRAIN_FILES_DIR) return env.BRAIN_FILES_DIR;
  return env.RAILWAY_VOLUME_MOUNT_PATH ? `${env.RAILWAY_VOLUME_MOUNT_PATH.replace(/\/+$/, "")}/brain-files` : null;
}

export function createDocStore({ dir = null } = {}) {
  const mem = new Map(); // id -> { buf, meta }
  const folder = (id) => path.join(dir, id);
  const check = (id, ext = "bin") => {
    if (!ID.test(String(id))) throw new Error("mã tài liệu không hợp lệ");
    if (!EXT.test(String(ext))) throw new Error("đuôi tệp không hợp lệ");
  };

  async function readMeta(id) {
    if (!dir) return mem.get(id)?.meta ?? null;
    try { return JSON.parse(await fs.readFile(path.join(folder(id), "meta.json"), "utf8")); } catch { return null; }
  }

  return {
    kind: dir ? "volume" : "memory",
    dir,
    /** Ghi bản gốc + meta (nguyên tử theo từng tệp: tệp tạm rồi rename). */
    async put(id, buf, meta) {
      check(id, meta?.ext);
      const m = { ...meta, id };
      if (!dir) { mem.set(id, { buf: Buffer.from(buf), meta: m }); return m; }
      await fs.mkdir(folder(id), { recursive: true });
      const write = async (name, data) => { const f = path.join(folder(id), name), tmp = `${f}.tmp-${process.pid}`; await fs.writeFile(tmp, data); await fs.rename(tmp, f); };
      await write(`original.${m.ext}`, buf);
      await write("meta.json", JSON.stringify(m));
      return m;
    },
    async meta(id) { return ID.test(String(id)) ? readMeta(id) : null; },
    /** Cập nhật meta (ví dụ danh sách ghi chú đã ghi) mà không đụng bản gốc. */
    async updateMeta(id, patch) {
      const cur = await readMeta(id);
      if (!cur) return null;
      const m = { ...cur, ...patch, id };
      if (!dir) mem.get(id).meta = m;
      else { const f = path.join(folder(id), "meta.json"), tmp = `${f}.tmp-${process.pid}`; await fs.writeFile(tmp, JSON.stringify(m)); await fs.rename(tmp, f); }
      return m;
    },
    async get(id) {
      const m = await readMeta(id);
      if (!m) return null;
      if (!dir) return { meta: m, buf: mem.get(id).buf };
      try { return { meta: m, buf: await fs.readFile(path.join(folder(id), `original.${m.ext}`)) }; } catch { return null; }
    },
    async remove(id) {
      if (!ID.test(String(id))) return false;
      if (!dir) return mem.delete(id);
      try { await fs.rm(folder(id), { recursive: true, force: true }); return true; } catch { return false; }
    },
    /** Meta mọi tài liệu, mới nhất trước. */
    async list() {
      let ids = [];
      if (!dir) ids = [...mem.keys()];
      else { try { ids = (await fs.readdir(dir, { withFileTypes: true })).filter((e) => e.isDirectory() && ID.test(e.name)).map((e) => e.name); } catch { ids = []; } }
      const metas = (await Promise.all(ids.map(readMeta))).filter(Boolean);
      return metas.sort((a, b) => String(b.uploadedAt ?? "").localeCompare(String(a.uploadedAt ?? "")));
    },
    async usage() {
      const all = await this.list();
      return { docs: all.length, bytes: all.reduce((s, m) => s + (Number(m.bytes) || 0), 0) };
    },
  };
}
