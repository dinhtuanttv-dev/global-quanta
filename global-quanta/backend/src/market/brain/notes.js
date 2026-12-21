// Bộ não AI Thần đèn (B1) — tác nhân GHI CHÉP: bộ dựng ghi chú THUẦN từ tài liệu Gateway đã có (không gọi mạng, không LLM).
// Mỗi hàm trả { path, md }. Đường dẫn tương đối trong thư mục BRAIN_ROOT. Quy tắc: R23 (kho Gateway là nguồn sự thật),
// R24 (lịch sử chỉ thêm, từ tài liệu đã khoá), R27 (mọi ghi chú / khối mang nhãn bằng chứng), R28 (nhãn chế độ thị trường lệch nhau thì nêu đủ).
import { BRAIN_ROOT, EVIDENCE, ddmmyyyy, link, note, safeNodeName, table, vnNum, vnPct } from "./md.js";
import { VN_SECTORS } from "../worldSectors/catalog.js";
import { buildWishes } from "../genie/wishRules.js";
import { regimesDisagree } from "../genie/askRouter.js";

export const BRAIN_GENERATOR = "brain-scribe/B1 (11/12/2026)";
export const PZ_VI = { BUY_ZONE: "Vùng mua", IN_BASE: "Trong nền", NO_SETUP: "Chưa có nền", UNKNOWN: "Chưa xác định", EXTENDED: "Tăng nóng", COOLING: "Hạ nhiệt", REBASING: "Dựng nền mới", FAILED: "Hỏng nền" };
export const RRG_VI = { 2: "Dẫn dắt", 1: "Cải thiện", "-1": "Suy yếu", "-2": "Tụt hậu" };
export const BIAS_VI = { downtrend: "giảm", uptrend: "tăng", sideway: "đi ngang", sideways: "đi ngang", neutral: "trung tính" };
export const STATUS_VI = { HOLD: "Đang giữ", NEW: "Mới vào", ADD: "Mới vào", EXIT: "Đã bán", WATCH: "Theo dõi", full: "Danh mục Elite 10 đã đủ chỗ", buffer: "Trong vùng đệm" };
const statusVi = (s) => (s == null ? null : STATUS_VI[s] ?? s);
/** Ngày giờ VN (UTC+7) của một thời điểm ISO. */
export const vnDay = (iso) => { const t = Date.parse(iso ?? ""); return Number.isFinite(t) ? new Date(t + 7 * 3_600_000).toISOString().slice(0, 10) : null; };
const SECTOR_VI = new Map(VN_SECTORS.map((s) => [s.icb, s.nameVi]));
const fin = (x) => typeof x === "number" && Number.isFinite(x);

export const sectorName = (key) => (key ? safeNodeName(SECTOR_VI.has(String(key)) ? `ICB ${key} · ${SECTOR_VI.get(String(key))}` : `ICB ${key}`) : null);
export const sessionName = (date) => `Phiên ${date}`;
export const paths = {
  session: (date) => `00-Phien/${sessionName(date)}.md`,
  ticker: (t) => `10-Ma/${safeNodeName(t)}.md`,
  sector: (key) => `20-Nganh/${sectorName(key)}.md`,
  catalyst: (date) => `30-Vi-mo/Xúc tác ${date}.md`,
  ledger: (name) => `40-So/${safeNodeName(name)}.md`,
};
export const fullPath = (rel) => `${BRAIN_ROOT}/${rel}`;

const hlRows = (d) => (d?.portfolio ?? []).filter((p) => p.hl).sort((a, b) => (a.hl.rank ?? 99) - (b.hl.rank ?? 99));
const sectorOfTicker = (d) => new Map((d?.scores ?? []).map((s) => [s.ticker, s.sectorKey ?? null]));

