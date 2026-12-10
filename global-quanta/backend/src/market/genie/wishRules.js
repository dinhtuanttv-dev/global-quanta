// WISH-v1 (10/12/2026): "Ba điều ước" của Thần Đèn ĐĂNG, dựng tất định từ tài liệu Elite HL.
// Quy tắc rút từ quan sát dữ liệu prod 10/12 — docs/than-den/02_QUY_TAC_DU_LIEU.md (R1–R10). Prereg: 03_PREREG_WISH-r1.md.
// Hàm thuần, không I/O. KHÔNG có trường confidence / pOutperform (R5): 10 mã HL có pOutperform 0,480–0,512 — không phân biệt được.

export const WISH_VERSION = "WISH-v1 (10/12/2026)";
export const WISH_RULES = Object.freeze({ max: 3, staleSessions: 2, zoneState: "BUY_ZONE" });

export const DISCLAIMER_VI = "Thông tin tham khảo từ quy tắc Elite HL, không phải khuyến nghị đầu tư. Bạn tự nghiên cứu và chịu trách nhiệm quyết định.";

/** R8: lý do ngày 0 điều ước — câu cố định. */
export const ZERO_REASON_VI = Object.freeze({
  NO_DOC: "Chưa có tài liệu Elite HL nên tôi không trao điều ước.",
  STALE: "Dữ liệu Elite HL đã cũ từ 2 phiên trở lên. Tôi không trao điều ước dựa trên dữ liệu cũ.",
  GUARD: "Elite HL đang bật chế độ chống sập. Hôm nay điều ước tốt nhất là không ước gì.",
  NO_ZONE: "Không mã nào của Elite HL đang ở vùng mua. Hôm nay điều ước tốt nhất là không ước gì.",
  ALL_BLOCKED: "Các mã ở vùng mua đều vướng cảnh báo pháp lý nặng. Hôm nay tôi không trao điều ước.",
});

/** R7: bậc trung thực của từng lớp — khớp EvidenceBadge kind ở frontend. */
export const LAYER_KIND = Object.freeze({ wish: "exploratory", zone: "descriptive", rrg: "descriptive", legal: "evidence", hl: "exploratory" });

const fin = (x) => typeof x === "number" && Number.isFinite(x);
const vnNum = (x) => (fin(x) ? Math.round(x).toLocaleString("vi-VN") : "—");
const pct1 = (x) => (fin(x) ? `${(x * 100).toFixed(1).replace(".", ",")}%` : "—");

/** Danh sách mã HL đang giữ (E4-HL: portfolio có trường hl). */
export function hlHoldings(decision) {
  return Array.isArray(decision?.portfolio) ? decision.portfolio.filter((p) => p && p.hl && typeof p.ticker === "string") : [];
}

/** R4: mức pháp lý của mã. */
export function legalOf(decision, ticker) {
  const up = decision?.hl?.upgrade;
  if (Array.isArray(up?.legalBlocked) && up.legalBlocked.includes(ticker)) return { level: "red", labelVi: "Bị chặn pháp lý" };
  const l = up?.legal?.[ticker] ?? null;
  return l && (l.level === "red" || l.level === "yellow") ? l : null;
}

/** R6: rủi ro chính + khoảng cách tới mức dừng (luôn có vì mọi mã HL có stop). */
export function riskOf(pick, legal) {
  const stopGap = fin(pick.close) && fin(pick.stop) && pick.close > 0 ? (pick.close - pick.stop) / pick.close : null;
  const stopVi = fin(stopGap) ? `Mức dừng ${vnNum(pick.stop)} (cách giá ${pct1(stopGap)})` : null;
  let keyRiskVi = null, kind = "stop";
  if (legal?.level === "yellow") { keyRiskVi = `Pháp lý: ${legal.labelVi}${legal.title ? ` (${legal.title})` : ""}`; kind = "legal"; }
  else if (Array.isArray(pick.hl?.warnings) && pick.hl.warnings.length) { keyRiskVi = String(pick.hl.warnings[0]); kind = "warning"; }
  else if (stopVi) keyRiskVi = stopVi;
  // Khi rủi ro chính đã là mức dừng thì không lặp lại dòng mức dừng trên thẻ.
  return { keyRiskVi: keyRiskVi ?? "Rủi ro thị trường chung", kind, stopGap: fin(stopGap) ? Math.round(stopGap * 1e4) / 1e4 : null, stopVi: kind === "stop" ? null : stopVi };
}

const CLS_VI = { CONFLUENCE: "hợp lưu đủ ba tầng", STRONG: "mạnh", T1_SECTOR_AGAINST: "mạnh nhưng ngành đang ngược", NOT_T1: "chưa đạt tầng 1" };

/** R10: luận điểm một câu từ trường HL — mẫu cố định, không LLM. */
export function thesisOf(pick) {
  const h = pick.hl ?? {}, z = h.pz ?? {};
  const parts = [`Hạng HL ${h.rank ?? "—"}`];
  if (CLS_VI[h.cls]) parts.push(CLS_VI[h.cls]);
  if (fin(h.lsPct)) parts.push(`sức mạnh dẫn dắt top ${Math.max(0.1, 100 - h.lsPct).toFixed(1).replace(".", ",")}%`);
  if (fin(h.taCount)) parts.push(`${h.taCount} mô hình TA đạt`);
  const zone = fin(z.zoneLow) && fin(z.zoneHigh) ? `; giá ${vnNum(pick.close)} trong vùng mua ${vnNum(z.zoneLow)}–${vnNum(z.zoneHigh)}` : "";
  return `${parts.join(", ")}${zone}.`;
}

