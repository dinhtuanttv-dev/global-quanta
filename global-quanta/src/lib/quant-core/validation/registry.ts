// @gq/quant-core · Sổ giả thuyết chung cho mọi bộ lọc (bước 4 của tài liệu tích hợp). Mức bằng chứng của một giả thuyết KHÔNG gõ tay:
// nó suy ra từ các lần chạy đã ghi (runs). Chỉ lần chạy trên tập khóa, gắn mã commit của đặc tả đăng ký trước, mới lên DA_KIEM_DINH.
// Kết quả cũ (MTF v3, cashGate, RON) ghi lại đúng như tệp kết quả trong repo, với đường dẫn nguồn.
import { benjaminiHochberg } from "../cong0/gate1/stats";
import c3dRunsFile from "./runs-c3d.json";
import type { EvidenceLevel } from "../phaseCore/evidence";

export type HypFamily = "mtf3" | "cashGate" | "ron" | "cong0" | "cycle3d-ens" | "cycle3d-entry";
export interface HypothesisDef {
  id: string;                 // duy nhất toàn dự án, vd "C3D/H-ENS-1"
  system: string;             // hệ sở hữu
  family: HypFamily;          // họ để hiệu chỉnh BH
  primary: boolean;           // giả thuyết chính (không qua BH) hay phụ (BH q = 0,1 trong họ)
  statement: string;          // phát biểu ngắn
  criterion: string;          // tiêu chí đạt, đúng như tệp đăng ký trước
  prereg: string;             // đường dẫn tệp đăng ký trước trong repo
  gates?: string;             // nếu ĐẠT thì được mở khóa gì (một dòng)
}
export type RunDataset = "dev" | "lock" | "legacy";
export type RunVerdict = "DAT" | "KHONG_DAT" | "KHONG_KET_LUAN";
export interface RunRecord {
  id: string; date: string; dataset: RunDataset; verdict: RunVerdict;
  universe: number | null;    // số mã của rổ chạy
  specCommit: string | null;  // mã commit của đặc tả lúc chạy; bắt buộc với dataset "lock"
  p: number | null;           // p một phía (để BH); null khi không có
  summary: string;            // một dòng số liệu
  source: string;             // tệp kết quả trong repo
}

const MTF = "backend/src/market/structure/MTF-v3-prereg.md";
const CG = "backend/src/market/cashGate/CG-prereg.md";
const RON = "backend/src/market/riskOnValidation/RON-results.md";
const C0 = "docs/cong0/Cong0-v0.4-prereg (chưa commit)";
const C3D = "docs/cycle3d/v1.3-prereg (chưa commit; đặc tả v1.3 mục 7)";

