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
import { ORACLE_COVERAGE } from "./oracleCoverage.js";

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
    points: (shape.points ?? []).map((p) => ({ name: p.name, date: p.date, price: p.price })),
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
    v: MAP_ITEM_VERSION, id: `pring|${ctx.tf}|${shape.key}`, source: "pring", sourceVersion: SOURCE_VERSION, tf: ctx.tf,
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
      ? { level: "engine-match", note: "Hình khớp engine gốc theo bộ đối chiếu của họ này. Không phải tín hiệu mua." }
      : { level: "unverified", note: "Chưa đối chiếu: hình lấy nguyên từ engine, họ mô hình này chưa qua bộ đối chiếu. Không phải tín hiệu mua." },
    series: { asOf: ctx.asOf, ...(ctx.series ?? {}) },
  };
}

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
  need(["forming", "confirmed", "failed", "target"].includes(item.status), "status không hợp lệ");
  need(["up", "down", "unclear"].includes(item.direction), "direction không hợp lệ");
  need(["unverified", "engine-match"].includes(item.evidence?.level), "thiếu nhãn bằng chứng");
  const dates = [["anchorAt", item.anchorAt], ["confirmedAt", item.confirmedAt], ["outcome.date", item.outcome?.date],
    ...geometryDates(item.geometry ?? {}).map((d) => ["geometry", d]), ...(item.targetsHit ?? []).map((h) => ["targetsHit", h.date])];
  for (const [name, d] of dates) {
    if (d == null) continue;
    if (!ISO.test(d)) { bad.push(`${name}: ngày không hợp lệ ${d}`); continue; }
    if (item.knownAt && d > item.knownAt) bad.push(`${name} ${d} > knownAt ${item.knownAt}`);
  }
  if (asOf) need(item.knownAt <= asOf, `knownAt ${item.knownAt} > asOf ${asOf}`);
  if (item.projectedAt != null) need(item.status === "forming", "projectedAt chỉ cho mô hình đang hình thành");
  if (item.status === "forming") { need(item.confirmedAt == null, "đang hình thành nhưng có confirmedAt"); need(item.outcome == null, "đang hình thành nhưng có kết cục"); need(item.stability === "provisional", "đang hình thành phải là provisional"); }
  else {
    need(item.confirmedAt != null, "đã xác nhận nhưng thiếu confirmedAt");
    for (const l of item.geometry?.lines ?? []) need(!item.confirmedAt || l.d1 <= item.confirmedAt, `đường ${l.name} kéo quá ngày xác nhận`); // hình được chụp TẠI phiên xác nhận
  }
  for (const l of item.geometry?.lines ?? []) need(l.d0 <= l.d1, `đường ${l.name} đảo ngày`);
  if (item.direction === "unclear") need(item.role === "unclear", "hướng chưa rõ nhưng gắn vai trò");
  if (item.role === "continuation" && item.status === "forming") need(item.direction !== "unclear", "mô hình hai chiều chưa phá vỡ ghi tiếp diễn");
  return bad;
}
