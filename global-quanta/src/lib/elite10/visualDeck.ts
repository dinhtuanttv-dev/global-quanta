// T-196 (22/12/2026) — mô hình thuần của BUỒNG TRỰC QUAN Bảng quyết định (5 khối): 1 Nhiệt độ thị trường · 2 Hộp danh mục ·
// 3 Đĩa vị trí giá · 4 Hai phiên cạnh nhau · 5 Buồng lọc. Chỉ đọc tài liệu quyết định + lịch sử phiên đã có; không logic quyết định,
// không gọi API, không số dự báo. Mọi con số lớn là số đếm / số đo thật của phiên. MÔ TẢ.
import type { EliteDecision, HlClassCode, PzState } from "./decisionTypes";

export const PZ_TONE: Record<PzState, { vi: string; color: string }> = {
  BUY_ZONE: { vi: "Vùng mua", color: "#2ef2a8" }, IN_BASE: { vi: "Trong nền", color: "#3fe9ff" }, NO_SETUP: { vi: "Chưa có nền", color: "#6b7d99" },
  UNKNOWN: { vi: "Chưa xác định", color: "#6b7d99" }, EXTENDED: { vi: "Tăng nóng", color: "#ffb547" }, COOLING: { vi: "Hạ nhiệt", color: "#a78bfa" },
  REBASING: { vi: "Dựng nền mới", color: "#a78bfa" }, FAILED: { vi: "Hỏng nền", color: "#ff4d6d" },
};
export const isConfluence = (c: string | null | undefined) => c === "STRONG" || c === "CONFLUENCE";
const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Màu nhiệt theo khoảng cách LS-v1 tới ngưỡng bán: 0 điểm = đỏ, ≥ 40 điểm = xanh lơ. */
export function heatColor(buffer: number | null | undefined): string {
  const f = fin(buffer) ? Math.max(0, Math.min(1, buffer / 40)) : 0.5;
  const stops: [number, number[]][] = [[0, [255, 59, 92]], [0.45, [255, 181, 71]], [0.7, [46, 242, 168]], [1, [63, 233, 255]]];
  let i = 0; while (i < stops.length - 2 && f > stops[i + 1][0]) i++;
  const [f0, c0] = stops[i], [f1, c1] = stops[i + 1], t = (f - f0) / (f1 - f0 || 1);
  return `rgb(${c0.map((v, k) => Math.round(v + (c1[k] - v) * t)).join(",")})`;
}

// ---------------------------------------------------------------- 1 · Nhiệt độ thị trường
export interface Milestone { at: string | null; text: string; tone: "ok" | "warn" | "bad" | "info" }
export interface MarketModel {
  breadth: number | null; regime: string | null; regimeVi: string; tone: string; band: "narrow" | "neutral" | "wide" | "unknown";
  /** Ngưỡng của chế độ thị trường (leadership.regimeAt): downtrend cần độ rộng < 35, uptrend > 65. */
  lo: number; hi: number; milestones: Milestone[];
}
const vnClock = (iso: string | null | undefined) => {
  if (!iso) return null; const t = Date.parse(iso); if (!Number.isFinite(t)) return null;
  return new Date(t).toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hour12: false });
};
const dm = (s: string | null | undefined) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : "—");
export function marketModel(d: EliteDecision): MarketModel {
  const hl = d.hl!, m = hl.market ?? null, br = fin(m?.breadth) ? m!.breadth : null;
  const band = br == null ? "unknown" : br < 35 ? "narrow" : br > 65 ? "wide" : "neutral";
  const tone = m?.regime === "WEAK" ? "#ff4d6d" : m?.regime === "UP" ? "#2ef2a8" : br == null ? "#6b7d99" : "#ffb547";
  const ch = hl.changes, ms: Milestone[] = [{ at: "15:00", text: `Phiên ${dm(d.date)} đóng cửa`, tone: "info" }];
  ms.push({ at: vnClock(d.builtAt), text: hl.dataGuard?.frozen ? "Khoá bảng · CHỐT DỮ LIỆU — giữ nguyên danh mục" : `Khoá bảng · ${hl.rebalance ? "phiên cân bằng, được mua mới" : "chỉ xét bán"}`, tone: hl.dataGuard?.frozen ? "bad" : "ok" });
  ms.push({ at: null, text: `${ch.added.length} vào · ${ch.exits.length} ra · giữ ${ch.kept} mã`, tone: ch.exits.length ? "warn" : "info" });
  const moved = [...(ch.toWatch ?? []).map((t) => `${t} sang chờ nền`), ...(ch.backToZone ?? []).map((t) => `${t} về vùng mua`)];
  if (moved.length) ms.push({ at: null, text: moved.slice(0, 3).join(" · ") + (moved.length > 3 ? ` · +${moved.length - 3}` : ""), tone: "info" });
  const v12 = (hl as { v12?: { weak?: { textVi: string } | null; stopped?: { ticker: string }[] } }).v12;
  if (v12?.stopped?.length) ms.push({ at: null, text: `Cắt lỗ −8%: ${v12.stopped.map((x) => x.ticker).join(", ")} — mua bù từ hàng chờ`, tone: "bad" });
  if (m?.regime === "WEAK") ms.push({ at: null, text: v12?.weak ? "Cảnh báo vàng: thị trường yếu, vẫn mua mới theo luật" : "Thị trường yếu — chỉ là bối cảnh, không đổi quy tắc", tone: "warn" });
  return { breadth: br, regime: m?.regime ?? null, regimeVi: m?.regimeVi ?? "Chưa có trạng thái thị trường", tone, band, lo: 35, hi: 65, milestones: ms };
}

