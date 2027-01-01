// Elliott Pro v5 · T-227 (24/12/2026, docs/elliott-pro-v5/04 §3) — LỚP CHART của thẻ "Bản đồ cấu trúc sóng".
//   Bốn lớp, MẶC ĐỊNH TẮT (không nhớ qua lần mở): nhãn sóng của cách đếm đang chọn · đường chiếu đứt nét (phương án đang 👁) ·
//   đường vô hiệu cứng của cả cách đếm · dải 25–75% theo dữ liệu VN. Mọi điểm neo (ngày, giá) -> bám nến khi cuộn / thu phóng.
//   Giá của bản đồ theo lịch sử dài (nghìn đồng) -> nhân `px` (v4PriceUnit); px không khớp thì nơi gọi KHÔNG vẽ.
//   MÔ TẢ · chưa kiểm định: đường chiếu là hình học minh hoạ, không phải dự báo đã kiểm định.
import { nextWaveSpec, pointsOf, positionPath, projectBand, type StructNode, type WaveCount } from "../../quant-core/elliott/v5";
import { fmtPrice } from "../../quant-core/elliott/price";
import type { OhlcvBar } from "../types";
import { barDateAt } from "./elliottV4Scene";
import type { Token } from "../../quant-core/elliott/eval/gold";
import { token55 } from "../../quant-core/elliott/v52/official";
import { DEGREE_ORDER, INVALID_INK, TARGET_INK } from "../../quant-core/elliott/waveStyle";
import { waveLabelItems } from "./elliottStdScene";
import { GQ_COLORS, rgba, type SceneItem } from "./scene";

export interface MapLayerShow { labels: boolean; proj: boolean; inv: boolean; band: boolean }
export const MAP_LAYERS_OFF: MapLayerShow = { labels: false, proj: false, inv: false, band: false };
export const MAP_LAYER_LABEL: Record<keyof MapLayerShow, string> = { labels: "Nhãn sóng", proj: "Đường chiếu", inv: "Vô hiệu cứng", band: "Dải 25–75%" };
export const MAP_LAYER_TITLE: Record<keyof MapLayerShow, string> = {
  labels: "Ký hiệu sóng theo bậc của cách đếm đang chọn",
  proj: "Gấp khúc đứt nét từ nến cuối qua các bước của phương án đang bật 👁",
  inv: "Đường ngang: vượt qua thì sai toàn bộ cách đếm (luật cứng, sách tr. 10–11)",
  band: "Dải 25–75% của sóng cần chiếu theo dữ liệu VN trước 2025 (đã kiểm độ phủ 2020–2024)",
};
export const mapLayersAny = (s: MapLayerShow) => s.labels || s.proj || s.inv || s.band;

export interface MapProjection { id: string; workStart: string; steps: { wave: string; price: number; ratio: number }[] }
/** Dữ liệu thẻ Bản đồ đẩy lên chart. null = không vẽ gì. */
export interface MapOverlay { count: WaveCount; projections: MapProjection[]; show: MapLayerShow; /** hệ số đổi giá lịch sử dài -> biểu đồ (v4PriceUnit) */ px: number; /** EW-56: ký hiệu, màu, cột nhãn theo quy chuẩn chung. */ std?: true }

const fmt = fmtPrice;
const DAY = 86_400_000;
const day = (t: string) => String(t).slice(0, 10);

/** Số nến (khung đang xem) ứng với độ dài thời gian của sóng tham chiếu cùng chiều (sóng index − 2, nếu không có thì sóng đầu). */
function stepBars(work: StructNode, msPerBar: number): number {
  const spec = nextWaveSpec(work);
  const ref = (spec ? work.children[spec.index - 3] : undefined) ?? work.children[0];
  if (!ref) return 10;
  const ms = Date.parse(day(ref.end.time)) - Date.parse(day(ref.start.time));
  return Math.max(2, Math.min(240, Math.round(ms / msPerBar)));
}

