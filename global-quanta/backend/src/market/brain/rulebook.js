// Bộ não AI Thần đèn — sổ tay quy tắc cá nhân (T-133, phương án C PR C4, FEATURE_BRAIN_RULEBOOK).
// Rút ĐỀ XUẤT quy tắc từ ba nguồn của chính bạn, rồi chờ bạn duyệt từng quy tắc (Đồng ý, sửa chữ rồi Đồng ý, hoặc Bỏ):
//   1. Nhật ký lệnh (chỉ khi trình duyệt gửi kèm mã mở khoá Nhật ký, như bậc D): các vòng đã đóng → bán thấp hơn giá cắt lỗ đã nhập, vòng không có
//      cắt lỗ, giữ lệnh thua lâu hơn lệnh thắng, chốt lời sớm (< 1R), vào lại cùng mã ngay sau lệnh thua, thiết lập lỗ / lãi rõ.
//      Số liệu Nhật ký CHỈ tính lúc bạn hỏi và trả về trình duyệt; không lưu ở đâu (Nhật ký được mã hoá, sổ tay không giữ số của nó).
//   2. Các câu bạn chấm Sai kèm ghi chú (T-110): ghi chú của bạn thành quy tắc trả lời cho AI.
//   3. Sổ điều ước WISH-r1: chỉ khi sổ đã có phán quyết (ĐẠT / KHÔNG ĐẠT theo prereg), không đề xuất từ số chưa đủ mẫu.
// Quy tắc đã duyệt (chỉ chữ, không số Nhật ký) lưu ở _state/rulebook.json trên volume (không đồng bộ lên repo). Bậc D đọc qua my_rules.
// AI không tự thêm quy tắc nào. Công tắc tắt (mặc định): route 404, không công cụ.
import { buildEpisodes } from "../../journal/journalEpisodes.js";
import { WISH_LEDGER } from "../genie/wishLedger.js";

export const RULEBOOK_STATE = "_state/rulebook.json";
export const RULEBOOK_RULES = Object.freeze({ minTrades: 5, minCount: 3, reentryDays: 5, holdRatio: 1.5, maxRules: 60, ruleChars: 240, snoozeDays: 60 });
export const KINDS = Object.freeze({ "giao-dich": "Giao dịch", "tra-loi": "Cách AI trả lời", "dieu-uoc": "Điều ước" });

