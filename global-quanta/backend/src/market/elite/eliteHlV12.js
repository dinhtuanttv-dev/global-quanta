// E4-HL v1.2 (22/12/2026) — DANH MỤC CHUẨN theo quyết định của chủ dự án (docs/analysis/2026-12-22-bang-quyet-dinh-hom-nay.md mục 14.6).
// Lớp BỌC NGOÀI E4-HL v1.1 (buildHlPortfolioV11), hàm thuần, có test. Chỉ chạy khi FEATURE_HL_V12 bật; tắt = v1.1 y như cũ.
//
//   V1 · CHẤM ĐIỂM (H1–H3): điểm LS liên tục, Stealth 5 đối xứng, 3 phiếu bậc C thay bằng 3 tín hiệu bậc B (KQKD nowcast, CAN SLIM,
//        SEPA S2) — xem HL_SCORING_V12 trong confluence.js. Tầng 1 (điều kiện đạt) KHÔNG đổi (H4 giữ nguyên).
//   V2 · CẮT LỖ 8%: mã đang giữ có giá đóng cửa điều chỉnh giảm ≥ 8% so với giá lúc vào -> bán NGAY trong phiên (không chờ phiên cân
//        bằng); ô trống được mua bù ngay từ hàng chờ nhờ U2 có sẵn. Giá lúc vào lấy lại từ CHUỖI ĐIỀU CHỈNH HIỆN TẠI (không dùng `ref`
//        đã lưu: chuỗi cộng dồn được điều chỉnh lại sau mỗi đợt chia cổ phiếu, `ref` cũ sẽ làm một đợt chia 20% trông như giảm 17%).
//   V3 · THỊ TRƯỜNG YẾU (H5): vẫn mua mới theo luật; chỉ gắn cảnh báo vàng.
//   V4 · "Từ lúc vào" và nhãn Chạy lãi U4 tính lại trên cùng chuỗi điều chỉnh (sửa lệch `ref` nói trên — chỉ trong v1.2).
// Mọi ngưỡng là quyết định của chủ dự án, CHƯA kiểm định trên lịch sử -> nhãn THĂM DÒ; hiệu quả đo bằng sổ theo dõi tiến của v1.2.
import { HL_PF } from "./eliteHl.js";
import { buildHlPortfolioV11, HL_V11 } from "./eliteHlUpgrade.js";
import { HL_SCORING_V12 } from "./confluence.js";

export const HL_V12_VERSION = "E4-HL v1.2 (G2r + U0–U4 + V1–V4, 22/12/2026)";
export const HL_V12 = Object.freeze({ stopLoss: 0.08, stopWarn: 0.05, scoring: HL_SCORING_V12, weakRegime: "WEAK" });

const fin = (v) => typeof v === "number" && Number.isFinite(v);
const r4 = (x) => (fin(x) ? Math.round(x * 1e4) / 1e4 : null);
const dm = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "—");

/** Đóng cửa điều chỉnh của phiên gần nhất ≤ d trong chuỗi [{ date, closeAdj }] (tăng dần). */
function closeOnOrBefore(series, d) {
  let out = null;
  for (const b of series ?? []) { if (b.date > d) break; if (b.closeAdj > 0) out = b; }
  return out;
}

/**
 * Lợi suất từ lúc vào trên CÙNG một chuỗi điều chỉnh: đóng cửa phiên `date` / đóng cửa phiên vào `since` − 1.
 * null khi thiếu chuỗi, thiếu phiên vào hoặc thiếu giá phiên `date` (không đoán).
 */
export function entryReturn(series, since, date) {
  if (!since || !date || !(series?.length)) return null;
  const a = closeOnOrBefore(series, since), b = closeOnOrBefore(series, date);
  if (!a || !b) return null;
  if (b.date < date) return null; // chưa có giá của phiên đang dựng -> không kết luận
  return b.closeAdj / a.closeAdj - 1;
}