// ---------------------------------------------------------------- 2 · Hộp danh mục
export interface BoxDisc {
  ticker: string; weight: number; buffer: number | null; ls: number | null; cls: HlClassCode; pz: PzState | null; color: string;
  ring: string; dashed: boolean; glow: boolean; warnings: string[]; sinceRet: number | null; lane: string | null;
}
export function boxModel(d: EliteDecision): { discs: BoxDisc[]; cash: number; invested: number; nearest: BoxDisc | null } {
  const discs = d.portfolio.filter((p) => p.hl).map((p) => {
    const h = p.hl!, pz = (h.pz?.state ?? null) as PzState | null;
    return { ticker: p.ticker, weight: p.weight, buffer: h.exitBufferLs, ls: h.lsPct, cls: h.cls, pz, color: heatColor(h.exitBufferLs),
      ring: pz ? PZ_TONE[pz].color : "#6b7d99", dashed: pz === "NO_SETUP" || pz === "UNKNOWN" || !pz, glow: pz === "BUY_ZONE",
      warnings: h.warnings ?? [], sinceRet: h.sinceRet ?? null, lane: h.pz?.lane ?? null };
  }).sort((a, b) => b.weight - a.weight || a.ticker.localeCompare(b.ticker));
  const nearest = [...discs].filter((x) => fin(x.buffer)).sort((a, b) => (a.buffer as number) - (b.buffer as number))[0] ?? null;
  return { discs, cash: d.hl!.cash, invested: d.hl!.invested, nearest };
}

// ---------------------------------------------------------------- 3 · Đĩa vị trí giá
export interface PositionModel {
  ticker: string; close: number | null; pivot: number | null; zoneLow: number | null; zoneHigh: number | null; state: PzState | null; source: string | null;
  /** Vị trí giá so với pivot (phân số). */
  vsPivot: number | null; hotAt: number | null;
  entry: number | null; stop: number | null; stopVsPivot: number | null; toStop: number | null; sinceRet: number | null; since: string | null; pzSince: string | null;
  /** v12 = luật cắt lỗ đang chạy (E4-HL v1.2, giá vào tính trên chuỗi điều chỉnh); "ref" = tham khảo từ giá tham chiếu v1.1 (có thể lệch sau chia cổ phiếu). */
  stopBasis: "v12" | "ref" | null; stopLoss: number; runner: boolean; cls: HlClassCode | null; weight: number | null;
}
export function positionModel(d: EliteDecision, ticker: string): PositionModel | null {
  const p = d.portfolio.find((x) => x.ticker === ticker); if (!p?.hl) return null;
  const h = p.hl, pz = h.pz, v12 = (d.hl as { v12?: { stopLoss?: number } }).v12;
  const stopLoss = fin(v12?.stopLoss) ? v12!.stopLoss! : 0.08;
  const close = fin(p.close) ? p.close : null, ret = fin(h.sinceRet) ? h.sinceRet : null;
  const entry = close != null && ret != null && ret > -1 ? close / (1 + ret) : null, stop = entry != null ? entry * (1 - stopLoss) : null;
  const pivot = fin(pz?.pivot) ? pz!.pivot! : null;
  return {
    ticker, close, pivot, zoneLow: fin(pz?.zoneLow) ? pz!.zoneLow! : null, zoneHigh: fin(pz?.zoneHigh) ? pz!.zoneHigh! : null,
    state: (pz?.state ?? null) as PzState | null, source: pz?.baseSource ?? null,
    vsPivot: pivot != null && close != null ? close / pivot - 1 : fin(pz?.x1) ? pz!.x1! : null, hotAt: pivot != null ? 0.05 : null,
    entry, stop, stopVsPivot: pivot != null && stop != null ? stop / pivot - 1 : null,
    toStop: close != null && stop != null ? 1 - stop / close : null, sinceRet: ret, since: h.since ?? null, pzSince: pz?.since ?? null,
    stopBasis: entry == null ? null : v12 ? "v12" : "ref", stopLoss, runner: Boolean((h as { runner?: unknown }).runner), cls: h.cls, weight: p.weight,
  };
}

