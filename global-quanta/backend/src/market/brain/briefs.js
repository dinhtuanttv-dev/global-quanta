// Bộ não AI Thần đèn — nhà phân tích theo lịch (T-124, phương án B PR B1, FEATURE_BRAIN_BRIEFS).
// AI Thần đèn tự đọc thị trường theo giờ cố định (giờ Việt Nam) và viết bản tin vào kho ghi chú, mục 90-Ban-tin:
//   08:30 trước giờ mở cửa · 11:35 giữa phiên · 15:30 cuối phiên (ngày giao dịch) · thứ Bảy 09:00 rà soát tuần.
// Mỗi bản tin là MỘT lượt bậc D (cùng công cụ chỉ đọc, cùng bộ kiểm số [n], cùng từ cấm), chạy thay mặt chủ dự án đầu tiên (BRAIN_DOCS_OWNERS),
// không có dữ liệu riêng (không Authorization, không Nhật ký). Mỗi bản ghi ngày dữ liệu; dữ liệu cũ hơn phiên cần có → ghi "dữ liệu cũ"
// và KHÔNG gửi đi (B3). Mỗi khung chạy tối đa một lần mỗi ngày (ghi _state/briefs.json, khởi động lại không chạy trùng), chỉ trong
// cửa sổ 90 phút sau giờ hẹn (không gửi bản tin sáng lúc 14 giờ). Công tắc tắt (mặc định): không chạy gì, không ghi gì.
import { BRAIN_ROOT, EVIDENCE, ddmmyyyy, note } from "./md.js";

export const BRIEF_DIR = "90-Ban-tin";
export const BRIEF_STATE = "_state/briefs.json";
// Lỗi AI: thử lại tối đa 2 lần, cách nhau ít nhất 15 phút (mỗi lần là một lượt AI trả phí).
export const BRIEF_RULES = Object.freeze({ windowMin: 90, keepState: 400, listMax: 30, maxAttempts: 3, retryMs: 15 * 60_000 });

/**
 * Khung bản tin. at: HH:MM giờ VN; weekday: chỉ ngày đó (6 = thứ Bảy); tradingDayOnly: chỉ ngày giao dịch;
 * fresh: phiên mà dữ liệu phải đạt — "today" (phiên hôm nay) hoặc "completed" (phiên đã đóng cửa gần nhất).
 */
export const BRIEF_SLOTS = Object.freeze([
  { id: "sang", at: "08:30", tradingDayOnly: true, fresh: "completed", titleVi: "Bản tin trước giờ mở cửa",
    prompt: "Viết bản tin trước giờ mở cửa hôm nay cho chủ dự án: thế giới đêm qua (chứng khoán, hàng hoá), sự kiện và lịch vĩ mô hôm nay, kịch bản trước giờ mở cửa, tin của các mã trong danh mục Elite HL, các mức giá cần để ý. Kết luận trước." },
  { id: "trua", at: "11:35", tradingDayOnly: true, fresh: "today", titleVi: "Nhịp giữa phiên",
    prompt: "Viết nhịp giữa phiên sáng nay: VN-Index và độ rộng, thanh khoản so với các phiên trước, khối ngoại và tự doanh, ngành dẫn và ngành yếu, mã nổi bật trên ma trận giao dịch. Kết luận trước." },
  { id: "chieu", at: "15:30", tradingDayOnly: true, fresh: "today", titleVi: "Báo cáo cuối phiên",
    prompt: "Viết báo cáo cuối phiên hôm nay: Elite HL thay đổi gì (quyết định, điều ước), mã vào vùng mua, mã gần mức dừng, ngành theo RRG, Top 20 thay đổi, Siêu Quét có mã mới, mã đổi pha Wyckoff hoặc Elliott. Kết luận trước." },
  { id: "tuan", at: "09:00", weekday: 6, tradingDayOnly: false, fresh: "completed", titleVi: "Rà soát tuần",
    prompt: "Viết rà soát tuần này: diễn biến VN-Index cả tuần, ngành dẫn dắt và ngành yếu, sổ điều ước đúng sai, Top 20 và Siêu Quét trong tuần, sự kiện và lịch KQKD tuần tới. Kết luận trước." },
]);
export const BRIEF_SLOT_IDS = Object.freeze(BRIEF_SLOTS.map((s) => s.id));

