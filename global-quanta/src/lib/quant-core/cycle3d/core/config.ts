// @gq/quant-core · cycle3d v1.3 — cấu hình một chỗ (đặc tả v1.3 mục 5). Giá trị đánh dấu TAM là tạm: phải chọn lại trên tập dev 2012–2020
// trước khi khóa đăng ký trước. Hash cấu hình đi vào mọi bản ghi để biết kết quả nào tính bằng cấu hình nào.
import { sha256Hex, stableStringify } from "../../cong0/hash";
import selectedFile from "./selected.json";

export const CYCLE3D_RULE_VERSION = "c3d-1.3.0";

/** Lưới tham số H-ENT ghi trước (đặc tả 7.3). Không thêm giá trị ngoài lưới. */
export const ENT_GRID = Object.freeze({ L: [8, 13, 20], W: [5, 10, 15], b: [0.01, 0.02, 0.03] });

import type { TimeCycleParams } from "../schools/timeCycleCore";
export interface Cycle3DConfig {
  groups: string[][];                               // trường phái gộp thành một phiếu (kappa > 0,8 trên dev)
  weinsteinMedianAge: Record<"M" | "W" | "D", number>; // TAM: trung vị độ dài giai đoạn (nến), chọn trên dev
  /** Trung vị số tuần mỗi pha Cổng 0 (đặc tả mục 5, chọn trên dev). Bỏ trống thì dùng weinsteinMedianAge.W. */
  cong0MedianAgeW?: number;
  /** Nguồn giai đoạn Weinstein khung W: "ma30" (cổ điển, cần ≈ 34 tuần) hay "mtf3" (MA200 tuần, cần ≈ 4 năm). Xem phaseCore/weinstein.ts. */
  weinsteinW: "ma30" | "mtf3";
  timeCycle: { W: TimeCycleParams; D: TimeCycleParams }; // minStrength TAM
  wyckoffZWindow: number;
  maLechNhieu: { lookbackW: number; share: number };
  /** Bảng xác suất cửa sổ đáy theo nhóm độ mạnh chu kỳ (chọn trên dev, H-ENS-3). edges tăng dần, p[i] ứng với [edges[i]; edges[i+1]). */
  timeCycleWindowProb?: { edges: number[]; p: (number | null)[] };
  /** Bộ tham số điểm vào chọn trên lưới ENT_GRID ở dev (H-ENT-1: L, W, b; H-ENT-2: w2). */
  entry?: { L: number; W: number; b: number; w2: number };
  tam: string[];                                    // danh sách khóa còn tạm
}

const BASE_CONFIG: Cycle3DConfig = Object.freeze({
  groups: [["weinstein", "cong0"]],
  weinsteinMedianAge: { M: 12, W: 26, D: 60 },
  weinsteinW: "ma30",
  timeCycle: {
    // W: maxPeriod 40, windowMult 1,5 -> khởi động 100 tuần, vừa kho 1096 ngày của Gateway (bản nguyên mẫu 60 × 2 cần 180 tuần).
    W: { minPeriod: 10, maxPeriod: 40, windowMult: 1.5, minStrength: 0.55, minCv: 0.1 },
    D: { minPeriod: 8, maxPeriod: 50, windowMult: 2, minStrength: 0.55, minCv: 0.1 },
  },
  wyckoffZWindow: 5,
  maLechNhieu: { lookbackW: 52, share: 0.3 },
  // weinsteinW = "ma30" và W30 (MA30, dốc 4 tuần, phẳng 1%, xác nhận 2) CỐ ĐỊNH theo quy tắc cổ điển, vì Gateway chỉ có ≈ 156 tuần (MA200 tuần
  // của mtf3 cần ≈ 4 năm). Chu kỳ W maxPeriod 40 / windowMult 1,5 cũng cố định vì cùng lý do. Cả ba ghi vào tệp đăng ký trước như độ lệch
  // so với đặc tả mục 5, suy từ độ sâu dữ liệu, không từ lợi suất. Chỉ các khóa dưới đây chọn trên dev (core/selected.json).
  tam: ["groups", "weinsteinMedianAge", "cong0MedianAgeW", "timeCycle.W", "timeCycle.D.minStrength", "timeCycleWindowProb", "entry"],
}) as Cycle3DConfig;

/** Giá trị chọn trên dev (core/selected.json). Chỉ nhận các khóa trong danh sách dưới; khóa nào có giá trị thì rời danh sách tam. */
export interface SelectedValues {
  groups?: string[][];
  weinsteinMedianAge?: Record<"M" | "W" | "D", number>;
  cong0MedianAgeW?: number;
  timeCycleMinStrength?: { W?: number; D?: number };
  timeCycleWindowProb?: { edges: number[]; p: (number | null)[] };
  entry?: { L: number; W: number; b: number; w2: number };
}
export interface SelectedFile { ruleVersion: string; status: "TAM" | "DA_CHON"; note?: string; values: SelectedValues; source?: string }

const SCHOOL_NAMES = ["weinstein", "cong0", "wyckoff", "timeCycle", "elliott"];
const posInt = (x: unknown) => typeof x === "number" && Number.isInteger(x) && x > 0;
const unit = (x: unknown) => typeof x === "number" && x > 0 && x < 1;

