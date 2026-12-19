// Áp lực dòng tiền + chu kỳ trong phiên (T-065 ĐĐ PR 4–5, docs/dong-tien/04_SO_PHIEN.md). Hàm thuần cho giao diện:
// kiểu phản hồi của /api/market/flow-pressure/:symbol, ký hiệu trạng thái khung, hình học làn Áp lực và hình chu kỳ.
// Mô tả, chưa kiểm định: màu chỉ phân biệt chiều ước lượng, không phải tín hiệu mua / bán. Thiếu thì để trống, không vẽ 0.

export type PressureMethod = "BVC" | "LEE_READY";
export type ReconStatus = "OK" | "MISMATCH" | "MISSING";
export type SlotState = "BUY_PRESS" | "SELL_PRESS" | "ABSORB_SELL" | "ABSORB_BUY" | "DRY" | "NEUTRAL" | "AUCTION" | "UNKNOWN" | "NA" | "EMPTY";

export interface PressureSession {
  date: string; exchange: string; method: PressureMethod | null; ratio: number | null; recon: ReconStatus; reconRatio: number | null;
  absorb: boolean; buyPress: number | null; sellPress: number | null; locked: boolean;
  /** ĐĐ PR 9 (FEATURE_FLOW_BAND): dải sai số 80% của tỷ lệ BVC. Lee–Ready = MEASURED (ĐO, không dải). */
  band?: PressureBand;
}
export interface PressureBand { status: "MEASURED" | "OK" | "UNCALIBRATED"; band: [number, number] | null; cell: string | null; reason?: string | null }
export interface BandInfo {
  version: string | null; asOf: string | null; level: number; samples: number;
  cells: Record<string, { n: number; tests: number; coverage: number | null; status: "OK" | "UNCALIBRATED"; reason: string | null }>;
}
export interface PressureSlot {
  slot: number; label: string; phase: "ATO" | "LO" | "ATC" | "PLO"; volume: number; delta: number | null; ratio: number | null; retTicks: number | null;
  state: SlotState; zEffort: number | null; zResult: number | null; rvol: number | null;
}
export interface PressureDetail {
  date: string; exchange: string; method: PressureMethod | null; recon: ReconStatus; reconRatio: number | null;
  layout: ({ label: string; phase: string } | null)[];
  slots: (PressureSlot | null)[];
  profile: ({ p10: number; p50: number; p90: number } | null)[];
  profileSessions: number;
  cumToday: (number | null)[];
  normal: (number | null)[] | null;
  normalSource: "EXCHANGE_F" | "OWN_20" | null;
  flips: number | null;
  atc: { share: number | null; p50: number | null; p90: number | null } | null;
}
export interface PressureResponse {
  symbol: string; asOf: string | null; sessions: PressureSession[]; detail: PressureDetail | null;
  stateLabels: Record<string, string>; labels: Record<string, string>; note: string;
  bandInfo?: BandInfo;
}

const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

/** Ký hiệu của trạng thái khung (mẫu giao diện đã duyệt): ▲ mua ép · ▼ bán ép · ◇ ◆ hấp thụ · ○ cân bằng / cạn · · không có chiều · ? khoá trần / sàn. */
export const STATE_SYMBOL: Record<SlotState, { sym: string; tone: "up" | "down" | "absorb" | "warn" | "muted"; vi: string }> = {
  BUY_PRESS: { sym: "▲", tone: "up", vi: "mua ép" },
  SELL_PRESS: { sym: "▼", tone: "down", vi: "bán ép" },
  ABSORB_SELL: { sym: "◇", tone: "absorb", vi: "hấp thụ bán (bán nhiều, giá giữ)" },
  ABSORB_BUY: { sym: "◆", tone: "absorb", vi: "hấp thụ mua (mua nhiều, giá không lên)" },
  DRY: { sym: "○", tone: "muted", vi: "cạn (KL thấp, giá đứng)" },
  NEUTRAL: { sym: "○", tone: "muted", vi: "cân bằng" },
  AUCTION: { sym: "·", tone: "muted", vi: "không có chiều (khớp định kỳ)" },
  UNKNOWN: { sym: "?", tone: "warn", vi: "không xác định (khoá trần / sàn)" },
  NA: { sym: "–", tone: "muted", vi: "chưa đủ 20 phiên trước để so" },
  EMPTY: { sym: "∅", tone: "muted", vi: "không khớp" },
};
export const TONE_CLASS = { up: "text-emerald-300", down: "text-rose-300", absorb: "text-violet-300", warn: "text-amber-300", muted: "text-slate-400" } as const;
export const COLOR = { up: "rgb(52,211,153)", down: "rgb(251,113,133)", absorb: "rgb(196,165,245)", warn: "rgb(251,191,36)", text: "rgb(226,232,240)", muted: "rgb(148,163,184)", grid: "rgba(148,163,184,0.25)", band: "rgba(148,163,184,0.18)" } as const;

