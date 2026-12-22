// OOS CHUNG một lần cho ANOM-r1 + ANOM-r2 hoặc RISK-r1 + RISK-r2 (docs/quant-models/LENH_OOS_24-12.md). 0 đồng, không ghi DB, không dùng khoá.
//   node scripts/quant-oos-joint.mjs risk|anom <dataDir> <outDir>
// Đây là CỬA DUY NHẤT để chạy pha oos: pha oos riêng lẻ của r1 / r2 từ chối nếu không có dấu uỷ quyền do lệnh này tạo (oosLock.js jointAuthorized).
// Trình tự: cổng chung (duyệt chung + không trước 16:00 24/12/2026 + chưa dùng) -> kiểm dữ liệu cả hai (--preflight, không chấm, không cần duyệt)
//           -> tạo dấu uỷ quyền nguyên tử (cờ "wx") -> chạy r1 rồi r2 với mã uỷ quyền trong môi trường tiến trình con.
// Lệnh này KHÔNG tự đặt biến duyệt cho tiến trình của nó: biến duyệt chung phải do người chạy đặt sau khi chủ dự án nói đúng câu cho phép.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ANOM_PREREG } from "../src/market/quant/anomDefs.js";
import { ANOM2_PREREG } from "../src/market/quant/anom2Defs.js";
import { PREREG as RISK_PREREG } from "../src/market/quant/riskDefs.js";
import { RISK2_PREREG } from "../src/market/quant/risk2Defs.js";
import { JOINT, JOINT_TOKEN_ENV, claimOosLock, jointGate, jointLockPath } from "../src/market/quant/oosLock.js";

const [model, dataDir, outDir] = process.argv.slice(2);
if (!JOINT[model] || !dataDir || !outDir) { console.error("Cách dùng: node scripts/quant-oos-joint.mjs <risk|anom> <dataDir> <outDir>"); process.exit(1); }
const here = path.dirname(fileURLToPath(import.meta.url)), J = JOINT[model];
const P1 = model === "risk" ? RISK_PREREG : ANOM_PREREG, P2 = model === "risk" ? RISK2_PREREG : ANOM2_PREREG;
const r1Script = path.join(here, model === "risk" ? "risk-r1-validate.mjs" : "anom-r1-validate.mjs");
const r2Script = path.join(here, "quant-r2-validate.mjs");
const r1Args = (extra = []) => [r1Script, "oos", dataDir, outDir, ...extra], r2Args = (extra = []) => [r2Script, model, "oos", dataDir, outDir, ...extra];
const r1Report = path.join(outDir, model === "risk" ? "risk-r1-oos-report.json" : "anom-r1-oos-report.json"), r2Report = path.join(outDir, `${model}2-oos-report.json`);

const gate = jointGate({ model, prereg1: P1, prereg2: P2, env: process.env, now: Date.now(), exists: {
  [`báo cáo ${J.r1}`]: fs.existsSync(r1Report), [`báo cáo ${J.r2}`]: fs.existsSync(r2Report),
  [`dấu ${J.r2}`]: fs.existsSync(path.join(dataDir, `.quant-${J.r2}-oos-lock.json`)), [`dấu lệnh gộp`]: fs.existsSync(jointLockPath(dataDir, model)) } });
console.error(gate.message);
if (!gate.ok) process.exit(gate.code);

// Kiểm dữ liệu của CẢ HAI trước khi tiêu lượt (không chấm, không cần duyệt riêng).
for (const [name, args] of [[J.r1, r1Args(["--preflight"])], [J.r2, r2Args(["--preflight"])]]) {
  const r = spawnSync(process.execPath, args, { stdio: "inherit", env: { ...process.env, [JOINT_TOKEN_ENV]: "" } });
  if (r.status !== 0) { console.error(`Kiểm dữ liệu ${name} không đạt (mã ${r.status}). Chưa tiêu lượt OOS.`); process.exit(r.status || 7); }
}

const token = crypto.randomUUID();
const claim = claimOosLock(jointLockPath(dataDir, model), { token, model, startedAt: new Date().toISOString(), prereg1: P1.id, prereg2: P2.id });
if (!claim.ok) { console.error(claim.message); process.exit(claim.code); }

// Môi trường của tiến trình con: duyệt riêng của r1 và r2 chỉ được đặt ở đây, SAU khi cổng chung đã qua, kèm mã uỷ quyền một lần.
const childEnv = { ...process.env, [P1.phases.oos.approvalEnv]: "1", [P2.phases.oos.approvalEnv]: "1", [JOINT_TOKEN_ENV]: token };
let code = 0;
for (const [name, args] of [[J.r1, r1Args()], [J.r2, r2Args()]]) {
  console.error(`\n=== ${name} OOS ===`);
  const r = spawnSync(process.execPath, args, { stdio: "inherit", env: childEnv });
  if (r.status !== 0) { console.error(`${name} thoát mã ${r.status}. Dấu OOS chung đã dùng; KHÔNG chạy lại. Báo chủ dự án.`); code = r.status || 1; break; }
}
console.error(code === 0 ? `\nXong OOS chung. Báo cáo: ${r1Report}, ${r2Report}` : "\nOOS chung chưa hoàn tất.");
process.exit(code);