const fin = Number.isFinite;
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const r1 = (x) => (fin(x) ? Math.round(x * 10) / 10 : null);
const pct = (x) => (fin(x) ? `${(Math.round(x * 1000) / 10).toLocaleString("vi-VN")}%` : "—");
const rr = (x) => (fin(x) ? `${x.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}R` : "—");
const days = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
const dmy = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Đề xuất từ các vòng giao dịch. Chữ quy tắc không chứa số; số chỉ ở evidenceVi (không lưu). */
export function journalProposals(episodes, rules = RULEBOOK_RULES) {
  const closed = (episodes ?? []).filter((e) => e.status === "closed" && e.buyQty > 0 && e.exitDate);
  const out = [];
  if (closed.length < rules.minTrades) return out;
  const win = closed.filter((e) => e.realizedPnl > 0), loss = closed.filter((e) => e.realizedPnl < 0);
  const lossStop = loss.filter((e) => fin(e.stop) && e.stop < e.avgBuy), under = lossStop.filter((e) => fin(e.avgSell) && e.avgSell < e.stop * 0.99);
  if (lossStop.length >= rules.minTrades && under.length >= rules.minCount)
    out.push({ key: "gd:ban-duoi-cat-lo", kind: "giao-dich", ruleVi: "Bán ngay khi giá chạm mức cắt lỗ đã nhập, không chờ giá hồi.",
      evidenceVi: `${under.length}/${lossStop.length} lệnh thua có giá cắt lỗ đã bán thấp hơn mức cắt lỗ; R trung bình của các lệnh này ${rr(r1(mean(under.map((e) => e.rMultiple).filter(fin))))}.` });
  const noStop = closed.filter((e) => !fin(e.stop));
  if (noStop.length >= rules.minCount && noStop.length / closed.length >= 0.3) {
    const lossNo = mean(noStop.filter((e) => e.realizedPnl < 0).map((e) => e.returnPct).filter(fin)), lossYes = mean(lossStop.map((e) => e.returnPct).filter(fin));
    out.push({ key: "gd:nhap-cat-lo", kind: "giao-dich", ruleVi: "Nhập giá cắt lỗ trước khi vào lệnh.",
      evidenceVi: `${noStop.length}/${closed.length} vòng đã đóng không có giá cắt lỗ${fin(lossNo) && fin(lossYes) ? `; lệnh thua của các vòng này lỗ trung bình ${pct(lossNo)}, so với ${pct(lossYes)} ở vòng có cắt lỗ` : ""}.` });
  }
  const hw = mean(win.map((e) => e.holdingDays).filter(fin)), hl = mean(loss.map((e) => e.holdingDays).filter(fin));
  if (win.length >= rules.minTrades && loss.length >= rules.minTrades && fin(hw) && fin(hl) && hw > 0 && hl >= hw * rules.holdRatio)
    out.push({ key: "gd:giu-lenh-thua", kind: "giao-dich", ruleVi: "Không giữ lệnh thua lâu hơn lệnh thắng.", evidenceVi: `Lệnh thua giữ trung bình ${r1(hl)} ngày, lệnh thắng ${r1(hw)} ngày (${loss.length} và ${win.length} lệnh).` });
  const wR = win.map((e) => e.rMultiple).filter(fin), lR = loss.map((e) => e.rMultiple).filter(fin);
  if (wR.length >= rules.minTrades && lR.length >= rules.minCount && mean(wR) < 1 && mean(lR) <= -1)
    out.push({ key: "gd:de-lenh-thang-chay", kind: "giao-dich", ruleVi: "Để lệnh thắng chạy tới ít nhất 1R trước khi chốt.", evidenceVi: `Lệnh thắng trung bình ${rr(r1(mean(wR)))}, lệnh thua trung bình ${rr(r1(mean(lR)))} (${wR.length} và ${lR.length} lệnh có R).` });
  const sorted = [...closed].sort((a, b) => (a.entryDate < b.entryDate ? -1 : 1));
  const re = sorted.filter((e) => loss.some((l) => l !== e && l.ticker === e.ticker && l.exitDate <= e.entryDate && days(l.exitDate, e.entryDate) <= rules.reentryDays));
  const reLoss = re.filter((e) => e.realizedPnl < 0);
  if (re.length >= rules.minCount && reLoss.length / re.length >= 0.6)
    out.push({ key: "gd:vao-lai-sau-thua", kind: "giao-dich", ruleVi: `Không vào lại cùng mã trong ${rules.reentryDays} ngày sau một lệnh thua.`, evidenceVi: `${re.length} lần vào lại cùng mã trong ${rules.reentryDays} ngày sau lệnh thua, ${reLoss.length} lần lại thua.` });
  const bySetup = new Map();
  for (const e of closed) if (e.setup) { const l = bySetup.get(e.setup) ?? []; l.push(e); bySetup.set(e.setup, l); }
  for (const [s, l] of bySetup) {
    if (l.length < rules.minTrades) continue;
    const w = l.filter((e) => e.realizedPnl > 0).length / l.length, pnl = l.reduce((a, e) => a + e.realizedPnl, 0), name = String(s).slice(0, 40);
    if (pnl < 0 && w < 0.4) out.push({ key: `gd:thiet-lap-xem-lai:${name}`, kind: "giao-dich", ruleVi: `Xem lại thiết lập “${name}” trước khi dùng tiếp.`, evidenceVi: `${l.length} vòng, thắng ${pct(w)}, tổng lãi lỗ âm.` });
    else if (pnl > 0 && w >= 0.55) out.push({ key: `gd:thiet-lap-uu-tien:${name}`, kind: "giao-dich", ruleVi: `Ưu tiên thiết lập “${name}” khi có tín hiệu.`, evidenceVi: `${l.length} vòng, thắng ${pct(w)}, tổng lãi lỗ dương.` });
  }
  return out;
}