/** Dòng lịch sử của từng mã cho MỘT phiên (R24: từ tài liệu đã khoá; gộp vào kho bằng mergeHistory, chỉ thêm). */
export function tickerRowsOf(decision, { retro = false } = {}) {
  if (!decision?.date) return [];
  const sec = sectorOfTicker(decision), rows = new Map();
  for (const p of hlRows(decision)) {
    const z = p.hl.pz ?? {};
    rows.set(p.ticker, { ticker: p.ticker, date: decision.date, role: "HL", rank: p.hl.rank ?? null, weight: fin(p.weight) ? p.weight : null, close: fin(p.close) ? p.close : null,
      stop: fin(p.stop) ? Math.round(p.stop) : null, pz: z.state ?? null, zoneLow: z.zoneLow ?? null, zoneHigh: z.zoneHigh ?? null, status: p.hl.status ?? null,
      sector: sec.get(p.ticker) ?? null, rrg: p.hl.rrg ?? null, legal: p.hl.legal?.labelVi ?? null, warnings: (p.hl.warnings ?? []).slice(0, 4) });
  }
  for (const c of decision.candidates ?? []) {
    if (rows.has(c.ticker)) continue;
    rows.set(c.ticker, { ticker: c.ticker, date: decision.date, role: "CAND", rank: c.rank ?? null, weight: null, close: fin(c.close) ? c.close : null, stop: fin(c.stop) ? Math.round(c.stop) : null,
      pz: null, zoneLow: null, zoneHigh: null, status: c.reason ?? null, sector: c.sectorKey ?? sec.get(c.ticker) ?? null, rrg: null, legal: null, warnings: [] });
  }
  return [...rows.values()].map((r) => (retro ? { ...r, retro: true } : r));
}

/** Gộp lịch sử: chỉ thêm phiên mới, KHÔNG sửa phiên đã có (R24). Trả mảng mới, sắp theo ngày tăng dần. */
export function mergeHistory(history, rows, max = 400) {
  const have = new Set((history ?? []).map((r) => r.date));
  const next = [...(history ?? []), ...rows.filter((r) => !have.has(r.date))].sort((a, b) => a.date.localeCompare(b.date));
  return next.length > max ? next.slice(next.length - max) : next;
}

function marketBlock(decision, topbar) {
  const m = decision?.hl?.market ?? null, lines = [];
  if (m) lines.push(`- **Elite HL** (MA + độ rộng): ${m.regimeVi ?? m.regime ?? "—"} · ${vnNum(m.breadth, 1)}% mã trên MA20 · thiên hướng ${BIAS_VI[m.bias] ?? m.bias ?? "—"}.`);
  // Chỉ dùng thanh trên khi nó là số liệu của CHÍNH phiên này (tránh gắn số trong phiên hôm sau vào phiên cũ).
  const sameDay = topbar?.liquidity?.data?.date === decision?.date;
  const vt = topbar?.regime?.data?.volTerm ?? null;
  if (sameDay) {
    const idx = topbar.index?.data, br = topbar.breadth?.data, lq = topbar.liquidity?.data;
    if (idx) lines.push(`- **VN-Index**: ${vnNum(idx.value, 2)} điểm (${vnPct(fin(idx.changePct) ? idx.changePct / 100 : null, 2, true)}).`);
    if (br) lines.push(`- **Độ rộng HOSE**: ${br.advances} tăng / ${br.declines} giảm / ${br.unchanged} đứng.`);
    // Dùng đúng độ lệch thanh trên đã tính (cùng số với khói AI Thần đèn, R13) — không tự tính lại.
    if (lq && fin(lq.deviationPct)) lines.push(`- **Thanh khoản tới ${lq.cutoff}**: ${vnPct(lq.deviationPct / 100, 1, true)} so với trung bình ${lq.n ?? 20} phiên cùng mốc.`);
    if (vt) lines.push(`- **Cấu trúc kỳ hạn VIX** (${EVIDENCE.DESCRIPTIVE}): ${vt.stateVi ?? vt.state} (VIX ${vnNum(vt.vix, 2)} / VIX3M ${vnNum(vt.vix3m, 2)}).`);
  } else lines.push(`- Thanh trên (VN-Index, độ rộng, thanh khoản, VIX) không có bản lưu cho phiên này nên không ghi.`);
  if (sameDay && m && vt && regimesDisagree(m.regime, vt.regime ?? vt.state)) lines.push(`- ⚠️ Các nhãn chế độ thị trường **không cùng hướng** — chúng đo những thứ khác nhau nên không gộp thành một nhận định (R28).`);
  return lines.length ? `## Thị trường\n${lines.join("\n")}` : null;
}

