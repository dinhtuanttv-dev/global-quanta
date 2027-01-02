// SMART NOTE v2 — N1 (28/11/2026): "MÔ HÌNH BỘ LỌC PHÁT HIỆN" cho một mã — gom kết quả của 5 bộ lọc tab Kỹ thuật
// (Pattern Scanner v2 · CAN SLIM cốc tay cầm · Base Breakout · SEPA Minervini · Hợp lưu v2) về MỘT dạng chung để Smart Note
// vẽ "mô hình mẫu" cạnh "mô hình trên mã" và vẽ lên chart khi người dùng bấm.
// CHỈ ĐỌC kết quả đã quét (KV strategies:<id>) + chi tiết Pring (patternDetail) — không chạy lại, không đổi bộ lọc nào,
// không tạo tín hiệu mới. Nhãn kiểm định của từng bộ lọc giữ nguyên. Hàm thuần: kiểm thử độc lập.
// SN5-A (16/12/2026, docs/smartnote-coverage): dữ liệu khớp đúng bảng chi tiết của từng bộ lọc — Pring tối đa 6 mô hình xếp như
// bảng (patternRank); Base: POC / VAH, kế hoạch dự phòng, ngưỡng nền 8%; SEPA: dừng lỗ của kế hoạch, vùng mua +5%, 3R, phá vỡ, các
// nhịp VCP là đoạn riêng; Hợp lưu: vùng bắt đầu từ đầu khung. Mỗi mô hình mang ngày quét + cơ sở giá riêng; nguồn hỏng bị bỏ qua.

import { patternRank } from "./patternScan.js";
import { readFeatureFlags } from "../featureFlags.js";

export const PATTERN_NOTES_ENGINE = "pattern-notes-1.1.0";
export const MAX_PRING = 6; // = trần 3 Ngày + 3 Tuần của scanPatterns (bảng bộ lọc hiển thị đủ)
export const NOTE_SOURCES = Object.freeze({
  patterns: "Pattern Scanner v2", camslim: "CAMSLIM Cup & Handle", ihs: "Vai đầu vai ngược", "base-breakout": "Base Breakout", sepa: "SEPA Minervini", convergence: "Hợp lưu v2",
});
/** KV mà Smart Note đọc. IHS (Vai đầu vai ngược) chỉ khi bật FEATURE_IHS — tắt thì y như trước (không đọc strategies:ihs). */
const NOTE_DOC_IDS = Object.freeze(["camslim", "base-breakout", "sepa", "convergence"]);
export const noteDocIds = (features) => (features?.ihs ? [...NOTE_DOC_IDS, "ihs"] : [...NOTE_DOC_IDS]);
export const NOTES_DISCLAIMER = "Mô phỏng hình học từ kết quả bộ lọc — minh hoạ, không phải tín hiệu mới hay khuyến nghị mua / bán.";

const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const pt = (label, date, price) => (date && Number.isFinite(price) ? { label, date, price: r2(price) } : null);
const lvl = (label, kind, price) => (Number.isFinite(price) && price > 0 ? { label, kind, price: r2(price) } : null);
const clean = (a) => a.filter(Boolean);
const ratio = (label, value, unit, norm, ok) => (Number.isFinite(value) ? { label, value: r2(value), unit, norm, ok } : null);

/**
 * T-237 V4 — tiêu chí "đạt" không mang thông tin: điều kiện nhận dạng (số lần chạm, độ rộng, chiều cao, khoảng cách hai đỉnh…), cờ gán
 * cứng, "tiếp diễn theo xu hướng trước" (định nghĩa của vai trò) và "khối lượng khi phá xuống (không bắt buộc)".
 */
const PRECONDITION_KEYS = new Set(["sep", "neckSlope", "pole", "body", "r2", "u", "isl", "touches", "width", "height"]);
const alwaysTrue = (c) => PRECONDITION_KEYS.has(c.key)
  || (c.key === "prior" && !/đảo chiều/.test(c.label ?? "")) || (c.key === "boVol" && /không bắt buộc/.test(c.label ?? ""));
/** T2: nêm / tam giác / chữ nhật… có hai dòng "KL co lại" cùng một phép tính (patterns.js + lifecycle.js) -> giữ một. */
export function dedupeChecks(checks) {
  if (!readFeatureFlags().snV4 || !checks.some((c) => c.key === "vol" && /^KL co lại/.test(c.label ?? ""))) return checks;
  return checks.filter((c) => c.key !== "volContract");
}

/** SEPA: tên mô hình -> khuôn mẫu. */
export function sepaTemplate(name = "") {
  if (name === "VCP") return "VCP";
  if (/cốc/i.test(name)) return "CUP_HANDLE";
  if (/phẳng/i.test(name)) return "FLAT_BASE";
  if (/3-C|cheat/i.test(name)) return "THREE_C";
  if (/cờ cao|tổng lực/i.test(name)) return "HIGH_TIGHT_FLAG";
  return "BASE_BOX";
}

