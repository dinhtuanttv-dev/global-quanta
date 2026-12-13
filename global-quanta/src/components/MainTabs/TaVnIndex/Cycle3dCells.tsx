// Cycle3D v1.3 — ô "Đồng thuận" dùng chung cho Phần 1 và năm bộ lọc ở Phần 2: chip nhãn đồng thuận + chip mức bằng chứng.
// Chỉ thông tin đi kèm: không ẩn, không chặn, không đổi thứ tự mã của bộ lọc nào.
import { CYCLE3D_CONFIG, type Cycle3DSummaryRow } from "../../../lib/quant-core/cycle3d";
import type { EvidenceLevel } from "../../../lib/quant-core/phaseCore/evidence";

export const C3D_LABEL_VI: Record<string, string> = {
  DONG_THUAN_4: "Đồng thuận 4/4", DONG_THUAN_3: "Đồng thuận 3", LECH_NGUOC: "Lệch ngược", CHUA_RO: "Chưa rõ", THIEU_TIN_HIEU: "Thiếu tín hiệu",
};
export const C3D_STATE_VI: Record<string, string> = { TANG: "tăng", GIAM: "giảm", TICH_LUY: "tích lũy", PHAN_PHOI: "phân phối", KHONG_RO: "không rõ" };
export const C3D_FLAG_VI: Record<string, string> = {
  LECH_NGUOC: "trường phái lệch ngược nhau", CK_LECH_XU_HUONG: "chu kỳ thời gian ngược xu hướng (ẩn cửa sổ)", PHA_LECH_S4: "Cổng 0 lệch pha S4", MA_LECH_NHIEU: "mã hay lệch (≥ 30% số tuần trong 52 tuần)",
};
export const C3D_SCHOOL_VI: Record<string, string> = { weinstein: "Weinstein", cong0: "Cổng 0", wyckoff: "Wyckoff", timeCycle: "Chu kỳ thời gian", elliott: "Elliott (không bỏ phiếu)" };
/** Lý do một trường phái KHÔNG RÕ ở khung Tuần (mã cảnh báo của trường phái). */
export const C3D_UNCLEAR_VI: Record<string, string> = {
  KHONG_CO_CAU_TRUC: "chưa có vùng tích lũy / phân phối", CHUA_PHAN_LOAI: "vùng giao dịch chưa phân loại được", CHU_KY_YEU: "chu kỳ yếu, dưới ngưỡng độ mạnh",
  CHUA_DU_DU_LIEU: "chưa đủ dữ liệu", KHUNG_KHONG_HO_TRO: "khung không hỗ trợ",
  TUAN_DANG_CHAY: "tuần đang chạy, chờ đóng nến tuần", CHUYEN_PHA_BAT_THUONG: "chuyển pha nằm trong ô cấm (bất thường)",
};
/** Nhãn tiếng Việt của mã lý do (bỏ phần sau dấu ":"); null nếu không có nhãn: không hiện mã thô. */
export const unclearVi = (code: string | null | undefined): string | null => (code ? C3D_UNCLEAR_VI[code.split(":")[0]] ?? null : null);
/** Lý do đầu tiên có nhãn trong danh sách cảnh báo của một view (bảng chi tiết). */
export const unclearWhy = (warnings: readonly string[] | undefined): string | null => {
  for (const w of warnings ?? []) { const vi = unclearVi(w); if (vi) return vi; }
  return null;
};
/** Nhóm trường phái gộp thành một phiếu (cfg.groups), ví dụ "Weinstein + Cổng 0". */
export const C3D_GROUP_VI = CYCLE3D_CONFIG.groups.map((g) => g.map((s) => C3D_SCHOOL_VI[s] ?? s).join(" + "));
/** Giải thích k/n: n là số phiếu hợp lệ SAU khi gộp nhóm, nên 4 trường phái rõ có thể chỉ là 3 phiếu. */
export const ballotVi = (k: number, n: number): string =>
  n <= 0 ? "chưa có phiếu hợp lệ"
    : `${k}/${n} phiếu cùng hướng${C3D_GROUP_VI.length ? ` · ${C3D_GROUP_VI.join(", ")} tính chung một phiếu` : ""}`;
