// ASK-v1 (10/12/2026): hỏi đáp của AI Thần đèn bằng bộ định tuyến ý định — KHÔNG dùng LLM (T4), chỉ trả lời từ dữ liệu thật kèm nguồn (R16).
// Mã cổ phiếu phải khớp ^[A-Z0-9]{3}$ và có trong tài liệu Elite (R18). Lời thoại qua bộ lọc từ cấm (R17). Xưng "tôi", gọi "bạn" (Q1).

export const ASK_VERSION = "ASK-v1 (10/12/2026)";
export const BANNED_VI = Object.freeze(["chắc chắn", "đảm bảo", "chắc thắng", "nên mua", "nên bán", "lãi chắc", "x2", "cam kết", "không thể thua", "100%"]);

const fin = (x) => typeof x === "number" && Number.isFinite(x);
const vnNum = (x, d = 0) => (fin(x) ? x.toLocaleString("vi-VN", { maximumFractionDigits: d, minimumFractionDigits: d }) : "—");
const pct = (x, d = 1) => (fin(x) ? `${x >= 0 ? "+" : ""}${(x * 100).toFixed(d).replace(".", ",")}%` : "—");
const ddmm = (iso) => (typeof iso === "string" && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");

/** Bỏ dấu tiếng Việt + chữ thường để so khớp ý định. */
export function fold(s) {
  return String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}

/** R17: câu có chứa từ cấm không (so trên dạng bỏ dấu để không lọt biến thể). */
export function hasBanned(text) {
  const f = fold(text);
  return BANNED_VI.some((w) => f.includes(fold(w)));
}

const INTENTS = [
  { id: "WISH4", re: /(dieu uoc|uoc) (thu )?(4|tu|bon)\b|dieu uoc thu tu/ },
  { id: "LEDGER", re: /den nho|thanh tich|dung sai|ty le dung|so dieu uoc|lich su dieu uoc/ },
  { id: "CASH", re: /tien mat|\bcash\b|ty trong co phieu|giu tien/ },
  { id: "WISHES", re: /dieu uoc|\buoc\b|mua gi|ma nao|goi y|co hoi/ },
  { id: "MARKET", re: /thi truong|vn-?index|vnindex|hom nay|do rong|thanh khoan|\bkhoi\b/ },
  { id: "SECTOR", re: /\bnganh\b|rrg|luan chuyen/ },
  { id: "MACRO", re: /vi mo|lai suat|ty gia|cpi|lam phat/ },
  { id: "WORLD", re: /the gioi|my|fed|nasdaq|dow|trung quoc|hang hoa/ },
  { id: "TA", re: /ky thuat|elliott|wyckoff|bieu do|chart|ho tro|khang cu/ },
  { id: "HELP", re: /giup|lam duoc gi|huong dan|ban la ai|chao|xin chao|hello/ },
];

/** Mã cổ phiếu trong câu hỏi: từ viết HOA 3 ký tự, hoặc bất kỳ cụm 3 ký tự có trong tập mã đã biết. */
export function extractTicker(question, known) {
  const raw = String(question ?? "");
  const caps = raw.match(/\b[A-Z0-9]{3}\b/g) ?? [];
  for (const c of caps) if (known.has(c)) return { ticker: c, known: true };
  // Chữ thường chỉ được coi là mã khi câu ngắn (≤ 4 từ, vd "fpt thế nào") — tránh từ tiếng Việt trùng mã (R18).
  if (raw.trim().split(/\s+/).length <= 4) {
    const words = raw.toUpperCase().match(/\b[A-Z0-9]{3}\b/g) ?? [];
    for (const w of words) if (known.has(w)) return { ticker: w, known: true };
  }
  // T-117: thêm viết tắt phân tích kỹ thuật / Wyckoff / tài chính — "Theo sách Wyckoff VSA" từng bị coi là mã lạ VSA. Mã có thật (trong tập
  // đã biết) vẫn khớp trước ở trên, nên danh sách này chỉ bỏ từ viết tắt không phải mã.
  const stop = new Set(["VNI", "HNX", "ETF", "GDP", "CPI", "FED", "USD", "VND", "ATO", "ATC", "RRG", "MUA", "BAN", "GIA", "THE", "NAO", "HOM", "NAY", "TOI",
    "VSA", "RSI", "EMA", "SMA", "ATR", "OBV", "ADX", "MFI", "SOS", "SOW", "LPS", "PSY", "EPS", "ROE", "ROA", "NAV", "PDF"]);
  const unknown = caps.find((c) => !stop.has(c) && /[A-Z]/.test(c));
  return unknown ? { ticker: unknown, known: false } : null;
}

export function detectIntent(question) {
  const f = fold(question);
  return INTENTS.find((i) => i.re.test(f))?.id ?? null;
}

/** Tập mã đã biết từ tài liệu quyết định (điểm Elite + danh mục + hàng chờ + ứng viên + bảng theo dõi). */
export function knownTickers(decision) {
  const s = new Set();
  const add = (t) => { if (typeof t === "string" && /^[A-Z0-9]{3}$/.test(t)) s.add(t); };
  for (const x of decision?.scores ?? []) add(x?.ticker);
  for (const x of decision?.portfolio ?? []) add(x?.ticker);
  for (const k of ["queue", "queueIlliquid", "candidates", "watch", "against"]) for (const x of decision?.hl?.[k] ?? []) add(x?.ticker);
  return s;
}

const src = (id, labelVi, asOf) => ({ id, labelVi, asOf: asOf ?? null });

/** R11: hướng của từng thước đo chế độ (−1/0/+1); null khi không biết. Lệch hướng -> phải nói rõ. */
const HL_DIR = { UP: 1, ACC: 0, WEAK: -1 }, VT_DIR = { RISK_ON: 1, NEUTRAL: 0, RISK_OFF: -1 };
export function regimesDisagree(hlRegime, vtState) {
  const a = HL_DIR[hlRegime], b = VT_DIR[vtState];
  return a != null && b != null && a !== b;
}

function tickerAnswer(t, decision, stateVi) {
  const asOf = decision?.date ?? null, s = [src("elite-decision", `Elite HL phiên ${ddmm(asOf)}`, asOf)];
  const held = (decision?.portfolio ?? []).find((p) => p.ticker === t && p.hl);
  if (held) {
    const h = held.hl, z = h.pz ?? {}, gap = fin(held.close) && fin(held.stop) ? (held.close - held.stop) / held.close : null;
    const zone = stateVi?.[z.state] ?? z.state ?? "chưa rõ vị trí giá";
    const warn = Array.isArray(h.warnings) && h.warnings.length ? ` Lưu ý: ${h.warnings[0]}.` : "";
    return { text: `${t} đang trong danh mục Elite HL, hạng ${h.rank ?? "—"}, trạng thái giá: ${zone}. Mức dừng ${vnNum(held.stop)}, cách giá ${pct(gap).replace("+", "")}.${warn}`, focus: { tab: "tong-quan", ticker: t }, sources: s, genieState: "speaking" };
  }
  for (const [k, lab] of [["queue", "hàng chờ"], ["watch", "bảng theo dõi"], ["candidates", "danh sách ứng viên"], ["queueIlliquid", "danh sách thanh khoản thấp"], ["against", "nhóm ngược ngành"]]) {
    const row = (decision?.hl?.[k] ?? []).find((x) => x.ticker === t);
    if (row) {
      const why = row.reasonVi ? ` Lý do chưa vào danh mục: ${row.reasonVi}.` : "";
      return { text: `${t} không nằm trong danh mục Elite HL, đang ở ${lab}${fin(row.hlRank) ? `, hạng HL ${row.hlRank}` : ""}.${why}`, focus: { tab: "tong-quan", ticker: t }, sources: s, genieState: "speaking" };
    }
  }
  return { text: `${t} có trong dữ liệu Elite nhưng không ở danh mục, hàng chờ hay bảng theo dõi của Elite HL phiên ${ddmm(asOf)}. Tôi mở chi tiết mã để bạn tự xem.`, focus: { tab: "tong-quan", ticker: t }, sources: s, genieState: "speaking" };
}

/**
 * Trả lời một câu hỏi. ctx: { decision, built (buildWishes), mood (computeMood), topbar, ledger (summarizeWishes) }.
 * Luôn trả { intent, text, focus|null, sources[], genieState }. Không có dữ liệu -> nói thẳng là không có (R16).
 */
export function answer(question, ctx = {}) {
  const q = String(question ?? "").trim().slice(0, 300);
  const { decision = null, built = null, mood = null, topbar = null, ledger = null } = ctx;
  const out = (intent, r) => {
    const text = hasBanned(r.text) ? "Tôi không đưa ra lời hứa hay khuyến nghị chắc chắn. Bạn xem dữ liệu ở trang tôi mở nhé." : r.text;
    return { version: ASK_VERSION, intent, text, focus: r.focus ?? null, sources: r.sources ?? [], genieState: r.genieState ?? "speaking" };
  };
  if (!q) return out("EMPTY", { text: "Bạn hỏi tôi về thị trường, một mã cổ phiếu, hay điều ước hôm nay nhé.", genieState: "idle" });

  const intent = detectIntent(q);
  const tk = intent === "WISH4" ? null : extractTicker(q, knownTickers(decision));
  if (tk && !tk.known) return out("TICKER_UNKNOWN", { text: `Tôi không thấy mã ${tk.ticker} trong dữ liệu Elite, nên không trả lời để tránh đoán sai.`, genieState: "idle" });
  if (tk?.known) return out("TICKER", tickerAnswer(tk.ticker, decision, decision?.hl?.pz?.stateVi));

  switch (intent) {
    case "WISH4":
      return out(intent, { text: "Điều ước chỉ có ba. Nhưng danh sách theo dõi của bạn thì không giới hạn, tôi mở bảng giá để bạn thêm mã.", focus: { tab: "tong-quan" }, genieState: "bullish" });
    case "WISHES": {
      if (!built) return out(intent, { text: "Tôi chưa có dữ liệu điều ước.", genieState: "idle" });
      const s = [src("genie-wishes", `Elite HL phiên ${ddmm(built.date)}`, built.date)];
      if (!built.wishes?.length) return out(intent, { text: built.reasonVi ?? "Hôm nay tôi không trao điều ước.", sources: s, focus: { tab: "quyet-dinh" }, genieState: "idle" });
      const list = built.wishes.map((w) => w.symbol).join(", ");
      return out(intent, { text: `Dựa trên phiên đóng cửa ${ddmm(built.date)}, ba mã ở vùng mua đứng đầu Elite HL là ${list}. Mỗi thẻ đều ghi rủi ro chính.`, sources: s, focus: { panel: "wishes" }, genieState: "granting" });
    }
    case "LEDGER": {
      if (!ledger) return out(intent, { text: "Sổ điều ước chưa có dữ liệu.", genieState: "idle" });
      const m = ledger.horizons?.[20], s = [src("genie-ledger", ledger.version, null)];
      if (!ledger.show) return out(intent, { text: `Sổ điều ước mới có ${m?.n ?? 0} điều ước được chấm ở 20 phiên, chưa đủ 30 để nói đúng hay sai. Tôi sẽ không khoe khi chưa đủ mẫu.`, sources: s, focus: { panel: "ledger" }, genieState: "idle" });
      return out(intent, { text: `${ledger.labelVi} Bình quân vượt VN-Index sau phí ${pct(m.meanExcessNet)}, ${m.beat}/${m.n} điều ước vượt.`, sources: s, focus: { panel: "ledger" } });
    }
    case "CASH": {
      const c = built?.cash;
      return out(intent, { text: `Cổng tiền mặt chưa đạt kiểm định nên tôi không khuyên tỷ lệ tiền mặt.${fin(c) ? ` Danh mục Elite HL hiện để ${vnNum(c * 100, 1)}% tiền mặt theo quy tắc của nó (thăm dò).` : ""}`,
        sources: [src("elite-cash-gate", "Cash Gate CG-r1 (KHÔNG ĐẠT)", null)], focus: { tab: "quyet-dinh" }, genieState: "idle" });
    }
    case "MARKET": {
      const idx = topbar?.index?.data, b = mood?.inputs?.breadth, d = mood?.inputs?.density, hl = built?.market;
      if (!idx && !b) return out(intent, { text: "Tôi chưa có dữ liệu thị trường.", genieState: "offline" });
      const parts = [];
      if (idx && fin(idx.value)) parts.push(`VN-Index ${vnNum(idx.value, 2)} điểm (${pct(fin(idx.changePct) ? idx.changePct / 100 : null, 2)})`);
      if (b?.value != null) parts.push(`${b.advances} mã tăng, ${b.declines} mã giảm trong phiên`);
      if (d?.deviationPct != null) parts.push(`thanh khoản ${d.deviationPct >= 0 ? "cao" : "thấp"} hơn ${vnNum(Math.abs(d.deviationPct), 1)}% so với 20 phiên cùng mốc ${d.cutoff ?? ""}`.trim());
      let regime = "";
      if (hl?.regimeVi) regime = ` Theo Elite HL (MA và ${vnNum(hl.breadthAboveMa20Pct, 1)}% mã trên MA20): ${hl.regimeVi.toLowerCase()}.`;
      const vt = topbar?.regime?.data?.volTerm;
      if (regimesDisagree(hl?.regime, topbar?.regime?.data?.state)) regime += ` Thước đo khác (cấu trúc kỳ hạn VIX, mô tả: ${vt?.stateVi ?? topbar.regime.data.state}) không cùng hướng, nên tôi không gộp thành một nhận định.`;
      const state = hl?.regime === "WEAK" ? "bearish" : hl?.regime === "UP" ? "bullish" : "speaking";
      return out(intent, { text: `${parts.join("; ")}.${regime}`, focus: { tab: "tong-quan" }, sources: [src("market-topbar", "Topbar thị trường", topbar?.generatedAt ?? null), ...(hl ? [src("elite-decision", "Elite HL", built?.date)] : [])], genieState: state });
    }
    case "SECTOR": return out(intent, { text: "Bức tranh luân chuyển ngành (RRG, bậc C, chỉ mô tả) nằm ở tab Ngành. Tôi đưa bạn tới đó.", focus: { tab: "phan-tich-nganh" } });
    case "MACRO": return out(intent, { text: "Số liệu vĩ mô trong nước và lịch sự kiện nằm ở tab Vĩ mô. Tôi đưa bạn tới đó.", focus: { tab: "phan-tich-vi-mo" } });
    case "WORLD": return out(intent, { text: "Thị trường thế giới và truyền dẫn sang Việt Nam nằm ở tab Thế giới. Tôi đưa bạn tới đó.", focus: { tab: "ket-noi-the-gioi" } });
    case "TA": return out(intent, { text: "Biểu đồ và các mô hình kỹ thuật nằm ở tab Kỹ thuật. Tôi đưa bạn tới đó.", focus: { tab: "phan-tich-ky-thuat" } });
    case "HELP":
    default:
      return out(intent ?? "UNKNOWN", { text: "Tôi là AI Thần đèn. Tôi trả lời được về thị trường hôm nay, một mã cổ phiếu (ví dụ: FPT thế nào?), điều ước, tiền mặt và sổ điều ước. Với câu khác, tôi chỉ đường tới đúng trang.", genieState: "idle" });
  }
}