export const HYPOTHESES: readonly HypothesisDef[] = [
  ...(["H1", "H2", "H3", "H4", "H5", "H6"] as const).map((h): HypothesisDef => ({ id: `MTF3/${h}`, system: "MTF v3", family: "mtf3", primary: false,
    statement: `MTF v3 ${h} (xem tệp đăng ký trước)`, criterion: "BH q 0,1 trên họ H1–H6, lợi suất vượt sau phí", prereg: MTF })),
  ...(["H1", "H1b", "H2", "H3"] as const).map((h): HypothesisDef => ({ id: `CG/${h}`, system: "cashGate CG-r1", family: "cashGate", primary: false,
    statement: `cashGate ${h}: giảm tỷ trọng theo quy tắc ${h}`, criterion: "như CG-prereg.md", prereg: CG })),
  { id: "RON/IC", system: "Risk-On Index", family: "ron", primary: true, statement: "RON dự báo lợi suất VN-Index", criterion: "IC có KTC95 không chứa 0, cùng dấu hai nửa", prereg: RON },
  { id: "C0/TC-1", system: "Cổng 0 v0.4", family: "cong0", primary: true, statement: "Sự kiện mua phù hợp của Cổng 0 có lợi suất vượt dương sau phí", criterion: "TC-1: hiệu ứng ≥ 0,5%, n ≥ 200, cận dưới KTC90 > 0, hai nửa cùng dấu", prereg: C0, gates: "Nhãn mua Cổng 0 lên ĐÃ KIỂM ĐỊNH" },
  { id: "C0/TC-2", system: "Cổng 0 v0.4", family: "cong0", primary: true, statement: "Máy pha ổn định: ≤ 8 lần đổi pha / năm, ≤ 25% hủy, trễ ≤ 3 tuần", criterion: "TC-2", prereg: C0 },
  { id: "C3D/H-ENS-1", system: "cycle3d v1.3", family: "cycle3d-ens", primary: true, statement: "Lần đầu đồng thuận TANG (k ≥ 3) có lợi suất vượt 20 phiên dương sau phí", criterion: "TC-1 và BH q 0,1 cùng H-ENS-1B (hai biến thể đồng thuận)", prereg: C3D, gates: "Nhãn đồng thuận TANG lên ĐÃ KIỂM ĐỊNH" },
  { id: "C3D/H-ENS-1B", system: "cycle3d v1.3", family: "cycle3d-ens", primary: true, statement: "Biến thể chỉ theo hướng: lần đầu ≥ 2 phiếu TANG, không phiếu GIAM, n ≥ 3 có lợi suất vượt 20 phiên dương sau phí", criterion: "TC-1 và BH q 0,1 cùng H-ENS-1", prereg: C3D, gates: "Nhãn hướng TANG lên ĐÃ KIỂM ĐỊNH" },
  { id: "C3D/H-ENS-2", system: "cycle3d v1.3", family: "cycle3d-ens", primary: true, statement: "Tín hiệu mua Cổng 0 khi đồng thuận cao tốt hơn khi đồng thuận thấp", criterion: "chênh lệch cao − thấp, cận dưới KTC90 > 0", prereg: C3D, gates: "Bật quy tắc hạ LECH_NGUOC (buyCap CO_DIEU_KIEN)" },
  { id: "C3D/H-ENS-3", system: "cycle3d v1.3", family: "cycle3d-ens", primary: true, statement: "Cửa sổ thời gian trúng đáy nhiều hơn placebo thời gian", criterion: "lift ≥ 1,2 và cận dưới KTC90 > 1", prereg: C3D, gates: "Hiện cửa sổ thời gian; không đạt thì ẩn" },
  { id: "C3D/H-ENS-4", system: "cycle3d v1.3", family: "cycle3d-ens", primary: true, statement: "Lần đầu đồng thuận GIAM (k ≥ 3) có lợi suất vượt 20 phiên âm", criterion: "cận trên KTC90 < 0", prereg: C3D, gates: "Nhãn đồng thuận GIAM dùng làm cảnh báo thoát" },
  { id: "C3D/H-ENT-1", system: "cycle3d v1.3", family: "cycle3d-entry", primary: false, statement: "Mua nhịp kiểm tra lại pivot tốt hơn mua mở cửa tuần sau", criterion: "so cặp ITT, cận dưới KTC90 > 0, tỷ lệ khớp ≥ 40%, BH q 0,1", prereg: C3D },
  { id: "C3D/H-ENT-2", system: "cycle3d v1.3", family: "cycle3d-entry", primary: false, statement: "Mua theo tín hiệu ngày của Cổng 0 trong cửa sổ W phiên tốt hơn", criterion: "so cặp ITT, cận dưới KTC90 > 0, tỷ lệ khớp ≥ 40%, BH q 0,1", prereg: C3D },
  { id: "C3D/H-REG-1", system: "cycle3d v1.3", family: "cycle3d-entry", primary: false, statement: "Lọc theo chế độ HMM giữ lại nhóm tốt hơn nhóm bỏ", criterion: "giữ − bỏ cận dưới KTC90 > 0 và TB nhóm giữ > 0, BH q 0,1", prereg: C3D, gates: "HMM thay regime.js làm cổng thị trường" },
];

/** Lần chạy của cycle3d (validation/runs-c3d.json, do scripts/cycle3d-lock-run.ts sinh). Kiểm khuôn khi nạp: sai thì ném lỗi, không nhận một phần. */
export function parseRunsFile(f: unknown): RunRecord[] {
  const o = f as { runs?: unknown };
  if (!o || !Array.isArray(o.runs)) throw new Error("runs-c3d.json: thiếu mảng runs");
  const ids = new Set(HYPOTHESES.map((h) => h.id));
  return o.runs.map((r, i) => {
    const x = r as RunRecord;
    const bad = !x || typeof x.id !== "string" || !ids.has(x.id) || !/^\d{4}-\d{2}-\d{2}$/.test(String(x.date)) || !["dev", "lock", "legacy"].includes(x.dataset)
      || !["DAT", "KHONG_DAT", "KHONG_KET_LUAN"].includes(x.verdict) || (x.p !== null && typeof x.p !== "number") || typeof x.summary !== "string" || typeof x.source !== "string"
      || (x.dataset === "lock" && (typeof x.specCommit !== "string" || !/^[0-9a-f]{7,40}$/.test(x.specCommit)));
    if (bad) throw new Error(`runs-c3d.json: dòng ${i} sai khuôn (${JSON.stringify(r).slice(0, 120)})`);
    return { id: x.id, date: x.date, dataset: x.dataset, verdict: x.verdict, universe: x.universe ?? null, specCommit: x.specCommit ?? null, p: x.p ?? null, summary: x.summary, source: x.source };
  });
}

