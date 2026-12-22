// Bộ não AI Thần đèn — bộ chọn công cụ của bậc D (T-119, phương án A PR A2, FEATURE_BRAIN_ASSIST_SELECT).
// Khi bậc D có nhiều công cụ (A1 thêm 44 đường dữ liệu), gửi hết cho mô hình làm lời nhắc phình to, chậm và tốn token.
// Bộ chọn chấm điểm từng công cụ theo từ khoá chủ đề (đã bỏ dấu) có trong câu hỏi, giữ 10–15 công cụ liên quan nhất,
// luôn giữ nhóm lõi (brain_search, note_read). Không gọi mô hình, không mạng, tất định.
// Công tắc tắt (mặc định): gửi đủ mọi công cụ như trước.
import { fold } from "./librarian.js";

export const SELECT_RULES = Object.freeze({ max: 15, min: 10 });
/** Luôn gửi (nếu lượt này có). */
export const CORE_TOOLS = Object.freeze(["brain_search", "note_read"]);
/** Khi câu hỏi không khớp chủ đề nào: bộ mặc định đủ cho câu hỏi chung về thị trường. */
export const DEFAULT_TOOLS = Object.freeze(["market_overview", "elite_decision", "elite_ticker", "ta_summary", "catalyst_overview", "news", "matrix_overview", "sectors_rrg", "macro_catalyst_calendar", "fund_ticker"]);

/**
 * Chủ đề → [mẫu tên công cụ, cụm từ khoá đã bỏ dấu]. Một cụm khớp nguyên cụm trong câu hỏi đã bỏ dấu (ranh giới từ).
 * Sửa bảng này qua PR và chạy lại bộ đánh giá (eval:assistant) như lời dặn hệ thống.
 */
export const TOOL_TOPICS = Object.freeze([
  [/^(anomaly_today|anomaly2_today)$/, ["bat thuong", "di thuong", "dot bien", "khac thuong", "nhay vot", "tang vot", "khoi luong lon", "gap", "khoang trong", "co bat thuong", "canh bao som"]], // Kế hoạch 0 đồng G2
  [/^(risk_forecast|model_card|risk_rank_today)$/, ["rui ro", "bien dong", "sut manh", "giam manh", "giam 10", "xac suat", "kha nang giam", "dao dong", "mo hinh", "dinh luong", "kiem dinh", "dang tin", "do tin cay", "20 phien toi"]], // Kế hoạch 0 đồng G3
  [/^my_rules$/, ["quy tac", "ky luat", "so tay", "hay pha", "lenh thua", "lenh thang", "diem chung", "sai lam", "thoi quen"]], // T-133
  [/^case_examples$/, ["vi du that", "vi du", "tinh huong", "20 phien sau", "5 phien sau", "phien sau", "gia di dau", "sau do", "ca sai", "doi pha", "doi song", "wyckoff", "elliott", "chu ky", "weinstein"]], // T-132
  [/^concept_lookup$/, ["khai niem", "dinh nghia", "sach", "trang may", "theo sach", "khac nhau", "khac gi", "so sanh", "spring", "shakeout", "upthrust", "no supply", "no demand", "vsa", "wyckoff", "elliott", "song"]], // T-131
  [/^cycle3d_/, ["wyckoff", "weinstein", "cycle3d", "pha", "giai doan", "tich luy", "phan phoi", "dong thuan", "truong phai", "spring", "shakeout"]],
  [/^elliott_/, ["elliott", "song", "dem song", "fibonacci", "fibo", "song day", "song hoi"]],
  [/^structure_/, ["cau truc", "xu huong", "bos", "choch", "ho tro", "khang cu", "mtf", "da khung", "dinh day"]],
  [/^cong0_/, ["cong 0", "cong0", "cong khong", "granville"]],
  [/^cycles_ticker$/, ["chu ky", "tuong tu", "fingerprint", "lich su giong"]],
  [/^(pring_insight|chart_patterns|pattern_notes)$/, ["mau hinh", "pring", "vai dau vai", "hai day", "hai dinh", "tam giac", "mau nen", "cay nen", "vsa", "no supply", "no demand", "cai coc"]],
  [/^chart_vision$/, ["chart vision", "da khung", "bo loc nao"]],
  [/^ms_garch$/, ["bien dong", "garch", "che do bien dong", "dao dong"]],
  [/^(flow_pressure|book_minutes|volume_analysis|flow_intent)$/, ["dong tien", "khoi ngoai", "mua chu dong", "ban chu dong", "so lenh", "du mua", "du ban", "khoi luong", "thanh khoan", "y do", "ca map", "tay to", "hap thu"]],
  [/^matrix_/, ["ma tran", "toan san", "khoi ngoai", "tu doanh", "tac dong", "keo chi so", "keo vn", "do chi so", "noi bat", "tang manh", "giam manh", "mua rong", "ban rong"]],
  [/^alpha_top20$/, ["top 20", "top20", "alpha", "xep hang", "diem cao"]],
  [/^sectors_/, ["rrg", "nganh", "bac thang", "dan dat", "luan chuyen"]],
  [/^(scanner_latest|sepa_intraday|intraday_strategies)$/, ["sieu quet", "quet", "loc", "bo loc", "sepa", "minervini", "chien luoc", "pha vo", "trong phien"]],
  [/^preopen$/, ["mo cua", "truoc gio", "kich ban", "ato", "phien sang"]],
  [/^(news|event_radar)$/, ["tin", "tin tuc", "su kien", "radar"]],
  [/^(corp_events_|ex_date_study)/, ["co tuc", "quyen", "chot quyen", "gdkhq", "khong huong quyen", "phat hanh", "tien mat", "co phieu thuong"]],
  [/^tender_offers$/, ["chao mua", "chao mua cong khai", "thau tom"]],
  [/^earnings_/, ["kqkd", "ket qua kinh doanh", "cong bo", "lich kqkd", "phan ung"]],
  [/^broker_views$/, ["ctck", "cong ty chung khoan", "nhan dinh", "khuyen nghi", "gia muc tieu", "bao cao phan tich"]],
  [/^(portfolio_risk|my_)/, ["danh muc", "rui ro", "cua toi", "cua minh", "theo doi", "canh bao", "cat lo", "muc dung", "tap trung"]],
  [/^elite_/, ["elite", "hl", "vung mua", "thoi diem mua", "diem mua", "quyet dinh", "dieu uoc", "muc dung", "bang chung", "hang"]],
  [/^(ws_|world_)/, ["the gioi", "hang hoa", "vang", "dau tho", "gia dau", "thep", "my", "trung quoc", "nganh the gioi", "ket noi"]],
  [/^(macro_|catalyst_)/, ["vi mo", "lai suat", "ty gia", "lich", "xuc tac", "fed", "cpi", "gdp", "lam phat", "chinh sach"]],
  [/^ta_summary$/, ["ky thuat", "rsi", "ma20", "ma50", "ma200", "dinh 52", "day 52", "52 tuan", "duong trung binh"]],
  [/^fund_/, ["co ban", "kqkd", "doanh thu", "loi nhuan", "lnst", "roe", "bien", "mua vu", "dinh gia", "piotroski", "quy"]],
  [/^market_overview$/, ["thi truong", "vnindex", "vn index", "vn-index", "do rong", "hom nay"]],
  [/^journal_/, ["nhat ky", "lenh cua toi", "lai lo", "vi the", "giao dich cua toi", "thang thua"]],
]);

