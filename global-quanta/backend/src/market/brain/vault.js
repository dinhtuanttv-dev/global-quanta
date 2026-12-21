// Bộ não AI Thần đèn (B1) — kho ghi chú trên volume Railway (R23: nguồn sự thật). Không có volume (chạy local / test) thì giữ trong bộ nhớ.
// Ghi nguyên tử (tệp tạm + rename), CHỈ ghi khi nội dung đổi (để B2 đồng bộ Git không sinh commit rỗng). Đường dẫn bị chặn thoát thư mục.
import fs from "node:fs/promises";
import path from "node:path";
import { BRAIN_ROOT } from "./md.js";

export const BRAIN_STATE_FILE = "_state/brain-state.json";
const MAX_NOTE_BYTES = 256 * 1024;
/** FEATURE_BRAIN_STATE_V2: trần riêng cho tệp trạng thái _state/*.json (lịch sử mọi mã, bản đồ SHA đồng bộ lớn dần theo kho). */
export const MAX_STATE_BYTES_V2 = 8 * 1024 * 1024;

export function brainDirFromEnv(env = process.env) {
  if (String(env.BRAIN_STORE ?? "on").toLowerCase() === "off") return null;
  if (env.BRAIN_DIR) return env.BRAIN_DIR;
  return env.RAILWAY_VOLUME_MOUNT_PATH ? `${env.RAILWAY_VOLUME_MOUNT_PATH.replace(/\/+$/, "")}/brain` : null;
}

/** Đường dẫn tương đối hợp lệ: không tuyệt đối, không "..", chỉ ký tự an toàn; ghi chú phải là .md trong BRAIN_ROOT, trạng thái trong _state. */
export function safeRel(rel) {
  const p = String(rel ?? "").replace(/\\/g, "/").replace(/^\/+/, "");
  if (!p || p.split("/").some((seg) => seg === ".." || seg === "." || seg === "") || /[\0<>:"|?*]/.test(p)) return null;
  if (!(p.startsWith(`${BRAIN_ROOT}/`) && p.endsWith(".md")) && !(p.startsWith("_state/") && p.endsWith(".json"))) return null;
  return p;
}

/** Trần ghi của một tệp: ghi chú luôn 256 KB; tệp trạng thái 256 KB (như main) hoặc 8 MB khi largeState() bật. */
export const maxBytesFor = (rel, largeState = false) => (largeState && String(rel).startsWith("_state/") ? MAX_STATE_BYTES_V2 : MAX_NOTE_BYTES);

export function createVault({ dir = null, now = Date.now, largeState = () => false } = {}) {
  const mem = new Map(); // dùng khi không có dir
  let index = null; // Map rel -> bytes (chỉ ghi chú)
  let lastWriteAt = null, writes = 0, skipped = 0, seq = 0;
  const versions = new Map(); // rel -> số thứ tự lần ghi trong tiến trình này (T-078: Thủ thư chỉ đọc lại ghi chú đổi)
  const abs = (rel) => path.join(dir, ...rel.split("/"));

  async function scan() {
    if (index) return index;
    index = new Map();
    if (!dir) { for (const [k, v] of mem) if (k.startsWith(`${BRAIN_ROOT}/`)) index.set(k, Buffer.byteLength(v)); return index; }
    const walk = async (relDir) => {
      let ents = [];
      try { ents = await fs.readdir(abs(relDir), { withFileTypes: true }); } catch { return; }
      for (const e of ents) {
        const rel = `${relDir}/${e.name}`;
        if (e.isDirectory()) await walk(rel);
        else if (e.name.endsWith(".md")) { try { index.set(rel, (await fs.stat(abs(rel))).size); } catch { /* bỏ qua */ } }
      }
    };
    await walk(BRAIN_ROOT);
    return index;
  }

  async function read(rel) {
    const p = safeRel(rel);
    if (!p) return null;
    if (!dir) return mem.get(p) ?? null;
    try { return await fs.readFile(abs(p), "utf8"); } catch { return null; }
  }

  /** Ghi nếu khác nội dung cũ. Trả true nếu đã ghi. */
  async function write(rel, text) {
    const p = safeRel(rel);
    if (!p) throw new Error(`đường dẫn kho không hợp lệ: ${rel}`);
    const body = String(text);
    if (Buffer.byteLength(body) > maxBytesFor(p, largeState())) throw new Error(`ghi chú quá lớn: ${p}`);
    if ((await read(p)) === body) { skipped++; return false; }
    if (!dir) mem.set(p, body);
    else {
      await fs.mkdir(path.dirname(abs(p)), { recursive: true });
      const tmp = `${abs(p)}.tmp-${process.pid}`;
      await fs.writeFile(tmp, body, "utf8");
      await fs.rename(tmp, abs(p));
    }
    writes++;
    // lastWriteAt chỉ đổi khi GHI CHÚ đổi (Thủ thư dùng làm khoá chỉ mục; ghi tệp trạng thái _state/ không buộc dựng lại chỉ mục).
    if (p.endsWith(".md")) { (await scan()).set(p, Buffer.byteLength(body)); versions.set(p, ++seq); lastWriteAt = new Date(now()).toISOString(); }
    return true;
  }

  /** T-099: xoá một ghi chú .md (tài liệu bị xoá). Trả true nếu đã xoá. Bộ đồng bộ thấy tệp mất và xoá trên GitHub ở lượt sau. */
  async function remove(rel) {
    const p = safeRel(rel);
    if (!p || !p.endsWith(".md")) return false;
    if (!dir) { if (!mem.delete(p)) return false; }
    else { try { await fs.unlink(abs(p)); } catch { return false; } }
    (await scan()).delete(p); versions.set(p, ++seq); lastWriteAt = new Date(now()).toISOString(); writes++;
    return true;
  }

  /** Kích thước (byte) các tệp trạng thái đã biết; null nếu chưa có. Không đọc nội dung khi có thư mục. */
  async function stateSizes(rels) {
    const out = {};
    for (const rel of rels) {
      const p = safeRel(rel);
      if (!p) continue;
      if (!dir) { out[p] = mem.has(p) ? Buffer.byteLength(mem.get(p)) : null; continue; }
      try { out[p] = (await fs.stat(abs(p))).size; } catch { out[p] = null; }
    }
    return out;
  }

  return {
    dir, read, write, remove, stateSizes,
    /** 0 = chưa ghi lại từ khi khởi động (nội dung như lúc quét đĩa); tăng mỗi lần ghi chú đổi. */
    noteVersion: (rel) => versions.get(rel) ?? 0,
    stateLimit: () => maxBytesFor("_state/x.json", largeState()),
    async readJson(rel, fallback = null) { const t = await read(rel); try { return t ? JSON.parse(t) : fallback; } catch { return fallback; } },
    writeJson(rel, obj) { return write(rel, JSON.stringify(obj)); },
    async list(prefix = "") {
      const idx = await scan(), pre = `${BRAIN_ROOT}/${prefix}`;
      return [...idx.keys()].filter((k) => k.startsWith(pre)).sort();
    },
    async status() {
      const idx = await scan(), folders = {};
      let bytes = 0;
      for (const [k, b] of idx) { bytes += b; const f = k.split("/")[1] ?? ""; folders[f] = (folders[f] ?? 0) + 1; }
      return { persistent: Boolean(dir), notes: idx.size, bytes, folders, writes, skipped, lastWriteAt };
    },
  };
}
