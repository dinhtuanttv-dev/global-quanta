// T-235 PR 3 (cờ FEATURE_TA_BRIEF_AUTOLOAD) — dòng phụ từ dữ liệu Gateway nạp lười: MTF v3 (/structure3), dòng tiền
// (/scanner/:sym/volume?detail=summary), hồ sơ giá (/research/:sym). Hàm thuần, không I/O.
// Chỉ MÔ TẢ, không vào tầng 1 (tầng 1 vẫn là 3 nhóm đã đo tính trên nến D đã đóng tại trình duyệt). Không điểm, không xác suất.
import type { Structure3Doc, Stage4 } from "../../../hooks/useStructure3";
import type { VolumeAnalysis } from "../../../hooks/useVolumeAnalysis";
import type { ResearchSymbol } from "../../../hooks/useResearch";
import { DOW_ARROW, stageDir, type Tier1 } from "./tier1";
import { vn, vnDate, vnPrice } from "./wording";

/** Trạng thái một nguồn: chưa bật / đang tải / lỗi / có dữ liệu. */
export type SrcState<T> = { state: "off" } | { state: "loading" } | { state: "error"; message: string } | { state: "ok"; data: T };

export interface GatewayLines {
  /** Khối Cấu trúc: "Gateway MTF: D GĐ 2 · W GĐ 2 · M GĐ 1" + so với cục bộ. */
  structure: string | null;
  /** Dow D / W / tháng theo Gateway (thay dòng cục bộ khi có). */
  dow: string | null;
  /** Khối Giá–KL: CMF20 · RVOL · OBV · khối ngoại 5 phiên. */
  flow: string | null;
  /** Khối Mức giá: POC + vùng giá trị. */
  profile: string | null;
  /** Thêm vào dòng cảnh báo gộp (lệch ngày, lỗi nguồn). */
  warnings: string[];
}

const STAGE_N: Record<Stage4, string> = { S1: "GĐ 1", S2: "GĐ 2", S3: "GĐ 3", S4: "GĐ 4", NA: "chưa đủ nến" };
const OBV_VI = { up: "OBV đi lên", down: "OBV đi xuống", flat: "OBV đi ngang" } as const;
const day = (s: string | null | undefined) => (s ? s.slice(0, 10) : null);
const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const bn = (x: number) => `${x > 0 ? "+" : ""}${vn(x / 1e9, 1)} tỷ`;

/** Ghi chú lệch ngày giữa Gateway và nến D đã đóng của bản tin. */
function dateNote(name: string, gw: string | null, tier1: Tier1): string | null {
  if (!gw || !tier1.asOf || gw === tier1.asOf) return null;
  return gw > tier1.asOf
    ? `${name} (Gateway) tính đến ${vnDate(gw)}, gồm phiên chưa đóng — tầng 1 dừng ở ${vnDate(tier1.asOf)}`
    : `${name} (Gateway) mới đến ${vnDate(gw)}, cũ hơn nến D ${vnDate(tier1.asOf)}`;
}

export function gatewayLines(tier1: Tier1, s3: SrcState<Structure3Doc>, vol: SrcState<VolumeAnalysis>, res: SrcState<ResearchSymbol>): GatewayLines {
  const out: GatewayLines = { structure: null, dow: null, flow: null, profile: null, warnings: [] };
  const err = (name: string, s: SrcState<unknown>) => { if (s.state === "error") out.warnings.push(`${name} (Gateway) chưa tải được`); };
  err("MTF", s3); err("Dòng tiền", vol); err("Hồ sơ giá", res);

  const ctx = s3.state === "ok" ? s3.data.structure?.context ?? null : null;
  if (ctx) {
    const st = (f: { date: string | null; stage: Stage4 }) => (f.date ? STAGE_N[f.stage] : "—");
    let cmp = "";
    if (tier1.dStage && ctx.D.date) {
      const same = ctx.D.stage === tier1.dStage;
      cmp = same ? " (khớp cục bộ)" : ` (cục bộ: ${STAGE_N[tier1.dStage]}${stageDir(ctx.D.stage) !== stageDir(tier1.dStage) ? ", khác hướng" : ""})`;
    }
    out.structure = `Gateway MTF: D ${st(ctx.D)}${cmp} · W ${st(ctx.W)} · M ${st(ctx.M)}`;
    out.dow = `Dow (Gateway) D ${ctx.D.date ? DOW_ARROW(ctx.D.dow) : "—"} · W ${ctx.W.date ? DOW_ARROW(ctx.W.dow) : "—"} · tháng ${ctx.M.date ? DOW_ARROW(ctx.M.dow) : "chưa đủ lịch sử"}`;
    const w = dateNote("MTF", day(ctx.D.date ?? (s3.state === "ok" ? s3.data.asOf : null)), tier1);
    if (w) out.warnings.push(w);
  } else if (s3.state === "ok") out.structure = "Gateway MTF: chưa có cấu trúc cho mã này";

  if (vol.state === "ok") {
    const v = vol.data, parts: string[] = [];
    if (fin(v.trend?.cmf20)) parts.push(`CMF20 ${vn(v.trend.cmf20, 2)}`);
    const rv = v.today?.rvolMode === "intraday" ? v.today.rvolTimeAdjusted : v.today?.rvol20;
    if (fin(rv)) parts.push(`${v.today.rvolMode === "intraday" ? "KL so cùng giờ" : "KL so TB20"} ${vn(rv, 2)}×`);
    if (v.trend?.obvDirection) parts.push(OBV_VI[v.trend.obvDirection]);
    if (fin(v.foreign?.net5Val)) parts.push(`khối ngoại 5 phiên ${bn(v.foreign.net5Val)}`);
    out.flow = parts.length ? `Dòng tiền (Gateway): ${parts.join(" · ")}` : null;
    const w = dateNote("Dòng tiền", day(v.coverage?.lastClosedSession ?? v.asOf), tier1);
    if (w && !v.partialToday) out.warnings.push(w);
  }

  if (res.state === "ok" && res.data.profile) {
    const pr = res.data.profile, c = tier1.close;
    const pos = c == null ? null : c > pr.vaHigh ? "giá đóng trên vùng giá trị" : c < pr.vaLow ? "giá đóng dưới vùng giá trị" : "giá đóng trong vùng giá trị";
    out.profile = `Hồ sơ giá (Gateway, ${vnDate(day(pr.date))}): POC ${vnPrice(pr.poc)} · vùng giá trị ${vnPrice(pr.vaLow)}–${vnPrice(pr.vaHigh)}${pos ? ` · ${pos}` : ""}`;
  }
  return out;
}

export const gatewayTexts = (g: GatewayLines): string[] => [g.structure, g.dow, g.flow, g.profile, ...g.warnings].filter((x): x is string => !!x);
