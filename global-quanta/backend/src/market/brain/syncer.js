// Bộ não AI Thần đèn (B2) — tác nhân Đồng bộ: đẩy kho lên repo GitHub riêng để mở bằng Obsidian (D1).
// R23: chiều MỘT chiều Gateway → repo; không bao giờ đọc ngược nội dung từ repo.
// R34: token fine-grained chỉ một repo (Contents: write) trong biến BRAIN_GIT_TOKEN — không in, không ghi log, không trả qua API.
// R35: một commit mỗi lô, chỉ khi có ghi chú đổi. Dùng GitHub Git Data API (không cần git trong container).
import crypto from "node:crypto";

export const SYNC_STATE_FILE = "_state/sync-state.json";
export const SYNC_RULES = Object.freeze({ chunk: 150, baseBackoffMs: 5 * 60_000, maxBackoffMs: 2 * 3_600_000, timeoutMs: 20_000 });

/** SHA-1 kiểu blob của git — so với lần đẩy trước để chỉ gửi tệp đổi. */
export const gitBlobSha = (text) => {
  const buf = Buffer.from(String(text), "utf8");
  return crypto.createHash("sha1").update(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf])).digest("hex");
};

export function syncConfigFromEnv(env = process.env) {
  const repo = String(env.BRAIN_GIT_REPO ?? "dinhtuanttv-dev/global-quanta-brain").trim();
  return {
    enabled: Boolean(env.BRAIN_GIT_TOKEN) && String(env.BRAIN_SYNC ?? "on").toLowerCase() !== "off" && /^[\w-][\w.-]*\/[\w-][\w.-]*$/.test(repo),
    repo, branch: String(env.BRAIN_GIT_BRANCH ?? "main").trim() || "main",
  };
}

/** Thông báo lỗi an toàn: chỉ mã HTTP + message của GitHub, không bao giờ kèm header / token. */
class SyncError extends Error {}
const clean = (s) => String(s ?? "").replace(/(gh[pousr]_|github_pat_)[A-Za-z0-9_]+/g, "[đã ẩn]").slice(0, 200);

export function createSyncer({ getVault, getToken = () => process.env.BRAIN_GIT_TOKEN, config = syncConfigFromEnv(), fetchImpl = globalThis.fetch, now = Date.now, log = console, rules = SYNC_RULES }) {
  let running = null, last = null;

  async function gh(method, path, body) {
    const token = getToken();
    if (!token) throw new SyncError("chưa có BRAIN_GIT_TOKEN");
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), rules.timeoutMs);
    try {
      const r = await fetchImpl(`https://api.github.com/repos/${config.repo}${path}`, {
        method, signal: ctl.signal,
        headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "global-quanta-brain-sync", ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new SyncError(`GitHub ${r.status} ${method} ${path.split("/").slice(0, 3).join("/")}: ${clean(j.message)}`);
      return j;
    } catch (e) {
      if (e instanceof SyncError) throw e;
      throw new SyncError(e.name === "AbortError" ? "GitHub quá thời gian" : clean(e.message));
    } finally { clearTimeout(timer); }
  }

  async function pushOnce(vault, changes, deletions, message) {
    const ref = await gh("GET", `/git/ref/heads/${config.branch}`);
    const head = ref.object.sha;
    const commit = await gh("GET", `/git/commits/${head}`);
    let tree = commit.tree.sha;
    const entries = [
      ...changes.map(({ path, text }) => ({ path, mode: "100644", type: "blob", content: text })),
      ...deletions.map((path) => ({ path, mode: "100644", type: "blob", sha: null })),
    ];
    for (let i = 0; i < entries.length; i += rules.chunk) tree = (await gh("POST", "/git/trees", { base_tree: tree, tree: entries.slice(i, i + rules.chunk) })).sha;
    if (tree === commit.tree.sha) return { sha: head, empty: true };
    const c = await gh("POST", "/git/commits", { message, tree, parents: [head] });
    await gh("PATCH", `/git/refs/heads/${config.branch}`, { sha: c.sha, force: false });
    return { sha: c.sha, empty: false };
  }

  async function runInner(reason) {
    const startedAt = now();
    const vault = getVault();
    const state = (await vault.readJson(SYNC_STATE_FILE, null)) ?? { pushed: {}, fails: 0, nextAttemptAt: 0, lastCommit: null, lastPushAt: null };
    if (!config.enabled || !getToken()) return { ok: false, skipped: "disabled" };
    if (state.nextAttemptAt && startedAt < state.nextAttemptAt) return { ok: false, skipped: "backoff", nextAttemptAt: new Date(state.nextAttemptAt).toISOString() };
    const paths = await vault.list("");
    const changes = [], current = {};
    for (const p of paths) {
      const text = await vault.read(p);
      if (text == null) continue;
      const sha = gitBlobSha(text);
      current[p] = sha;
      if (state.pushed[p] !== sha) changes.push({ path: p, text });
    }
    const deletions = Object.keys(state.pushed).filter((p) => !(p in current));
    if (!changes.length && !deletions.length) return { ok: true, pushed: 0, reason };
    const stamp = new Date(startedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false });
    const message = `brain: ${reason} — ${changes.length} ghi chú đổi${deletions.length ? `, ${deletions.length} xoá` : ""} (${stamp})`;
    try {
      let r;
      try { r = await pushOnce(vault, changes, deletions, message); }
      catch (e) { if (!/ 422 /.test(e.message)) throw e; r = await pushOnce(vault, changes, deletions, message); } // nhánh vừa đổi → thử lại một lần từ đầu mới
      await vault.writeJson(SYNC_STATE_FILE, { pushed: current, fails: 0, nextAttemptAt: 0, lastCommit: r.sha, lastPushAt: new Date(now()).toISOString(), lastError: null });
      return { ok: true, pushed: changes.length, deleted: deletions.length, commit: r.sha, empty: r.empty, ms: now() - startedAt, reason };
    } catch (e) {
      const fails = (state.fails ?? 0) + 1, wait = Math.min(rules.baseBackoffMs * 2 ** (fails - 1), rules.maxBackoffMs);
      await vault.writeJson(SYNC_STATE_FILE, { ...state, fails, nextAttemptAt: now() + wait, lastError: clean(e.message) });
      log.warn?.(`[brain] đồng bộ lỗi (lần ${fails}): ${clean(e.message)}`);
      return { ok: false, error: clean(e.message), fails };
    }
  }

  return {
    /** Một lượt đồng bộ; gọi chồng thì dùng chung lượt đang chạy. */
    run(reason = "lô") {
      running ??= runInner(reason).then((r) => { last = { ...r, at: new Date(now()).toISOString() }; return r; }).finally(() => { running = null; });
      return running;
    },
    async status() {
      const st = await getVault().readJson(SYNC_STATE_FILE, null);
      return {
        enabled: config.enabled, repo: config.repo, branch: config.branch,
        lastPushAt: st?.lastPushAt ?? null, lastCommit: st?.lastCommit ?? null, files: Object.keys(st?.pushed ?? {}).length,
        fails: st?.fails ?? 0, nextAttemptAt: st?.nextAttemptAt ? new Date(st.nextAttemptAt).toISOString() : null, lastError: st?.lastError ?? null, last,
      };
    },
  };
}