const VN = 7 * 3_600_000;
const pad = (n) => String(n).padStart(2, "0");
const vn = (t) => { const d = new Date(t + VN); return { date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), weekday: d.getUTCDay() }; };
const minutesOf = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

/** Khung đến hạn lúc t (chưa xét đã chạy chưa). */
export function dueSlots(t, { isTradingDay = () => true, slots = BRIEF_SLOTS, windowMin = BRIEF_RULES.windowMin } = {}) {
  const p = vn(t);
  return slots.filter((s) => {
    if (s.weekday != null && p.weekday !== s.weekday) return false;
    if (s.tradingDayOnly && !isTradingDay(new Date(t))) return false;
    const m = minutesOf(s.at);
    return p.minutes >= m && p.minutes < m + windowMin;
  });
}

/** Ngày dữ liệu mới nhất của các nguồn tab trong câu trả lời (YYYY-MM-DD) hoặc null. */
export function newestTabDate(sources = []) {
  const ds = sources.filter((s) => s.kind === "tab" && typeof s.asOf === "string" && /^\d{4}-\d{2}-\d{2}/.test(s.asOf)).map((s) => s.asOf.slice(0, 10)).sort();
  return ds.at(-1) ?? null;
}

/** Bản tin → Markdown ghi chú (frontmatter + nội dung + nguồn). */
export function briefMarkdown({ slot, date, text, sources, model, provider, dataDate, stale, at }) {
  const src = (sources ?? []).map((s) => `- [${s.n}] ${s.labelVi}${s.asOf ? ` (${ddmmyyyy(String(s.asOf).slice(0, 10))})` : ""}`);
  return note(
    { type: "ban-tin", slot: slot.id, title: `${slot.titleVi} ${ddmmyyyy(date)}`, asOf: date, dataDate: dataDate ?? null, stale: Boolean(stale), writtenAt: at, tier: "D", provider: provider ?? null, model: model ?? null, evidence: EVIDENCE.EXPLORATORY, sources: (sources ?? []).length },
    [`# ${slot.titleVi} ${ddmmyyyy(date)}`,
      stale ? `> Dữ liệu cũ: nguồn mới nhất là phiên ${ddmmyyyy(dataDate)}, nên bản tin này không được gửi đi.` : null,
      text,
      src.length ? `## Nguồn\n${src.join("\n")}` : null,
      "> AI Thần đèn tự viết theo lịch, mỗi câu đã đối chiếu số với nguồn lúc viết (THĂM DÒ). Không phải khuyến nghị mua bán."],
  );
}

/**
 * deps: enabled(); getVault(); assist (createAssistantTier); owner() → userId chạy thay; now;
 * isTradingDay(date), freshDate(kind, date) → YYYY-MM-DD phiên cần đạt; deliver(brief) (B3, tuỳ chọn); log.
 * → { tick(), runSlot(id, { force }), list({ limit }), status() }.
 */
