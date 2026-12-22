// T-180: OOS chung. Pha oos của RISK-r1 / RISK-r2 / ANOM-r1 / ANOM-r2 chỉ chạy qua lệnh gộp, cùng một lần duyệt.
// Test này KHÔNG đặt bất kỳ biến duyệt OOS nào (cả riêng lẻ lẫn chung): chỉ kiểm các đường từ chối và hàm cổng thuần với env giả.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { JOINT, JOINT_TOKEN_ENV, claimOosLock, jointAuthorized, jointGate, jointLockPath } from "../src/market/quant/oosLock.js";
import { ANOM_PREREG } from "../src/market/quant/anomDefs.js";
import { ANOM2_PREREG } from "../src/market/quant/anom2Defs.js";
import { PREREG as RISK_PREREG } from "../src/market/quant/riskDefs.js";
import { RISK2_PREREG } from "../src/market/quant/risk2Defs.js";
import { writeSynthData } from "./helpers/quantSynth.js";

const scripts = (f) => fileURLToPath(new URL(`../scripts/${f}`, import.meta.url));
const stripApprovals = () => { const e = { ...process.env }; for (const k of Object.keys(e)) if (/OOS_(APPROVED|JOINT)/.test(k) || k === JOINT_TOKEN_ENV) delete e[k]; return e; };
const AFTER = Date.parse("2026-12-24T16:00:01+07:00"), BEFORE = Date.parse("2026-12-24T15:59:59+07:00");
const P = { risk: [RISK_PREREG, RISK2_PREREG], anom: [ANOM_PREREG, ANOM2_PREREG] };

test("cổng chung: cần duyệt CHUNG đúng '1'; duyệt riêng r1 hoặc r2 không mở khoá; trước 16:00 24/12 và khi đã dùng đều bị từ chối", () => {
  for (const model of ["risk", "anom"]) {
    const [p1, p2] = P[model], J = JOINT[model], base = { model, prereg1: p1, prereg2: p2, now: AFTER, exists: {} };
    assert.equal(jointGate({ ...base, env: {} }).code, 5);
    assert.equal(jointGate({ ...base, env: { [J.approvalEnv]: "yes" } }).code, 5, "chỉ chấp nhận đúng '1'");
    assert.equal(jointGate({ ...base, env: { [p1.phases.oos.approvalEnv]: "1", [p2.phases.oos.approvalEnv]: "1" } }).code, 5, "duyệt riêng cả r1 lẫn r2 KHÔNG đủ: phải duyệt chung");
    assert.equal(jointGate({ ...base, env: { [J.approvalEnv]: "1" }, now: BEFORE }).code, 6);
    for (const k of ["báo cáo r1", "báo cáo r2", "dấu r2", "dấu lệnh gộp"]) assert.equal(jointGate({ ...base, env: { [J.approvalEnv]: "1" }, exists: { [k]: true } }).code, 2, k);
    assert.equal(jointGate({ ...base, env: { [J.approvalEnv]: "1" } }).ok, true);
    assert.equal(jointGate({ ...base, env: { [JOINT.risk.approvalEnv]: "1", [JOINT.anom.approvalEnv]: "1" }, model: "risk" }).ok, true);
    assert.equal(jointGate({ ...base, env: { [model === "risk" ? JOINT.anom.approvalEnv : JOINT.risk.approvalEnv]: "1" } }).code, 5, "duyệt chung của mô hình KHÁC không mở khoá");
  }
  assert.equal(jointGate({ model: "rank", env: {}, now: AFTER, exists: {} }).code, 1);
});

