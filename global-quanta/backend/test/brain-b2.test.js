// Bộ não AI Thần đèn B2 (docs/than-den/04, R23/R34/R35): tác nhân Đồng bộ đẩy kho lên repo GitHub riêng qua Git Data API.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { BRAIN_ROOT } from "../src/market/brain/md.js";
import { createVault } from "../src/market/brain/vault.js";
import { createSyncer, gitBlobSha, syncConfigFromEnv, SYNC_STATE_FILE } from "../src/market/brain/syncer.js";

const TOKEN = "github_pat_TESTONLY_abcdef0123456789";
const quiet = { warn() {} };

/** GitHub giả: một nhánh, cây phẳng path → nội dung; ghi lại mọi lời gọi. */
function fakeGitHub({ failWith = null } = {}) {
  const calls = [], trees = new Map(), commits = new Map();
  let n = 0;
  const id = () => crypto.createHash("sha1").update(String(++n)).digest("hex");
  const t0 = id(); trees.set(t0, new Map([["README.md", "x"]]));
  const c0 = id(); commits.set(c0, { tree: t0 });
  let head = c0;
  const fetchImpl = async (url, init) => {
    const u = new URL(url), path = u.pathname.replace(/^\/repos\/[^/]+\/[^/]+/, ""), body = init.body ? JSON.parse(init.body) : null;
    calls.push({ method: init.method, path, auth: init.headers.authorization, body });
    const reply = (status, j) => ({ ok: status < 300, status, json: async () => j });
    if (failWith) return reply(failWith.status, { message: failWith.message });
    if (init.method === "GET" && path === "/git/ref/heads/main") return reply(200, { object: { sha: head } });
    if (init.method === "GET" && path.startsWith("/git/commits/")) return reply(200, { tree: { sha: commits.get(path.split("/").pop()).tree } });
    if (init.method === "POST" && path === "/git/trees") {
      const t = new Map(trees.get(body.base_tree));
      for (const e of body.tree) { if (e.sha === null) t.delete(e.path); else t.set(e.path, e.content); }
      const same = [...t].length === trees.get(body.base_tree).size && [...t].every(([k, v]) => trees.get(body.base_tree).get(k) === v);
      if (same) return reply(201, { sha: body.base_tree });
      const s = id(); trees.set(s, t); return reply(201, { sha: s });
    }
    if (init.method === "POST" && path === "/git/commits") { assert.deepEqual(body.parents, [head]); const s = id(); commits.set(s, { tree: body.tree, message: body.message }); return reply(201, { sha: s }); }
    if (init.method === "PATCH" && path === "/git/refs/heads/main") { head = body.sha; return reply(200, {}); }
    return reply(404, { message: "Not Found" });
  };
  return { fetchImpl, calls, files: () => trees.get(commits.get(head).tree), head: () => head, commits };
}
const cfg = { enabled: true, repo: "o/brain", branch: "main" };

test("gitBlobSha khớp git hash-object; cấu hình: không token → tắt, repo sai dạng → tắt", () => {
  assert.equal(gitBlobSha("hello\n"), "ce013625030ba8dba906f756967f9e9ca394464a");
  assert.equal(syncConfigFromEnv({}).enabled, false);
  assert.equal(syncConfigFromEnv({ BRAIN_GIT_TOKEN: "x" }).enabled, true);
  assert.equal(syncConfigFromEnv({ BRAIN_GIT_TOKEN: "x" }).repo, "dinhtuanttv-dev/global-quanta-brain");
  assert.equal(syncConfigFromEnv({ BRAIN_GIT_TOKEN: "x", BRAIN_SYNC: "off" }).enabled, false);
  assert.equal(syncConfigFromEnv({ BRAIN_GIT_TOKEN: "x", BRAIN_GIT_REPO: "../evil" }).enabled, false);
});

