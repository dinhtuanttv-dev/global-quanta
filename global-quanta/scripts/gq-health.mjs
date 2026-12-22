#!/usr/bin/env node
// gq-health — kiểm nhanh sức khoẻ dự án, CHỈ ĐỌC, 0 đồng. Không sửa tệp, không commit, không đổi biến, không deploy, không gọi API trả phí.
//
//   node scripts/gq-health.mjs                  kiểm đủ (tsc, lint:ui, test theo tệp đổi, git, PR, Vercel main, Gateway), tối đa ~55 s
//   node scripts/gq-health.mjs --quick          chỉ phần nhanh (git, PR, Vercel main, Gateway) + kết quả nặng lần trước từ bộ nhớ đệm
//   node scripts/gq-health.mjs --hook=session   dạng hook SessionStart của Claude Code: in JSON (systemMessage + additionalContext), tự khởi chạy làm mới nền
//   node scripts/gq-health.mjs --hook=post-edit dạng hook PostToolUse (Edit|Write): đọc stdin, chạy test liên quan tệp vừa sửa, chỉ lên tiếng khi có vấn đề
//   node scripts/gq-health.mjs --refresh        chạy NỀN các kiểm nặng (tsc, lint:ui, test backend đầy đủ, vitest đầy đủ) và ghi bộ nhớ đệm
//   node scripts/gq-health.mjs --json           in kết quả dạng JSON
//
// Luật: luôn thoát mã 0 ở chế độ hook (lỗi của chính script chỉ được báo, không làm dừng phiên). Không đọc .env, không in khoá.
// Gateway: chỉ GET công khai /health và /api/market/features (đặt GQ_GATEWAY_URL để đổi địa chỉ mặc định).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, ".."); // .../global-quanta
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z-]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const GATEWAY = (process.env.GQ_GATEWAY_URL || "https://gateway-production-1da0.up.railway.app").replace(/\/+$/, "");
const FULL_BUDGET_MS = 55_000, QUICK_BUDGET_MS = 11_000, POST_EDIT_BUDGET_MS = 28_000;
const CACHE_MAX_AGE_MIN = 30;
// Lỗi sẵn có, đã biết (CLAUDE.md / gq-bugfixer): không tính là lỗi mới.
const KNOWN_FRONT_FAIL = [/uiLint\.test\.ts/, /watchlistSync/];

const REPO = (() => { const r = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd: APP, encoding: "utf8" }); return r.status === 0 ? path.resolve(r.stdout.trim()) : path.resolve(APP, ".."); })();
const CACHE_DIR = path.join(os.tmpdir(), `gq-health-${crypto.createHash("sha1").update(REPO.toLowerCase()).digest("hex").slice(0, 10)}`);
const CACHE_FILE = path.join(CACHE_DIR, "last.json"), LOCK_FILE = path.join(CACHE_DIR, "refresh.lock");

const sec = (ms) => `${(ms / 1000).toFixed(1).replace(".", ",")} s`;
const ago = (t) => { const m = Math.round((Date.now() - t) / 60_000); return m < 1 ? "vừa xong" : m < 90 ? `${m} phút trước` : `${Math.round(m / 60)} giờ trước`; };
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return null; } };

/** Chạy lệnh có hạn giờ, không qua shell. → { code, out, ms, timedOut } (không bao giờ ném lỗi). */
function run(cmd, a, { cwd = APP, timeout = 20_000 } = {}) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    let out = "", done = false, timedOut = false, child;
    const finish = (code) => { if (done) return; done = true; clearTimeout(timer); resolve({ code, out, ms: Date.now() - t0, timedOut }); };
    try { child = spawn(cmd, a, { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, CI: "1", FORCE_COLOR: "0", NO_COLOR: "1" } }); }
    catch (e) { return resolve({ code: -1, out: String(e?.message ?? e), ms: 0, timedOut: false }); }
    const timer = setTimeout(() => { timedOut = true; try { if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true }); else child.kill("SIGKILL"); } catch { /* đã thoát */ } finish(-2); }, timeout);
    child.stdout.on("data", (d) => { if (out.length < 400_000) out += d; });
    child.stderr.on("data", (d) => { if (out.length < 400_000) out += d; });
    child.on("error", (e) => { out += String(e?.message ?? e); finish(-1); });
    child.on("close", (c) => finish(c ?? -1));
  });
}
const git = (a, o) => run("git", a, { cwd: REPO, timeout: 8000, ...o });