// ---------------------------------------------------------------- 4 · Hai phiên cạnh nhau
export interface SessionLite { date: string; held: { t: string; pz: string | null; cls: string | null; w: number | null }[] }
export interface CompareSide { date: string; n: number; inZone: number; confluence: number; dots: { t: string; pz: string | null; on: boolean; w: number }[] }
export interface CompareModel { prev: CompareSide | null; cur: CompareSide; dConfluence: number | null; dZone: number | null; entered: string[]; left: string[] }
const side = (s: SessionLite): CompareSide => ({
  date: s.date, n: s.held.length, inZone: s.held.filter((h) => h.pz === "BUY_ZONE").length, confluence: s.held.filter((h) => isConfluence(h.cls)).length,
  dots: s.held.map((h) => ({ t: h.t, pz: h.pz, on: isConfluence(h.cls), w: fin(h.w) ? h.w : 0.08 })),
});
/** cur lấy từ tài liệu quyết định (luôn có); prev = phiên liền trước trong lịch sử (≤ d.date, khác d.date). */
export function compareModel(d: EliteDecision, sessions: SessionLite[] | null | undefined): CompareModel {
  const cur = side({ date: d.date, held: d.portfolio.map((p) => ({ t: p.ticker, pz: p.hl?.pz?.state ?? null, cls: p.hl?.cls ?? null, w: p.weight })) });
  const prevS = [...(sessions ?? [])].filter((s) => s.date < d.date).sort((a, b) => a.date.localeCompare(b.date)).pop() ?? null;
  const prev = prevS ? side(prevS) : null;
  const a = new Set(prev?.dots.map((x) => x.t) ?? []), b = new Set(cur.dots.map((x) => x.t));
  return { prev, cur, dConfluence: prev ? cur.confluence - prev.confluence : null, dZone: prev ? cur.inZone - prev.inZone : null,
    entered: prev ? [...b].filter((t) => !a.has(t)) : [], left: prev ? [...a].filter((t) => !b.has(t)) : [] };
}

// ---------------------------------------------------------------- 5 · Buồng lọc
export interface ChamberStage { id: string; vi: string; n: number; dropped: number; reasonVi: string; samples: string[]; alarm: boolean }
export function chamberModel(d: EliteDecision): { stages: ChamberStage[]; held: number; carried: number } {
  const hl = d.hl!, f = hl.funnel, c = hl.countsRaw;
  const against = c?.against ?? hl.against.length;
  const stages: ChamberStage[] = [
    { id: "panel", vi: "Bảng tín hiệu", n: f.panel, dropped: 0, reasonVi: "Mọi mã có tín hiệu trong phiên.", samples: [], alarm: false },
    { id: "tradable", vi: "Giao dịch được", n: f.tradable, dropped: f.panel - f.tradable, reasonVi: `GTGD TB20 ≥ ${hl.rule.minAdvBn} tỷ, giá ≥ 5.000đ, giá không bị neo.`, samples: (hl.queueIlliquid ?? []).slice(0, 6).map((q) => q.ticker), alarm: false },
    { id: "tier1", vi: "Đạt tầng 1", n: f.tier1, dropped: f.tradable - f.tier1, reasonVi: "LS-v1 top 20% và ≥ 2/7 mô hình TA.", samples: [], alarm: false },
    { id: "selected", vi: "Hợp lưu", n: f.selected, dropped: f.tier1 - f.selected, reasonVi: `Ngành phải Cải thiện / Dẫn dắt — ${against} mã bị ngành phản đối.`, samples: hl.against.slice(0, 8).map((a) => a.ticker), alarm: f.tier1 > 0 && against / f.tier1 >= 0.5 },
    { id: "held", vi: "Danh mục", n: f.held, dropped: 0, reasonVi: `Tối đa ${hl.rule.slots} mã, ${hl.rule.maxPerSector} mã / ngành, ≤ ${Math.round(hl.rule.sectorCap * 100)}% / ngành.`, samples: d.portfolio.map((p) => p.ticker), alarm: false },
  ];
  const carried = d.portfolio.filter((p) => !isConfluence(p.hl?.cls)).length;
  return { stages, held: f.held, carried };
}