test("uỷ quyền của pha con: cần dấu do lệnh gộp tạo và mã khớp; thiếu dấu, thiếu mã, sai mã, sai mô hình đều từ chối", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "joint-"));
  const env = (t) => ({ [JOINT_TOKEN_ENV]: t });
  assert.equal(jointAuthorized({ model: "risk", dataDir: dir, env: {} }).code, 10, "thiếu mã");
  assert.equal(jointAuthorized({ model: "risk", dataDir: dir, env: env("abc") }).code, 10, "chưa có dấu");
  assert.equal(claimOosLock(jointLockPath(dir, "risk"), { token: "abc", model: "risk" }).ok, true);
  assert.equal(jointAuthorized({ model: "risk", dataDir: dir, env: env("abc") }).ok, true);
  assert.equal(jointAuthorized({ model: "risk", dataDir: dir, env: env("khac") }).code, 10, "sai mã");
  assert.equal(jointAuthorized({ model: "anom", dataDir: dir, env: env("abc") }).code, 10, "dấu của RISK không cấp quyền cho ANOM");
  assert.equal(claimOosLock(jointLockPath(dir, "risk"), { token: "x" }).code, 2, "dấu chỉ tạo được một lần");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("chạy thật: pha oos riêng lẻ của r1 và r2 đều từ chối (mã 10) và không ghi gì, kể cả khi có mã uỷ quyền giả", () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "joint-data-")), out = path.join(data, "out");
  writeSynthData(data, { n: 300, k: 4, seed: 4 });
  const cases = [["risk-r1-validate.mjs", ["oos", data, out]], ["anom-r1-validate.mjs", ["oos", data, out]], ["quant-r2-validate.mjs", ["risk", "oos", data, out]], ["quant-r2-validate.mjs", ["anom", "oos", data, out]]];
  for (const [file, args] of cases) {
    for (const env of [stripApprovals(), { ...stripApprovals(), [JOINT_TOKEN_ENV]: "ma-gia" }]) {
      const r = spawnSync(process.execPath, [scripts(file), ...args], { encoding: "utf8", env });
      assert.equal(r.status, 10, `${file}: ${r.stderr}`); assert.match(r.stderr, /quant-oos-joint/);
    }
  }
  assert.equal(fs.existsSync(out), false, "không ghi báo cáo");
  fs.rmSync(data, { recursive: true, force: true });
});

test("lệnh gộp: thiếu duyệt chung -> mã 5; sai tham số -> mã 1; không tạo dấu", () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "joint-cli-"));
  for (const model of ["risk", "anom"]) {
    const r = spawnSync(process.execPath, [scripts("quant-oos-joint.mjs"), model, data, path.join(data, "o")], { encoding: "utf8", env: stripApprovals() });
    assert.equal(r.status, 5, r.stderr); assert.match(r.stderr, new RegExp(JOINT[model].phrase));
    assert.equal(fs.existsSync(jointLockPath(data, model)), false);
  }
  assert.equal(spawnSync(process.execPath, [scripts("quant-oos-joint.mjs"), "rank", data, data], { encoding: "utf8", env: stripApprovals() }).status, 1);
  assert.equal(spawnSync(process.execPath, [scripts("quant-oos-joint.mjs")], { encoding: "utf8", env: stripApprovals() }).status, 1);
  fs.rmSync(data, { recursive: true, force: true });
});

test("preflight: kiểm dữ liệu thiếu thì từ chối (mã 7) và không tạo dấu hay báo cáo; không cần duyệt", () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "joint-pre-")), out = path.join(data, "out");
  writeSynthData(data, { n: 300, k: 4, seed: 4 }); // dữ liệu ngắn, không phủ tới 30/11/2026
  for (const [file, args] of [["risk-r1-validate.mjs", ["oos", data, out]], ["anom-r1-validate.mjs", ["oos", data, out]], ["quant-r2-validate.mjs", ["risk", "oos", data, out]], ["quant-r2-validate.mjs", ["anom", "oos", data, out]]]) {
    const r = spawnSync(process.execPath, [scripts(file), ...args, "--preflight"], { encoding: "utf8", env: stripApprovals() });
    assert.equal(r.status, 7, `${file}: ${r.stderr}`); assert.match(r.stderr, /Dữ liệu thiếu/);
  }
  assert.deepEqual(fs.readdirSync(data).filter((f) => f.startsWith(".quant-")), [], "không tạo dấu");
  assert.equal(fs.existsSync(out), false);
  fs.rmSync(data, { recursive: true, force: true });
});

test("hồi quy tĩnh: pha oos của cả bốn script kiểm uỷ quyền chung TRƯỚC khi kiểm biến duyệt riêng", () => {
  for (const f of ["risk-r1-validate.mjs", "anom-r1-validate.mjs", "quant-r2-validate.mjs"]) {
    const src = fs.readFileSync(scripts(f), "utf8"), a = src.indexOf("jointAuthorized({"), b = src.search(/approvalEnv\] !== "1"|oosGate\(/);
    assert.ok(a > 0 && b > 0 && a < b, `${f}: jointAuthorized phải đứng trước kiểm duyệt riêng`);
    assert.match(src, /--preflight/);
  }
  const joint = fs.readFileSync(scripts("quant-oos-joint.mjs"), "utf8");
  assert.ok(joint.indexOf("jointGate(") < joint.indexOf("claimOosLock("), "cổng chung trước khi tạo dấu");
  assert.ok(joint.indexOf("--preflight") < joint.indexOf("claimOosLock("), "kiểm dữ liệu cả hai trước khi tiêu lượt");
  assert.match(joint, /Lệnh này KHÔNG tự đặt biến duyệt/);
});