const TICKER_TOOL = /_ticker$|^(risk_forecast|anomaly_today|anomaly2_today|risk_rank_today|structure_ticker|cycle3d_ticker|cong0_ticker|cycles_ticker|elliott_|pring_insight|chart_patterns|pattern_notes|chart_vision|ms_garch|flow_pressure|book_minutes|volume_analysis|flow_intent|ex_date_study|earnings_reaction|ta_summary|fund_)/;
const has = (f, phrase) => new RegExp(`(?:^|[^a-z0-9])${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|[^a-z0-9])`).test(f);

/** Điểm của một công cụ cho câu hỏi đã bỏ dấu. */
export function scoreTool(name, f, { hasTicker = false } = {}) {
  let s = 0;
  for (const [re, words] of TOOL_TOPICS) if (re.test(name)) for (const w of words) if (has(f, w)) s += w.includes(" ") ? 3 : 2;
  if (s > 0 && hasTicker && TICKER_TOOL.test(name)) s += 1;
  return s;
}

/**
 * Chọn công cụ cho một câu hỏi. tools: danh sách định dạng Anthropic. → { tools, picked: [tên], scores }.
 * ≤ max công cụ thì giữ nguyên. Nhóm lõi luôn giữ; còn lại theo điểm giảm dần (hoà thì theo thứ tự gốc);
 * ít hơn min thì bổ sung bộ mặc định.
 */
export function selectTools(question, tools, { max = SELECT_RULES.max, min = SELECT_RULES.min, tickers = [] } = {}) {
  const list = Array.isArray(tools) ? tools : [];
  if (list.length <= max) return { tools: list, picked: list.map((t) => t.name), trimmed: false };
  const f = fold(question);
  const hasTicker = tickers.length > 0 || /\b[A-Z][A-Z0-9]{2}\b/.test(String(question ?? ""));
  const scored = list.map((t, i) => ({ t, i, s: scoreTool(t.name, f, { hasTicker }) }));
  const out = [], seen = new Set();
  const add = (t) => { if (t && !seen.has(t.name) && out.length < max) { seen.add(t.name); out.push(t); } };
  for (const n of CORE_TOOLS) add(list.find((t) => t.name === n));
  for (const x of scored.filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.i - b.i)) add(x.t);
  if (out.length < min) for (const n of DEFAULT_TOOLS) { if (out.length >= min) break; add(list.find((t) => t.name === n)); }
  return { tools: out, picked: out.map((t) => t.name), trimmed: true };
}
