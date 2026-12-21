// RISK-r1: script kiểm định chạy được trên dữ liệu giả, chặn thư mục dữ liệu trong repo (repo công khai).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { writeSynthData } from "./helpers/quantSynth.js";

const SCRIPT = fileURLToPath(new URL("../scripts/risk-r1-validate.mjs", import.meta.url));
const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", env: { ...process.env, RISK_R1_OOS_APPROVED: "" } });

test("pha panel đọc dữ liệu đã tải, đếm mẫu, ghi câu thiên lệch sống sót", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "risk-r1-"));
  writeSynthData(dir, { n: 300, k: 5, seed: 4 });
  const r = run("panel", dir);
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(r.stdout);
  assert.equal(j.prereg, "RISK-r1");
  assert.equal(j.data.tickers, 5);
  assert.ok(j.samples > 100 && j.labeled < j.samples);
  assert.match(j.survivorship, /thiên lệch sống sót/);
});

test("chặn thư mục dữ liệu nằm trong repo", () => {
  const inRepo = fileURLToPath(new URL("./fixtures/", import.meta.url));
  const r = run("panel", inRepo);
  assert.equal(r.status, 3);
  assert.match(r.stderr, /ngoài repo/);
});

test("pha dev chạy walk-forward, chọn λ, ghi báo cáo; OOS bị khoá khi chưa duyệt và chỉ chạy được một lần", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "risk-r1-")), out = fs.mkdtempSync(path.join(os.tmpdir(), "risk-r1-out-"));
  writeSynthData(dir, { n: 1300, k: 12, seed: 9 });
  const dev = run("dev", dir, out);
  assert.equal(dev.status, 0, dev.stderr);
  const rep = JSON.parse(fs.readFileSync(path.join(out, "risk-r1-dev-report.json"), "utf8"));
  assert.equal(rep.phase, "dev"); assert.equal(rep.nTrials, 11);
  assert.match(rep.selected.V, /^V-HARX-/); assert.match(rep.selected.D, /^D-LOGIT-/);
  assert.ok(rep.window.to <= "2024-12-31" && rep.window.samples > 1000);
  assert.ok(rep.vol.qlike["V-HAR"] != null && rep.down.brier["D-BASE"] != null);
  assert.match(rep.verdict, /chỉ mô tả/);
  assert.match(rep.survivorship, /thiên lệch sống sót/);

  const locked = run("oos", dir, out);
  assert.equal(locked.status, 5); assert.match(locked.stderr, /KHOÁ/);
  assert.ok(!fs.existsSync(path.join(out, "risk-r1-oos-report.json")));
  const env = { ...process.env, RISK_R1_OOS_APPROVED: "1" };
  const once = spawnSync(process.execPath, [SCRIPT, "oos", dir, out], { encoding: "utf8", env });
  assert.equal(once.status, 0, once.stderr);
  const oos = JSON.parse(fs.readFileSync(path.join(out, "risk-r1-oos-report.json"), "utf8"));
  assert.ok(oos.window.from >= "2025-01-02" && oos.window.to <= "2026-11-30");
  assert.equal(oos.selected.V, rep.selected.V, "OOS dùng đúng λ đã chọn trên DEV");
  assert.match(oos.verdict, /^OOS: biến động (ĐẠT|KHÔNG ĐẠT)/);
  const twice = spawnSync(process.execPath, [SCRIPT, "oos", dir, out], { encoding: "utf8", env });
  assert.equal(twice.status, 2); assert.match(twice.stderr, /không chạy lại/);
});
