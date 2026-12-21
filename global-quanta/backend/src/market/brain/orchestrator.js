// Bộ não AI Thần đèn (B3) — tác nhân ĐIỀU PHỐI: chọn bậc trả lời. Bậc A (askRouter, số liệu tức thì) trước; bậc B (Thủ thư, trích ghi chú,
// không LLM) khi A không hiểu câu, chỉ dẫn đường sang tab, hoặc mã không nằm trong danh mục HL. Hợp đồng trả về GIỮ NGUYÊN AskAnswer (D3).
// B4: bậc C (deep — Phân tích Gemini → Kiểm chứng → Biên tập) thử trước bậc B ở nhánh BRAIN / dẫn đường khi người hỏi đã đăng nhập (R30);
// hỏng thì lùi về B. Chưa đăng nhập → B kèm "Đăng nhập để hỏi sâu hơn.".
// Bậc B chỉ TRÍCH nguyên văn dòng ghi chú (số liệu không bị diễn đạt lại), nêu nhãn bằng chứng + ngày dữ liệu (R25/R27), lọc từ cấm (R17).
// T-103 (FEATURE_BRAIN_ASSIST): bậc D cho chủ dự án (BRAIN_DOCS_OWNERS) — thử TRƯỚC bậc C/B ở mọi câu bậc A không trả lời trọn
// (và câu hàng hoá R41); hỏng thì đi tiếp đường cũ, bậc B kèm "đang trả lời không dùng AI". Tắt / không phải chủ = y như main.
import { hasBanned } from "../genie/askRouter.js";
import { fold, tokenize } from "./librarian.js";
import { PRIVATE_Q } from "./assistant.js";

export const ORCH = Object.freeze({ maxChars: 480, secondRatio: 0.6, minScore: 2.2, cCoverage: 0.34, cPassages: 8 });
export const LOGIN_HINT = "Đăng nhập để hỏi sâu hơn.";
export const NO_AI_HINT = "(Đang trả lời không dùng AI.)";
/** Bậc A đã trả lời bằng số liệu — giữ nguyên. */
const A_FINAL = new Set(["EMPTY", "WISH4", "WISHES", "LEDGER", "CASH", "MARKET", "TICKER_UNKNOWN", "HELP"]);
/** Bậc A chỉ dẫn đường — bổ sung nội dung từ ghi chú, giữ dẫn đường. */
const A_GUIDE = new Set(["SECTOR", "MACRO", "WORLD", "TA"]);
const GREETING = /\b(chao|xin chao|hello|ban la ai)\b/;
/** R40: từ cho biết câu hỏi vượt khả năng bậc A (tin, xúc tác, lịch sử, lý do…) → thử bậc B trước, hỏng thì giữ A. */
export const OVERRIDE_B = /\b(tin|tin tuc|xuc tac|su kien|hoi cuu|lich su|vi sao|tai sao|ly do|bat loi|co loi|phien \d{1,2}\/\d{1,2})\b/;
/** R41: chủ đề kho CHƯA có ghi chú (hàng hoá, tiền số) — nói rõ chưa có, dẫn tới tab Thế giới (Nhịp đập hàng hoá). */
export const NO_NOTE_TOPICS = /\b(vang|gold|dau tho|dau brent|bac|bitcoin|crypto|tien so|quang sat)\b/;
const WHY = /\b(vi sao|tai sao|ly do|sao lai)\b/;
/** Câu hỏi tổng hợp "ngành nào dẫn / mạnh nhất" — trả lời bằng cách liệt kê ngành có góc RRG Dẫn dắt trong kho (R42). */
const LEAD_SECTOR = /\bnganh\b.*\b(dan|dan dau|dan dat|manh nhat|tot nhat|khoe nhat)\b|\b(dan dau|dan dat)\b.*\bnganh\b/;
/** Thứ tự ưu tiên mục khi hỏi "vì sao" một mã: luận điểm điều ước → bảng danh mục → phiên gần nhất. */
const SECTOR_ORDER = ["Dẫn dắt", "Cải thiện", "Suy yếu", "Tụt hậu"];
const WHY_ORDER = [/^Điều ước/, /^Danh mục Elite HL/, /^Phiên gần nhất/];