/** 00-Phien/Phiên YYYY-MM-DD.md */
export function sessionNote(decision, { topbar = null, retro = false } = {}) {
  const d = decision, date = d.date, rows = hlRows(d), hl = d.hl ?? {};
  const wishes = buildWishes({ ...d, freshness: null });
  const holdings = rows.length ? table(["Hạng", "Mã", "Ngành", "Tỷ trọng", "Vị trí giá (PZ-v2, mô tả)", "Mức dừng", "Cảnh báo"], rows.map((p) => [
    p.hl.rank ?? "—", link(p.ticker), sectorName(sectorOfTicker(d).get(p.ticker)) ?? "—", vnPct(p.weight, 1), PZ_VI[p.hl.pz?.state] ?? "—",
    vnNum(p.stop, 0), (p.hl.warnings ?? []).slice(0, 2).join("; ") || "—",
  ])) : "_Phiên này chưa có danh mục Elite HL._";
  const ch = hl.changes ?? {};
  const cands = (d.candidates ?? []).slice(0, 10);
  const ls = d.ledgerSummary?.horizons?.["5"] ?? null;
  return { path: paths.session(date), md: note({
    type: "phien", date, asOf: date, builtAt: d.builtAt ?? null, evidence: retro ? EVIDENCE.RETRO : EVIDENCE.DESCRIPTIVE,
    source: "/api/elite/decision", engine: d.version ?? null, generator: BRAIN_GENERATOR, tags: ["phien"],
  }, [
    `# ${sessionName(date)}`,
    `Tóm tắt phiên ${ddmmyyyy(date)} dựng từ tài liệu Elite đã khoá lúc ${d.builtAt ?? "—"}.${retro ? " Tài liệu dựng muộn (sau giờ mở cửa phiên kế tiếp) — chỉ dùng tham khảo (HỒI CỨU)." : ""}`,
    marketBlock(d, topbar),
    `## Danh mục Elite HL (${EVIDENCE.EXPLORATORY})\n${hl.labelVi ? `> ${hl.labelVi}\n\n` : ""}- Tiền mặt ${vnPct(hl.cash, 1)} · đầu tư ${vnPct(hl.invested, 1)}.\n- Thay đổi: thêm ${(ch.added ?? []).map((x) => link(x.ticker ?? x)).join(", ") || "không"}; bán ${(ch.exits ?? []).map((x) => link(x.ticker ?? x)).join(", ") || "không"}.\n\n${holdings}`,
    `## Điều ước AI Thần đèn (${wishes.label ?? EVIDENCE.EXPLORATORY})\n${wishes.wishes.length ? wishes.wishes.map((w) => `- ${link(w.symbol)} — ${w.thesisVi} Rủi ro: ${w.keyRiskVi}`).join("\n") : `- Không có điều ước: ${wishes.reasonVi ?? "—"}`}`,
    cands.length ? `## Ứng viên tiếp theo của Elite 10 (dòng tiền, ${EVIDENCE.EXPLORATORY})\nĐây là danh sách chờ của danh mục Elite 10 — một hệ khác Elite HL, hạng theo Điểm Elite; một mã có thể vừa ở Elite HL vừa ở danh sách này.\n${cands.map((c) => `- ${link(c.ticker)} · hạng Elite ${c.rank ?? "—"} · ${sectorName(c.sectorKey) ?? "—"}`).join("\n")}` : null,
    ls ? `## Sổ theo dõi tiến Elite HL (${EVIDENCE.EXPLORATORY})\n- T+5: ${ls.n} lần chấm, vượt VN-Index trung bình ${vnPct(ls.meanExcess, 2, true)}, tỷ lệ thắng ${vnPct(ls.hitRate, 1)}. Mẫu còn nhỏ — xem ${link("Elite HL")}.` : null,
    `Xem thêm: ${link("Xúc tác " + date)}`,
  ]) };
}

