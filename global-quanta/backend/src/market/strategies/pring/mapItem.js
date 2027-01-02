// T-066 PR2 (docs/pring/insight-ban-do-gia-gpt.md §7): HỢP ĐỒNG DỮ LIỆU MapItemV1 của bản đồ mức giá + bộ kiểm thời điểm validatePIT + bộ chuyển Pring.
// Mô tả, chưa kiểm định. Chỉ ĐỌC kết quả engine (insightGeometry), không đổi định nghĩa nào. Sau cờ FEATURE_INSIGHT_MAP.
//
// Bốn mốc thời gian (R §6):
//   anchorAt    ngày neo SỚM nhất của hình (điểm đầu)
//   confirmedAt ngày xác nhận (giữ 2 nến) — null khi đang hình thành
//   knownAt     ngày CUỐI CÙNG mà thông tin trong mục này có thể đã biết: hình thành -> asOf; đã xác nhận -> max(xác nhận, kết cục, ✓)
//   projectedAt ngày dự phóng (nếu có, VD đỉnh tam giác tương lai). Là phần DUY NHẤT được phép sau knownAt.
// Nhãn bằng chứng (yêu cầu người dùng 20/12: tích hợp MỌI mô hình, không ẩn): evidence.level = "engine-match" nếu LOẠI × khung đã qua bộ đối chiếu
// (ORACLE_COVERAGE), ngược lại "unverified" (hiện kèm nhãn "chưa đối chiếu"). Cả hai đều KHÔNG phải tín hiệu mua.
import { noteModelCovered, ORACLE_COVERAGE } from "./oracleCoverage.js";

export const MAP_ITEM_VERSION = 1;
export const SOURCE_VERSION = "pring-patterns/P1";
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const num = (x) => (Number.isFinite(x) ? x : null);

/** Mọi ngày trong hình học (điểm, đường, đường cong, dải, đỉnh đã qua). */
function geometryDates(g) {
  const out = [];
  for (const p of g.points ?? []) out.push(p.date);
  for (const l of g.lines ?? []) out.push(l.d0, l.d1);
  if (g.curve?.startDate) out.push(g.curve.startDate);
  if (g.band) out.push(g.band.start, g.band.end);
  if (g.apexDate) out.push(g.apexDate);
  return out.filter(Boolean);
}

/** @param shape một phần tử của insightGeometry().patterns   @param ctx { tf: "D"|"W", asOf: string, series?: {from,len} } */
export function toMapItem(shape, ctx) {
  const forming = shape.kind === "forming";
  const unclear = forming && shape.bidirectional === true; // chưa phá vỡ + hai chiều: không biết tiếp diễn hay đảo chiều (R N3, patterns.js:188)
  const geometry = {
    points: (shape.points ?? []).map((p) => ({ name: p.name, date: p.date, price: p.price, ...(typeof p.touch === "boolean" ? { touch: p.touch } : {}) })),
    lines: (shape.lines ?? []).map((l) => ({ name: l.name, d0: l.d0, p0: l.p0, d1: l.d1, p1: l.p1 })),
    curve: shape.curve ?? null,
    band: shape.startDate && shape.endDate ? { start: shape.startDate, end: shape.endDate } : null,
    apexDate: shape.apexDate ?? null,
  };
  const hits = (shape.targetsHitAfter ?? []).map((h) => ({ k: h.k, date: h.date }));
  const outcome = shape.outcome ? { kind: shape.outcome.kind, date: shape.outcome.date } : null;
  const confirmedAt = forming ? null : shape.confirmDate ?? shape.breakout?.confirmDate ?? null;
  const knownAt = forming ? ctx.asOf : [confirmedAt, outcome?.date, ...hits.map((h) => h.date)].filter(Boolean).sort().at(-1) ?? ctx.asOf;
  const anchorAt = [...geometryDates(geometry), shape.startDate].filter(Boolean).sort()[0] ?? null;
  const fail = outcome && (outcome.kind === "BULL_TRAP" || outcome.kind === "BEAR_FAILED");
  const covered = ORACLE_COVERAGE.has(`${shape.type}|${ctx.tf}`);
  return {
    v: MAP_ITEM_VERSION, id: `pring|${ctx.tf}|${shape.key}`, source: "pring", sourceVersion: SOURCE_VERSION, tf: ctx.tf, confirmation: "hold2",
    family: shape.family ?? null, type: shape.type, label: shape.label,
    direction: unclear ? "unclear" : shape.dir === "bull" ? "up" : "down",
    role: unclear ? "unclear" : shape.role ?? null,
    status: forming ? "forming" : fail ? "failed" : outcome?.kind === "TARGET1" ? "target" : "confirmed",
    stability: forming ? "provisional" : "fixed",
    anchorAt, confirmedAt, knownAt, projectedAt: null,
    projected: forming && shape.apexBarsAhead > 0 ? { apexBarsAhead: shape.apexBarsAhead } : null,
    geometry,
    levels: {
      trigger: forming ? num(shape.scenario?.trigger) : num(shape.breakout?.price),
      targets: (shape.targets ?? []).map(num), invalidation: num(forming ? shape.scenario?.invalidation : shape.invalidation), fail50: num(shape.failLevel),
    },
    outcome, targetsHit: hits,
    evidence: covered
      ? { level: "engine-match", note: "Hình khớp engine gốc theo bộ đối chiếu của họ này. Không phải tín hiệu mua.", passed: ["synthetic", "prefix"] }
      : { level: "unverified", note: "Chưa đối chiếu: hình lấy nguyên từ engine, họ mô hình này chưa qua bộ đối chiếu. Không phải tín hiệu mua.", passed: [] },
    series: { asOf: ctx.asOf, ...(ctx.series ?? {}) },
  };
}