const ddmm = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso ?? "")) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : null);
const FOCUS_BY_TYPE = { ma: (p) => ({ tab: "tong-quan", ticker: p.ticker }), nganh: () => ({ tab: "phan-tich-nganh" }), "xuc-tac": () => ({ tab: "phan-tich-vi-mo" }), so: () => ({ tab: "quyet-dinh" }), phien: () => ({ tab: "quyet-dinh" }) };

/** Chọn dòng của đoạn có nhiều từ khoá câu hỏi nhất, giữ thứ tự gốc, vừa `budget` ký tự. */
export function pickLines(passage, terms, budget, { requireTerm = false } = {}) {
  const tset = new Set(terms);
  const scored = passage.lines.map((l, i) => ({ l: l.replace(/[.;\s]+$/, ""), i, s: tokenize(l).filter((t) => tset.has(t)).length }))
    .filter((x) => !hasBanned(x.l) && (!requireTerm || x.s > 0));
  const ranked = [...scored].sort((a, b) => b.s - a.s || a.i - b.i);
  const chosen = [];
  let used = 0;
  for (const x of ranked) {
    if (chosen.length && x.s === 0) break;
    const add = x.l.length + (chosen.length ? 2 : 0);
    if (used + add > budget) { if (!chosen.length) { chosen.push({ ...x, l: `${x.l.slice(0, Math.max(0, budget - 1)).replace(/\s+\S*$/, "")}…` }); } break; }
    chosen.push(x); used += add;
  }
  return chosen.sort((a, b) => a.i - b.i).map((x) => x.l);
}

const label = (p) => `${p.title}${p.heading && p.heading !== "Tổng quan" ? ` › ${p.heading.replace(/\s*\(.*\)\s*$/, "")}` : ""}`;
const lead = (p) => `Theo ghi chú ${label(p)} (${[p.evidence, ddmm(p.asOf) ? `dữ liệu ${ddmm(p.asOf)}` : null].filter(Boolean).join(", ")})`;
const srcOf = (p) => ({ id: `brain:${p.path}`, labelVi: `Ghi chú ${p.title}`, asOf: p.asOf ?? null });

/** Dựng câu trả lời bậc B từ kết quả tìm; null nếu không đủ liên quan. */
/** Cắt ở ranh giới từ, kết thúc bằng "…" thay vì cắt giữa chữ. */
export function clip(s, n) {
  if (s.length <= n) return s;
  const cut = s.slice(0, n - 1), sp = cut.lastIndexOf(" ");
  return `${(sp > n * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s.;,·:]+$/, "")}…`;
}

/** Mục danh mục là bảng nhiều mã → gom gọn "N mã: VPI 11,6%, VPL 15,0%, …" thay vì trích hai dòng bảng đầu. */
export function rosterOf(p) {
  if (!/^Danh mục/.test(p.heading)) return null;
  const rows = p.lines.map((l) => [l.match(/Mã ([A-Z0-9]{3,})/)?.[1], l.match(/Tỷ trọng ([\d,]+%)/)?.[1]]).filter(([t]) => t);
  if (rows.length < 3) return null;
  const cash = p.lines.find((l) => /^Tiền mặt/.test(l))?.replace(/[.;\s]+$/, "");
  return `${rows.length} mã ${rows.map(([t, w]) => (w ? `${t} ${w}` : t)).join(", ")}${cash ? `; ${cash}` : ""}`;
}

export function composeB(found, { prefix = "", suffix = "", maxChars = ORCH.maxChars, minScore = ORCH.minScore } = {}) {
  const [best, second] = found.hits;
  if (!best || best.score < minScore) return null;
  const head = `${prefix}${lead(best)}: `;
  const roster = rosterOf(best);
  const lines = roster ? [roster] : pickLines(best, found.terms, Math.max(60, maxChars - head.length - suffix.length - 2), { requireTerm: !best.own && !best.headHits });
  if (!lines.length) return null;
  let text = `${head}${lines.join("; ")}.`;
  const sources = [srcOf(best)];
  if (second && second.path !== best.path && second.score >= best.score * ORCH.secondRatio) {
    const room = maxChars - text.length - suffix.length - 4 - lead(second).length;
    const more = room > 40 ? pickLines(second, found.terms, room, { requireTerm: true }).slice(0, 1) : [];
    if (more.length) { text += ` ${lead(second)}: ${more[0]}.`; sources.push(srcOf(second)); }
  }
  text = `${text.replace(/\.{2,}/g, ".")}${suffix ? ` ${suffix}` : ""}`.trim();
  if (hasBanned(text)) return null;
  return { text, sources, focus: FOCUS_BY_TYPE[best.type]?.(best) ?? null, best };
}