export function elliottMapItems(o: MapOverlay | null, bars: OhlcvBar[]): SceneItem[] {
  const px = o?.px ?? 0;
  if (!o || bars.length < 3 || !(px > 0)) return [];
  const out: SceneItem[] = [];
  const first = bars[0].date, last = bars[bars.length - 1];
  const msPerBar = (Date.parse(last.date) - Date.parse(first)) / (bars.length - 1);
  const path = positionPath(o.count.structure);
  const red = o.std ? INVALID_INK : GQ_COLORS.bear, proj = o.std ? TARGET_INK : GQ_COLORS.amber;
  if (o.show.inv && o.count.hardInvalidation) {
    const h = o.count.hardInvalidation;
    out.push({ kind: "hline", t1: barDateAt(bars, day(o.count.structure.start.time)) ?? first, t2: null, price: h.price * px, color: rgba(red, 0.8), width: 1.5, ...(o.std ? { labelAlign: "view" as const } : {}),
      label: { text: `Mức vô hiệu cứng của cách đếm · ${h.side === "below" ? "thủng" : "vượt"} ${fmt(h.price * px)}`, color: red, priority: 66 } });
  }
  if (o.show.labels && o.std) {
    const waves = path.flatMap((n) => n.children.filter((c) => c.token).map((c) => ({ degree: c.degree, token: token55(n.pattern, c.token!) as Token, dir: c.dir, start: c.start, end: c.end, complete: c.complete, open: !c.complete || c.provisional === true, bars: 0, ratio: null })));
    out.push(...waveLabelItems({ waves }, bars, DEGREE_ORDER, px));
  } else if (o.show.labels) {
    const seen = new Set<string>();
    for (const n of path) {
      const pts = pointsOf(n);
      n.children.forEach((c, i) => {
        const p = pts[i + 1], t = p && p.time >= first ? barDateAt(bars, day(p.time)) : null;
        const text = c.token ?? c.label;
        if (!t || !text || seen.has(`${t}|${text}`)) return;
        seen.add(`${t}|${text}`);
        out.push({ kind: "text", t, price: p.price * px, dy: c.dir > 0 ? -12 : 12, label: { text, color: n === path[path.length - 1] ? GQ_COLORS.amber : GQ_COLORS.text2, priority: 50 } });
      });
    }
  }
  if (o.show.band) {
    // Sóng sâu nhất có dải VN; vùng kéo từ nến cuối tới mép phải (ngày tương lai không có toạ độ x).
    const work = [...path].reverse().find((n) => projectBand(n)) ?? null;
    const pb = work ? projectBand(work) : null;
    if (pb) {
      out.push({ kind: "zone", t1: last.date, t2: null, top: Math.max(pb.p25, pb.p75) * px, bottom: Math.min(pb.p25, pb.p75) * px, fill: rgba(GQ_COLORS.cyan, 0.12), stroke: rgba(GQ_COLORS.cyan, 0.5), dash: [3, 3],
        label: { text: `Sóng ${o.std ? token55(work!.pattern, pb.spec.token) : pb.spec.token}: dải VN 25–75% ${fmt(Math.min(pb.p25, pb.p75) * px)}–${fmt(Math.max(pb.p25, pb.p75) * px)}`, color: GQ_COLORS.cyan, priority: 60 } });
    }
  }
  if (o.show.proj && msPerBar > 0) {
    for (const p of o.projections.slice(0, 5)) {
      const work = path.find((n) => n.start.time === p.workStart) ?? null;
      if (!work || !p.steps.length) continue;
      const k = stepBars(work, msPerBar);
      const pts = [{ k: 0, price: last.close }, ...p.steps.map((s, i) => ({ k: k * (i + 1), price: s.price * px }))];
      const end = p.steps[p.steps.length - 1];
      out.push({ kind: "future", from: last.date, points: pts, color: rgba(proj, 0.9), width: 1.5, dash: [6, 3], arrow: true,
        label: { text: `Chiếu ${p.steps.map((s) => `${s.wave} ${s.ratio.toFixed(2).replace(".", ",")}×`).join(" → ")} → ${fmt(end.price * px)}`, color: proj, priority: 61 } });
    }
  }
  return out;
}
