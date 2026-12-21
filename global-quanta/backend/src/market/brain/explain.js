// Bộ não AI Thần đèn — lời giải thích cho sự kiện theo dõi (T-127, phương án B PR B4, FEATURE_BRAIN_WATCH_EXPLAIN).
// Mỗi sự kiện của luật theo dõi (B2) có thể kèm 1–3 câu "Lý do có thể" do bậc D viết: cùng công cụ chỉ đọc, cùng bộ kiểm số [n] và từ cấm
// như mọi câu trả lời bậc D, nên câu có số không truy được về nguồn bị bỏ, và không có câu nào là lời khuyên mua bán.
// Không có câu nào qua được bước kiểm → sự kiện giữ nguyên câu mô tả, không thêm gì (không đoán).
// Trần 10 lời giải thích / chủ dự án / ngày (mỗi lời là một lượt AI trả phí), đếm trong _state/explain.json để khởi động lại không vượt trần.
// Sự kiện "canh-bao" (cảnh báo người dùng tự đặt) và "kqkd-sap-ra" / "chot-quyen" (lịch đã biết) không cần giải thích.

export const EXPLAIN_STATE = "_state/explain.json";
export const EXPLAIN_RULES = Object.freeze({ daily: 10, maxChars: 700, rules: ["cham-muc-dung", "gan-muc-dung", "doi-pha-wyckoff", "doi-song-elliott"] });

const VN = 7 * 3_600_000;
const day = (t) => new Date(t + VN).toISOString().slice(0, 10);

/** Câu hỏi nội bộ gửi bậc D cho một sự kiện (không chứa dữ liệu riêng ngoài mã và câu mô tả). */
export function explainQuestion(e) {
  return `Sự kiện theo dõi: ${e.textVi} Trong 1 đến 3 câu, nêu lý do có thể của sự kiện này từ dữ liệu của mã ${e.ticker} (kết quả kinh doanh, khối ngoại, dòng tiền, tin, ngành). `
    + "Mở đầu bằng \"Lý do có thể:\". Chỉ nêu điều có trong dữ liệu, kèm số nguồn. Không khuyến nghị mua bán.";
}

/**
 * deps: enabled(); assist (createAssistantTier); getVault(); now; rules.
 * → explain(uid, event) → { text, sources } | null.
 */
export function createExplainer({ enabled = () => false, assist, getVault, now = Date.now, log = console, rules = EXPLAIN_RULES } = {}) {
  const on = () => { try { return enabled() === true; } catch { return false; } };
  async function take(uid) {
    const vault = getVault(), today = day(now());
    const st = (await vault.readJson(EXPLAIN_STATE, null)) ?? {};
    if (st.day !== today) { st.day = today; st.used = {}; }
    const n = st.used[uid] ?? 0;
    if (n >= rules.daily) return false;
    st.used[uid] = n + 1;
    await vault.writeJson(EXPLAIN_STATE, st);
    return true;
  }
  return {
    enabled: on,
    async explain(uid, e) {
      if (!on() || !e?.ticker || !rules.rules.includes(e.rule) || !assist?.available?.(uid)) return null;
      if (!(await take(uid))) return null;
      let d = null;
      try { d = await assist.run({ question: explainQuestion(e), userId: uid, tickers: [e.ticker] }); } catch (err) { log.warn?.(`[brain] giải thích: ${err?.message}`); return null; }
      if (!d || d.noData || !d.text || !d.sources?.length) return null;
      const text = d.text.length > rules.maxChars ? `${d.text.slice(0, rules.maxChars - 1).replace(/\s+\S*$/, "")}…` : d.text;
      return { text, sources: d.sources.map(({ n, labelVi, asOf, tab, kind }) => ({ n, labelVi, asOf: asOf ?? null, tab: tab ?? null, kind })) };
    },
  };
}