/** Nhãn nguồn của phương pháp chiều: Lee–Ready trên tick là ĐO, BVC là ƯỚC LƯỢNG. */
export const methodTag = (m: PressureMethod | null | undefined) => (m === "LEE_READY" ? "ĐO" : m === "BVC" ? "ƯỚC LƯỢNG" : "—");
export const reconMark = (r: ReconStatus) => (r === "OK" ? "✓" : r === "MISMATCH" ? "!" : "∅");

/** Điểm phần trăm có dấu: +12 / −30; thiếu -> "—". */
export function pctPoints(x: number | null | undefined): string {
  if (!fin(x)) return "—";
  const v = Math.round(x * 100);
  return v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : "0";
}

/** Văn bản tỷ lệ của một ô: ô khớp định kỳ "—", ô khoá "?", thiếu "—". */
export function slotRatioText(s: PressureSlot | null): string {
  if (!s) return "";
  if (s.state === "AUCTION") return "—";
  if (s.state === "UNKNOWN") return "?";
  return pctPoints(s.ratio);
}

export const LANE_MAX = 0.33; // |tỷ lệ| ≥ 33 điểm % chạm mép làn
export interface LaneBar { date: string; x: number; w: number; y: number; h: number; up: boolean; solid: boolean; absorb: boolean; recon: ReconStatus; drawn: boolean }

/** Hình học làn Áp lực: mỗi phiên một cột, thanh hai chiều quanh đường giữa, đặc khi Lee–Ready, gạch khi BVC. */
export function laneBars(sessions: PressureSession[], { width, height }: { width: number; height: number }): LaneBar[] {
  const n = sessions.length || 1;
  const colW = width / n;
  const mid = height / 2;
  return sessions.map((s, i) => {
    const r = fin(s.ratio) ? Math.max(-LANE_MAX, Math.min(LANE_MAX, s.ratio)) : null;
    const h = r === null ? 0 : Math.max(1, (Math.abs(r) / LANE_MAX) * (mid - 2));
    return {
      date: s.date, x: i * colW + colW * 0.18, w: Math.max(1, colW * 0.64), y: r !== null && r >= 0 ? mid - h : mid, h,
      up: (r ?? 0) >= 0, solid: s.method === "LEE_READY", absorb: s.absorb, recon: s.recon, drawn: r !== null,
    };
  });
}

/** Râu dải sai số 80% trên làn Áp lực (cùng thang với thanh): chỉ phiên BVC có ô đã hiệu chuẩn và đối soát đạt. */
export interface BandWhisker { date: string; x: number; y1: number; y2: number }
export function bandWhiskers(sessions: PressureSession[], { width, height }: { width: number; height: number }): BandWhisker[] {
  const n = sessions.length || 1, colW = width / n, mid = height / 2;
  const y = (v: number) => mid - (Math.max(-LANE_MAX, Math.min(LANE_MAX, v)) / LANE_MAX) * (mid - 2);
  const out: BandWhisker[] = [];
  sessions.forEach((s, i) => {
    if (s.band?.status !== "OK" || !s.band.band || !fin(s.ratio)) return;
    out.push({ date: s.date, x: i * colW + colW / 2, y1: y(s.band.band[1]), y2: y(s.band.band[0]) });
  });
  return out;
}
/** Một câu về dải: đã hiệu chuẩn trên bao nhiêu phiên, bao nhiêu phiên BVC trên làn chưa có dải và vì sao. */
export function bandSummary(sessions: PressureSession[], info: BandInfo | undefined): string | null {
  if (!sessions.some((s) => s.band)) return null;
  const bvc = sessions.filter((s) => s.band && s.band.status !== "MEASURED");
  const ok = bvc.filter((s) => s.band!.status === "OK").length;
  const cells = Object.values(info?.cells ?? {});
  const okCells = cells.filter((c) => c.status === "OK");
  const cov = okCells.length ? okCells.reduce((a, c) => a + (c.coverage ?? 0) * c.tests, 0) / Math.max(1, okCells.reduce((a, c) => a + c.tests, 0)) : null;
  const head = info?.samples ? `Dải sai số 80% cho phiên BVC, hiệu chuẩn trên ${info.samples} phiên có cả Lee–Ready (tick phủ ≥ 90%) và BVC` : "Dải sai số 80% cho phiên BVC: chưa có phiên nào đủ cả hai cách đo để hiệu chuẩn";
  const wf = cov !== null ? `, kiểm walk-forward phủ ${Math.round(cov * 100)}%` : "";
  const tail = bvc.length ? `. ${ok}/${bvc.length} phiên BVC trên làn có dải, còn lại chưa hiệu chuẩn` : ". Mọi phiên trên làn là ĐO (Lee–Ready), không cần dải";
  const why = bvc.find((s) => s.band!.status === "UNCALIBRATED" && s.band!.reason)?.band?.reason;
  return `${head}${wf}${tail}${bvc.length > ok && why ? ` (ví dụ: ${why.replace(/\.$/, "")})` : ""}.`;
}