const fin = (v) => (Number.isFinite(v) ? v : null);
/**
 * T-236 PR C (FEATURE_TA_BRIEF_LEVELS): các mức Pring mà engine ĐÃ TÍNH nhưng `levels` không mang (L4, L5, L15) — chỉ truyền qua,
 * không tính lại, không đổi engine. `levels` giữ nguyên nên Smart Note không đổi.
 * - levelAtBreakout: ngưỡng thật của đường phá vỡ tại thanh phá vỡ (breakout.price là GIÁ ĐÓNG thanh đó).
 * - failLevel: mức "quay lại ≥ 50% thân" (chỉ có khi đã xác nhận phá vỡ); invalidation: mức vô hiệu hình học.
 * - pullbackDate + pctFromBreakout: ngày pullback (engine giữ mãi sau lần đầu) và giá hiện tại so với NGƯỠNG PHÁ VỠ (không so với đường
 *   biên kéo dài tới hôm nay — với tam giác / nêm, đường đó dốc nên vô nghĩa sau nhiều tháng).
 */
export function pringExtra(p) {
  const at = fin(p.levelAtBreakout), now = fin(p.levelNow), d = fin(p.distancePct);
  const close = now != null && d != null ? now * (1 + d / 100) : null;
  return {
    levelAtBreakout: at != null ? r2(at) : null, levelNow: now != null ? r2(now) : null,
    breakoutDate: p.breakout?.date ?? null, breakoutClose: fin(p.breakout?.price) != null ? r2(p.breakout.price) : null,
    failLevel: fin(p.failLevel) != null ? r2(p.failLevel) : null, invalidation: fin(p.invalidation) != null ? r2(p.invalidation) : null,
    pullbackDate: p.pullbackDate ?? null,
    pctFromBreakout: at != null && close != null && at > 0 ? r2((close / at - 1) * 100) : null,
  };
}

/** Pattern Scanner v2 (Pring): điểm có tên, đường biên, phá vỡ, mục tiêu, kế hoạch — đủ hình học nhất. */
export function fromPring(p, evidence) {
  return {
    id: `patterns:${p.timeframe}:${p.type}:${p.startDate}`, source: "patterns", sourceLabel: NOTE_SOURCES.patterns,
    template: p.type, title: p.label, family: p.familyLabel ?? null, timeframe: p.timeframe === "W" ? "W" : "D",
    // T-231 S3 (FEATURE_PSV2_EW): vai trò tiếp diễn / đảo chiều để Smart Note phân biệt nêm chéo mở đầu / kết thúc. Tắt: không thêm trường.
    ...(readFeatureFlags().psv2Ew ? { role: p.role ?? null } : {}),
    dir: p.dir === "bear" ? "bear" : "bull", status: p.state, statusLabel: p.stateLabel, score: r2(p.score),
    window: { from: p.startDate, to: p.endDate },
    points: clean((p.points ?? []).map((x) => { const q = pt(x.name, x.date, x.price); return q && typeof x.touch === "boolean" ? { ...q, touch: x.touch } : q; })),
    lines: (p.lines ?? []).filter((l) => l.d0 && l.d1 && Number.isFinite(l.p0) && Number.isFinite(l.p1)).map((l) => ({ label: l.name, a: { date: l.d0, price: r2(l.p0) }, b: { date: l.d1, price: r2(l.p1) } })),
    zones: [],
    levels: clean([
      p.breakout ? lvl("Phá vỡ", "pivot", p.breakout.price) : lvl("Mức phá vỡ", "pivot", p.levelNow),
      lvl("Vô hiệu", "invalid", p.invalidation),
      ...(p.targets ?? []).slice(0, 2).map((t, k) => lvl(`Mục tiêu ${k + 1}`, "target", t)),
      p.plan ? lvl("Dừng lỗ", "stop", p.plan.stop) : null,
    ]),
    ratios: clean([
      ratio("Chiều cao mô hình", p.heightPct, "%", null, null),
      ratio("Độ rộng", p.width, "nến", null, null),
      // T-237 V4 (T2): cùng phép đo với tiêu chí "Khối lượng mở rộng khi phá vỡ" -> cờ bật: hiện số, không chấm lần hai.
      p.breakout?.volRatio != null ? ratio("KL phiên phá vỡ / TB", p.breakout.volRatio, "×", "≥ 1,5×", readFeatureFlags().snV4 ? null : p.breakout.volRatio >= 1.5) : null,
    ]),
    checks: dedupeChecks(p.checks ?? []).map((c) => pringCheck(c, p.timeframe)),
    plan: p.plan ? { entry: r2(p.plan.entry), stop: r2(p.plan.stop), target: r2(p.plan.target), rr: r2(p.plan.rr) } : null,
    evidence: evidence ?? "EXPERIMENTAL",
    ...(readFeatureFlags().taBriefLevels ? { pring: pringExtra(p) } : {}),
    // T-237 F3 (N3): cảnh báo của engine (WARN: nêm-kênh, ngược xu hướng chính) + cờ nến tuần chưa trọn — trước đây bị bỏ ở đây.
    ...(Array.isArray(p.warnings) && p.warnings.length ? { warnings: p.warnings.map((w) => w?.label ?? String(w)).filter(Boolean) } : {}),
    ...(p.partialWeek ? { partialWeek: true } : {}),
    // T-237 (N4/T13): biên đối diện hiện tại (mô hình đang hình thành) và ngày + lý do thất bại — engine đã tính, trước đây bỏ.
    ...(p.state === "FORMING" && Number.isFinite(p.opposite) ? { borderOpposite: r2(p.opposite) } : {}),
    ...(p.failure?.date ? { failure: { date: p.failure.date, reason: p.failure.reason ?? null } } : {}),
  };
}