/** 10-Ma/XXX.md từ toàn bộ lịch sử (đã gộp) + ảnh chụp xúc tác mới nhất nếu có. */
export function tickerNote(ticker, history, { catalyst = null } = {}) {
  const last = history[history.length - 1];
  const imp = catalyst?.tickerImpacts?.[ticker] ?? null;
  const roleVi = (r) => `${r.role === "HL" ? `Elite HL hạng ${r.rank ?? "—"}` : `Ứng viên Elite 10, hạng Elite ${r.rank ?? "—"}`}${r.retro ? " (hồi cứu)" : ""}`;
  const sec = sectorName(last.sector);
  return { path: paths.ticker(ticker), md: note({
    type: "ma", ticker, sector: last.sector ?? null, asOf: last.date, firstSeen: history[0].date, sessions: history.length,
    evidence: EVIDENCE.EXPLORATORY, source: "/api/elite/decision", generator: BRAIN_GENERATOR, tags: ["ma", last.role === "HL" ? "elite-hl" : "ung-vien"],
  }, [
    `# ${ticker}`,
    `Ngành: ${sec ? link(sec) : "—"} · lần đầu vào danh sách ${ddmmyyyy(history[0].date)} · có mặt ${history.length} phiên.`,
    `## Phiên gần nhất ${ddmmyyyy(last.date)} (${EVIDENCE.EXPLORATORY})\n- Vai trò: ${roleVi(last)}${last.status ? ` · ${statusVi(last.status)}` : ""}${fin(last.weight) ? ` · tỷ trọng ${vnPct(last.weight, 1)}` : ""}.\n- Giá đóng cửa ${vnNum(last.close, 0)}${fin(last.stop) ? ` · mức dừng ${vnNum(last.stop, 0)}` : ""}.${last.pz ? `\n- Vị trí giá (PZ-v2, ${EVIDENCE.DESCRIPTIVE}): ${PZ_VI[last.pz] ?? last.pz}${fin(last.zoneLow) ? ` ${vnNum(last.zoneLow, 0)}–${vnNum(last.zoneHigh, 0)}` : ""}.` : ""}${last.rrg != null ? `\n- RRG ngành (bậc C, ${EVIDENCE.DESCRIPTIVE}): ${RRG_VI[last.rrg] ?? last.rrg}.` : ""}${last.legal ? `\n- Pháp lý: ${last.legal}.` : ""}${last.warnings?.length ? `\n- Cảnh báo: ${last.warnings.join("; ")}.` : ""}`,
    imp && imp.direction && imp.direction !== "none" ? `## Xúc tác tin tức (${EVIDENCE.DESCRIPTIVE})\n- Quét ${ddmmyyyy(vnDay(catalyst.scannedAt))}: chiều ${imp.direction === "benefit" ? "có lợi" : imp.direction === "harm" ? "bất lợi" : imp.direction}, điểm ${vnNum(imp.compositeScore, 0)}. Xem ${link("Xúc tác " + vnDay(catalyst.scannedAt))}.` : null,
    `## Lịch sử (chỉ thêm)\n${table(["Phiên", "Vai trò", "Giá", "Vị trí giá", "Trạng thái"], [...history].reverse().slice(0, 60).map((r) => [link(sessionName(r.date)), roleVi(r), vnNum(r.close, 0), PZ_VI[r.pz] ?? "—", statusVi(r.status) ?? "—"]))}`,
  ]) };
}