/** Đề xuất từ các câu bạn chấm Sai có ghi chú: ghi chú của bạn là quy tắc. */
export function feedbackProposals(items, rules = RULEBOOK_RULES) {
  return (items ?? []).filter((x) => x?.verdict === "sai" && typeof x.note === "string" && x.note.trim() && x.id).map((x) => ({
    key: `fb:${String(x.id).slice(0, 24)}`, kind: "tra-loi",
    ruleVi: `Khi tôi hỏi kiểu “${String(x.question ?? "").replace(/\s+/g, " ").trim().slice(0, 90)}”: ${x.note.trim()}`.slice(0, rules.ruleChars),
    evidenceVi: `Bạn chấm câu trả lời này là Sai ngày ${dmy(String(x.at ?? "").slice(0, 10) || "0000-00-00")} và ghi chú như trên.` }));
}

/** Đề xuất từ sổ điều ước: chỉ khi đã có phán quyết theo prereg. */
export function wishProposals(summary) {
  const v = summary?.verdict, h = summary?.horizons?.[WISH_LEDGER.mainH];
  if (v === "KHÔNG ĐẠT") return [{ key: "du:khong-dat", kind: "dieu-uoc", ruleVi: "Không dùng điều ước của AI Thần đèn làm lý do vào lệnh.", evidenceVi: `Sổ WISH-r1 KHÔNG ĐẠT ở T+${WISH_LEDGER.mainH} với ${h?.n ?? "?"} điều ước đã chấm (prereg 10/12/2026).` }];
  if (v === "ĐẠT") return [{ key: "du:dat", kind: "dieu-uoc", ruleVi: "Dùng điều ước của AI Thần đèn làm danh sách xem trước, vẫn tự kiểm điểm vào và cắt lỗ.", evidenceVi: `Sổ WISH-r1 ĐẠT ở T+${WISH_LEDGER.mainH} với ${h?.n ?? "?"} điều ước đã chấm (prereg 10/12/2026).` }];
  return [];
}

/**
 * deps: enabled(); getVault(); getJournal() → dịch vụ Nhật ký (verifySession, list, getSettings); feedback() → [mục phản hồi]; wishes() → summary; now; log.
 * → { list(uid), propose(uid, { journalToken }), decide(uid, { key, kind, ruleVi, decision }), remove(uid, key), rules(uid) }.
 */