/**
 * Tiêu chí Pring cho thẻ: nhãn + đạt/không + giá trị số (T-237 F3 / T17 — trước đây bỏ `value`).
 * N6 (cờ FEATURE_SN_FIX): xu hướng chính cần MA200 + 21 nến (core.js majorTrend, i ≥ 221) mà chuỗi tuần chỉ ~156 nến -> khung tuần
 * luôn trả 0 ("chưa rõ") và tiêu chí bị chấm ✗ cho mọi mô hình tuần đã phá vỡ. Cờ bật: khung tuần + giá trị 0 -> "chưa biết" (ok = null).
 * Chỉ đổi thẻ Smart Note (và thứ hạng độ chuẩn hình Smart Note / Bản tin); engine, sổ SCR_PAT_W, bảng Bộ lọc giữ nguyên.
 */
export function pringCheck(c, timeframe) {
  // T-237 V4 (T1/T3): điều kiện mà bộ nhận dạng đã đòi từ trước (hoặc gán cứng "đạt") chỉ là mô tả, không tính vào số tiêu chí đạt.
  const value = Number.isFinite(c.value) ? r2(c.value) : null;
  const out = { label: c.label, ok: c.ok, ...(value != null ? { value } : {}) };
  if (readFeatureFlags().snV4 && c.ok === true && alwaysTrue(c)) return { ...out, ok: null, info: true };
  if (readFeatureFlags().snFix && timeframe === "W" && c.key === "trend" && c.value === 0 && c.ok === false) {
    return { label: `${c.label} — khung tuần chưa đủ nến để xác định`, ok: null };
  }
  return out;
}

/**
 * CAN SLIM: cốc tay cầm. CH0 (05/12/2026): chuẩn khớp engine v2 (cupHandleV2.js — sâu 12–40%, chuẩn mẫu 15–35%; tay cầm ≤ 15%,
 * chuẩn ≤ 12%; đà tăng trước ≥ 30%) + hình học đầy đủ `cup` (đường cốc, 4 giai đoạn, kênh tay cầm, KL từng đoạn, độ chuẩn mẫu).
 * Kết quả cũ (chưa có `pattern.cup`) giữ dạng 4 điểm.
 */
export function fromCamslim(r, evidence) {
  const c = r.pattern;
  if (!c) return null;
  const g = c.cup ?? null;
  if (g) return fromCupV2(r, c, g, evidence);
  return {
    id: `camslim:${c.leftLipDate}`, source: "camslim", sourceLabel: NOTE_SOURCES.camslim, template: "CUP_HANDLE", title: "Cốc tay cầm", family: "CAN SLIM",
    timeframe: "D", dir: "bull", status: r.status, statusLabel: r.status === "BREAKOUT" ? "Đã phá vỡ pivot" : "Đang hình thành (chờ phá vỡ)", score: r2(r.metrics?.score ?? null),
    window: { from: c.leftLipDate, to: c.handleLowDate },
    points: clean([pt("Môi trái", c.leftLipDate, c.leftLip), pt("Đáy cốc", c.cupLowDate, c.cupLow), pt("Môi phải", c.rightLipDate, c.rightLip), pt("Đáy tay cầm", c.handleLowDate, c.handleLow)]),
    lines: [], zones: r.plan?.buyZoneTop ? [{ label: "Vùng mua", from: c.handleLowDate, to: null, low: r2(c.pivot), high: r2(r.plan.buyZoneTop) }] : [],
    levels: clean([lvl("Pivot (điểm mua)", "pivot", c.pivot), lvl("Dừng lỗ", "stop", r.plan?.stop), lvl("Mục tiêu", "target", r.plan?.target)]),
    ratios: clean([
      ratio("Độ sâu cốc", c.depthPct, "%", "12–33%", c.depthPct >= 12 && c.depthPct <= 33),
      ratio("Độ sâu tay cầm", c.handleDepthPct, "%", "≤ 12%", c.handleDepthPct <= 12),
      ratio("Độ dài cốc", c.cupBars / 5, "tuần", "≥ 7 tuần", c.cupBars / 5 >= 7),
      ratio("Độ dài tay cầm", c.handleBars, "phiên", "≥ 5 phiên", c.handleBars >= 5),
      ratio("Cách pivot", c.belowPivotPct, "%", null, null),
    ]),
    checks: [{ label: "Đáy cốc hình chữ U (không phải chữ V)", ok: !!c.uShape }, { label: "Khối lượng cạn kiệt ở tay cầm", ok: !!c.handleVolDry }],
    plan: r.plan ? { entry: r2(r.plan.entry), stop: r2(r.plan.stop), target: r2(r.plan.target), rr: r2(r.plan.rr) } : null,
    evidence: evidence ?? null,
  };
}