const F = []; // phát hiện: { lv: "error"|"warn"|"ok"|"info", area, msg, hint? }
const add = (lv, area, msg, hint) => F.push({ lv, area, msg, ...(hint ? { hint } : {}) });

// ---------- kiểm nhanh ----------
async function checkGit() {
  const [br, st, ab] = await Promise.all([git(["branch", "--show-current"]), git(["status", "--porcelain"]), git(["rev-list", "--left-right", "--count", "origin/main...HEAD"])]);
  const branch = br.out.trim() || "(detached)";
  const lines = st.out.split(/\r?\n/).filter(Boolean);
  const tracked = lines.filter((l) => !l.startsWith("??")).length, untracked = lines.length - tracked;
  const [behind, ahead] = ab.code === 0 ? ab.out.trim().split(/\s+/).map(Number) : [null, null];
  let msg = `nhánh ${branch}; ${tracked} tệp đã sửa, ${untracked} tệp chưa theo dõi`;
  if (behind != null) msg += `; sau origin/main ${behind}, trước ${ahead} (theo lần fetch cuối)`;
  if (/[/\\]global-quanta-react_1$/i.test(REPO) && branch !== "main") add("warn", "git", `${msg}. Cây chính đang ở nhánh khác main.`, "Làm việc trong worktree riêng, đừng sửa cây chính.");
  else if (behind != null && behind > 50) add("warn", "git", msg, "Nhánh tụt xa origin/main: rebase trước khi làm tiếp.");
  else add("ok", "git", msg);
  const conflicts = lines.filter((l) => /^(UU|AA|DD|AU|UA|DU|UD)\s/.test(l)).length;
  if (conflicts) add("error", "git", `${conflicts} tệp đang xung đột chưa giải quyết.`, "Giải quyết xung đột trước khi làm tiếp.");
  return { branch, tracked, untracked };
}

async function ownerRepo() {
  const r = await git(["remote", "get-url", "origin"]);
  const m = /github\.com[:/]([^/]+)\/([^/.\s]+)/.exec(r.out);
  return m ? `${m[1]}/${m[2]}` : null;
}

