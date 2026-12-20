// Bộ não Obsidian (T-077, FEATURE_BRAIN_ROOM) — Phòng họp AI vào kho: bộ dựng ghi chú THUẦN từ dữ liệu Gateway đã có.
//   50-Phong-hop/Phòng họp YYYY-MM-DD MÃ.md  ← bản phân tích vòng nền (researchAutonomy, local:ai-room:publication:v1:<mã>)
//   40-So/ARL-v1.md                           ← sổ phán quyết Phòng họp (aiRoomLedger, chấm +5/+10/+20 phiên so với VN-Index)
// Chỉ dữ liệu của vòng nền do hệ thống chạy (không có lời văn từ tài khoản cá nhân). Bản vòng nền bị ghi đè khi sang phiên mới, nên ghi chú
// trong kho là lịch sử duy nhất của nó. Lời văn AI chỉ giữ cho luận điểm đã qua bộ kiểm ref, và chỉ khi withText (đọc kho cần đăng nhập).
import { EVIDENCE, ddmmyyyy, link, note, safeNodeName, table, vnNum, vnPct } from "./md.js";
import { BRAIN_GENERATOR, sessionName } from "./notes.js";

export const ROOM_DIR = "50-Phong-hop";
export const ROOM_RULES = Object.freeze({ maxClaims: 5, maxText: 420, maxRefs: 3, recentScored: 20 });
const SIDE_VI = { BULL: "Phe mua", BEAR: "Phe bán", JUDGE: "Trọng tài" };
const CLASS_VI = { FACT: "dữ kiện", ENGINE_OUTPUT: "đầu ra engine", STATISTICAL_RESULT: "kết quả thống kê", MODEL_INTERPRETATION: "diễn giải của AI", UNKNOWN: "chưa rõ" };
const UNC_VI = { LOW: "thấp", MEDIUM: "vừa", HIGH: "cao", UNKNOWN: "chưa rõ" };
const STATE_VI = { READY: "đủ ba vai", PARTIAL: "thiếu vai (đã dừng thử)", RETRY: "đang thử lại", SNAPSHOT: "mới khoá snapshot" };
const KEPT = new Set(["REFS_MATCHED", "STRUCTURAL_ONLY"]);
const fin = (x) => typeof x === "number" && Number.isFinite(x);
const oneLine = (s, n) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const code = (s) => `\`${String(s).replace(/`/g, "'").slice(0, 80)}\``;

export const roomNoteName = (date, ticker) => `Phòng họp ${date} ${safeNodeName(ticker)}`;
export const roomPath = (date, ticker) => `${ROOM_DIR}/${roomNoteName(date, ticker)}.md`;

const count = (role, f) => (role?.claims ?? []).filter(f).length;

function sideBlock(side, role, withText, rules) {
  const title = `## ${SIDE_VI[side]} (${EVIDENCE.EXPLORATORY})`;
  if (!role) return `${title}\n- Chưa có kết quả cho vai này.`;
  const claims = role.claims ?? [];
  const kept = claims.filter((c) => KEPT.has(c.validation));
  const head = `- ${claims.length} luận điểm: ${count(role, (c) => c.validation === "REFS_MATCHED")} khớp ref, ${count(role, (c) => c.validation === "STRUCTURAL_ONLY")} chỉ đúng cấu trúc, ${count(role, (c) => c.validation === "UNSUPPORTED" || c.validation === "MISREPRESENTED")} bị bộ kiểm loại.`;
  if (!withText) return `${title}\n${head}\n- Lời văn không ghi vì đọc kho chưa cần đăng nhập (bật FEATURE_BRAIN_PRIVATE).`;
  const lines = kept.slice(0, rules.maxClaims).map((c) => {
    const refs = (c.refs ?? []).slice(0, rules.maxRefs).map(code).join(", ");
    const meta = [CLASS_VI[c.classification] ?? c.classification, c.uncertainty ? `độ bất định ${UNC_VI[c.uncertainty] ?? c.uncertainty}` : null, refs ? `ref ${refs}` : null].filter(Boolean).join(" · ");
    return `- ${oneLine(c.text, rules.maxText)}${meta ? ` _(${meta})_` : ""}${c.invalidation ? `\n  - Vô hiệu khi: ${oneLine(c.invalidation, 200)}` : ""}`;
  });
  return `${title}\n${head}${lines.length ? `\n${lines.join("\n")}` : ""}`;
}

/**
 * Một ghi chú cho (mã × phiên) của vòng nền. record: bản ghi researchAutonomy; entry: bản ghi ARL-v1 cùng id (nếu có).
 * withText: có ghi lời văn luận điểm (đã qua bộ kiểm) hay chỉ số đếm.
 */