function fromCupV2(r, c, g, evidence) {
  const forming = g.status === "FORMING";
  const to = g.breakout?.date ?? g.stages.at(-1)?.to ?? c.rightLipDate;
  return {
    id: `camslim:${c.leftLipDate}`, source: "camslim", sourceLabel: NOTE_SOURCES.camslim, template: "CUP_HANDLE", title: `${forming ? "Cốc đang hình thành" : "Cốc tay cầm"}${g.tier === "extended" ? " (Mở rộng)" : ""}`, family: "CAN SLIM",
    timeframe: "D", dir: "bull", status: g.status, statusLabel: g.statusLabel, score: r2(r.metrics?.score ?? null),
    window: { from: g.priorLow.date, to },
    points: clean([
      pt("Đáy trước đà tăng", g.priorLow.date, g.priorLow.price), pt("Môi trái", g.leftLip.date, g.leftLip.price), pt("Đáy cốc", g.cupLow.date, g.cupLow.price),
      pt(forming ? "Hiện tại" : "Môi phải", g.rightLip.date, g.rightLip.price), g.handleLow ? pt("Đáy tay cầm", g.handleLow.date, g.handleLow.price) : null,
      g.breakout ? pt("Phá vỡ", g.breakout.date, g.breakout.close) : null,
    ]),
    lines: g.handleLines ? [{ label: "Kênh tay cầm (trên)", a: g.handleLines.top.a, b: g.handleLines.top.b }, { label: "Kênh tay cầm (dưới)", a: g.handleLines.bottom.a, b: g.handleLines.bottom.b }] : [],
    zones: !forming && r.plan?.buyZoneTop ? [{ label: "Vùng mua (pivot → +5%)", from: g.rightLip.date, to: null, low: r2(g.pivot), high: r2(r.plan.buyZoneTop) }] : [],
    levels: clean([
      lvl(forming ? "Pivot dự kiến (môi trái + 1 bước giá)" : "Pivot (điểm mua)", "pivot", g.pivot),
      g.handleLow ? lvl("Đáy tay cầm (thất bại)", "invalid", g.handleLow.price) : null,
      forming ? null : lvl("Dừng lỗ", "stop", r.plan?.stop), forming ? null : lvl("Mục tiêu +20%", "target", r.plan?.target),
    ]),
    ratios: clean([
      ratio("Đà tăng trước cốc", g.setupGainPct, "%", "≥ 30%", g.setupGainPct >= 30),
      ratio("Độ sâu cốc", g.depthPct, "%", "12–40% (chuẩn 15–35%)", g.depthPct >= 15 && g.depthPct <= 35),
      ratio("Độ dài cốc", g.cupWeeks, "tuần", "7–65 tuần", g.cupWeeks >= 7),
      g.handleDepthPct != null ? ratio("Độ sâu tay cầm", g.handleDepthPct, "%", "≤ 15% (chuẩn ≤ 12%)", g.handleDepthPct <= 12) : null,
      g.handleBars != null ? ratio("Độ dài tay cầm", g.handleBars, "phiên", "5–25 phiên", g.handleBars >= 5 && g.handleBars <= 25) : null,
      ratio(forming ? "Giá so với môi trái" : "Môi phải so với môi trái", g.offLeftPct, "%", forming ? null : "≥ −5% (chuẩn)", forming ? null : g.offLeftPct >= -5),
      g.breakout ? ratio("KL phiên phá vỡ / TB50", g.breakout.volRatio, "×", "≥ 1,5×", g.breakout.volRatio >= 1.5) : null,
      ratio(forming ? "Cách pivot dự kiến" : "Cách pivot", c.belowPivotPct, "%", null, null),
    ]),
    checks: g.checklist.map((x) => ({ label: `${x.label} (${x.norm})`, ok: x.ok })),
    plan: !forming && r.plan ? { entry: r2(r.plan.entry), stop: r2(r.plan.stop), target: r2(r.plan.target), rr: r2(r.plan.rr) } : null,
    evidence: evidence ?? null,
    cup: g,
  };
}

const IHS_PRE = new Set(["FORMING", "SETUP", "WEAK_BREAKOUT"]);
const IHS_KIND = { CONTINUATION: "tiếp diễn", BOTTOM: "đáy", OTHER: "" };
/**
 * Vai đầu vai ngược (IHS, ihs-1.0.0 — Tech Charts / Kibar), chỉ khi Gateway bật FEATURE_IHS (route mới gửi docs.ihs).
 * Như bảng IHS: vai trái · đỉnh cổ · đầu · đỉnh cổ · vai phải (+ phá vỡ), đường cổ qua các lần chạm, mức phá vỡ = cổ × 1,03,
 * vùng mua +5%, dừng lỗ LAST FULL DAY (loại 3), phủ nhận mẫu (đáy vai phải, loại 4), mục tiêu = chiều cao; hình học đầy đủ `ihs`.
 * Dòng kết quả IHS không có `plan` — kế hoạch dựng từ đúng các mức của hình học. Mô tả vĩnh viễn (IHS-r1 KHÔNG ĐẠT).
 */