async function checkPrs(repo) {
  const r = await run("gh", ["pr", "list", "--state", "open", "--limit", "40", "--json", "number,title,isDraft,headRefName,mergeable,statusCheckRollup"], { cwd: REPO, timeout: 9000 });
  if (r.code !== 0) { add("info", "PR", r.timedOut ? "gh quá giờ, bỏ qua kiểm PR." : "Không đọc được danh sách PR (gh chưa đăng nhập hoặc không có mạng)."); return; }
  let prs; try { prs = JSON.parse(r.out); } catch { add("info", "PR", "Không phân tích được đầu ra gh."); return; }
  const bad = [], vercel = [], conflict = [];
  for (const p of prs) {
    const roll = p.statusCheckRollup ?? [];
    const fails = roll.filter((c) => /FAIL|ERROR|TIMED_OUT/i.test(c.conclusion ?? c.state ?? ""));
    if (fails.some((c) => !/vercel/i.test(c.context ?? c.name ?? ""))) bad.push(p.number);
    else if (fails.length) vercel.push(p.number);
    if (p.mergeable === "CONFLICTING") conflict.push(p.number);
  }
  const drafts = prs.filter((p) => p.isDraft).length;
  const head = `${prs.length} PR mở (${drafts} nháp)`;
  if (bad.length) add("error", "PR", `${head}; kiểm tra lỗi (không phải Vercel) ở ${bad.map((n) => `#${n}`).join(", ")}.`, "Đọc kết quả kiểm tra của PR đó, rồi gọi gq-bugfixer nếu là lỗi mã.");
  if (conflict.length) add("warn", "PR", `${conflict.map((n) => `#${n}`).join(", ")} đang xung đột với base.`, "Cần rebase (điều phối viên làm).");
  if (vercel.length) add("warn", "PR", `Vercel báo lỗi ở ${vercel.map((n) => `#${n}`).join(", ")} — thường là hết lượt build, chưa chắc lỗi mã.`);
  if (!bad.length && !conflict.length && !vercel.length) add("ok", "PR", head);
  else if (!bad.length) add("info", "PR", head);
}

async function checkVercelMain(repo) {
  if (!repo) return;
  const r = await run("gh", ["api", `repos/${repo}/commits/main/status`, "--jq", "{state:.state,s:[.statuses[]|{c:.context,s:.state,d:.description}]}"], { cwd: REPO, timeout: 9000 });
  if (r.code !== 0) { add("info", "Vercel main", "Không đọc được trạng thái Vercel của main."); return; }
  let j; try { j = JSON.parse(r.out); } catch { return; }
  const v = (j.s ?? []).find((x) => /vercel/i.test(x.c)) ?? null;
  if (!v) { add("info", "Vercel main", `Không có trạng thái Vercel cho main (tổng: ${j.state}).`); return; }
  if (v.s === "success") add("ok", "Vercel main", "bản dựng main đạt");
  else if (v.s === "pending") add("info", "Vercel main", "đang dựng main");
  else if (/rate|limit|quota/i.test(v.d ?? "")) add("warn", "Vercel main", `hết lượt build Vercel ("${String(v.d).slice(0, 80)}") — không phải lỗi mã.`, "Chờ Vercel mở lại, đừng đẩy thêm.");
  else add("error", "Vercel main", `bản dựng main lỗi: ${String(v.d ?? v.s).slice(0, 100)}`, "Đọc nhật ký bản dựng Vercel của main rồi gọi gq-bugfixer.");
}

async function getJson(url, ms) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(url, { signal: ac.signal, headers: { accept: "application/json" } }); return { ok: r.ok, status: r.status, json: await r.json().catch(() => null) }; }
  catch (e) { return { ok: false, status: 0, err: e?.name === "AbortError" ? "quá giờ" : "không kết nối được" }; }
  finally { clearTimeout(t); }
}
async function checkGateway() {
  const [h, f] = await Promise.all([getJson(`${GATEWAY}/health`, 7000), getJson(`${GATEWAY}/api/market/features`, 7000)]);
  if (!h.ok) { add("error", "Gateway", `/health ${h.status ? `trả HTTP ${h.status}` : h.err}.`, "Xem railway logs đã lọc khoá (cần được giao đích danh); nghi OOM hoặc đang khởi động lại."); }
  else {
    const m = h.json?.memory ?? {}, pct = m.heapLimitMb ? Math.round((100 * m.heapUsedMb) / m.heapLimitMb) : null;
    const stall = (h.json?.eventLoop?.stallsOver200Ms ?? []).length;
    const msg = `status ${h.json?.status}; heap ${m.heapUsedMb}/${m.heapLimitMb} MB${pct != null ? ` (${pct}%)` : ""}; RSS ${m.rssMb} MB; uptime ${h.json?.uptimeSec != null ? `${Math.round(h.json.uptimeSec / 3600)} giờ` : "?"}; ${stall} lần đứng vòng lặp >200 ms gần đây`;
    if (h.json?.status !== "ok") add("error", "Gateway", msg, "Gateway báo không ổn: xem log.");
    else if (pct != null && pct >= 92) add("error", "Gateway", msg, "Heap sát trần, nguy cơ OOM: gọi gq-bugfixer tìm nguồn tăng bộ nhớ.");
    else if (pct != null && pct >= 80) add("warn", "Gateway", msg, "Heap cao: lấy mẫu vài lần, theo dõi.");
    else if (h.json?.uptimeSec != null && h.json.uptimeSec < 600) add("warn", "Gateway", `${msg} (mới khởi động lại <10 phút)`, "Có thể vừa crash/OOM: xem log.");
    else add("ok", "Gateway /health", msg);
  }
  if (!f.ok) add("warn", "Gateway", `/api/market/features ${f.status ? `trả HTTP ${f.status}` : f.err}.`);
  else if (f.json && typeof f.json === "object") { const keys = Object.keys(f.json), on = keys.filter((k) => f.json[k] === true); add("ok", "Gateway cờ", `${on.length}/${keys.length} cờ đang bật`); }
}

// ---------- kiểm nặng ----------
const tscBin = path.join(APP, "node_modules", "typescript", "bin", "tsc");
const hasNm = fs.existsSync(path.join(APP, "node_modules"));
async function heavyTsc(timeout) {
  if (!fs.existsSync(tscBin)) return { skipped: "không có node_modules" };
  const r = await run(process.execPath, [tscBin, "--noEmit", "-p", "."], { timeout });
  if (r.timedOut) return { timedOut: true, ms: r.ms };
  const errs = r.out.split(/\r?\n/).filter((l) => /error TS\d+/.test(l));
  return { ok: r.code === 0, errors: errs.length, sample: errs.slice(0, 3).map((l) => l.slice(0, 160)), ms: r.ms };
}
async function heavyLint(timeout) {
  const r = await run(process.execPath, ["scripts/ui-lint.mjs"], { timeout });
  if (r.timedOut) return { timedOut: true, ms: r.ms };
  return { ok: r.code === 0, ms: r.ms, tail: r.out.trim().split(/\r?\n/).slice(-2).join(" | ").slice(0, 200) };
}
const parseNodeTest = (o) => { const g = (k) => Number((new RegExp(`^# ${k} (\\d+)`, "m").exec(o) ?? [])[1] ?? NaN); return { tests: g("tests"), pass: g("pass"), fail: g("fail"), cancelled: g("cancelled") }; };
async function backendTests(files, timeout) {
  const cwd = path.join(APP, "backend");
  const a = ["--test", "--test-reporter=tap", ...(files?.length ? files : [])];
  const r = await run(process.execPath, a, { cwd, timeout });
  if (r.timedOut) return { timedOut: true, ms: r.ms };
  const c = parseNodeTest(r.out);
  const failed = [...r.out.matchAll(/^not ok \d+ - (.+)$/gm)].map((m) => m[1].slice(0, 100)).slice(0, 4);
  return { ok: r.code === 0 && c.fail === 0 && c.cancelled === 0, ...c, failed, ms: r.ms };
}
async function frontTests(files, timeout) {
  const bin = path.join(APP, "node_modules", "vitest", "vitest.mjs");
  if (!fs.existsSync(bin)) return { skipped: "không có vitest" };
  const r = await run(process.execPath, [bin, "run", "--reporter=dot", ...(files ?? [])], { timeout });
  if (r.timedOut) return { timedOut: true, ms: r.ms };
  const failFiles = [...new Set([...r.out.matchAll(/FAIL\s+(\S+)/g)].map((m) => m[1]))];
  const fresh = failFiles.filter((f) => !KNOWN_FRONT_FAIL.some((re) => re.test(f)));
  return { ok: r.code === 0 || (failFiles.length > 0 && fresh.length === 0), known: failFiles.length - fresh.length, failed: fresh.slice(0, 4), ms: r.ms };
}

/** Tệp test liên quan tới danh sách tệp đã đổi (đường dẫn tương đối gốc repo, dấu /). */
function relatedTests(changed) {
  const back = new Set(), front = new Set();
  for (const f of changed) {
    const rel = f.replace(/^global-quanta\//, "");
    if (/\.(test|spec)\.[jt]sx?$/.test(rel)) { (rel.startsWith("backend/") ? back : front).add(rel); continue; }
    if (rel.startsWith("backend/src/") && /\.m?js$/.test(rel)) {
      const base = path.basename(rel).replace(/\.m?js$/, "");
      for (const c of [`backend/test/${base}.test.js`, `backend/test/${base}.test.mjs`]) if (fs.existsSync(path.join(APP, c))) back.add(c);
    } else if (/^src\/.*\.tsx?$/.test(rel)) {
      const stem = rel.replace(/\.tsx?$/, "");
      for (const c of [`${stem}.test.ts`, `${stem}.test.tsx`]) if (fs.existsSync(path.join(APP, c))) front.add(c);
    }
  }
  return { back: [...back].slice(0, 12), front: [...front].slice(0, 12) };
}
async function changedFiles() {
  const [a, b] = await Promise.all([git(["diff", "--name-only", "origin/main"]), git(["ls-files", "--others", "--exclude-standard", "--", "global-quanta"])]);
  return [...a.out.split(/\r?\n/), ...b.out.split(/\r?\n/)].filter(Boolean).filter((f) => !/[\\/]\.tmp-/.test(f));
}

function reportHeavy(name, r, { cached = false, at = null, label = null } = {}) {
  const area = label ?? name;
  const tag = cached && at ? ` (kết quả ${ago(at)})` : "";
  if (!r) return;
  if (r.skipped) return add("info", area, `bỏ qua: ${r.skipped}`);
  if (r.timedOut) return add("info", area, `chưa xong trong hạn giờ — dùng kết quả lần trước.`);
  if (name === "tsc") return r.ok ? add("ok", "tsc", `0 lỗi${tag}`) : add("error", "tsc", `${r.errors} lỗi kiểu${tag}${r.sample?.length ? `: ${r.sample[0]}` : ""}`, "Có thể là việc dở của phiên khác trên cây này; nếu là nhánh sạch thì gọi gq-bugfixer.");
  if (name === "lint:ui") return r.ok ? add("ok", "lint:ui", `không vượt trần${tag}`) : add("error", "lint:ui", `vượt trần${tag}: ${r.tail}`, "Không nâng trần; sửa chỗ vi phạm.");
  if (name === "test backend") { const n = r.tests ? `${r.pass}/${r.tests}` : ""; return r.ok ? add("ok", area, `${n || "đạt"}${tag}`) : add("error", area, `${r.fail} lỗi, ${r.cancelled} huỷ${r.failed?.length ? `: ${r.failed.join("; ")}` : ""}${tag}`, "Chạy lại riêng tệp lỗi; gọi gq-bugfixer nếu lặp lại (có thể do test chập chờn)."); }
  if (name === "test frontend") return r.ok ? add("ok", area, `đạt${r.known ? ` (${r.known} tệp lỗi sẵn có đã biết)` : ""}${tag}`) : add("error", area, `lỗi: ${(r.failed ?? []).join("; ") || "xem vitest"}${tag}`, "Chạy lại riêng tệp lỗi; gọi gq-bugfixer.");
}

// ---------- bộ nhớ đệm + làm mới nền ----------
const headSha = async () => (await git(["rev-parse", "--short", "HEAD"])).out.trim();
function lockedRecently() { try { return Date.now() - fs.statSync(LOCK_FILE).mtimeMs < 15 * 60_000; } catch { return false; } }
function spawnRefresh() {
  if (lockedRecently()) return false;
  try { fs.mkdirSync(CACHE_DIR, { recursive: true }); fs.writeFileSync(LOCK_FILE, String(process.pid)); } catch { return false; }
  try { spawn(process.execPath, [fileURLToPath(import.meta.url), "--refresh"], { cwd: APP, detached: true, stdio: "ignore", windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: process.env.CLAUDE_PROJECT_DIR ?? "" } }).unref(); return true; } catch { return false; }
}
async function doRefresh() {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(LOCK_FILE, String(process.pid));
  try {
    const sha = await headSha();
    const [tsc, lint] = hasNm ? await Promise.all([heavyTsc(240_000), heavyLint(60_000)]) : [{ skipped: "không có node_modules" }, { skipped: "không có node_modules" }];
    const back = fs.existsSync(path.join(APP, "backend", "node_modules")) ? await backendTests(null, 600_000) : { skipped: "không có node_modules backend" };
    const front = hasNm ? await frontTests(null, 600_000) : { skipped: "không có node_modules" };
    fs.writeFileSync(CACHE_FILE, JSON.stringify({ at: Date.now(), sha, tsc, lint, back, front }));
  } finally { try { fs.unlinkSync(LOCK_FILE); } catch { /* đã xoá */ } }
}
function useCache(cache, { only = null } = {}) {
  if (!cache) { add("info", "kiểm nặng", "chưa có kết quả tsc / test đầy đủ; đang chạy nền, lần mở phiên sau sẽ có."); return; }
  const want = (k) => !only || only.includes(k);
  if (want("tsc")) reportHeavy("tsc", cache.tsc, { cached: true, at: cache.at });
  if (want("lint")) reportHeavy("lint:ui", cache.lint, { cached: true, at: cache.at });
  if (want("back")) reportHeavy("test backend", cache.back, { cached: true, at: cache.at, label: "test backend đầy đủ" });
  if (want("front")) reportHeavy("test frontend", cache.front, { cached: true, at: cache.at, label: "test frontend đầy đủ" });
}

// ---------- đầu ra ----------
const ICON = { error: "❌", warn: "⚠️", ok: "✅", info: "ℹ️" };
function summarize(ms, { forContext = false } = {}) {
  const n = (lv) => F.filter((x) => x.lv === lv).length;
  const e = n("error"), w = n("warn"), ok = n("ok");
  const head = `gq-health: ${e ? `${e} LỖI` : "0 lỗi"}, ${w} cảnh báo, ${ok} đạt (${sec(ms)})`;
  const order = { error: 0, warn: 1, info: 2, ok: 3 };
  const lines = [...F].sort((a, b) => order[a.lv] - order[b.lv]).map((x) => `${ICON[x.lv]} ${x.area}: ${x.msg}${x.hint && x.lv !== "ok" ? `\n     → ${x.hint}` : ""}`);
  const tip = e || w ? `\nGợi ý: nhờ Claude "dùng gq-bugfixer rà các cảnh báo trên" (chỉ đề xuất, chỉ sửa khi bạn đồng ý, mỗi lỗi một PR nháp).` : "";
  return { head, body: `${head}\n${lines.join("\n")}${tip}`, e, w, forContext };
}
const emit = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);