/** 20-Nganh/ICB xxxx · Tên.md cho các ngành có mã HL / ứng viên trong phiên. */
export function sectorNotes(decision) {
  const by = new Map();
  for (const s of decision?.scores ?? []) {
    if (!s.sectorKey) continue;
    const g = by.get(s.sectorKey) ?? { key: s.sectorKey, members: [], rrg: new Map() };
    g.members.push(s);
    if (s.rrgQuadrant != null) g.rrg.set(s.rrgQuadrant, (g.rrg.get(s.rrgQuadrant) ?? 0) + 1);
    by.set(s.sectorKey, g);
  }
  const hl = new Map(hlRows(decision).map((p) => [p.ticker, p]));
  const cand = new Set((decision?.candidates ?? []).map((c) => c.ticker));
  const weightOf = new Map((decision?.hl?.sectors ?? []).map((x) => [x.sectorKey, x.weight]));
  const out = [];
  for (const g of by.values()) {
    const inHl = g.members.filter((m) => hl.has(m.ticker)), inCand = g.members.filter((m) => cand.has(m.ticker));
    if (!inHl.length && !inCand.length) continue;
    const rrg = [...g.rrg.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const top = [...g.members].sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9)).slice(0, 8);
    out.push({ path: paths.sector(g.key), md: note({
      type: "nganh", icb: g.key, asOf: decision.date, evidence: EVIDENCE.DESCRIPTIVE, source: "/api/elite/decision", generator: BRAIN_GENERATOR, tags: ["nganh"],
    }, [
      `# ${sectorName(g.key)}`,
      `Phiên ${link(sessionName(decision.date))}: ${g.members.length} mã trong vũ trụ chấm điểm Elite.`,
      `## Trong danh mục\n- Elite HL: ${inHl.map((m) => link(m.ticker)).join(", ") || "không"}${weightOf.has(g.key) ? ` (tỷ trọng ngành ${vnPct(weightOf.get(g.key), 1)})` : ""}.\n- Ứng viên Elite 10 (dòng tiền, hệ khác HL): ${inCand.map((m) => link(m.ticker)).join(", ") || "không"}.`,
      rrg != null ? `## RRG ngành (bậc C, ${EVIDENCE.DESCRIPTIVE})\n- Góc phần tư phổ biến nhất trong ngành: ${RRG_VI[rrg] ?? rrg}.` : null,
      `## Mã xếp hạng cao nhất trong ngành (Điểm Elite, ${EVIDENCE.EXPLORATORY})\n${table(["Hạng", "Mã", "Z"], top.map((m) => [m.rank ?? "—", link(m.ticker), vnNum(m.Z, 2)]))}`,
    ]) });
  }
  return out;
}

const CAT_DIR_VI = { benefit: "có lợi", harm: "bất lợi", none: "trung tính" };
/** 30-Vi-mo/Xúc tác YYYY-MM-DD.md từ ảnh chụp quét xúc tác (Event Radar). */
export function catalystNote(snapshot) {
  if (!snapshot?.scannedAt) return null;
  const date = vnDay(snapshot.scannedAt), priceAsOf = snapshot.marketData?.dataAsOf ?? null; // tên theo ngày QUÉT (giờ VN); giá tham chiếu có thể là phiên trước
  const sectors = [...(snapshot.sectors ?? [])].sort((a, b) => Math.abs(b.netScore ?? 0) - Math.abs(a.netScore ?? 0)).slice(0, 10);
  return { path: paths.catalyst(date), md: note({
    type: "xuc-tac", date, asOf: snapshot.scannedAt, priceAsOf, evidence: EVIDENCE.DESCRIPTIVE, source: "/api/catalysts/latest", newsSource: snapshot.newsSource ?? null,
    stale: Boolean(snapshot.isStale), generator: BRAIN_GENERATOR, tags: ["vi-mo", "xuc-tac"],
  }, [
    `# Xúc tác ${date}`,
    `Lượt quét ${snapshot.scannedAt}${snapshot.isStale ? " (đã cũ — lượt quét gần nhất lỗi)" : ""}. Phân loại tin tự động, **${EVIDENCE.DESCRIPTIVE}**: chưa có kiểm định cho thấy điểm xúc tác dự báo được giá. Giá tham chiếu: ${priceAsOf ? link(sessionName(priceAsOf)) : "—"}.`,
    `## Ngành có điểm xúc tác lớn nhất\n${table(["Ngành (tên theo nguồn tin, không dấu)", "Điểm ròng", "Số mã"], sectors.map((s) => [s.sector, vnNum(s.netScore, 1), s.tickerCount ?? "—"]))}`,
    (snapshot.upcomingEvents ?? []).length ? `## Sự kiện sắp tới\n${snapshot.upcomingEvents.slice(0, 10).map((e) => `- ${ddmmyyyy(String(e.executionDate ?? "").slice(0, 10))} · ${e.title} (${CAT_DIR_VI[e.direction] ?? e.direction ?? "—"}, ${e.category ?? "—"})`).join("\n")}` : null,
    (snapshot.upMovers ?? []).length ? `## Mã có tin có lợi nổi bật\n${snapshot.upMovers.slice(0, 8).map((m) => `- ${link(m.ticker)} — ${m.label}`).join("\n")}` : null,
    (snapshot.downMovers ?? []).length ? `## Mã có tin bất lợi nổi bật\n${snapshot.downMovers.slice(0, 8).map((m) => `- ${link(m.ticker)} — ${m.label}`).join("\n")}` : null,
  ]) };
}