test("R35: lần đầu đẩy mọi ghi chú trong một commit; lần sau không đổi → không gọi GitHub; đổi một ghi chú → chỉ gửi ghi chú đó", async () => {
  const vault = createVault(), G = fakeGitHub();
  await vault.write(`${BRAIN_ROOT}/10-Ma/VPL.md`, "# VPL\n");
  await vault.write(`${BRAIN_ROOT}/00-Phien/Phiên 2026-12-10.md`, "# Phiên\n");
  await vault.writeJson("_state/brain-state.json", { secret: "không đẩy trạng thái" });
  const s = createSyncer({ getVault: () => vault, getToken: () => TOKEN, config: cfg, fetchImpl: G.fetchImpl, log: quiet });
  const r1 = await s.run("ghi chép");
  assert.equal(r1.ok, true); assert.equal(r1.pushed, 2);
  assert.deepEqual([...G.files().keys()].sort(), ["Global Quanta/00-Phien/Phiên 2026-12-10.md", "Global Quanta/10-Ma/VPL.md", "README.md"]);
  assert.equal(G.calls.filter((c) => c.path === "/git/commits" && c.method === "POST").length, 1);
  assert.match(G.commits.get(G.head()).message, /^brain: ghi chép — 2 ghi chú đổi/);
  const before = G.calls.length;
  assert.deepEqual(await s.run(), { ok: true, pushed: 0, reason: "lô" });
  assert.equal(G.calls.length, before, "không đổi gì → không gọi GitHub");
  await vault.write(`${BRAIN_ROOT}/10-Ma/VPL.md`, "# VPL\nmới\n");
  const r3 = await s.run();
  assert.equal(r3.pushed, 1);
  const lastTree = G.calls.filter((c) => c.path === "/git/trees").pop();
  assert.deepEqual(lastTree.body.tree.map((e) => e.path), ["Global Quanta/10-Ma/VPL.md"]);
  assert.equal(G.files().get("Global Quanta/10-Ma/VPL.md"), "# VPL\nmới\n");
  const st = await s.status();
  assert.equal(st.files, 2); assert.equal(st.fails, 0); assert.equal(st.lastCommit, G.head());
});

test("R34: không token → tắt, không gọi mạng; lỗi GitHub → lùi dần, thông báo không lộ token; trạng thái không chứa token", async () => {
  const vault = createVault();
  await vault.write(`${BRAIN_ROOT}/10-Ma/VPL.md`, "# VPL\n");
  let fetched = 0;
  const off = createSyncer({ getVault: () => vault, getToken: () => "", config: cfg, fetchImpl: async () => { fetched++; }, log: quiet });
  assert.deepEqual(await off.run(), { ok: false, skipped: "disabled" }); assert.equal(fetched, 0);

  let t = 1_000_000;
  const G = fakeGitHub({ failWith: { status: 401, message: `Bad credentials ${TOKEN}` } });
  const warns = [];
  const s = createSyncer({ getVault: () => vault, getToken: () => TOKEN, config: cfg, fetchImpl: G.fetchImpl, now: () => t, log: { warn: (m) => warns.push(m) } });
  const r = await s.run();
  assert.equal(r.ok, false); assert.equal(r.fails, 1); assert.match(r.error, /GitHub 401/);
  assert.ok(G.calls.every((c) => c.auth === `Bearer ${TOKEN}`));
  const dump = JSON.stringify([r, await s.status(), warns, await vault.readJson(SYNC_STATE_FILE)]);
  assert.ok(!dump.includes(TOKEN), "token không được lộ");
  assert.equal((await s.run()).skipped, "backoff");
  t += 5 * 60_000 + 1;
  assert.equal((await s.run()).fails, 2);
  assert.equal((await s.status()).nextAttemptAt, new Date(t + 10 * 60_000).toISOString(), "lùi gấp đôi");
});

test("ghi chú bị xoá khỏi kho → xoá trên repo; gọi chồng dùng chung một lượt", async () => {
  const vault = createVault(), G = fakeGitHub();
  await vault.write(`${BRAIN_ROOT}/a.md`, "a"); await vault.write(`${BRAIN_ROOT}/b.md`, "b");
  const s = createSyncer({ getVault: () => vault, getToken: () => TOKEN, config: cfg, fetchImpl: G.fetchImpl, log: quiet });
  const [x, y] = await Promise.all([s.run(), s.run()]);
  assert.equal(x, y);
  // Giả lập kho mất một ghi chú (vd. dựng lại): trạng thái còn b.md nhưng kho chỉ còn a.md.
  const st = await vault.readJson(SYNC_STATE_FILE);
  await vault.writeJson(SYNC_STATE_FILE, { ...st, pushed: { ...st.pushed, [`${BRAIN_ROOT}/c.md`]: "deadbeef" } });
  G.files().set(`${BRAIN_ROOT}/c.md`, "c");
  const r = await s.run();
  assert.equal(r.deleted, 1); assert.ok(!G.files().has(`${BRAIN_ROOT}/c.md`));
});