export function createRulebook({ enabled = () => false, getVault, getJournal = () => null, feedback = async () => [], wishes = async () => null, now = Date.now, log = console, rules = RULEBOOK_RULES } = {}) {
  const on = () => { try { return enabled() === true; } catch { return false; } };
  const safe = async (f, ...a) => { try { return f ? await f(...a) : null; } catch (e) { log.warn?.(`[brain] sổ tay: ${e?.message}`); return null; } };
  const read = async () => (await getVault().readJson(RULEBOOK_STATE, null)) ?? { users: {} };
  const userOf = (st, uid) => (st.users[uid] ??= { rules: [], dismissed: {} });
  const fresh = (u, p) => !u.rules.some((r) => r.key === p.key) && !(u.dismissed[p.key] && now() - Date.parse(u.dismissed[p.key]) < rules.snoozeDays * 864e5);

  async function episodes(uid, token) {
    const svc = getJournal();
    if (!svc || typeof token !== "string" || !token || token.length > 100) return null;
    try { await svc.verifySession(uid, token); } catch { return null; }
    const [fills, settings] = await Promise.all([svc.list(uid, "fill"), svc.getSettings(uid)]);
    return buildEpisodes(fills, { feeRate: settings?.feeRate ?? null, taxRate: settings?.taxRate ?? 0.001 });
  }
  const other = async () => [...feedbackProposals((await safe(feedback)) ?? [], rules), ...wishProposals(await safe(wishes))];

  return {
    enabled: on,
    async rules(uid) { return (await read()).users[uid]?.rules ?? []; },
    /** Quy tắc đã duyệt + đề xuất không cần Nhật ký. */
    async list(uid) { const st = await read(), u = userOf(st, uid); return { rules: u.rules, proposals: (await other()).filter((p) => fresh(u, p)) }; },
    /** Thêm đề xuất từ Nhật ký (cần mã mở khoá). journal: "locked" khi không mở được. */
    async propose(uid, { journalToken = null } = {}) {
      const st = await read(), u = userOf(st, uid);
      const eps = journalToken ? await episodes(uid, journalToken) : null;
      const j = eps ? journalProposals(eps, rules) : [];
      return { journal: journalToken ? (eps ? "ok" : "locked") : "none", closedTrades: eps ? eps.filter((e) => e.status === "closed").length : null, rules: u.rules, proposals: [...j, ...(await other())].filter((p) => fresh(u, p)) };
    },
    /** Bạn duyệt: approved (chữ quy tắc có thể đã sửa) hoặc dismissed. Chỉ lưu chữ quy tắc, không lưu bằng chứng. */
    async decide(uid, { key, kind, ruleVi, decision } = {}) {
      const k = String(key ?? "").slice(0, 80), text = String(ruleVi ?? "").replace(/\s+/g, " ").trim().slice(0, rules.ruleChars);
      if (!/^(gd|fb|du):[\p{L}\p{N}:_\- “”"]{1,76}$/u.test(k)) return { ok: false, error: "key" };
      if (decision !== "approved" && decision !== "dismissed") return { ok: false, error: "decision" };
      const st = await read(), u = userOf(st, uid), at = new Date(now()).toISOString();
      if (decision === "dismissed") { u.dismissed[k] = at; await getVault().writeJson(RULEBOOK_STATE, st); return { ok: true }; }
      if (!KINDS[kind] || text.length < 5) return { ok: false, error: "rule" };
      if (u.rules.length >= rules.maxRules) return { ok: false, error: "full" };
      u.rules = [...u.rules.filter((r) => r.key !== k), { key: k, kind, ruleVi: text, approvedAt: at }];
      delete u.dismissed[k];
      await getVault().writeJson(RULEBOOK_STATE, st);
      return { ok: true, rules: u.rules };
    },
    async remove(uid, key) {
      const st = await read(), u = userOf(st, uid), n = u.rules.length;
      u.rules = u.rules.filter((r) => r.key !== key);
      if (u.rules.length !== n) await getVault().writeJson(RULEBOOK_STATE, st);
      return { ok: u.rules.length !== n, rules: u.rules };
    },
  };
}

export const RULES_TOOL = Object.freeze({
  name: "my_rules",
  description: "Sổ tay quy tắc CỦA NGƯỜI HỎI: các quy tắc giao dịch và quy tắc trả lời mà họ đã tự duyệt. Dùng khi họ hỏi về kỷ luật, quy tắc hay phá, hoặc trước khi nhận xét một lệnh. Chỉ đọc.",
  input_schema: { type: "object", properties: {} },
});
export const RULES_GUIDELINE = "my_rules là sổ tay do chính người hỏi duyệt. Quy tắc loại \"Cách AI trả lời\" là yêu cầu của họ với bạn: làm theo khi câu hỏi khớp. Không tự thêm quy tắc.";

/** Công cụ cho bậc D (chỉ privateOk; cần biết người hỏi). */
export function rulesToolProvider(book, { enabled = () => false, userId = () => null } = {}) {
  return {
    enabled: () => { try { return enabled() === true; } catch { return false; } },
    tools: ({ privateOk }) => (privateOk ? [RULES_TOOL] : []),
    has: (n) => n === RULES_TOOL.name,
    guideline: RULES_GUIDELINE,
    async exec(name, input, ctx = {}) {
      const uid = ctx.userId ?? userId();
      if (!uid) return { ok: false, error: "Không rõ người hỏi." };
      const list = await book.rules(uid);
      return { ok: true, notice: list.length ? null : "Sổ tay chưa có quy tắc nào được duyệt.", data: { rules: list.map((r) => ({ kind: KINDS[r.kind] ?? r.kind, rule: r.ruleVi, approvedAt: r.approvedAt.slice(0, 10) })) }, guidance: ["Dữ liệu riêng của người hỏi.", RULES_GUIDELINE] };
    },
  };
}
