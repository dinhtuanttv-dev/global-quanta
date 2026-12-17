// Radar dẫn dắt — lớp ĐỊNH HÌNH GIÁ (mô tả, docs/radar-a/04_VON_HOA_DINH_HINH.md). Không vào điểm A1/A0, không vào sổ A-r1.
//   • Giai đoạn + mô hình nền: DÙNG NGUYÊN engine SEPA (classifyStage, scanVcp, scanAllBases, bestPattern) — không đổi công thức,
//     để trùng với Bộ lọc SEPA.
//   • Đường RS = giá / VN-Index: lập đỉnh 250 phiên; "RS dẫn trước giá" khi đường RS ở đỉnh mà giá còn dưới đỉnh 52 tuần ≥ 3 %.
//   • Sparkline đường RS 60 phiên (= 100 tại đầu cửa sổ), tiến triển hạng A1 so với 5 / 20 phiên trước.
import { prepareSepa, classifyStage, scanVcp, scanAllBases, bestPattern, SEPA } from "../strategies/sepa/index.js";

const fin = Number.isFinite;
export const SHAPE = Object.freeze({ rsWin: 250, rsHighTol: 0.995, priceBelowHigh: 0.03, sparkWin: 60, sparkStep: 3 });
export const BASE_STATUS_VI = Object.freeze({ BREAKOUT: "Phá nền", NEAR_PIVOT: "Gần điểm mua", SQUAT: "Rũ bỏ sau phá nền", FORMING: "Đang tạo nền", EXTENDED: "Đã chạy xa nền", FAILED: "Nền hỏng" });
export const STAGE_SHORT = Object.freeze({ 0: "—", 1: "GĐ1 Tích luỹ", 2: "GĐ2 Tăng", 3: "GĐ3 Phân phối", 4: "GĐ4 Giảm" });

/** Đường RS (giá / VN-Index) của một mã tại e: cờ đỉnh mới, dẫn trước giá, khoảng cách tới đỉnh 52 tuần, sparkline. */
export function rsLineAt(data, it, e) {
  const W = Math.min(SHAPE.rsWin, e + 1), rs = new Float64Array(W);
  let rsHi = -Infinity, pxHi = -Infinity;
  for (let k = 0; k < W; k++) {
    const i = e - W + 1 + k, v = data.cal.closes[it.cal[i]];
    rs[k] = v > 0 ? it.c[i] / v : NaN;
    if (fin(rs[k]) && rs[k] > rsHi) rsHi = rs[k];
    const hh = it.h?.[i] ?? it.c[i]; if (hh > pxHi) pxHi = hh;
  }
  const now = rs[W - 1];
  const rsNewHigh = fin(now) && W >= 120 && now >= SHAPE.rsHighTol * rsHi;
  const dHi = pxHi > 0 ? it.c[e] / pxHi - 1 : NaN;
  const sw = Math.min(SHAPE.sparkWin, W), base = rs[W - sw];
  const spark = [];
  if (base > 0) for (let k = W - sw; k < W; k += SHAPE.sparkStep) spark.push(Math.round((rs[k] / base) * 1000) / 10);
  if (base > 0 && (W - 1 - (W - sw)) % SHAPE.sparkStep) spark.push(Math.round((now / base) * 1000) / 10);
  return { rsNewHigh, rsLeadsPrice: rsNewHigh && fin(dHi) && dHi <= -SHAPE.priceBelowHigh, dHi: fin(dHi) ? Math.round(dHi * 1e4) / 1e4 : null, spark };
}

/** Giai đoạn + mô hình nền SEPA tại phiên cuối của chuỗi bars (chỉ dữ liệu ≤ phiên đó). */
export function sepaShape(bars) {
  if (!bars || bars.length < 230) return null;
  const S = prepareSepa(bars.map((b) => ({ ...b, open: b.open ?? b.close, high: b.high ?? b.close, low: b.low ?? b.close, volume: b.volume ?? (b.value > 0 && b.close > 0 ? b.value / b.close : 0) })));
  const t = S.n - 1;
  const st = classifyStage(S, t, SEPA.stage);
  const best = bestPattern([scanVcp(S, t, SEPA.vcp), ...scanAllBases(S, t, { cfg: SEPA })]);
  const base = best?.detected ? { name: best.name, status: best.status, statusVi: BASE_STATUS_VI[best.status] ?? best.status, pivot: fin(best.pivot) ? best.pivot : null, weeks: fin(best.baseWeeks) ? Math.round(best.baseWeeks * 10) / 10 : null, depth: fin(best.depth) ? Math.round(best.depth * 1000) / 1000 : null } : null;
  return { stage: st.stage, stageLabel: STAGE_SHORT[st.stage] ?? st.label, base };
}

/**
 * Gắn lớp định hình vào các dòng Radar (tại ce). seriesOf (tuỳ chọn): bars gốc để chạy SEPA; thiếu -> giai đoạn null.
 * rankAt: { d5?: Map<ticker, rank>, d20?: Map<ticker, rank> } — hạng A1 ở ce−5 / ce−20 (dương = đã lên hạng).
 */
export function describeRows(data, ce, rows, { seriesOf = null, rankAt = {} } = {}) {
  const byT = new Map(data.items.map((it) => [it.ticker, it]));
  const date = data.cal.dates[ce];
  for (const r of rows) {
    const it = byT.get(r.ticker), e = it?.pos.get(ce);
    const line = it && e != null ? rsLineAt(data, it, e) : null;
    r.rsNewHigh = line?.rsNewHigh ?? false; r.rsLeadsPrice = line?.rsLeadsPrice ?? false; r.dHi = line?.dHi ?? null; r.spark = line?.spark ?? [];
    let shape = null;
    const bars = seriesOf?.get(r.ticker);
    if (bars) { try { shape = sepaShape(bars.filter((b) => b.date <= date && b.close > 0)); } catch { shape = null; } }
    r.stage = shape?.stage ?? null; r.stageLabel = shape?.stageLabel ?? null; r.base = shape?.base ?? null;
    const was5 = rankAt.d5?.get(r.ticker), was20 = rankAt.d20?.get(r.ticker);
    r.d5 = was5 != null ? was5 - r.rank : null; r.d20 = was20 != null ? was20 - r.rank : null;
  }
  return rows;
}