export function createBriefService({ enabled = () => false, getVault, assist, owner = () => null, now = Date.now, isTradingDay = () => true,
  freshDate = (kind, date) => date, deliver = null, ledger = null, log = console, slots = BRIEF_SLOTS, rules = BRIEF_RULES } = {}) {
  const on = () => { try { return enabled() === true; } catch { return false; } };
  let running = null;
  const readState = async () => (await getVault().readJson(BRIEF_STATE, null)) ?? { runs: {} };
  const writeState = async (st) => {
    const keys = Object.keys(st.runs).sort();
    for (const k of keys.slice(0, Math.max(0, keys.length - rules.keepState))) delete st.runs[k];
    await getVault().writeJson(BRIEF_STATE, st);
  };

  async function runSlot(id, { force = false } = {}) {
    const slot = slots.find((s) => s.id === id);
    if (!slot) return { ok: false, error: "slot" };
    if (!on()) return { ok: false, error: "off" };
    const t = now(), { date } = vn(t), key = `${date}:${slot.id}`;
    const st = await readState();
    const prev = st.runs[key];
    if (!force && prev && prev.status !== "error") return { ok: false, error: "done", run: prev };
    const attempts = (prev?.attempts ?? 0) + 1;
    if (!force && prev?.status === "error" && (attempts > rules.maxAttempts || t - Date.parse(prev.at) < rules.retryMs)) return { ok: false, error: "wait", run: prev };
    const userId = owner();
    if (!userId || !assist?.available?.(userId)) { st.runs[key] = { status: "skipped", reason: "no-ai", at: new Date(t).toISOString() }; await writeState(st); return { ok: false, error: "no-ai" }; }
    st.runs[key] = { status: "running", at: new Date(t).toISOString(), attempts };
    await writeState(st);
    let d = null;
    try { d = await assist.run({ question: slot.prompt, userId, long: true }); } catch (e) { log.warn?.(`[brain] bản tin ${slot.id}: ${e?.message}`); d = null; }
    if (!d || d.noData) {
      st.runs[key] = { status: "error", reason: d?.noData ? "no-data" : "ai", at: new Date(now()).toISOString(), attempts };
      await writeState(st);
      return { ok: false, error: st.runs[key].reason };
    }
    const dataDate = newestTabDate(d.sources);
    const need = freshDate(slot.fresh, date);
    const stale = !dataDate || dataDate < need;
    const rel = `${BRIEF_DIR}/${date.slice(0, 4)}/${date.slice(5, 7)}/${date.slice(8, 10)}-${slot.id}.md`;
    await getVault().write(`${BRAIN_ROOT}/${rel}`, briefMarkdown({ slot, date, text: d.text, sources: d.sources, model: d.model, provider: d.provider, dataDate, stale, at: new Date(now()).toISOString() }));
    const brief = { key, slot: slot.id, titleVi: slot.titleVi, date, path: rel, text: d.text, sources: d.sources, dataDate, stale, model: d.model ?? null };
    // T-128: sổ chấm bản tin (mã được nhắc + VN-Index ở ngày dữ liệu), chỉ bản không cũ.
    if (!stale && ledger) { try { await ledger.record(brief); } catch (e) { log.warn?.(`[brain] sổ bản tin: ${e?.message}`); } }
    let delivered = null;
    if (!stale && deliver) { try { delivered = await deliver(brief); } catch (e) { log.warn?.(`[brain] gửi bản tin ${slot.id}: ${e?.message}`); delivered = { ok: false }; } }
    st.runs[key] = { status: stale ? "stale" : "ok", attempts, path: rel, dataDate, model: d.model ?? null, sources: d.sources.length, at: new Date(now()).toISOString(), ...(delivered ? { delivered } : {}) };
    await writeState(st);
    return { ok: true, brief, run: st.runs[key] };
  }

  return {
    enabled: on,
    runSlot,
    /** Gọi mỗi phút: chạy tuần tự các khung đến hạn chưa chạy hôm nay. Không chạy chồng. */
    async tick() {
      if (!on() || running) return running ?? null;
      running = (async () => {
        const out = [];
        for (const s of dueSlots(now(), { isTradingDay, slots, windowMin: rules.windowMin })) out.push({ slot: s.id, ...(await runSlot(s.id)) });
        // T-128: chấm sổ bản tin một lần mỗi ngày sau 16:30 (giá ngày đã chốt).
        if (ledger && vn(now()).minutes >= 16 * 60 + 30) {
          const st = await readState();
          const d = vn(now()).date;
          if (st.ledgerScoredOn !== d) { st.ledgerScoredOn = d; await writeState(st); try { out.push({ ledger: await ledger.score() }); } catch (e) { log.warn?.(`[brain] chấm sổ bản tin: ${e?.message}`); } }
        }
        return out;
      })().finally(() => { running = null; });
      return running;
    },
    /** Bản tin gần nhất (mới → cũ), kèm nội dung ghi chú. */
    async list({ limit = 10 } = {}) {
      const st = await readState();
      const keys = Object.keys(st.runs).sort().reverse().slice(0, Math.min(Math.max(1, Number(limit) || 10), rules.listMax));
      const items = [];
      for (const k of keys) {
        const r = st.runs[k], [date, slot] = k.split(":");
        const md = r.path ? await getVault().read(`${BRAIN_ROOT}/${r.path}`) : null;
        items.push({ key: k, date, slot, titleVi: slots.find((s) => s.id === slot)?.titleVi ?? slot, ...r, markdown: md });
      }
      return items;
    },
    status: () => ({ enabled: on(), slots: slots.map((s) => ({ id: s.id, at: s.at, titleVi: s.titleVi, ...(s.weekday != null ? { weekday: s.weekday } : {}) })) }),
  };
}
