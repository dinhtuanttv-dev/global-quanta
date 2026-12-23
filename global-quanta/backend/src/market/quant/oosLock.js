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
import fs from "node:fs";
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