export const EVIDENCE_VI: Record<EvidenceLevel, string> = {
  MO_TA: "Mô tả, chưa kiểm định", THU_NGHIEM: "Thử nghiệm trên dev", DA_KIEM_DINH: "Đã kiểm định", KHONG_DAT: "Không đạt kiểm định", KHONG_KET_LUAN: "Chưa kết luận",
};

const tone = (r: Cycle3DSummaryRow) => {
  if (r.nhan.startsWith("DONG_THUAN")) return r.da_so === "TANG" ? "text-emerald-300 border-emerald-400/40 bg-emerald-500/10" : r.da_so === "GIAM" ? "text-rose-300 border-rose-400/40 bg-rose-500/10" : "text-violet-300 border-violet-400/40 bg-violet-500/10";
  if (r.nhan === "LECH_NGUOC") return "text-amber-300 border-amber-400/40 bg-amber-500/10";
  return "text-slate-400 border-slate-700/60";
};

export function EvidenceChip({ level }: { level: EvidenceLevel }) {
  const ok = level === "DA_KIEM_DINH";
  return <span className={`text-[11px] px-1 py-0.5 rounded border ${ok ? "text-emerald-300 border-emerald-400/40" : "text-slate-400 border-slate-600/60"}`} data-testid="c3d-evidence">{EVIDENCE_VI[level] ?? level}</span>;
}

export function ConsensusChip({ row }: { row: Cycle3DSummaryRow | undefined }) {
  if (!row) return <span className="text-slate-600">—</span>;
  const head = C3D_LABEL_VI[row.nhan] ?? row.nhan;
  const dir = row.nhan.startsWith("DONG_THUAN") && row.da_so ? ` ${C3D_STATE_VI[row.da_so] ?? row.da_so}` : "";
  const title = [
    `${head}${dir} khung Tuần: ${ballotVi(row.k, row.n)}`,
    ...Object.entries(row.w ?? {}).map(([s, l]) => `${C3D_SCHOOL_VI[s] ?? s}: ${l}`),
    ...(row.khong_ro ?? []).map((u) => `không rõ — ${C3D_SCHOOL_VI[u.s] ?? u.s}: ${unclearVi(u.ly_do) ?? "không rõ lý do"}`),
    ...row.co.map((f) => `cờ: ${C3D_FLAG_VI[f] ?? f}`),
    row.buyCap === "CO_DIEU_KIEN" ? "tín hiệu mua Cổng 0 hạ tối đa xuống Có điều kiện" : "",
    row.huong ? `biến thể chỉ theo hướng: ${C3D_STATE_VI[row.huong]} (${EVIDENCE_VI[row.trang_thai_huong] ?? row.trang_thai_huong})` : "",
  ].filter(Boolean).join("\n");
  return (
    <span className="inline-flex flex-col gap-0.5" title={title} data-testid="c3d-cell">
      <span className={`text-[11px] px-1.5 py-0.5 rounded-full border font-bold whitespace-nowrap ${tone(row)}`}>{head}{dir}</span>
      <EvidenceChip level={row.trang_thai_bang_chung} />
    </span>
  );
}

/** Bảng lọc có thêm cột Pha v0.4 / Đồng thuận: dưới khổ md (768 px) giữ bề ngang tối thiểu và cuộn ngang trong khung, thay vì ép cột khác
 *  còn vài ký tự một dòng (đo E2E: cột "Mô hình" chỉ còn 37 px ở khổ 390). Từ md trở lên giữ nguyên bố cục cũ. */
export const SCREENER_TABLE_NARROW = "min-w-[36rem] md:min-w-0";

/** Ô "Đồng thuận" trong bảng của bộ lọc. */
export function Cycle3dCell({ row }: { row: Cycle3DSummaryRow | undefined }) {
  return <ConsensusChip row={row} />;
}