export function fromIhs(r, evidence) {
  const g = r.ihs;
  if (!g?.leftShoulder?.date || !g.neckline?.from || !g.neckline?.to) return null;
  const pre = IHS_PRE.has(g.status);
  const kind = IHS_KIND[g.kind] ?? "";
  const to = g.breakout?.date ?? g.stages?.at(-1)?.to ?? g.rightShoulder.date;
  const stop = g.stops?.type3 ?? null, invalid = g.stops?.type4 ?? g.rightShoulder.price ?? null;
  const rr = !pre && Number.isFinite(stop) && Number.isFinite(g.target) && g.trigger > stop ? (g.target - g.trigger) / (g.trigger - stop) : null;
  const touches = g.neckline.touches?.length ?? 0;
  return {
    id: `ihs:${g.leftShoulder.date}`, source: "ihs", sourceLabel: NOTE_SOURCES.ihs, template: g.kind === "CONTINUATION" ? "IHS_CONT" : "IHS_BOTTOM",
    title: `${g.status === "FORMING" ? "Vai đầu vai ngược đang hình thành" : "Vai đầu vai ngược"}${kind ? ` ${kind}` : ""}`, family: "Tech Charts",
    timeframe: "D", dir: "bull", status: g.status, statusLabel: g.statusLabel, score: r2(g.std ?? null),
    window: { from: g.leftShoulder.date, to },
    points: clean([
      pt("Vai trái", g.leftShoulder.date, g.leftShoulder.price), pt("Đỉnh cổ", g.neckA.date, g.neckA.price), pt("Đầu", g.head.date, g.head.price),
      pt("Đỉnh cổ", g.neckB.date, g.neckB.price), pt(pre ? "Vai phải (hiện tại)" : "Vai phải", g.rightShoulder.date, g.rightShoulder.price),
      g.breakout ? pt("Phá vỡ", g.breakout.date, g.breakout.close) : null,
    ]),
    lines: [{ label: "Đường cổ", a: { date: g.neckline.from.date, price: r2(g.neckline.from.price) }, b: { date: g.neckline.to.date, price: r2(g.neckline.to.price) } }],
    zones: !pre && g.breakout && g.buyZoneTop ? [{ label: "Vùng mua (cổ +3% → +5%)", from: g.breakout.date, to: null, low: r2(g.trigger), high: r2(g.buyZoneTop) }] : [],
    levels: clean([
      lvl(pre ? "Mức phá vỡ dự kiến (cổ +3%)" : "Mức phá vỡ (cổ +3%)", "pivot", g.trigger),
      pre ? null : lvl(g.stops?.type3Fallback ? "Dừng lỗ (đáy vai phải)" : "Dừng lỗ LAST FULL DAY", "stop", stop),
      lvl("Phủ nhận mẫu (đáy vai phải)", "invalid", invalid !== stop ? invalid : null),
      lvl("Mục tiêu chiều cao", "target", g.target),
    ]),
    ratios: clean([
      ratio("Độ sâu đầu so với cổ", g.headDepthPct, "%", "≥ 8%", g.headDepthPct >= 8),
      ratio("Tỉ lệ thời gian vai phải / vai trái", g.timeRatio, "×", "0,33–3", g.timeRatio >= 0.33 && g.timeRatio <= 3),
      ratio("Độ dốc đường cổ", g.neckline.slopePct, "% chiều cao", g.neckline.flat ? "ngang" : null, null),
      ratio("Số lần chạm đường cổ", touches, "lần", "≥ 2", touches >= 2),
      ratio("Độ dài mẫu", g.patternBars, "phiên", null, null),
      g.breakout ? ratio("KL phiên phá vỡ / TB50", g.breakout.volRatio, "×", "≥ 1,5× (không bắt buộc)", g.breakout.volRatio >= 1.5) : null,
    ]),
    checks: (g.checklist ?? []).map((x) => ({ label: `${x.label} (${x.norm})`, ok: x.ok })),
    plan: !pre && Number.isFinite(stop) ? { entry: r2(g.trigger), stop: r2(stop), target: r2(g.target), rr: r2(rr) } : null,
    evidence: evidence ?? null,
    ihs: g,
  };
}

const BB_CHECK = { tightBase: "Nền chặt", breakout: "Phá vỡ đỉnh nền", volumeSurge: "Khối lượng bùng nổ", closeStrength: "Đóng cửa mạnh", trend: "Xu hướng tăng", notExtended: "Chưa chạy xa", riskOK: "Rủi ro trong ngưỡng" };
/** Base Breakout: hộp nền 10 phiên + phá vỡ — cùng các mức như PatternSketch của bảng (pivot, cắt lỗ, mục tiêu, POC, VAH). */
export function fromBaseBreakout(r, evidence) {
  const b = r.base;
  if (!b) return null;
  const width = b.low > 0 ? (b.high / b.low - 1) * 100 : null;
  const plan = r.plan ?? r.metrics?.plan ?? null, vp = r.metrics?.vp ?? null;
  const pivot = r.metrics?.pivot ?? r.metrics?.basePivot ?? b.high;
  const bo = r.status === "BREAKOUT" && r.date ? pt("Phá vỡ", r.date, plan?.entry ?? pivot) : null;
  return {
    id: `base-breakout:${b.fromDate}`, source: "base-breakout", sourceLabel: NOTE_SOURCES["base-breakout"], template: "BASE_BOX", title: "Nền giá chặt + phá vỡ", family: "Base Breakout",
    timeframe: "D", dir: "bull", status: r.status, statusLabel: r.status === "BREAKOUT" ? "Đã phá vỡ nền" : "Đang tích luỹ trong nền", score: r2(r.metrics?.score ?? null),
    window: { from: b.fromDate, to: bo ? r.date : b.toDate }, points: clean([bo]), lines: [], connect: false,
    zones: [{ label: "Hộp nền", from: b.fromDate, to: b.toDate, low: r2(b.low), high: r2(b.high) }],
    levels: clean([
      lvl("Pivot nền (phá vỡ)", "pivot", pivot), lvl("Cắt lỗ", "stop", plan?.stop), lvl("Mục tiêu", "target", plan?.target),
      lvl("POC 60 phiên", "ref", vp?.poc), lvl("VAH 60 phiên", "ref", vp?.vah),
    ]),
    ratios: clean([ratio("Biên độ nền", width, "%", "≤ 8%", width != null ? width <= 8 : null)]),
    checks: Object.entries(BB_CHECK).filter(([k]) => k in (r.checks ?? {})).map(([k, label]) => ({ label, ok: !!r.checks[k] })),
    plan: plan ? { entry: r2(plan.entry), stop: r2(plan.stop), target: r2(plan.target), rr: r2(plan.rr) } : null,
    evidence: evidence ?? null,
  };
}