/** 40-So/Elite HL.md — sổ theo dõi tiến của danh mục HL (mẫu nhỏ → THĂM DÒ). */
export function hlLedgerNote(decision) {
  const h = decision?.ledgerSummary?.horizons ?? null;
  if (!h) return null;
  const rows = Object.entries(h).map(([k, v]) => [`T+${k}`, v.n ?? 0, vnPct(v.meanExcess, 2, true), vnPct(v.hitRate, 1), vnPct(v.meanPortfolioNet, 2, true)]);
  return { path: paths.ledger("Elite HL"), md: note({
    type: "so", ledger: "Elite HL", asOf: decision.date, evidence: EVIDENCE.EXPLORATORY, source: "/api/elite/decision", engine: decision.version ?? null, generator: BRAIN_GENERATOR, tags: ["so"],
  }, [
    `# Elite HL`,
    `Sổ theo dõi tiến của danh mục Elite HL tới ${link(sessionName(decision.date))}. Nhãn **${EVIDENCE.EXPLORATORY}**: quy tắc chọn do chủ dự án đặt, mẫu còn nhỏ, chưa có kiểm định đạt — không dùng làm bằng chứng lợi thế.`,
    table(["Kỳ hạn", "Số lần chấm", "Vượt VN-Index TB", "Tỷ lệ thắng", "Danh mục sau phí TB"], rows),
  ]) };
}

/** 40-So/WISH-r1.md — sổ điều ước (tiến) + hồi cứu WISH-r1h, đúng nhãn của sổ. */
export function wishLedgerNote(doc) {
  if (!doc?.summary) return null;
  const s = doc.summary, sc = doc.schedule ?? null, rt = doc.retro ?? null;
  const ev = s.verdict === "ĐẠT" ? EVIDENCE.PASS : s.verdict === "KHÔNG ĐẠT" ? EVIDENCE.FAIL : EVIDENCE.EXPLORATORY;
  const hz = (sum, perHorizon) => Object.entries(sum.horizons ?? {}).filter(([, h]) => (perHorizon ? h.show : sum.show)).map(([k, h]) => `- T+${k}: n=${h.n}, sau phí ${vnPct(h.meanExcessNet, 2, true)} so với VN-Index, t (cụm phiên) ${vnNum(h.tCluster, 2)}; so với rổ vùng mua ${vnPct(h.vsBaseline?.meanDiff, 2, true)}.`).join("\n");
  return { path: paths.ledger("WISH-r1"), md: note({
    type: "so", ledger: "WISH-r1", asOf: doc.updatedAt ?? null, verdict: s.verdict, evidence: ev, source: "/api/genie/ledger", generator: BRAIN_GENERATOR, tags: ["so", "than-den"],
  }, [
    `# WISH-r1`,
    `Sổ điều ước AI Thần đèn (prereg 10/12/2026, docs/than-den/03). ${s.labelVi}`,
    hz(s, false) || null,
    sc ? `## Lịch dự kiến (ước tính)\n- Đủ ${sc.show.need} mẫu T+20 khoảng ${ddmmyyyy(sc.show.scoredOn)}; đủ ${sc.verdict.need} mẫu (phán quyết) khoảng ${ddmmyyyy(sc.verdict.scoredOn)}. ${sc.noteVi}` : null,
    rt ? `## Hồi cứu WISH-r1h (${EVIDENCE.RETRO} — không dùng cho phán quyết)\n${rt.summary.labelVi}\n${hz(rt.summary, true)}` : null,
    `Phương pháp: ${s.methodVi}`,
  ]) };
}