/** V2: lệnh bán cắt lỗ của các mã đang giữ (mua trước phiên `date`). Map(mã -> { code, reasonVi, ret }). */
export function stopExits(prev, prices, date, opts = HL_V12) {
  const out = new Map();
  for (const p of prev ?? []) {
    if (!p?.ticker || !p.since || p.since >= date) continue;
    const ret = entryReturn(prices?.get?.(p.ticker), p.since, date);
    // So sánh trên số đã làm tròn 6 chữ số: giảm đúng 8% (92 / 100) phải kích hoạt, không bị sai số dấu phẩy động bỏ qua.
    if (ret != null && Math.round(ret * 1e6) <= -Math.round(opts.stopLoss * 1e6)) {
      out.set(p.ticker, { code: "stop", ret: r4(ret),
        reasonVi: `Giảm ${Math.round(-ret * 1000) / 10}% từ giá lúc vào ${dm(p.since)} (ngưỡng −${Math.round(opts.stopLoss * 100)}%) — bán ngay, mua bù từ hàng chờ` });
    }
  }
  return out;
}

/** V3: cảnh báo vàng khi chế độ thị trường yếu (không chặn mua). */
export function weakMarketWarning(market, opts = HL_V12) {
  if (!market || market.regime !== opts.weakRegime) return null;
  const br = fin(market.breadth) ? `, độ rộng ${String(Math.round(market.breadth * 10) / 10).replace(".", ",")}% mã trên MA20` : "";
  return { level: "yellow", textVi: `Thị trường yếu${br} — vẫn mua mới theo luật; cân nhắc tỷ trọng giải ngân (cảnh báo, chưa kiểm định)` };
}

/**
 * Dựng danh mục E4-HL v1.2. Tham số như buildHlPortfolioV11, `ctx` thêm `prices`: Map(mã -> [{ date, closeAdj }]) — chuỗi điều chỉnh
 * cộng dồn của lượt dựng (decisionService.loadPrices).
 */
export function buildHlPortfolioV12(args, ctx = {}, opts = HL_V12) {
  const cfg = { ...(args.cfg ?? HL_PF), scoring: opts.scoring };
  const forceExit = stopExits(args.prev, ctx.prices, args.date, opts);
  const H = buildHlPortfolioV11({ ...args, cfg, forceExit }, ctx);
  // V4: từ lúc vào + Chạy lãi tính lại trên chuỗi điều chỉnh hiện tại (giữ giá trị cũ khi không tính được).
  for (const x of H.portfolio) {
    const ret = entryReturn(ctx.prices?.get?.(x.ticker), x.hl.since, args.date);
    if (ret == null) continue;
    x.hl.sinceRet = r4(ret);
    if (ret >= HL_V11.runnerMinRet) x.hl.runner = { sinceRet: r4(ret), minRet: HL_V11.runnerMinRet };
    else delete x.hl.runner;
    // Cảnh báo sớm trong ô "Cách ngưỡng ra": đã giảm ≥ 5% từ giá lúc vào, chưa tới ngưỡng cắt lỗ.
    if (ret <= -opts.stopWarn && ret > -opts.stopLoss) {
      const pct = (v) => String(Math.round(v * 1000) / 10).replace(".", ",");
      x.hl.warnings = [...(x.hl.warnings ?? []), `Giảm ${pct(-ret)}% từ giá lúc vào — còn ${pct(opts.stopLoss + ret)} điểm tới ngưỡng cắt lỗ −${Math.round(opts.stopLoss * 100)}%`];
    }
  }
  H.hl.version = HL_V12_VERSION;
  H.hl.rule = { ...H.hl.rule, scoring: undefined };
  H.hl.v12 = {
    version: HL_V12_VERSION, scoring: opts.scoring.id, stopLoss: opts.stopLoss,
    stopped: [...forceExit].map(([ticker, v]) => ({ ticker, ret: v.ret })),
    weak: null, // decisionService gắn sau khi có trạng thái thị trường
    labelVi: "THĂM DÒ — quyết định của chủ dự án 22/12/2026, chưa kiểm định; hiệu quả đo bằng sổ theo dõi tiến của v1.2.",
  };
  return H;
}
