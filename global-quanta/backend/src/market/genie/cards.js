// AI Thần đèn hội thoại A2 (16/12/2026, docs/than-den/07 §3): thẻ dữ liệu "genie-card-1" cho /api/genie/ask khi FEATURE_GENIE_CHAT_V2 bật.
// R43: chỉ dựng từ dữ liệu có cấu trúc (tài liệu Elite HL, topbar, khói), cùng tài liệu với câu trả lời; không đọc câu văn.
// R44: mỗi dòng một nhãn bằng chứng. R5: không có độ tin cậy / xác suất / điểm tổng hợp. Số định dạng sẵn kiểu Việt Nam.
import { legalOf, riskOf } from "./wishRules.js";
import { regimesDisagree } from "./askRouter.js";

export const CARD_VERSION = "genie-card-1";
export const MAX_CARDS = 4;

const fin = (x) => typeof x === "number" && Number.isFinite(x);
const vnNum = (x, d = 0) => (fin(x) ? x.toLocaleString("vi-VN", { maximumFractionDigits: d, minimumFractionDigits: d }) : "—");
const pct = (x, d = 1) => (fin(x) ? `${x >= 0 ? "+" : ""}${(x * 100).toFixed(d).replace(".", ",")}%` : "—");
const ddmm = (iso) => (typeof iso === "string" && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");
const clip = (s, n) => { const t = String(s ?? "").trim(); return t.length <= n ? t : `${t.slice(0, n - 1).trimEnd()}…`; };
const row = (id, labelVi, valueVi, evidence, noteVi = null) => ({ id, labelVi, valueVi: clip(valueVi, 120) || "—", evidence, ...(noteVi ? { noteVi: clip(noteVi, 200) } : {}) });

const CLS_VI = { CONFLUENCE: "hợp lưu đủ ba tầng", STRONG: "mạnh", T1_SECTOR_AGAINST: "ngành đang ngược", T1_SECTOR_NA: "chưa rõ ngành", NOT_T1: "chưa đạt tầng 1" };
const PLACES = [["queue", "Hàng chờ Elite HL"], ["watch", "Bảng theo dõi Elite HL"], ["candidates", "Ứng viên Elite HL"], ["queueIlliquid", "Thanh khoản thấp (Elite HL)"], ["against", "Nhóm ngược ngành (Elite HL)"]];
const HL_NOTE = "Quy tắc Hợp lưu HL-v1, chưa kiểm định";
const rrgVi = (x) => (x > 0 ? "Dẫn / cải thiện" : x < 0 ? "Tụt / suy yếu" : "Trung tính");

function pzRow(pz, stateVi) {
  if (!pz?.state) return null;
  const zone = fin(pz.zoneLow) && fin(pz.zoneHigh) ? ` · vùng mua ${vnNum(pz.zoneLow)}–${vnNum(pz.zoneHigh)}` : "";
  return row("pz", "Vị trí giá (PZ-v2)", `${stateVi?.[pz.state] ?? pz.state}${zone}`, "descriptive", "Chỉ hiển thị, không phải tín hiệu mua");
}

/** Thẻ một mã có trong dữ liệu Elite. null khi mã không có trong tài liệu (TICKER_UNKNOWN không có thẻ). */
export function tickerCard(t, decision) {
  if (!decision || typeof t !== "string" || !/^[A-Z0-9]{3}$/.test(t)) return null;
  const asOf = decision.date ?? null, stateVi = decision.hl?.pz?.stateVi ?? null;
  const behind = fin(decision.freshness?.sessionsBehind) ? Math.max(0, Math.round(decision.freshness.sessionsBehind)) : null;
  const score = (decision.scores ?? []).find((x) => x?.ticker === t) ?? null;
  const held = (decision.portfolio ?? []).find((p) => p?.ticker === t && p.hl) ?? null;
  const legal = legalOf(decision, t);
  const base = { kind: "ticker", version: CARD_VERSION, ticker: t, asOf, sessionsBehind: behind,
    sources: [{ id: "elite-decision", labelVi: `Elite HL phiên ${ddmm(asOf)}`, asOf }], focus: { tab: "tong-quan", ticker: t } };
  const close = fin(held?.close) && held.close > 0 ? held.close : fin(score?.close) && score.close > 0 ? score.close : null;

  if (held) {
    const h = held.hl;
    const rows = [row("hl", "Elite HL", `Hạng ${h.rank ?? "—"}${CLS_VI[h.cls] ? ` · ${CLS_VI[h.cls]}` : ""}`, "exploratory", HL_NOTE)];
    const pz = pzRow(h.pz, stateVi); if (pz) rows.push(pz);
    if (fin(h.rrg)) rows.push(row("rrg", "RRG ngành", rrgVi(h.rrg), "descriptive"));
    if (fin(held.stop) && fin(held.close) && held.close > 0) rows.push(row("stop", "Mức dừng", `${vnNum(held.stop)} đ · cách giá ${pct((held.close - held.stop) / held.close).replace("+", "")}`, "heuristic", "Mức dừng theo quy tắc của danh mục"));
    if (fin(h.sinceRet) && h.since) rows.push(row("since", `Từ phiên vào ${ddmm(h.since)}`, pct(h.sinceRet), "evidence"));
    const r = riskOf(held, legal);
    const risk = legal?.level === "red" ? { kind: "legal", textVi: `Pháp lý: ${legal.labelVi}` } : { kind: r.kind, textVi: clip(r.keyRiskVi, 240) };
    return { ...base, placeVi: "Danh mục Elite HL", close, rows, risk };
  }
  for (const [k, placeVi] of PLACES) {
    const x = (decision.hl?.[k] ?? []).find((y) => y?.ticker === t);
    if (!x) continue;
    const rows = [row("hl", "Elite HL", fin(x.hlRank) ? `Hạng HL ${x.hlRank}` : "Chưa có hạng", "exploratory", HL_NOTE)];
    if (x.reasonVi) rows.push(row("why", "Lý do chưa vào danh mục", x.reasonVi, "exploratory"));
    const pz = pzRow(x.pz, stateVi); if (pz) rows.push(pz);
    return { ...base, placeVi, close, rows, risk: legal ? { kind: "legal", textVi: `Pháp lý: ${legal.labelVi}` } : null };
  }
  if (!score && !(decision.portfolio ?? []).some((p) => p?.ticker === t)) return null;
  return { ...base, placeVi: "Ngoài danh sách Elite HL", close,
    rows: [row("hl", "Elite HL", "Không ở danh mục, hàng chờ hay bảng theo dõi", "exploratory", HL_NOTE)],
    risk: legal ? { kind: "legal", textVi: `Pháp lý: ${legal.labelVi}` } : null };
}

/** Thẻ thị trường từ topbar + khói + bối cảnh Elite HL — cùng nguồn với câu MARKET của askRouter (R43). null khi không có gì. */
export function marketCard({ topbar = null, mood = null, built = null } = {}) {
  const rows = [], idx = topbar?.index?.data, b = mood?.inputs?.breadth, d = mood?.inputs?.density, hl = built?.market;
  if (idx && fin(idx.value)) rows.push(row("vnindex", "VN-Index", `${vnNum(idx.value, 2)} điểm (${pct(fin(idx.changePct) ? idx.changePct / 100 : null, 2)})`, "evidence"));
  if (b?.value != null && fin(b.advances) && fin(b.declines)) rows.push(row("breadth", "Độ rộng trong phiên", `${b.advances} mã tăng · ${b.declines} mã giảm`, "evidence"));
  if (fin(d?.deviationPct)) rows.push(row("liquidity", "Thanh khoản", `${d.deviationPct >= 0 ? "Cao" : "Thấp"} hơn ${vnNum(Math.abs(d.deviationPct), 1)}% so với 20 phiên${d.cutoff ? ` cùng mốc ${d.cutoff}` : ""}`, "descriptive"));
  if (hl?.regimeVi) rows.push(row("hl-regime", "Chế độ (Elite HL)", `${hl.regimeVi}${fin(hl.breadthAboveMa20Pct) ? ` · ${vnNum(hl.breadthAboveMa20Pct, 1)}% mã trên MA20` : ""}`, "descriptive"));
  const vt = topbar?.regime?.data, disagree = regimesDisagree(hl?.regime, vt?.state);
  if (vt?.volTerm?.stateVi) rows.push(row("vol-term", "Cấu trúc kỳ hạn VIX", vt.volTerm.stateVi, "descriptive", disagree ? "Không cùng hướng với Elite HL nên không gộp thành một nhận định" : null));
  if (!rows.length) return null;
  const gen = typeof topbar?.generatedAt === "string" && /^\d{4}-\d{2}-\d{2}/.test(topbar.generatedAt) ? topbar.generatedAt : null;
  const sources = [{ id: "market-topbar", labelVi: "Topbar thị trường", asOf: gen }];
  if (hl) sources.push({ id: "elite-decision", labelVi: `Elite HL phiên ${ddmm(built?.date)}`, asOf: built?.date ?? null });
  return { kind: "market", version: CARD_VERSION, asOf: gen, rows: rows.slice(0, 8), sources, focus: { tab: "tong-quan" } };
}

/** Thẻ cho một câu trả lời đã điều phối. Chỉ TICKER (mã có trong Elite) và MARKET có thẻ ở A2; còn lại []. */
export function cardsFor(answer, { decision = null, built = null, mood = null, topbar = null, ticker = null } = {}) {
  const out = [];
  if (answer?.intent === "TICKER" && ticker) { const c = tickerCard(ticker, decision); if (c) out.push(c); }
  if (answer?.intent === "MARKET") { const c = marketCard({ topbar, mood, built }); if (c) out.push(c); }
  return out.slice(0, MAX_CARDS);
}