/** Kiểm tệp chọn: sai kiểu thì ném lỗi rõ ràng, không áp một phần. */
export function validateSelected(f: SelectedFile): string[] {
  const out: string[] = [];
  if (!f || typeof f !== "object") return ["tệp chọn không phải đối tượng"];
  if (f.status !== "TAM" && f.status !== "DA_CHON") out.push("status phải là TAM hoặc DA_CHON");
  if (f.ruleVersion !== CYCLE3D_RULE_VERSION) out.push(`ruleVersion ${String(f.ruleVersion)} khác ${CYCLE3D_RULE_VERSION}`);
  const v = f.values ?? {};
  if (v.groups !== undefined) {
    const flat = Array.isArray(v.groups) ? v.groups.flat() : [];
    if (!(Array.isArray(v.groups) && v.groups.every((g) => Array.isArray(g) && g.length >= 2 && g.every((s) => SCHOOL_NAMES.includes(s) && s !== "elliott"))))
      out.push("groups phải là danh sách nhóm ≥ 2 trường phái bỏ phiếu");
    else if (new Set(flat).size !== flat.length) out.push("một trường phái chỉ được nằm trong một nhóm");
  }
  if (v.weinsteinMedianAge !== undefined && !(["M", "W", "D"] as const).every((k) => posInt(v.weinsteinMedianAge?.[k]))) out.push("weinsteinMedianAge cần M, W, D nguyên dương");
  if (v.cong0MedianAgeW !== undefined && !posInt(v.cong0MedianAgeW)) out.push("cong0MedianAgeW phải nguyên dương");
  if (v.timeCycleMinStrength !== undefined && !Object.values(v.timeCycleMinStrength).every(unit)) out.push("timeCycleMinStrength phải trong (0; 1)");
  const wp = v.timeCycleWindowProb;
  if (wp !== undefined) {
    const okEdges = Array.isArray(wp.edges) && wp.edges.length >= 1 && wp.edges.every((x, i) => typeof x === "number" && x >= 0 && x < 1 && (i === 0 || x > wp.edges[i - 1]));
    const okP = Array.isArray(wp.p) && wp.p.length === (wp.edges?.length ?? -1) && wp.p.every((x) => x === null || (typeof x === "number" && x >= 0 && x <= 1));
    if (!okEdges || !okP) out.push("timeCycleWindowProb cần edges tăng dần trong [0; 1) và p cùng độ dài, mỗi phần tử trong [0; 1] hoặc null");
  }
  const en = v.entry;
  if (en !== undefined && !(en && ENT_GRID.L.includes(en.L) && ENT_GRID.W.includes(en.W) && ENT_GRID.b.includes(en.b) && ENT_GRID.W.includes(en.w2)))
    out.push("entry phải nằm trên lưới ENT_GRID (L 8/13/20, W 5/10/15, b 1/2/3%, w2 5/10/15)");
  return out;
}

/** Áp giá trị chọn trên dev lên cấu hình gốc. Trả cấu hình mới (không sửa bản gốc). */
export function withSelected(base: Cycle3DConfig, f: SelectedFile): Cycle3DConfig {
  const issues = validateSelected(f);
  if (issues.length) throw new Error(`core/selected.json không hợp lệ: ${issues.join("; ")}`);
  const v = f.values ?? {};
  const tam = new Set(base.tam);
  const cfg: Cycle3DConfig = { ...base, timeCycle: { W: { ...base.timeCycle.W }, D: { ...base.timeCycle.D } }, weinsteinMedianAge: { ...base.weinsteinMedianAge }, groups: base.groups.map((g) => [...g]) };
  if (v.groups) { cfg.groups = v.groups.map((g) => [...g].sort()); tam.delete("groups"); }
  if (v.weinsteinMedianAge) { cfg.weinsteinMedianAge = { ...v.weinsteinMedianAge }; tam.delete("weinsteinMedianAge"); }
  if (v.cong0MedianAgeW) { cfg.cong0MedianAgeW = v.cong0MedianAgeW; tam.delete("cong0MedianAgeW"); }
  if (v.timeCycleMinStrength?.W) { cfg.timeCycle.W.minStrength = v.timeCycleMinStrength.W; tam.delete("timeCycle.W"); }
  if (v.timeCycleMinStrength?.D) { cfg.timeCycle.D.minStrength = v.timeCycleMinStrength.D; tam.delete("timeCycle.D.minStrength"); }
  if (v.timeCycleWindowProb) { cfg.timeCycleWindowProb = { edges: [...v.timeCycleWindowProb.edges], p: [...v.timeCycleWindowProb.p] }; tam.delete("timeCycleWindowProb"); }
  if (v.entry) { cfg.entry = { ...v.entry }; tam.delete("entry"); }
  cfg.tam = [...tam];
  return cfg;
}

/** Xác suất cửa sổ cho một độ mạnh: nhóm cuối có edges ≤ strength. Không có bảng hoặc dưới edges[0] thì null. */
export function windowProbOf(cfg: Cycle3DConfig, strength: number | null | undefined): number | null {
  const t = cfg.timeCycleWindowProb;
  if (!t || strength == null || !Number.isFinite(strength)) return null;
  let k = -1;
  for (let i = 0; i < t.edges.length; i++) if (strength >= t.edges[i]) k = i;
  return k < 0 ? null : t.p[k] ?? null;
}

export const CYCLE3D_SELECTED = selectedFile as SelectedFile;
export const CYCLE3D_BASE_CONFIG = BASE_CONFIG;
export const CYCLE3D_CONFIG: Cycle3DConfig = Object.freeze(withSelected(BASE_CONFIG, CYCLE3D_SELECTED)) as Cycle3DConfig;

export const cycle3dConfigHash = (cfg: Cycle3DConfig = CYCLE3D_CONFIG) => `sha256:${sha256Hex(stableStringify({ v: CYCLE3D_RULE_VERSION, cfg }))}`;