/** Nguồn tín hiệu kèm bậc (R7). */
export function sourcesOf(pick, legal) {
  const h = pick.hl ?? {};
  const out = [{ id: "hl", labelVi: `Elite HL hạng ${h.rank ?? "—"}`, kind: LAYER_KIND.hl }, { id: "zone", labelVi: "Vùng mua PZ-v2 (chỉ hiển thị)", kind: LAYER_KIND.zone }];
  if (fin(h.rrg)) out.push({ id: "rrg", labelVi: `RRG ngành ${h.rrg > 0 ? "dẫn" : h.rrg < 0 ? "tụt" : "trung tính"} (bậc C)`, kind: LAYER_KIND.rrg });
  if (legal) out.push({ id: "legal", labelVi: `Pháp lý: ${legal.labelVi}`, kind: LAYER_KIND.legal });
  return out;
}

/** R2/R3/R4: ứng viên theo thứ tự (mới vào → trở lại vùng → đang ở vùng), mỗi nhóm theo hạng HL. */
export function rankCandidates(decision) {
  const held = hlHoldings(decision);
  const added = new Set(decision?.hl?.changes?.added ?? []), back = new Set(decision?.hl?.changes?.backToZone ?? []);
  const group = (p) => (added.has(p.ticker) ? 0 : back.has(p.ticker) ? 1 : 2);
  const inZone = held.filter((p) => p.hl?.pz?.state === WISH_RULES.zoneState);
  const sorted = inZone.slice().sort((a, b) => group(a) - group(b) || (a.hl.rank ?? 1e9) - (b.hl.rank ?? 1e9) || a.ticker.localeCompare(b.ticker));
  const blocked = [], ok = [];
  for (const p of sorted) (legalOf(decision, p.ticker)?.level === "red" ? blocked : ok).push(p);
  return { inZone: sorted, ok, blocked, origin: (p) => (["added", "backToZone", "inZone"][group(p)]) };
}

/** Ngữ cảnh thị trường của HL (R11): luôn ghi nguồn. */
export function marketContextOf(decision) {
  const m = decision?.hl?.market;
  if (!m) return null;
  return { source: "Elite HL (MA + % mã trên MA20)", regime: m.regime ?? null, regimeVi: m.regimeVi ?? null, breadthAboveMa20Pct: fin(m.breadth) ? m.breadth : null, guard: Boolean(m.guard) };
}

/**
 * Dựng điều ước của một tài liệu HL. Trả về luôn có `wishes` (0–3), `status` và lý do khi 0.
 * `baseline`: mọi mã ở vùng mua sau lọc pháp lý (nhóm B của WISH-r1).
 */
export function buildWishes(decision, rules = WISH_RULES) {
  const base = { version: WISH_VERSION, disclaimer: DISCLAIMER_VI, label: "THĂM DÒ", labelKind: LAYER_KIND.wish, wishes: [], baseline: [] };
  if (!decision || !decision.hl) return { ...base, status: "NO_DOC", date: null, reasonVi: ZERO_REASON_VI.NO_DOC, freshness: null, market: null, cash: null };
  const fr = decision.freshness ?? null, behind = fin(fr?.sessionsBehind) ? fr.sessionsBehind : 0;
  const common = { ...base, date: decision.date ?? null, builtAt: decision.builtAt ?? null, freshness: fr, sessionsBehind: behind,
    market: marketContextOf(decision), cash: fin(decision.hl.cash) ? decision.hl.cash : null, ledgerLabelVi: decision.ledgerSummary?.labelVi ?? null };
  if (behind >= rules.staleSessions) return { ...common, status: "STALE", reasonVi: ZERO_REASON_VI.STALE };
  const { inZone, ok, origin } = rankCandidates(decision);
  const baseline = ok.map((p) => p.ticker);
  if (common.market?.guard) return { ...common, baseline, status: "GUARD", reasonVi: ZERO_REASON_VI.GUARD };
  if (!inZone.length) return { ...common, baseline, status: "NO_ZONE", reasonVi: ZERO_REASON_VI.NO_ZONE };
  if (!ok.length) return { ...common, baseline, status: "ALL_BLOCKED", reasonVi: ZERO_REASON_VI.ALL_BLOCKED };
  const wishes = ok.slice(0, rules.max).map((p) => {
    const legal = legalOf(decision, p.ticker), risk = riskOf(p, legal), z = p.hl.pz ?? {};
    return {
      symbol: p.ticker, origin: origin(p), hlRank: p.hl.rank ?? null, cls: p.hl.cls ?? null, close: fin(p.close) ? p.close : null,
      zone: fin(z.zoneLow) && fin(z.zoneHigh) ? { low: Math.round(z.zoneLow), high: Math.round(z.zoneHigh), since: z.since ?? null } : null,
      stop: fin(p.stop) ? Math.round(p.stop) : null, thesisVi: thesisOf(p), sources: sourcesOf(p, legal),
      keyRiskVi: risk.keyRiskVi, riskKind: risk.kind, stopGap: risk.stopGap, stopVi: risk.stopVi,
      warnings: Array.isArray(p.hl.warnings) ? p.hl.warnings.slice(0, 3).map(String) : [],
    };
  });
  return { ...common, baseline, status: behind >= 1 ? "LATE" : "OK", reasonVi: behind >= 1 ? `Dữ liệu chậm ${behind} phiên.` : null, wishes };
}