const LEGACY_RUNS: readonly RunRecord[] = [
  { id: "MTF3/H1", date: "2026-10-30", dataset: "legacy", verdict: "KHONG_DAT", universe: 546, specCommit: null, p: 0.093, summary: "+1,03% [−0,47%; +2,64%] n 845, q 0,558", source: MTF },
  { id: "MTF3/H2", date: "2026-10-30", dataset: "legacy", verdict: "KHONG_DAT", universe: 546, specCommit: null, p: 0.857, summary: "−1,81% n 47, q 0,989", source: MTF },
  { id: "MTF3/H3", date: "2026-10-30", dataset: "legacy", verdict: "KHONG_DAT", universe: 546, specCommit: null, p: 0.989, summary: "−2,80% n 76, q 0,989", source: MTF },
  { id: "MTF3/H4", date: "2026-10-30", dataset: "legacy", verdict: "KHONG_DAT", universe: 546, specCommit: null, p: 0.405, summary: "+0,08% n 1058, q 0,989", source: MTF },
  { id: "MTF3/H5", date: "2026-10-30", dataset: "legacy", verdict: "KHONG_DAT", universe: 546, specCommit: null, p: null, summary: "nhóm bị cấm − được phép +0,86% (cổng cấm không giúp)", source: MTF },
  { id: "MTF3/H6", date: "2026-10-30", dataset: "legacy", verdict: "KHONG_DAT", universe: 546, specCommit: null, p: 0.962, summary: "−2,61% n 45, q 0,989", source: MTF },
  ...(["H1", "H1b", "H2", "H3"] as const).map((h): RunRecord => ({ id: `CG/${h}`, date: "2026-11-05", dataset: "legacy", verdict: "KHONG_DAT", universe: null, specCommit: null, p: null, summary: "pass = false (cg-r1-report.json)", source: "backend/src/market/cashGate/cg-r1-report.json" })),
  { id: "RON/IC", date: "2026-10-16", dataset: "legacy", verdict: "KHONG_DAT", universe: null, specCommit: null, p: null, summary: "IC +0,049, KTC95 chứa 0, đổi dấu giữa hai nửa", source: RON },
];

/** Lần chạy đã có, ghi đúng như tệp kết quả trong repo (kết quả cũ + runs-c3d.json). */
export const RUNS: readonly RunRecord[] = [...LEGACY_RUNS, ...parseRunsFile(c3dRunsFile)];

export const hypothesis = (id: string) => HYPOTHESES.find((h) => h.id === id) ?? null;

/** Mức bằng chứng suy ra từ các lần chạy. Lần chạy khóa mới nhất quyết định; chỉ có dev -> THU_NGHIEM; chưa chạy -> MO_TA. */
export function statusOf(id: string, runs: readonly RunRecord[] = RUNS): EvidenceLevel {
  const mine = runs.filter((r) => r.id === id).sort((a, b) => a.date.localeCompare(b.date));
  const final = [...mine].reverse().find((r) => r.dataset === "lock" || r.dataset === "legacy");
  if (final) {
    if (final.dataset === "lock" && !final.specCommit) return "KHONG_KET_LUAN"; // chạy khóa không gắn đặc tả: không công nhận
    return final.verdict === "DAT" ? "DA_KIEM_DINH" : final.verdict === "KHONG_DAT" ? "KHONG_DAT" : "KHONG_KET_LUAN";
  }
  return mine.some((r) => r.dataset === "dev") ? "THU_NGHIEM" : "MO_TA";
}

/** Hiệu chỉnh BH trong một họ cho các giả thuyết phụ có p trên tập khóa. Giả thuyết chính giữ nguyên phán quyết riêng. */
export function familyAdjusted(family: HypFamily, runs: readonly RunRecord[] = RUNS, q = 0.1): { id: string; p: number; q: number; reject: boolean }[] {
  const ids = new Set(HYPOTHESES.filter((h) => h.family === family && !h.primary).map((h) => h.id));
  const rows = runs.filter((r) => ids.has(r.id) && r.dataset !== "dev" && r.p != null);
  const { reject, adjusted } = benjaminiHochberg(rows.map((r) => r.p!), q);
  return rows.map((r, i) => ({ id: r.id, p: r.p!, q: adjusted[i], reject: reject[i] }));
}

/** Bảng cho giao diện / báo cáo: mỗi giả thuyết một dòng với mức bằng chứng hiện hành. */
export function registryTable(runs: readonly RunRecord[] = RUNS) {
  return HYPOTHESES.map((h) => {
    const last = runs.filter((r) => r.id === h.id).sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
    return { id: h.id, system: h.system, primary: h.primary, status: statusOf(h.id, runs), lastRun: last ? { date: last.date, summary: last.summary, source: last.source } : null };
  });
}