async function quickAll() {
  const repo = await ownerRepo();
  await Promise.all([checkGit(), checkPrs(repo), checkVercelMain(repo), checkGateway()]);
}

async function main() {
  const t0 = Date.now();
  if (process.env.GQ_HEALTH_OFF === "1" && args.hook) return; // tắt hook: đặt GQ_HEALTH_OFF=1 (hoặc xem docs/gq-health.md)
  if (args.refresh) { await doRefresh(); return; }

  if (args["hook"] === "session") {
    const hard = setTimeout(() => { emit({ systemMessage: "gq-health: quá giờ, bỏ qua (phiên vẫn chạy bình thường)." }); process.exit(0); }, QUICK_BUDGET_MS + 3000);
    hard.unref?.();
    await Promise.race([quickAll(), new Promise((r) => setTimeout(r, QUICK_BUDGET_MS))]);
    const cache = readJson(CACHE_FILE), sha = await headSha();
    useCache(cache);
    if (!cache || Date.now() - cache.at > CACHE_MAX_AGE_MIN * 60_000 || cache.sha !== sha) spawnRefresh();
    const s = summarize(Date.now() - t0, { forContext: true });
    if (s.e || s.w) {
      emit({
        systemMessage: `${s.head} — chi tiết ở tin nhắn đầu của Claude.`,
        hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: `[gq-health tự động, chỉ đọc] Kết quả kiểm đầu phiên:\n${s.body}\n\nHướng dẫn cho Claude: ở TIN NHẮN ĐẦU TIÊN hãy báo ngắn gọn bằng tiếng Việt các mục ❌/⚠️ ở trên (xếp lỗi trước, cảnh báo sau) rồi hỏi người dùng có muốn gọi gq-bugfixer không. KHÔNG tự sửa, không commit, không đẩy, không merge. Mục Vercel "hết lượt build" không phải lỗi mã.` },
      });
    } else {
      emit({ systemMessage: s.head, hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: `[gq-health tự động] ${s.head}. Mọi mục đều đạt; không cần nhắc người dùng.` } });
    }
    return;
  }

  if (args["hook"] === "post-edit") {
    let input = ""; try { input = fs.readFileSync(0, "utf8"); } catch { /* không có stdin */ }
    let ev = {}; try { ev = JSON.parse(input); } catch { /* bỏ qua */ }
    const fp = ev?.tool_input?.file_path ?? ev?.tool_response?.filePath ?? null;
    if (!fp) return;
    const abs = path.resolve(fp), rel = path.relative(REPO, abs).split(path.sep).join("/");
    if (rel.startsWith("..") || !rel.startsWith("global-quanta/")) return;
    const msgs = [];
    if (/(^|\/)(anom|risk|rank|anom2|risk2)Defs\.js$/.test(rel) || /Defs\.js$/.test(rel)) msgs.push(`⚠️ Bạn vừa sửa tệp khoá băm ${rel}. Luật: không sửa *Defs.js đã khoá (đổi luật cần prereg mới và quyết định của chủ dự án). Hoàn tác nếu không cố ý.`);
    const { back, front } = relatedTests([rel]);
    // chống chạy dồn: cùng một tệp trong 15 s thì bỏ qua
    const key = path.join(CACHE_DIR, `pe-${crypto.createHash("sha1").update(rel).digest("hex").slice(0, 8)}`);
    try { fs.mkdirSync(CACHE_DIR, { recursive: true }); if (Date.now() - fs.statSync(key).mtimeMs < 15_000) { if (msgs.length) emit({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: `[gq-health] ${msgs.join("\n")}` } }); return; } } catch { /* chưa có */ }
    try { fs.writeFileSync(key, "1"); } catch { /* bỏ qua */ }
    const jobs = [];
    if (back.length && fs.existsSync(path.join(APP, "backend", "node_modules"))) jobs.push(backendTests(back.map((f) => f.replace(/^backend\//, "")), POST_EDIT_BUDGET_MS).then((r) => ["backend", r]));
    if (front.length && hasNm) jobs.push(frontTests(front, POST_EDIT_BUDGET_MS).then((r) => ["frontend", r]));
    for (const [k, r] of await Promise.all(jobs)) {
      if (r.timedOut || r.skipped || r.ok) continue;
      msgs.push(`❌ Test liên quan tệp vừa sửa (${rel}) đang LỖI (${k}): ${(r.failed ?? []).join("; ") || `${r.fail ?? "?"} lỗi`}. Hãy cho người dùng biết; không tự sửa ngoài phạm vi việc đang làm.`);
    }
    if (msgs.length) emit({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: `[gq-health tự động, chỉ cảnh báo] ${msgs.join("\n")}` } });
    return;
  }

  // chế độ thủ công
  const repo = await ownerRepo();
  const budget = args.quick ? QUICK_BUDGET_MS : FULL_BUDGET_MS;
  const left = () => Math.max(3000, budget - (Date.now() - t0) - 2000);
  const jobs = [quickAll()];
  if (!args.quick) {
    const ch = await changedFiles(), { back, front } = relatedTests(ch);
    if (hasNm) {
      jobs.push(heavyTsc(left()).then((r) => reportHeavy("tsc", r)));
      jobs.push(heavyLint(left()).then((r) => reportHeavy("lint:ui", r)));
      if (front.length) jobs.push(frontTests(front, left()).then((r) => reportHeavy("test frontend", r)));
    } else add("info", "tsc", "bỏ qua: worktree này chưa có node_modules.");
    if (back.length && fs.existsSync(path.join(APP, "backend", "node_modules"))) jobs.push(backendTests(back.map((f) => f.replace(/^backend\//, "")), left()).then((r) => reportHeavy("test backend", r)));
    else if (!back.length) add("info", "test backend", "không có tệp test backend liên quan tới thay đổi; xem kết quả đầy đủ lần trước bên dưới.");
    if (!front.length && !back.length) add("info", "test theo tệp", "không có test liên quan tới các tệp đã đổi.");
    useCache(readJson(CACHE_FILE), { only: ["back", "front"] });
  } else useCache(readJson(CACHE_FILE));
  await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, budget))]);
  if (!args.quick) spawnRefresh();
  const s = summarize(Date.now() - t0);
  if (args.json) emit({ findings: F, errors: s.e, warnings: s.w, ms: Date.now() - t0 });
  else process.stdout.write(`${s.body}\n`);
  process.exit(0);
}

main().then(() => process.exit(0), (e) => {
  // Script lỗi → chỉ báo, không dừng phiên.
  const msg = `gq-health gặp lỗi nội bộ và bị bỏ qua: ${String(e?.message ?? e).slice(0, 120)}`;
  if (args.hook) emit({ systemMessage: msg }); else console.error(msg);
  process.exit(0);
});