// ───────────── Các bộ lọc khác (T-066 GĐ2): CAN SLIM, IHS, Base Breakout — đọc MÔ HÌNH CHUNG của Smart Note (patternNotes.js) ─────────────
/** Nguồn đã có bộ chuyển. Hợp lưu để sau: Wyckoff v2 ghi đè sự kiện quyết định (wyckoff.ts:83-88) và nằm ngoài phép phát lại tiền tố (prefixReplay.test.ts:3). */
export const NOTE_MAP_SOURCES = Object.freeze(["camslim", "ihs", "base-breakout", "sepa"]);
/** Giới hạn riêng của từng nguồn, ghi vào nhãn bằng chứng. SEPA: KV chỉ giữ hình đầy đủ cho mẫu TỐT NHẤT của mã (sepaScan.js:19,57-58), các mẫu khác chỉ còn bản rút gọn. */
const NOTE_LIMITS = Object.freeze({ sepa: "Chỉ mẫu tốt nhất của mã có hình đầy đủ; nhịp thu hẹp cuối của VCP chưa xác nhận nên có thể đổi khi có nến mới." });
/** Phép kiểm ĐÃ đạt cho từng nguồn (oracle-real-notes.mjs: phát lại tiền tố trên dữ liệu thật, 0 khác biệt/2.640 điểm kiểm mỗi engine). Chưa có bộ đối chiếu hình học -> vẫn "unverified". */
const NOTE_PASSED = Object.freeze({ camslim: ["prefix-real"], ihs: ["prefix-real"], "base-breakout": ["prefix-real"], sepa: ["prefix-real"] });
const FORMING_STATUS = new Set(["FORMING", "SETUP", "WEAK_BREAKOUT"]);
const BREAKOUT_STATUS = new Set(["BREAKOUT", "POST_BREAKOUT", "EXTENDED"]);
const noteStatus = (s) => (BREAKOUT_STATUS.has(s) ? "breakout" : s === "TARGET" ? "target" : s === "FAILED" || s === "EXPIRED" ? "failed" : FORMING_STATUS.has(s) ? "forming" : "forming");

/** @param m mô hình chung của buildPatternNotes (đã `stamp`: asOf, priceBasis, stale)  @param ctx { asOf } ngày dữ liệu của Gateway khi mô hình không có asOf */
export function noteModelToMapItem(m, ctx = {}) {
  const asOf = m.asOf ?? ctx.asOf ?? m.window?.to;
  const status = noteStatus(m.status);
  const points = (m.points ?? []).map((p) => ({ name: p.label, date: p.date, price: p.price, ...(typeof p.touch === "boolean" ? { touch: p.touch } : {}) }));
  const lines = (m.lines ?? []).map((l) => ({ name: l.label, d0: l.a.date, p0: l.a.price, d1: l.b.date, p1: l.b.price }));
  const zones = (m.zones ?? []).map((z) => ({ label: z.label, from: z.from, to: z.to ?? null, low: z.low, high: z.high }));
  const named = (m.levels ?? []).map((l) => ({ label: l.label, kind: l.kind, price: l.price }));
  const first = (k) => named.find((l) => l.kind === k)?.price ?? null;
  const dates = [...points.map((p) => p.date), ...lines.flatMap((l) => [l.d0, l.d1]), ...zones.flatMap((z) => [z.from, z.to]), m.window?.from, m.window?.to].filter(Boolean).sort();
  return {
    v: MAP_ITEM_VERSION, id: `note|${m.id}`, source: m.source, sourceVersion: m.sourceVersion ?? m.sourceLabel ?? m.source, tf: m.timeframe === "W" ? "W" : "D", confirmation: "none",
    family: m.family ?? null, type: m.template, label: m.title,
    direction: m.dir === "bear" ? "down" : "up", role: null,
    // hộp nền Base lăn theo t; nhịp thu hẹp cuối của VCP chưa xác nhận (sepa/indicators.js:183) -> luôn tạm
    status, stability: status === "forming" || m.source === "base-breakout" || (m.source === "sepa" && m.template === "VCP") ? "provisional" : "fixed",
    anchorAt: dates[0] ?? null, confirmedAt: null, knownAt: asOf, projectedAt: null, projected: null,
    geometry: { points, lines, curve: null, band: m.window?.from && m.window?.to ? { start: m.window.from, end: m.window.to } : null, apexDate: null, zones },
    levels: { trigger: first("pivot"), targets: named.filter((l) => l.kind === "target").map((l) => l.price), invalidation: first("invalid"), fail50: null, stop: first("stop"), named },
    outcome: null, targetsHit: [],
    // Bộ đối chiếu hình học chỉ phủ trạng thái ĐÃ PHÁ VỠ; mô hình đang hình thành (pivot dự kiến, tay cầm / nhịp cuối chưa đủ) vẫn "chưa đối chiếu".
    evidence: noteModelCovered(m) && status === "breakout"
      ? { level: "engine-match", note: `Hình khớp engine gốc theo bộ đối chiếu hình học của loại này. Không phải tín hiệu mua.${NOTE_LIMITS[m.source] ? ` ${NOTE_LIMITS[m.source]}` : ""}`, filterLabel: m.evidence ?? null, passed: ["synthetic", "prefix", "prefix-real"] }
      : { level: "unverified", note: `Chưa đối chiếu hình học: lấy nguyên từ bộ lọc. Không phải tín hiệu mua.${NOTE_LIMITS[m.source] ? ` ${NOTE_LIMITS[m.source]}` : ""}`, filterLabel: m.evidence ?? null, passed: NOTE_PASSED[m.source] ?? [] },
    series: { asOf, priceBasis: m.priceBasis ?? null, stale: Boolean(m.stale) },
  };
}
export const toNoteMapItems = (models, ctx = {}) => (models ?? []).filter((m) => NOTE_MAP_SOURCES.includes(m.source)).map((m) => noteModelToMapItem(m, ctx));