export function roomNote(ticker, record, { entry = null, withText = false, rules = ROOM_RULES } = {}) {
  if (!record?.session || !/^\d{4}-\d{2}-\d{2}$/.test(record.session)) return null;
  const date = record.session, roles = record.roles ?? {};
  const bull = count(roles.BULL, (c) => c.validation === "REFS_MATCHED"), bear = count(roles.BEAR, (c) => c.validation === "REFS_MATCHED");
  const balance = roles.BULL && roles.BEAR ? bull - bear : null;
  const snap = record.projection?.snap ?? null, mem = snap?.funnel?.membership ?? null;
  const res = entry?.results ?? {};
  const scored = Object.entries(res).sort((a, b) => Number(a[0]) - Number(b[0]));
  return { path: roomPath(date, ticker), md: note({
    type: "phong-hop", ticker, date, asOf: date, state: record.state ?? null, membership: mem?.state ?? null, hlRank: fin(mem?.rank) ? mem.rank : null,
    balance, lanes: Object.entries(record.lanes ?? {}).map(([k, v]) => `${k}:${v}`), evidence: EVIDENCE.EXPLORATORY,
    source: "/api/elite/ai-room (vòng nền)", snapshotId: snap?.snapshotId ?? null, generator: BRAIN_GENERATOR, tags: ["phong-hop", "ai"],
  }, [
    `# ${roomNoteName(date, ticker)}`,
    `Bản phân tích vòng nền của Phòng họp AI cho ${link(ticker)} phiên ${link(sessionName(date))} (${ddmmyyyy(date)}): ${STATE_VI[record.state] ?? record.state ?? "—"}. Luận điểm do AI viết trên snapshot đã khoá; chỉ giữ luận điểm đã qua bộ kiểm ref. Nhãn **${EVIDENCE.EXPLORATORY}**: chưa có kiểm định cho thấy cán cân dự báo được giá.`,
    `## Cán cân bằng chứng (${EVIDENCE.EXPLORATORY})\n- Phe mua ${bull} luận điểm khớp ref, phe bán ${bear}${balance == null ? " · chưa đủ hai phe nên không tính cán cân" : ` · cán cân ${balance > 0 ? "+" : ""}${balance}`}.${mem?.state ? `\n- Trong phễu Elite: ${mem.state}${fin(mem.rank) ? `, hạng ${mem.rank}` : ""}.` : ""}`,
    sideBlock("BULL", roles.BULL, withText, rules),
    sideBlock("BEAR", roles.BEAR, withText, rules),
    sideBlock("JUDGE", roles.JUDGE, withText, rules),
    scored.length ? `## Kết quả chấm ARL-v1 (${EVIDENCE.EXPLORATORY})\n${table(["Kỳ hạn", "Vào", "Ra", "Lợi suất", "VN-Index", "Vượt"], scored.map(([h, r]) => [`T+${h}`, ddmmyyyy(r.entry), ddmmyyyy(r.exit), vnPct(r.ret, 2, true), vnPct(r.vnRet, 2, true), r.limitUp ? "loại (tăng sát trần)" : vnPct(r.excess, 2, true)]))}\nXem ${link("ARL-v1")}.` : `Chưa đủ phiên để chấm. Xem ${link("ARL-v1")}.`,
  ]) };
}

/** 40-So/ARL-v1.md — sổ phán quyết Phòng họp AI (chỉ số đếm và lợi suất, không có lời văn). doc: kết quả aiRoomLedger.read(). */
export function arlLedgerNote(doc, { rules = ROOM_RULES } = {}) {
  const s = doc?.summary;
  if (!s?.horizons) return null;
  const hz = Object.entries(s.horizons).map(([h, v]) => [`T+${h}`, v.n ?? 0, vnPct(v.baseline, 2, true), `${v.positive?.n ?? 0} · ${vnPct(v.positive?.meanExcess, 2, true)}`, `${v.negative?.n ?? 0} · ${vnPct(v.negative?.meanExcess, 2, true)}`, vnPct(v.hitRate, 1), v.hitCi90 ? `${vnPct(v.hitCi90[0], 0)}–${vnPct(v.hitCi90[1], 0)}` : "—", vnPct(v.valueAdd, 2, true)]);
  const recent = (doc.entries ?? []).filter((e) => e.results && Object.keys(e.results).length).slice(0, rules.recentScored);
  const ev = (e) => { const k = Object.keys(e.results).map(Number).sort((a, b) => b - a)[0]; const r = e.results[k]; return r?.limitUp ? `T+${k} loại` : `T+${k} ${vnPct(r?.excess, 2, true)}`; };
  return { path: `40-So/${safeNodeName("ARL-v1")}.md`, md: note({
    type: "so", ledger: "ARL-v1", asOf: doc.updatedAt ?? null, verdict: s.label ?? null, evidence: EVIDENCE.EXPLORATORY, source: "/api/elite/ai-room/ledger",
    engine: s.version ?? null, generator: BRAIN_GENERATOR, tags: ["so", "phong-hop"],
  }, [
    `# ARL-v1`,
    `Sổ phán quyết Phòng họp AI: ${s.total ?? 0} bản phân tích (${s.withBalance ?? 0} có cán cân). ${s.labelVi ?? ""}`,
    `## Theo kỳ hạn (${EVIDENCE.EXPLORATORY})\n${table(["Kỳ hạn", "Đã chấm", "Cơ sở (mọi mã lõi)", "Cán cân dương: n · vượt TB", "Cán cân âm: n · vượt TB", "Đúng chiều", "KTC 90%", "AI thêm so với cơ sở"], hz)}`,
    recent.length ? `## Bản đã chấm gần nhất\n${table(["Phiên", "Mã", "Cán cân", "Kết quả xa nhất"], recent.map((e) => [link(sessionName(e.session)), link(roomNoteName(e.session, e.ticker)), e.balance ?? "—", ev(e)]))}` : null,
    `Phương pháp: ${s.methodVi ?? "—"}`,
  ]) };
}