/**
 * SEPA: như SepaSketch của bảng — VCP: mỗi nhịp thu hẹp là MỘT đoạn đỉnh → đáy riêng (không nối đáy nhịp trước với đỉnh nhịp sau);
 * pivot, vùng mua pivot → +5%, dừng lỗ CỦA KẾ HOẠCH (plan.stop — có thể chặt hơn hỗ trợ cấu trúc stopRef), 2R, 3R, phiên phá vỡ.
 * Bỏ dòng "LOẠI".
 */
export function fromSepa(r, evidence) {
  const p = r.pattern;
  if (!p?.detected || r.list === "LOẠI") return null;
  const contractions = Array.isArray(p.details?.thu_hep_chi_tiet) ? p.details.thu_hep_chi_tiet : [];
  const pcts = Array.isArray(p.details?.cac_lan_thu_hep_pct) ? p.details.cac_lan_thu_hep_pct : [];
  const points = [], lines = [];
  contractions.forEach((c, k) => {
    points.push(pt(`Đỉnh T${k + 1}`, c.ngay_dinh, c.dinh), pt(`Đáy T${k + 1}`, c.ngay_day, c.day));
    if (c.ngay_dinh && c.ngay_day && Number.isFinite(c.dinh) && Number.isFinite(c.day)) {
      const dep = Number.isFinite(pcts[k]) ? pcts[k] : (1 - c.day / c.dinh) * 100;
      lines.push({ label: `T${k + 1} −${String(r2(dep)).replace(".", ",")}%`, a: { date: c.ngay_dinh, price: r2(c.dinh) }, b: { date: c.ngay_day, price: r2(c.day) } });
    }
  });
  const bo = p.breakout?.ngay_pha_vo ? pt("Phá vỡ", p.breakout.ngay_pha_vo, p.pivot) : null;
  if (bo) points.push(bo);
  const highs = contractions.map((c) => c.dinh), lows = contractions.map((c) => c.day);
  const shrinking = pcts.length >= 2 ? pcts.every((v, i) => i === 0 || v < pcts[i - 1]) : null;
  const top = highs.length ? Math.max(...highs) : p.pivot, bottom = lows.length ? Math.min(...lows) : (p.pivot && p.depth ? p.pivot * (1 - p.depth) : null);
  const plan = r.plan ?? null, stop = plan?.stop ?? null;
  const boVol = p.breakout?.KL_pha_vo_x_TB50;
  return {
    id: `sepa:${p.name}:${p.baseStart}`, source: "sepa", sourceLabel: NOTE_SOURCES.sepa, template: sepaTemplate(p.name), title: p.name, family: "SEPA",
    timeframe: "D", dir: "bull", status: p.status, statusLabel: `${r.list}${p.status ? ` · ${p.status}` : ""}`, score: r2(p.score),
    window: { from: p.baseStart, to: bo ? bo.date : p.baseEnd }, points: clean(points), lines, connect: false,
    zones: clean([
      p.baseStart && p.baseEnd && top && bottom ? { label: "Nền giá", from: p.baseStart, to: p.baseEnd, low: r2(bottom), high: r2(top) } : null,
      p.pivot > 0 ? { label: "Vùng mua (pivot → +5%)", from: p.baseEnd ?? p.baseStart, to: null, low: r2(p.pivot), high: r2(p.pivot * 1.05) } : null,
    ]),
    levels: clean([
      lvl("Pivot (điểm mua)", "pivot", p.pivot),
      stop != null ? lvl(`Dừng lỗ${Number.isFinite(plan.stopPct) ? ` (−${String(r2(plan.stopPct * 100)).replace(".", ",")}%)` : ""}`, "stop", stop) : lvl("Dừng lỗ tham chiếu", "stop", p.stopRef),
      lvl("Mục tiêu 2R", "target", plan?.target2r), lvl("Mục tiêu 3R", "target", plan?.target3r),
    ]),
    ratios: clean([
      ratio("Độ sâu nền", p.depth != null ? p.depth * 100 : null, "%", "≤ 35%", p.depth != null ? p.depth <= 0.35 : null),
      ratio("Độ dài nền", p.baseWeeks, "tuần", null, null),
      ...pcts.map((v, k) => ratio(`Lần thu hẹp T${k + 1}`, v, "%", k ? "nhỏ dần" : null, k ? v < pcts[k - 1] : null)),
      bo && Number.isFinite(boVol) ? ratio("KL phiên phá vỡ / TB50", boVol, "×", null, null) : null,
    ]),
    checks: clean([
      shrinking == null ? null : { label: "Biên độ thu hẹp dần", ok: shrinking },
      typeof p.details?.KL_giam_dan === "boolean" ? { label: "Khối lượng giảm dần qua các nhịp", ok: p.details.KL_giam_dan } : null,
      ...(p.reasonsFailed ?? []).slice(0, 3).map((x) => ({ label: x, ok: false })),
    ]),
    plan: plan ? { entry: r2(plan.entry), stop: r2(stop ?? p.stopRef), target: r2(plan.target2r), rr: 2 } : null,
    footprint: p.footprint ?? null,
    evidence: evidence ?? null,
  };
}