/** Toàn bộ mục bản đồ của một khung. */
export function toMapItems(geometry, ctx) {
  if (!geometry?.patterns?.length) return [];
  return geometry.patterns.map((p) => toMapItem(p, { ...ctx, asOf: ctx.asOf ?? geometry.dataAsOf }));
}

/**
 * Bộ kiểm thời điểm (point-in-time) cho một mục. Trả về mảng vi phạm (rỗng = hợp lệ).
 * Quy tắc: mọi ngày ≤ knownAt (trừ projectedAt); knownAt ≤ asOf; trạng thái và mốc nhất quán; nhãn hướng trung thực.
 */
export function validatePIT(item, asOf = item?.series?.asOf) {
  const bad = [];
  const need = (ok, msg) => { if (!ok) bad.push(msg); };
  if (!item || item.v !== MAP_ITEM_VERSION) return ["sai phiên bản hợp đồng"];
  for (const k of ["id", "source", "tf", "type", "status", "knownAt", "anchorAt"]) need(item[k], `thiếu ${k}`);
  need(["forming", "breakout", "confirmed", "failed", "target"].includes(item.status), "status không hợp lệ");
  need(["up", "down", "unclear"].includes(item.direction), "direction không hợp lệ");
  need(["unverified", "engine-match"].includes(item.evidence?.level), "thiếu nhãn bằng chứng");
  const dates = [["anchorAt", item.anchorAt], ["confirmedAt", item.confirmedAt], ["outcome.date", item.outcome?.date],
    ...geometryDates(item.geometry ?? {}).map((d) => ["geometry", d]), ...(item.targetsHit ?? []).map((h) => ["targetsHit", h.date]),
    ...(item.geometry?.zones ?? []).flatMap((z) => [["zone.from", z.from], ["zone.to", z.to]])];
  for (const [name, d] of dates) {
    if (d == null) continue;
    if (!ISO.test(d)) { bad.push(`${name}: ngày không hợp lệ ${d}`); continue; }
    if (item.knownAt && d > item.knownAt) bad.push(`${name} ${d} > knownAt ${item.knownAt}`);
  }
  if (asOf) need(item.knownAt <= asOf, `knownAt ${item.knownAt} > asOf ${asOf}`);
  if (item.projectedAt != null) need(item.status === "forming", "projectedAt chỉ cho mô hình đang hình thành");
  need(item.confirmation === "hold2" || item.confirmation === "none", "thiếu confirmation");
  if (item.status === "forming") { need(item.confirmedAt == null, "đang hình thành nhưng có confirmedAt"); need(item.outcome == null, "đang hình thành nhưng có kết cục"); need(item.stability === "provisional", "đang hình thành phải là provisional"); }
  else if (item.confirmation === "none") need(item.confirmedAt == null, "nguồn không có luật xác nhận nhưng có confirmedAt"); // CAN SLIM / IHS / Base: một nến phá vỡ, không giữ 2 nến
  else {
    need(item.confirmedAt != null, "đã xác nhận nhưng thiếu confirmedAt");
    for (const l of item.geometry?.lines ?? []) need(!item.confirmedAt || l.d1 <= item.confirmedAt, `đường ${l.name} kéo quá ngày xác nhận`); // hình được chụp TẠI phiên xác nhận
  }
  for (const l of item.geometry?.lines ?? []) need(l.d0 <= l.d1, `đường ${l.name} đảo ngày`);
  if (item.direction === "unclear") need(item.role === "unclear", "hướng chưa rõ nhưng gắn vai trò");
  if (item.role === "continuation" && item.status === "forming") need(item.direction !== "unclear", "mô hình hai chiều chưa phá vỡ ghi tiếp diễn");
  return bad;
}
