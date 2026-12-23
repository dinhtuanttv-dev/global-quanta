import fs from "node:fs";
import path from "node:path";
// Khoá OOS dùng chung cho ANOM-r2 / RISK-r2 (hàm thuần, nhận env / giờ / trạng thái tệp từ bên gọi để test được mà KHÔNG cần đặt biến duyệt thật).
// OOS chỉ chạy khi: (1) chủ dự án duyệt đích danh (biến môi trường = "1"), (2) không trước notBefore, (3) chưa có báo cáo OOS.
export function oosGate({ prereg, env, now, reportExists }) {
  const o = prereg.phases.oos;
  if (env?.[o.approvalEnv] !== "1") return { ok: false, code: 5, message: `OOS ${prereg.id} bị KHOÁ: cần chủ dự án nói đúng "chạy OOS ${prereg.id} một lần" (${o.approvalEnv}=1).` };
  if (now < Date.parse(o.notBefore)) return { ok: false, code: 6, message: `OOS ${prereg.id} bị KHOÁ tới ${o.notBefore}.` };
  if (reportExists) return { ok: false, code: 2, message: `OOS ${prereg.id} đã chạy một lần — không chạy lại.` };
  return { ok: true, code: 0, message: `Nhắc: prereg yêu cầu OOS chạy CHUNG với ${o.jointWith} trong cùng một lần nhìn; chạy ${o.jointWith} trong cùng phiên làm việc.` };
}

/**
 * Dấu "đã dùng một lần" bền vững, tạo ĐỘC QUYỀN nguyên tử (cờ "wx"): hai tiến trình cùng vượt kiểm tra không thể cùng chạy OOS, và việc xoá / đổi
 * thư mục kết quả không mở lại lượt. Đặt cạnh dữ liệu giá (cố định theo mô hình), không phụ thuộc outDir do người chạy chọn.
 */
export function claimOosLock(lockPath, info = {}) {
  try {
    const fd = fs.openSync(lockPath, "wx");
    fs.writeSync(fd, JSON.stringify({ claimedAt: new Date().toISOString(), ...info }, null, 1));
    fs.closeSync(fd);
    return { ok: true };
  } catch (e) {
    return e?.code === "EEXIST" ? { ok: false, code: 2, message: `OOS đã được dùng một lần (dấu ${lockPath}) — không chạy lại.` } : { ok: false, code: 9, message: `Không tạo được dấu OOS: ${e?.message}` };
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// OOS CHUNG (T-180): prereg r2 yêu cầu OOS 2025–2026 chỉ được nhìn MỘT lần cho cả r1 và r2 của cùng một mô hình. Pha `oos` của r1 và r2 vì vậy chỉ
// chạy khi được lệnh gộp `scripts/quant-oos-joint.mjs` gọi, trong cùng một lần duyệt. Lệnh gộp tạo dấu uỷ quyền (tệp, cờ "wx") chứa mã một lần
// và đặt mã đó vào môi trường của tiến trình con; pha oos của r1 / r2 từ chối nếu thiếu dấu hoặc mã không khớp.
// ---------------------------------------------------------------------------------------------------------------------------------------------
export const JOINT = Object.freeze({
  risk: Object.freeze({ approvalEnv: "RISK_OOS_JOINT_APPROVED", phrase: "chạy OOS RISK-r1 và RISK-r2 một lần", r1: "RISK-r1", r2: "RISK-r2" }),
  anom: Object.freeze({ approvalEnv: "ANOM_OOS_JOINT_APPROVED", phrase: "chạy OOS ANOM-r1 và ANOM-r2 một lần", r1: "ANOM-r1", r2: "ANOM-r2" }),
});
export const JOINT_TOKEN_ENV = "QUANT_OOS_JOINT_TOKEN";
export const jointLockPath = (dataDir, model) => path.join(dataDir, `.quant-${model}-joint-oos-lock.json`);

/**
 * Cổng của lệnh gộp (hàm thuần). Cần: (1) duyệt CHUNG đích danh (biến riêng, đúng "1"); duyệt riêng r1 hoặc r2 KHÔNG mở khoá;
 * (2) không trước notBefore của r2; (3) chưa có báo cáo hay dấu nào của r1, r2 hoặc lệnh gộp.
 */
export function jointGate({ model, prereg1, prereg2, env, now, exists }) {
  const J = JOINT[model];
  if (!J) return { ok: false, code: 1, message: `Mô hình không hợp lệ: ${model}.` };
  if (env?.[J.approvalEnv] !== "1") return { ok: false, code: 5, message: `OOS chung bị KHOÁ: cần chủ dự án nói đúng "${J.phrase}" (${J.approvalEnv}=1). Duyệt riêng ${J.r1} hoặc ${J.r2} không đủ.` };
  const notBefore = prereg2.phases.oos.notBefore;
  if (now < Date.parse(notBefore)) return { ok: false, code: 6, message: `OOS chung bị KHOÁ tới ${notBefore}.` };
  const used = Object.entries(exists ?? {}).filter(([, v]) => v).map(([k]) => k);
  if (used.length) return { ok: false, code: 2, message: `OOS đã được dùng một lần (${used.join(", ")}) — không chạy lại.` };
  return { ok: true, code: 0, message: `OOS chung ${J.r1} + ${J.r2}: được phép.` };
}

/** Pha oos của r1 / r2 gọi hàm này: chỉ chạy khi lệnh gộp đã tạo dấu uỷ quyền và mã trong môi trường khớp mã trong dấu. */
export function jointAuthorized({ model, dataDir, env }) {
  const J = JOINT[model], hint = `OOS ${J?.r1 ?? model} / ${J?.r2 ?? model} chỉ chạy cùng nhau qua lệnh gộp: node scripts/quant-oos-joint.mjs ${model} <dataDir> <outDir> (một lần duyệt: "${J?.phrase ?? "?"}").`;
  const token = env?.[JOINT_TOKEN_ENV];
  if (!J || !token) return { ok: false, code: 10, message: `${hint} Thiếu mã uỷ quyền.` };
  let marker; try { marker = JSON.parse(fs.readFileSync(jointLockPath(dataDir, model), "utf8")); } catch { return { ok: false, code: 10, message: `${hint} Chưa có dấu uỷ quyền của lệnh gộp.` }; }
  if (marker?.token !== token || marker?.model !== model) return { ok: false, code: 10, message: `${hint} Mã uỷ quyền không khớp.` };
  return { ok: true, code: 0, message: "OOS chung: có uỷ quyền của lệnh gộp." };
}