/** Hợp lưu v2: khung Wyckoff (đỉnh / đáy, ngày) + vùng hợp lưu + kế hoạch. */
export function fromConvergence(r, evidence) {
  const w = r.wyckoff ?? {};
  const hasRange = w.rangeHigh && w.rangeLow && w.rangeStartDate && w.rangeEndDate;
  if (!hasRange && !r.zone) return null;
  const buy = r.side !== "sell";
  return {
    id: `convergence:${w.rangeStartDate ?? r.date}`, source: "convergence", sourceLabel: NOTE_SOURCES.convergence, template: buy ? "WYCKOFF_ACC" : "WYCKOFF_DIST",
    title: buy ? "Vùng hợp lưu mua (Wyckoff)" : "Vùng hợp lưu bán (Wyckoff)", family: `Wyckoff · ${w.phase ?? "?"}`, timeframe: "D", dir: buy ? "bull" : "bear",
    status: r.status, statusLabel: `${r.status === "READY" ? "Sẵn sàng" : "Theo dõi"} · hạng ${r.grade}`, score: r2(r.metrics?.score ?? null),
    window: { from: w.rangeStartDate ?? r.date, to: w.rangeEndDate ?? r.date }, points: [], lines: [], connect: false,
    zones: clean([
      hasRange ? { label: "Khung Wyckoff", from: w.rangeStartDate, to: w.rangeEndDate, low: r2(w.rangeLow), high: r2(w.rangeHigh) } : null,
      // Như WyckoffSketch: vùng hợp lưu kéo từ ĐẦU khung, biên nới ±0,3%.
      r.zone ? { label: `Vùng hợp lưu (${(r.zone.sources ?? []).join(", ")})`, from: w.rangeStartDate ?? r.date, to: null, low: r2(r.zone.low * 0.997), high: r2(r.zone.high * 1.003) } : null,
    ]),
    levels: clean([
      hasRange ? lvl("Biên trên range", "ref", w.rangeHigh) : null, hasRange ? lvl("Biên dưới range", "ref", w.rangeLow) : null,
      lvl("Vào lệnh", "entry", r.plan?.entry), lvl("Dừng lỗ", "stop", r.plan?.stop), lvl("Mục tiêu", "target", r.plan?.target),
    ]),
    ratios: clean([r.zone?.distancePct != null ? ratio("Cách vùng hợp lưu", r.zone.distancePct, "%", null, null) : null]),
    checks: (r.components ?? []).slice(0, 6).map((c) => ({ label: `${c.label ?? c.key ?? ""}${c.value ? `: ${c.value}` : ""}`, ok: typeof c.ok === "boolean" ? c.ok : null })).filter((c) => c.label),
    plan: r.plan ? { entry: r2(r.plan.entry), stop: r2(r.plan.stop), target: r2(r.plan.target), rr: r2(r.plan.rr) } : null,
    evidence: evidence ?? null,
  };
}

const ADAPTERS = { camslim: fromCamslim, ihs: fromIhs, sepa: fromSepa, "base-breakout": fromBaseBreakout, convergence: fromConvergence };
const byRank = (a, b) => patternRank(b) - patternRank(a) || String(b.breakoutDate ?? b.endDate ?? "").localeCompare(String(a.breakoutDate ?? a.endDate ?? ""));

/**
 * Gom mô hình của một mã: `detail` = patternDetail (Pring, có nến gọn), `docs` = { camslim, ihs?, base-breakout, sepa, convergence } (KV;
 * `ihs` chỉ có khi Gateway bật FEATURE_IHS).
 * Thứ tự: Pring (xếp như bảng Pattern Scanner — patternRank: trạng thái trước, rồi sự kiện gần hơn; tối đa `maxPring`), rồi CAN SLIM,
 * SEPA, Base Breakout, Hợp lưu. Mỗi mô hình mang `asOf` (ngày quét của nguồn) + `priceBasis` của chính dòng đó; `stale` = ngày quét
 * cũ hơn phiên dữ liệu của chart. Một nguồn có dữ liệu hỏng (KV cũ thiếu trường) bị bỏ qua và ghi vào `warnings`, không làm hỏng cả tài liệu.
 */