/**
 * Điều phối: a = câu trả lời bậc A (askRouter.answer). Trả AskAnswer (+ tier). librarian có thể null (kho chưa sẵn) → giữ A.
 * heldHl: tập mã đang ở danh mục Elite HL (bậc A đã trả lời đủ cho các mã này).
 */
/** Câu trả lời bậc D → AskAnswer (hợp đồng cũ + model, dropped; sources thêm kind / tab / page). */
const asD = (a, d) => ({ ...a, intent: "BRAIN", text: d.text, sources: d.sources, focus: d.sources.find((s) => s.kind === "tab" && s.tab) ? { tab: d.sources.find((s) => s.kind === "tab" && s.tab).tab } : null,
  genieState: d.noData ? "idle" : "speaking", tier: "D", model: d.model ?? null, dropped: d.dropped ?? 0, ...(d.answerId ? { answerId: d.answerId } : {}) });

export async function orchestrate({ question, a, librarian, heldHl = new Set(), tickersIn = [], today, log = console, deep = null, userId = null, assist = null, journalToken = null, authorization = null, conversationId = null }) {
  const keepA = { ...a, tier: "A" };
  let dOn = false;
  try { dOn = Boolean(assist?.available(userId)); } catch { dOn = false; }
  if (!librarian && !dOn) return keepA;
  let dTried = false;
  const tryD = async () => {
    if (!dOn || dTried) return null;
    dTried = true;
    return assist.run({ question, userId, tickers: tickersIn, today, journalToken, ...(authorization ? { authorization } : {}), ...(conversationId ? { conversationId } : {}) }).catch((e) => { log.warn?.(`[brain] bậc D: ${e.message}`); return null; });
  };
  const f = fold(question);
  let intent = a.intent ?? "UNKNOWN";
  // R41: hàng hoá / tiền số chưa có trong kho — không để bậc A trả lời số thị trường cho câu hỏi giá vàng (bậc D đọc được công cụ hàng hoá).
  if (NO_NOTE_TOPICS.test(f) && !tickersIn.length) {
    const d = await tryD();
    if (d) return asD(a, d);
    return { ...a, intent: "NO_NOTE", text: "Kho tri thức chưa có ghi chú về giá hàng hoá hay tiền số, nên tôi không trả lời để tránh đoán. Nhịp đập hàng hoá nằm ở tab Thế giới. Tôi đưa bạn tới đó.",
      sources: [], focus: { tab: "ket-noi-the-gioi" }, genieState: "idle", tier: "B0" };
  }
  // T-117: câu hỏi cần sách / tài liệu tải lên / thẻ kiến thức / nhật ký (PRIVATE_Q) → bậc D trước mọi ý định của bậc A (trừ câu rỗng,
  // điều ước thứ tư). Trước đây "Theo sách Wyckoff VSA, …" thành TICKER_UNKNOWN ("không thấy mã VSA") và "Theo sách, thanh khoản thấp
  // nghĩa là gì?" thành MARKET — cả hai là ý định chốt của bậc A nên bậc D không được thử. Bậc D hỏng → đi tiếp như cũ.
  // T-121 FEATURE_BRAIN_ASSIST_FIRST: AI trả lời trước mọi câu (trừ câu rỗng / điều ước thứ tư); bậc A chỉ còn là dự phòng khi AI lỗi.
  let aiFirst = false;
  try { aiFirst = dOn && assist.first?.() === true; } catch { aiFirst = false; }
  if (aiFirst && !["EMPTY", "WISH4"].includes(intent)) {
    const d = await tryD();
    if (d) return asD(a, d);
  }
  // T-120: cuộc hỏi đã có lượt trước (nhớ hội thoại bật) → câu tiếp nối cần ngữ cảnh, bậc D trước mọi ý định của bậc A (trừ câu rỗng / điều ước 4).
  let followUp = false;
  try { followUp = dOn && conversationId ? Boolean(assist.hasHistory?.(userId, conversationId)) : false; } catch { followUp = false; }
  if (dOn && (PRIVATE_Q.test(f) || followUp) && !["EMPTY", "WISH4"].includes(intent)) {
    const d = await tryD();
    if (d) return asD(a, d);
  }
  const override = OVERRIDE_B.test(f) && !["EMPTY", "WISH4", "TICKER_UNKNOWN", "TICKER"].includes(intent);
  if (!override && A_FINAL.has(intent) && !(intent === "HELP" && !GREETING.test(f))) return keepA;
  const why = WHY.test(f);
  // Mã đang giữ trong HL: bậc A đã đủ, trừ khi hỏi lý do hoặc tin / xúc tác / hồi cứu (R40).
  if (intent === "TICKER" && !why && !OVERRIDE_B.test(f) && tickersIn.every((t) => heldHl.has(t))) return keepA;
  if (dOn) {
    const d = await tryD();
    if (d) return asD(a, d);
    if (!librarian) return keepA;
  }
  // Bậc D đã thử mà hỏng → câu bậc B nói rõ không dùng AI (R29).
  const noAi = (r) => (dTried && r.tier === "B" ? { ...r, text: `${r.text} ${NO_AI_HINT}` } : r);
  let found;
  try { found = await librarian.search(question, { k: 6, tickers: tickersIn, today }); }
  catch (e) { log.warn?.(`[brain] thủ thư: ${e.message}`); return keepA; }

  // R38: hỏi một phiên không có trong kho (ngày nghỉ / chưa có dữ liệu) → nói thẳng.
  if (found.missingDates?.length && !found.hits.length) {
    const ds = found.missingDates.map((d) => ddmm(d)).join(", ");
    return { ...a, intent: "NO_SESSION", text: `Kho tri thức không có ghi chú phiên ${ds}: đó là ngày nghỉ hoặc trước khi kho có dữ liệu (từ 12/11/2026).`, sources: [], focus: null, genieState: "idle", tier: "B0" };
  }

  if (intent === "TICKER") {
    const t = tickersIn[0], tl = t?.toLowerCase();
    let extra = null;
    if (why) {
      // Lý do: dòng có chứa chính mã đó, ưu tiên luận điểm điều ước → bảng danh mục, ở phiên gần nhất.
      const cands = found.hits.filter((h) => !h.own && (h.date ?? h.asOf) === found.latestSession)
        .flatMap((h) => h.lines.filter((l) => tokenize(l).includes(tl)).map((l) => ({ h, l, r: WHY_ORDER.findIndex((re) => re.test(h.heading)) })))
        .sort((x, y) => (x.r < 0 ? 9 : x.r) - (y.r < 0 ? 9 : y.r));
      if (cands.length) extra = { text: `${lead(cands[0].h)}: ${cands[0].l.replace(/[.;\s]+$/, "")}.`, src: srcOf(cands[0].h) };
    }
    if (!extra) {
      // Mục của chính mã: khớp tiêu đề với câu hỏi (vd. "tin" → Xúc tác tin tức), mặc định "Phiên gần nhất".
      const owns = found.hits.filter((h) => h.own);
      const own = owns.find((h) => h.headHits) ?? (!heldHl.has(t) ? owns.find((h) => /^Phiên gần nhất/.test(h.heading)) : null);
      if (own) {
        // R39b: dữ liệu cũ hơn phiên mới nhất → nói rõ "lần cuối có mặt", không nói như hiện tại.
        const stale = own.asOf && found.latestSession && own.asOf < found.latestSession && /^Phiên gần nhất/.test(own.heading);
        const body = own.lines.slice(0, 2).map((l) => l.replace(/[.;\s]+$/, "")).join("; ");
        extra = { text: stale ? `Lần cuối ${t} có mặt trong danh sách là phiên ${ddmm(own.asOf)} (ghi chú ${t}, ${own.evidence}): ${body}.` : `${lead(own)}: ${body}.`, src: srcOf(own) };
      }
    }
    if (!extra) return keepA;
    const text = `${a.text} ${clip(extra.text, ORCH.maxChars - 120)}`;
    return hasBanned(text) ? keepA : noAi({ ...a, text, sources: [...a.sources, extra.src], tier: "B" });
  }
  if (intent === "SECTOR" && LEAD_SECTOR.test(f)) {
    // R42: câu hỏi tổng hợp → liệt kê từ ghi chú ngành, nói rõ phạm vi (chỉ ngành có mã HL / ứng viên trong kho).
    const all = await librarian.search("rrg nganh", { k: 60, types: ["nganh"], today }).catch(() => ({ hits: [] }));
    const latest = all.hits.filter((h) => /^RRG/.test(h.heading) && h.asOf === found.latestSession);
    if (latest.length) {
      // Gom ngành theo góc phần tư phổ biến nhất; Dẫn dắt → Cải thiện → Suy yếu → Tụt hậu.
      const groups = new Map(SECTOR_ORDER.map((q) => [q, []]));
      for (const h of latest) {
        const q = SECTOR_ORDER.find((x) => h.lines.some((l) => l.includes(`phổ biến nhất trong ngành: ${x}`)));
        if (q) groups.get(q).push(h);
      }
      const parts = SECTOR_ORDER.filter((q) => groups.get(q).length).map((q) => `${q}: ${groups.get(q).map((h) => h.title.replace(/^ICB \d+ · /, "")).join(", ")}`);
      if (parts.length) {
        const top = SECTOR_ORDER.find((q) => groups.get(q).length);
        const head = groups.get("Dẫn dắt").length ? "" : "Không ngành nào ở góc Dẫn dắt. ";
        const text = `Theo RRG ngành phiên ${ddmm(found.latestSession)} (bậc C, MÔ TẢ; chỉ ${latest.length} ngành có mã Elite HL hoặc ứng viên): ${head}${parts.join("; ")}. Toàn bộ RRG nằm ở tab Ngành. Tôi đưa bạn tới đó.`;
        if (!hasBanned(text)) return noAi({ ...a, text, sources: groups.get(top).slice(0, 3).map(srcOf), tier: "B" });
      }
    }
  }
  // Bậc C: nới ngưỡng phủ từ khoá để Phân tích có đủ ngữ cảnh; vẫn giữ lọc ngày (R38) / độ cũ (R39) và trần điểm tối thiểu.
  const cOn = Boolean(deep?.available());
  const tryC = async (suffix) => {
    if (!cOn || !userId) return null;
    const rel = await librarian.search(question, { k: ORCH.cPassages, tickers: tickersIn, today, minCoverage: ORCH.cCoverage }).catch(() => null);
    const passages = (rel?.hits ?? []).filter((h) => h.score >= ORCH.minScore);
    if (!passages.length) return null;
    return deep.run({ question, passages, userId, suffix }).catch((e) => { log.warn?.(`[brain] bậc C: ${e.message}`); return null; });
  };
  // R30: chưa đăng nhập mà bậc C đang bật → gợi ý đăng nhập (vừa phụ đề thì mới thêm).
  const hint = (r) => (cOn && !userId && r.text.length + LOGIN_HINT.length < ORCH.maxChars + 80 ? { ...r, text: `${r.text} ${LOGIN_HINT}` } : r);

  if (A_GUIDE.has(intent)) {
    const c = await tryC("Tôi đưa bạn tới đó.");
    if (c) return { ...a, text: c.text, sources: c.sources, genieState: "speaking", tier: "C" }; // giữ dẫn đường (focus) của bậc A
    const b = composeB(found, { suffix: "Tôi đưa bạn tới đó." });
    return b ? noAi(hint({ ...a, text: b.text, sources: b.sources, tier: "B" })) : keepA;
  }
  const c = await tryC("");
  if (c) return { ...a, intent: "BRAIN", text: c.text, sources: c.sources, focus: FOCUS_BY_TYPE[c.passages[0]?.type]?.(c.passages[0]) ?? null, genieState: "speaking", tier: "C" };
  const b = composeB(found);
  if (b) return noAi(hint({ ...a, intent: "BRAIN", text: b.text, sources: b.sources, focus: b.focus, genieState: "speaking", tier: "B" }));
  if (override) return keepA;
  return { ...a, text: `Tôi chưa có ghi chú nào nói về điều này nên không trả lời để tránh đoán. ${a.text}`, tier: "B0" };
}