/** Nến ngày khớp theo ngày phiên (khung chart không phải ngày -> null). */
export interface CandleLite { date: string; open: number; high: number; low: number; close: number }
export function candlesFor(sessions: PressureSession[], bars: CandleLite[], timeframe: string): (CandleLite | null)[] | null {
  if (!/^(1D|D|1d)$/.test(timeframe)) return null;
  const byDate = new Map(bars.map((b) => [b.date.slice(0, 10), b]));
  const out = sessions.map((s) => byDate.get(s.date) ?? null);
  return out.some(Boolean) ? out : null;
}

/** Số lần chiều đổi và câu mô tả khung mạnh nhất (bên mua / bên bán). */
export function strongestSlots(detail: PressureDetail | null): { buy: PressureSlot | null; sell: PressureSlot | null } {
  const live = (detail?.slots ?? []).filter((s): s is PressureSlot => !!s && s.state !== "AUCTION" && s.state !== "UNKNOWN" && fin(s.ratio));
  const buy = live.filter((s) => s.ratio! > 0).sort((a, b) => b.ratio! - a.ratio!)[0] ?? null;
  const sell = live.filter((s) => s.ratio! < 0).sort((a, b) => a.ratio! - b.ratio!)[0] ?? null;
  return { buy, sell };
}

// ---------- Hình chu kỳ (ĐĐ PR 5) ----------

export interface CycleColumn { label: string; today: number | null; p10: number | null; p50: number | null; p90: number | null; above: boolean }
/** Cột KL từng ô hôm nay đặt trên dải p10–p90 của 20 phiên trước. Ô không tồn tại bị bỏ; ngày đối soát lệch -> cột trống. */
export function cycleColumns(detail: PressureDetail | null): { cols: CycleColumn[]; yMax: number } {
  if (!detail) return { cols: [], yMax: 0 };
  const drawToday = detail.recon === "OK";
  const cols: CycleColumn[] = [];
  detail.layout.forEach((l, i) => {
    if (!l) return;
    const p = detail.profile[i];
    const today = drawToday ? detail.slots[i]?.volume ?? null : null;
    cols.push({ label: l.label, today, p10: p?.p10 ?? null, p50: p?.p50 ?? null, p90: p?.p90 ?? null, above: fin(today) && fin(p?.p90) ? today > p!.p90 : false });
  });
  const yMax = Math.max(1, ...cols.flatMap((c) => [c.today, c.p90].filter(fin)));
  return { cols, yMax };
}

/** Đường luỹ kế dạng "x,y x,y" trên khung w × h (bỏ ô không tồn tại / thiếu). */
export function cumPolyline(values: (number | null)[] | null, layout: PressureDetail["layout"], w: number, h: number): string {
  if (!values) return "";
  const idx = layout.map((l, i) => (l ? i : -1)).filter((i) => i >= 0);
  const pts = ["0," + h.toFixed(1)];
  idx.forEach((i, k) => {
    const v = values[i];
    if (!fin(v)) return;
    pts.push(`${(((k + 1) / idx.length) * w).toFixed(1)},${(h - v * (h - 4)).toFixed(1)}`);
  });
  return pts.length > 1 ? pts.join(" ") : "";
}

/** Câu "tiền vào sớm hay dồn cuối phiên": tỷ phần đã khớp tới hết ô 14:15 (ô liên tục cuối trước 14:30) so với đường bình thường. */
export function cycleSentences(detail: PressureDetail | null): string[] {
  if (!detail) return [];
  const out: string[] = [];
  const i1430 = detail.layout.findIndex((l) => l?.label === "14:15");
  const today = i1430 >= 0 ? detail.cumToday[i1430] : null;
  const normal = i1430 >= 0 && detail.normal ? detail.normal[i1430] : null;
  if (fin(today) && fin(normal)) {
    const diff = today - normal;
    const tail = Math.abs(diff) < 0.03 ? "nhịp như bình thường" : diff < 0 ? "tiền dồn về cuối phiên" : "tiền vào sớm hơn bình thường";
    out.push(`Tới 14:30 đã khớp ${Math.round(today * 100)}% KL phiên, bình thường là ${Math.round(normal * 100)}%: ${tail}.`);
  }
  const a = detail.atc;
  if (a && fin(a.share)) out.push(`ATC chiếm ${Math.round(a.share * 100)}% KL${fin(a.p50) ? `; 20 phiên trước thường ${Math.round(a.p50 * 100)}%` : ""}${fin(a.p90) ? `, mức p90 là ${Math.round(a.p90 * 100)}%` : ""}.`);
  return out;
}

/** Đếm phần tử SVG một cây con (nghiệm thu ≤ 1.000 phần tử). */
export const SVG_BUDGET = 1000;