export function buildPatternNotes(symbol, { detail = null, docs = {}, maxPring = MAX_PRING } = {}) {
  const sym = String(symbol).toUpperCase();
  const warnings = [];
  const row = (id) => (Array.isArray(docs[id]?.results) ? docs[id].results : []).find((x) => x?.ticker === sym) ?? null;
  const ev = (id) => docs[id]?.evidence?.label ?? null;
  const chartAsOf = detail?.dataAsOf ?? null;
  const stamp = (m, asOf, priceBasis) => ({ ...m, asOf: asOf ?? null, priceBasis: priceBasis ?? null, stale: !!(asOf && chartAsOf && asOf < chartAsOf) });
  const pring = [];
  if (detail) {
    for (const p of [...(detail.daily ?? []), ...(detail.weekly ?? [])].sort(byRank).slice(0, maxPring)) {
      try { pring.push(stamp(fromPring(p, detail.evidence?.label), detail.dataAsOf, detail.priceBasis)); } catch (e) { warnings.push(`Pattern Scanner: bỏ một mô hình lỗi dữ liệu (${String(e.message).slice(0, 80)}).`); }
    }
  }
  // T-237 F2 (M1): KV của nguồn đọc ra rỗng (null) -> không biết mô hình còn hay mất. Ghi cảnh báo để ghim của nguồn đó chờ
  // (decidePin: có cảnh báo -> "wait"), không tự bỏ ghim nhầm. Nguồn không được yêu cầu (không có khoá trong docs) thì bỏ qua.
  for (const [id, d] of Object.entries(docs)) {
    if (d == null && NOTE_SOURCES[id]) warnings.push(`${NOTE_SOURCES[id]}: chưa đọc được kết quả quét — giữ nguyên ghim, thử lại sau.`);
  }
  const others = [];
  for (const id of ["camslim", "ihs", "sepa", "base-breakout", "convergence"]) {
    const r = row(id);
    if (!r) continue;
    try {
      const m = ADAPTERS[id](r, ev(id));
      if (m) others.push(stamp(m, r.date ?? docs[id]?.dataAsOf ?? null, r.priceBasis ?? null));
    } catch (e) { warnings.push(`${NOTE_SOURCES[id]}: dữ liệu quét không đọc được (${String(e.message).slice(0, 80)}) — bỏ qua nguồn này.`); }
  }
  // ID ổn định và duy nhất: trùng (VD hai Pring cùng khung + loại + ngày đầu) -> thêm ngày cuối cho mô hình sau; mô hình đầu giữ khoá cũ (cảnh báo đã lưu).
  const seen = new Set();
  const models = [...pring, ...others].map((m) => {
    let id = m.id;
    if (seen.has(id)) id = `${m.id}:${m.window?.to ?? seen.size}`;
    seen.add(id);
    return id === m.id ? m : { ...m, id };
  });
  const hits = Object.keys(NOTE_SOURCES).filter((id) => models.some((m) => m.source === id))
    .map((id) => ({ source: id, label: NOTE_SOURCES[id], count: models.filter((m) => m.source === id).length }));
  return {
    symbol: sym, engine: PATTERN_NOTES_ENGINE, dataAsOf: chartAsOf, priceBasis: detail?.priceBasis ?? null,
    hits, models, warnings, bars: detail?.bars ?? { daily: [], weekly: [] }, disclaimer: NOTES_DISCLAIMER,
    ...(detail?.recentEnded?.length ? { recentEnded: detail.recentEnded } : {}), // T-237 V4 (N7): mô hình vừa thất bại bị bản khác che
  };
}

// ---- Q4: tóm tắt bằng AI (Gemini trên Gateway) — CHỈ từ số liệu đã tính, bộ đệm theo mã + ngày dữ liệu ----

/** Câu dữ kiện (đã tính) của các mô hình — đưa vào lời nhắc AI; không có số nào ngoài danh sách. */
// T-237 F1: khi FEATURE_TA_BRIEF_LEVELS bật, vetSentences (patternExplain.js) bỏ mọi câu có "dừng lỗ" -> dữ kiện và lời nhắc /narrate
// không được dùng chữ đó (như factLabel của /explain), nếu không câu 3 (mức giá) gần như luôn bị lọc. Cờ tắt: y như cũ.
const narrateLevels = () => readFeatureFlags().taBriefLevels === true;
export const narrateLevelLabel = (l) => (narrateLevels() && l.kind === "stop" ? "Vô hiệu theo kế hoạch" : l.label);

export function noteFacts(notes) {
  const f = (v) => (Number.isFinite(v) ? Math.round(v).toLocaleString("vi-VN") : "—");
  return notes.models.slice(0, 6).map((m) => {
    const lv = m.levels.map((l) => `${narrateLevelLabel(l)} ${f(l.price)}`).join(", ");
    const rt = m.ratios.map((x) => `${x.label} ${x.value}${x.unit === "%" ? "%" : ` ${x.unit}`}`).join(", ");
    return `- ${m.sourceLabel} (${m.evidence ?? "chưa kiểm định"}): ${m.title}, khung ${m.timeframe === "W" ? "tuần" : "ngày"}, ${m.statusLabel}${lv ? `; ${lv}` : ""}${rt ? `; ${rt}` : ""}.`;
  });
}

/** Lời nhắc tóm tắt: dữ kiện máy chủ (mô hình) + dữ kiện giao diện (Wyckoff / SMC / VSA / động lượng, đã làm sạch). */
export function narratePrompt(symbol, facts, clientFacts = []) {
  return [
    `Mã ${symbol}. Dữ liệu ĐÃ TÍNH (chỉ dùng đúng các số này, không tự thêm giá mục tiêu hay xác suất):`,
    ...facts, ...clientFacts.map((x) => `- ${x}`),
    "",
    `Trả JSON {"cau":["…","…","…"]}: đúng 3 câu tiếng Việt. Câu 1: mô hình / cấu trúc mà các bộ lọc đang phát hiện. Câu 2: điểm xác nhận hoặc mâu thuẫn giữa các nguồn. Câu 3: mức giá quan trọng (${narrateLevels() ? "pivot / mức vô hiệu" : "pivot / dừng lỗ / vô hiệu"}) và rủi ro. KHÔNG khuyến nghị mua / bán.`,
  ].join("\n");
}

/** Làm sạch dữ kiện gửi từ giao diện: ≤ 12 dòng, ≤ 240 ký tự / dòng, bỏ ký tự điều khiển. */
export function sanitizeClientFacts(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter((x) => typeof x === "string").slice(0, 12).map((x) => x.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 240)).filter(Boolean);
}
