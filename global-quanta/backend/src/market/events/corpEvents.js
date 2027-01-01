// LSK1 (07/11/2026) — Lịch sự kiện doanh nghiệp: chuẩn hoá sự kiện VNDirect finfo /v4/events (công khai), phát hiện đổi ngày, kiểm chéo CafeF.
// Hàm thuần (không I/O). Nhóm: DIVIDEND (tiền / cổ phiếu / thưởng / đổi ngày trả), MEETING (ĐHCĐ / chốt quyền họp / lấy ý kiến),
// CAPITAL (phát hành thêm, quyền mua, chuyển đổi, niêm yết bổ sung), STATUS (niêm yết / huỷ, cảnh báo, kiểm soát, ký quỹ, nhắc nhở).
// Ngày (theo đối chiếu dữ liệu 07/11/2026):
//   DIVIDEND: effectiveDate = GDKHQ, actualDate (hoặc expiredDate) = ngày thanh toán; ĐKCC = phiên kế tiếp sau GDKHQ (T+1, quy chế từ 2022).
//   STOCKDIV / KINDDIV: effectiveDate = GDKHQ, expiredDate = ĐKCC.
//   meetingRight: effectiveDate = GDKHQ (ĐKCC = phiên kế tiếp), actualDate / expiredDate = ngày họp. MEETING: effectiveDate = ngày họp.
//     T-278 (27/12/2026): trước ghi ngược (coi là ĐKCC, lùi 1 phiên). Đối chiếu CafeF 06/2024–12/2026: 541/545 bản ghi trùng ngày GDKHQ, 4 bản lệch 1 phiên.
//   ISSUE: effectiveDate = GDKHQ quyền mua, expiredDate = hết hạn đăng ký. CONVERT: effectiveDate = ngày chốt, actualDate = ngày chuyển đổi.
export const CE_VERSION = "CE-v2 (2026-12-27)";

export const TYPES = Object.freeze({
  DIVIDEND: { cat: "CASH", group: "DIVIDEND", label: "Cổ tức tiền" },
  STOCKDIV: { cat: "STOCK", group: "DIVIDEND", label: "Cổ tức cổ phiếu" },
  KINDDIV: { cat: "BONUS", group: "DIVIDEND", label: "Cổ phiếu thưởng" },
  ADPAYDATE: { cat: "PAY_CHANGE", group: "DIVIDEND", label: "Đổi ngày trả cổ tức" },
  MEETING: { cat: "AGM", group: "MEETING", label: "Họp ĐHCĐ" },
  meetingRight: { cat: "AGM_RECORD", group: "MEETING", label: "Chốt quyền họp ĐHCĐ" },
  POLL: { cat: "POLL", group: "MEETING", label: "Lấy ý kiến cổ đông" },
  ISSUE: { cat: "RIGHTS", group: "CAPITAL", label: "Phát hành thêm / quyền mua" },
  CONVERT: { cat: "CONVERT", group: "CAPITAL", label: "Chuyển đổi trái phiếu" },
  LISTED: { cat: "ADD_LISTING", group: "CAPITAL", label: "Niêm yết bổ sung" },
  listedHose: { cat: "LISTING", group: "STATUS", label: "Niêm yết HOSE" }, listedHnx: { cat: "LISTING", group: "STATUS", label: "Niêm yết HNX" }, listedUpcom: { cat: "LISTING", group: "STATUS", label: "Đăng ký UPCOM" },
  lastTradeHose: { cat: "LAST_TRADE", group: "STATUS", label: "Ngày giao dịch cuối" }, lastTradeHnx: { cat: "LAST_TRADE", group: "STATUS", label: "Ngày giao dịch cuối" }, lastTradeUpcom: { cat: "LAST_TRADE", group: "STATUS", label: "Ngày giao dịch cuối" },
  delistedHose: { cat: "DELIST", group: "STATUS", label: "Huỷ niêm yết" }, delistedHnx: { cat: "DELIST", group: "STATUS", label: "Huỷ niêm yết" }, delistedUpcom: { cat: "DELIST", group: "STATUS", label: "Huỷ niêm yết" },
  alert: { cat: "WARNING", group: "STATUS", label: "Diện cảnh báo" }, control: { cat: "CONTROL", group: "STATUS", label: "Diện kiểm soát" },
  halt: { cat: "HALT", group: "STATUS", label: "Kiểm soát đặc biệt / hạn chế GD" }, suspend: { cat: "HALT", group: "STATUS", label: "Tạm ngừng giao dịch" },
  noticed: { cat: "NOTICE", group: "STATUS", label: "Nhắc nhở công bố thông tin" },
  nomargin: { cat: "NO_MARGIN", group: "STATUS", label: "Không đủ điều kiện ký quỹ" }, eligibleMargin: { cat: "MARGIN_OK", group: "STATUS", label: "Đủ điều kiện ký quỹ trở lại" },
});

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const d10 = (x) => { const s = String(x ?? "").slice(0, 10); return ISO.test(s) ? s : null; };
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** Phiên giao dịch kế tiếp / liền trước. isTradingDay(iso) -> boolean. */
export function shiftSession(d, dir, isTradingDay) { let x = d; for (let i = 0; i < 20; i++) { x = addDays(x, dir); if (isTradingDay(x)) return x; } return null; }
const defaultTrading = (d) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());

/** Một bản ghi VNDirect -> sự kiện chuẩn hoá, hoặc null (loại không theo dõi / thiếu ngày). */
export function normalize(raw, isTradingDay = defaultTrading) {
  const spec = TYPES[raw?.type]; if (!spec) return null;
  const eff = d10(raw.effectiveDate); if (!eff) return null;
  const exp = d10(raw.expiredDate), act = d10(raw.actualDate);
  const e = { id: String(raw.id ?? `${raw.code}|${raw.type}|${eff}`), t: String(raw.code), type: raw.type, cat: spec.cat, group: spec.group, label: spec.label,
    title: String(raw.note ?? "").trim() || spec.label, disclosed: d10(raw.disclosureDate), date: eff,
    ex: null, record: null, pay: null, meeting: null, end: null, cash: null, ratio: null, period: raw.divPeriod ?? null, year: raw.divYear ?? null,
    changed: raw.prevDate && d10(raw.prevDate) !== eff ? d10(raw.prevDate) : null };
  const n = (x) => (Number.isFinite(Number(x)) && Number(x) > 0 ? Number(x) : null);
  switch (spec.cat) {
    case "CASH": e.ex = eff; e.record = shiftSession(eff, 1, isTradingDay); e.pay = act ?? exp; e.cash = n(raw.dividend); e.ratio = n(raw.ratio); break;
    case "STOCK": case "BONUS": e.ex = eff; e.record = exp ?? shiftSession(eff, 1, isTradingDay); e.ratio = n(raw.ratio); break;
    case "PAY_CHANGE": e.pay = act ?? exp; e.cash = n(raw.dividend); break;
    case "AGM_RECORD": e.ex = eff; e.record = shiftSession(eff, 1, isTradingDay); e.meeting = act ?? exp; break;
    case "AGM": e.meeting = eff; break;
    case "RIGHTS": e.ex = eff; e.end = exp; e.ratio = n(raw.ratio); break;
    case "CONVERT": e.record = eff; e.end = act ?? exp; break;
    default: e.end = exp; break;
  }
  return e;
}

/** Ngày trọng tâm để xếp lịch: GDKHQ nếu có, rồi ngày họp, rồi ngày hiệu lực. */
export const keyDate = (e) => e.ex ?? e.meeting ?? e.date;

const FIELDS = ["date", "ex", "record", "pay", "meeting", "end", "cash", "ratio", "title"];
/** Sự kiện đáng ghi "mới công bố": công bố trong 30 ngày, hoặc ngày trọng tâm chưa tới. Lịch sử cũ vừa xuất hiện trên nguồn thì không phải tin mới. */
export const isFreshEvent = (e, at) => (e.disclosed != null && e.disclosed >= addDays(at.slice(0, 10), -30)) || keyDate(e) >= at.slice(0, 10);
/**
 * So hai lần nạp (Map id -> sự kiện): sự kiện mới công bố + trường đổi giá trị.
 * T-278: known / current = tập mã đã theo dõi ở lần trước / lần này. Mã vừa vào danh mục không sinh "mới công bố", mã rời danh mục không sinh "không còn trên nguồn".
 */
export function diffEvents(prev, next, at, { known = null, current = null } = {}) {
  const out = [];
  if (!prev) return out;
  for (const [id, e] of next) {
    const p = prev.get(id);
    if (known && !known.has(e.t)) continue;
    if (!p) { if (isFreshEvent(e, at)) out.push({ at, kind: "NEW", id, t: e.t, cat: e.cat, label: e.label, date: keyDate(e), title: e.title }); continue; }
    for (const f of FIELDS) if ((p[f] ?? null) !== (e[f] ?? null)) out.push({ at, kind: "CHANGED", id, t: e.t, cat: e.cat, label: e.label, field: f, from: p[f] ?? null, to: e[f] ?? null, date: keyDate(e), title: e.title });
  }
  for (const [id, p] of prev) if (!next.has(id) && (!current || current.has(p.t)) && keyDate(p) >= at.slice(0, 10)) out.push({ at, kind: "REMOVED", id, t: p.t, cat: p.cat, label: p.label, date: keyDate(p), title: p.title });
  return out;
}

/** T-278: chuyển kho CE-v1 đã lưu sang CE-v2 khi đọc — đảo lại ngày chốt quyền họp và bỏ mục nhật ký là lịch sử của mã mới vào / mã đã rời danh mục. */
export function migrateDoc(doc, isTradingDay = defaultTrading) {
  if (!doc || doc.version === CE_VERSION) return doc;
  const events = doc.events.map((e) => (e.cat === "AGM_RECORD" ? { ...e, ex: e.date, record: shiftSession(e.date, 1, isTradingDay) } : e));
  const byId = new Map(events.map((e) => [e.id, e])), tickers = new Set(events.map((e) => e.t));
  const changes = (doc.changes ?? []).filter((c) => (c.kind === "NEW" ? byId.has(c.id) && isFreshEvent(byId.get(c.id), c.at) : c.kind === "REMOVED" ? tickers.has(c.t) : true));
  return { ...doc, version: CE_VERSION, events, changes };
}

const strip = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
/** Ngày viết trong tiêu đề ("21.7.2025", "21/07/2025", "21-07-2025") -> ISO[]. */
export function datesInTitle(title) {
  const out = [];
  for (const m of String(title).matchAll(/\b(\d{1,2})[./-](\d{1,2})[./-](20\d{2})\b/g)) {
    const d = Number(m[1]), mo = Number(m[2]);
    const iso = `${m[3]}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`, t = Date.parse(`${iso}T00:00:00Z`);
    // Ngày không tồn tại (NTP 12/2026: CafeF gõ "29.2.2026") là lỗi gõ, không phải bằng chứng lệch ngày.
    if (Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === iso) out.push(iso);
  }
  return out;
}
const KIND = { CASH: /(co tuc|tra tien|bang tien)/, STOCK: /(co tuc|co phieu)/, BONUS: /(thuong|co phieu)/, AGM_RECORD: /(dai hoi|dhdcd|dhcd)/, AGM: /(dai hoi|dhdcd|dhcd)/, RIGHTS: /(quyen mua|phat hanh)/ };
const MEET = /(dai hoi|dhdcd|dhcd)/, IN_CASH = /(tien mat|bang tien|\d\s*d(ong)?\s*\/\s*cp)/, IN_SHARES = /(co phieu|\bcp thuong|thuong cp|\(ty le)/;
/** T-278: tin của quyền KHÁC cùng mã không dùng để kết luận lệch ngày (tin trả tiền cho đợt cổ phiếu; "ĐHĐCĐ thường niên" cho đợt thưởng). */
const otherRight = (cat, s) => (cat === "CASH" ? IN_SHARES.test(s) && !IN_CASH.test(s) : cat === "STOCK" ? IN_CASH.test(s) && !IN_SHARES.test(s) : cat === "BONUS" ? (IN_CASH.test(s) && !IN_SHARES.test(s)) || (MEET.test(s) && !IN_SHARES.test(s)) : false);
/** Loại sự kiện có quy tắc kiểm chéo CafeF. Loại khác (niêm yết bổ sung…) không được kiểm nên không gắn nhãn "1 nguồn". */
export const crossCheckable = (cat) => cat in KIND;
/**
 * Kiểm chéo một sự kiện với tin doanh nghiệp CafeF ([[ngày, tiêu đề]]) quanh ngày công bố (−10 … +20 ngày):
 * tiêu đề cùng loại có ghi ngày GDKHQ / ĐKCC / họp trùng -> "CONFIRMED_2"; ghi ngày khác -> "CONFLICT" (kèm ngày CafeF); không có -> "SINGLE".
 */
export function crossCheck(e, rows) {
  const kind = KIND[e.cat]; if (!kind || !rows?.length) return { level: "SINGLE" };
  const anchor = e.disclosed ?? addDays(e.date, -14);
  const lo = addDays(anchor, -10), hi = addDays(anchor, 20);
  const want = new Set([e.ex, e.record, e.meeting, e.date].filter(Boolean));
  let conflict = null, announced = null;
  for (const [d, title] of rows) {
    if (d < lo || d > hi) continue;
    const s = strip(title);
    if (!kind.test(s) || otherRight(e.cat, s)) continue;
    // Tin "ngày GDKHQ / ĐKCC tham dự ĐHĐCĐ" thuộc sự kiện chốt quyền họp (AGM_RECORD), không phải ngày họp: bỏ qua cho sự kiện họp.
    if (e.cat === "AGM" && /(gdkhq|dkcc|chot|dang ky cuoi cung)/.test(s)) continue;
    // Ngày trong tiêu đề đã qua hơn 30 ngày trước ngày đăng = gõ sai năm (QNS 07/01/2026 ghi "13.01.2025"): bỏ, không coi là lệch.
    const ds = datesInTitle(title).filter((x) => x >= anchor.slice(0, 4) && x >= addDays(d, -30));
    // Tin công bố của chính doanh nghiệp ("MÃ: …") cùng loại, sát ngày công bố, không ghi ngày -> xác nhận sự kiện có thật (chưa xác nhận ngày).
    if (!ds.length) { if (/^[A-Z0-9]{3,5}\s*:/.test(String(title).trim()) && d >= addDays(anchor, -3) && d <= addDays(anchor, 10) && /(co tuc|dkcc|chot|dai hoi|dhdcd|phat hanh|quyen)/.test(s)) announced ??= { date: d, title }; continue; }
    if (!/(gdkhq|dkcc|chot|ngay dang ky|ngay giao dich khong huong quyen|hop|to chuc)/.test(s)) continue;
    if (ds.some((x) => want.has(x))) return { level: "CONFIRMED_2", source: { date: d, title } };
    conflict ??= { date: d, title, dates: ds };
  }
  if (conflict) return { level: "CONFLICT", source: conflict };
  return announced ? { level: "ANNOUNCED_2", source: announced } : { level: "SINGLE" };
}

/** "1713.43" -> 1713,43 · "2.000" / "1,500" -> 2000 / 1500. */
const vnAmount = (s) => (/^\d{1,3}([.,]\d{3})+$/.test(s) ? Number(s.replace(/[.,]/g, "")) : Number(s.replace(",", ".")));
/**
 * T-278 — đợt quyền sắp tới CafeF đã đưa tin GDKHQ mà VNDirect chưa có (KSV 29/12/2026). Chỉ để BÁO cho người dùng: một nguồn, không đưa vào lợi suất / TO.
 * rows: [[ngày, tiêu đề]] của mã; events: sự kiện VNDirect của mã. Trùng nếu VNDirect có đợt cổ tức / quyền mua có GDKHQ trong ±5 ngày.
 */
export function cafefOnlyDividends(t, rows, events, today) {
  const out = new Map(), horizon = addDays(today, 120), since = addDays(today, -60);
  for (const [d, title] of rows ?? []) {
    if (d < since || d > today) continue;
    const s = strip(title);
    if (!s.startsWith(`${t.toLowerCase()}:`) || !/(gdkhq|khong huong quyen)/.test(s) || !(/co tuc/.test(s) || (/thuong/.test(s) && IN_SHARES.test(s))) || (MEET.test(s) && !/co tuc/.test(s)) || /(huy |dieu chinh|dinh chinh)/.test(s)) continue;
    const ex = datesInTitle(title).find((x) => x >= today && x <= horizon); if (!ex || out.has(ex)) continue;
    if ((events ?? []).some((e) => e.ex && (e.group === "DIVIDEND" || e.cat === "RIGHTS") && Math.abs(Date.parse(e.ex) - Date.parse(ex)) <= 5 * 864e5)) continue;
    const m = /(\d[\d.,]*)\s*d(?:ong)?\s*\/\s*cp/.exec(s), cash = m ? vnAmount(m[1]) : null;
    out.set(ex, { t, ex, cash: Number.isFinite(cash) && cash > 0 ? cash : null, reported: d, title: String(title).trim() });
  }
  return [...out.values()].sort((a, b) => a.ex.localeCompare(b.ex));
}

/**
 * LSK3 bản 1 (07/11/2026) — tin về phương án / kế hoạch cổ tức (tiêu đề tin CafeF, MÔ TẢ). KHÔNG tự tính "còn chưa trả":
 * tiêu đề thường không ghi rõ năm tài chính và lẫn đề xuất / thông qua / chốt quyền. Trả tiêu đề nguyên văn + phân loại + tỷ lệ đọc được.
 *   APPROVED: "thông qua", "ĐHCĐ … chia / trả / nâng cổ tức" · PROPOSED: "trình", "dự kiến", "kế hoạch", "đặt mục tiêu", "lên kế hoạch" ·
 *   RECORD: "chốt quyền / chốt danh sách / GDKHQ / ĐKCC" (đã có lịch — xem Lịch sự kiện).
 */
export function dividendPlanNews(rows, since) {
  const out = [];
  for (const [date, title] of rows ?? []) {
    if (since && date < since) continue;
    const s = strip(title);
    if (!/co tuc/.test(s)) continue;
    // % phải đứng sau "cổ tức" (≤ 45 ký tự) và không phải "% lợi nhuận" (tỷ lệ chi trả trên lợi nhuận, không phải % mệnh giá)
    const pct = /co tuc[^%]{0,45}?(\d{1,3}(?:[.,]\d+)?)\s*%(?!\s*(?:loi nhuan|lnst))/.exec(s), dps = /(\d{1,3}(?:\.\d{3})*|\d+)\s*d(?:ong)?\s*\/\s*cp/.exec(s);
    if (!pct && !dps && !/khong chia co tuc/.test(s)) continue;
    const status = /(chot quyen|chot danh sach|gdkhq|dkcc|ngay dang ky)/.test(s) ? "RECORD"
      : /(thong qua|nang ty le|nang co tuc|tang co tuc|(dhcd|dhdcd)[^,]*:)/.test(s) && !/(trinh|du kien)/.test(s) ? "APPROVED"
      : /(trinh|du kien|ke hoach|muc tieu|len ke hoach|dat ke hoach)/.test(s) ? "PROPOSED" : "OTHER";
    const kind = /(co phieu|cp thuong|thuong co phieu)/.test(s) && !/(tien mat|bang tien)/.test(s) ? "STOCK" : /(tien mat|bang tien)/.test(s) ? "CASH" : "UNSPECIFIED";
    const yr = /nam\s*(20\d{2})/.exec(s);
    out.push({ date, title: String(title).trim(), status, kind, pct: pct ? Number(pct[1].replace(",", ".")) : null, dps: dps ? Number(dps[1].replace(/\./g, "")) : null, none: /khong chia co tuc/.test(s), yearInTitle: yr ? Number(yr[1]) : null });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * T-314 — đọc MỌI quyền trong một tiêu đề GDKHQ của CafeF ("VSC: 5.1.2027, ngày GDKHQ nhận cổ tức bằng cp (tỷ lệ 20:1), bán ưu đãi (tỷ lệ 2:1)").
 * Trả { ex, rights: [{ cat, cash, ratio, price }] }; ratio = % cổ phiếu thêm. Ngày gõ sai (không tồn tại, trước ngày đăng, xa hơn 60 ngày) -> null, không đoán.
 */
export function cafefTitleRights(t, reported, title) {
  const s = strip(title).trim(), at = s.search(/gdkhq|khong huong quyen/);
  if (at < 0 || !s.startsWith(`${t.toLowerCase()}:`) || /(huy |dieu chinh|dinh chinh)/.test(s)) return null;
  const ex = datesInTitle(String(title).slice(0, at + 4))[0]; if (!ex || ex < reported || ex > addDays(reported, 60)) return null;
  const body = s.slice(at), N = "\\d+(?:[.,]\\d+)*", rights = []; let from = 0;
  for (const m of body.matchAll(new RegExp(`(?:ty le\\s*|\\(\\s*)(${N})\\s*:\\s*(${N})|ty le\\s*(${N})\\s*%|(${N})\\s*d(?:ong)?\\s*/?\\s*cp`, "g"))) {
    const seg = body.slice(from, m.index); from = m.index + m[0].length;
    if (m[4]) {
      const v = vnAmount(m[4]); if (!(v > 0)) continue;
      if (/gia\s*\(?\s*$/.test(seg)) { const r = rights.findLast((x) => x.cat === "RIGHTS"); if (r) r.price = v; } else if (/co tuc|tien/.test(seg) || rights.length) rights.push({ cat: "CASH", cash: v, ratio: null, price: null });
      continue;
    }
    const a = m[1] ? vnAmount(m[1]) : 100, b = vnAmount(m[2] ?? m[3]), ratio = Math.round((b / a) * 1e6) / 1e4; if (!(ratio > 0 && ratio <= 500)) continue;
    rights.push({ cat: /co tuc/.test(seg) ? "STOCK" : /(thuong|tang)/.test(seg) ? "BONUS" : /(uu dai|quyen mua|chao ban|phat hanh|mua cp)/.test(seg) ? "RIGHTS" : "STOCK", cash: null, ratio, price: null });
  }
  return rights.length ? { ex, rights } : null;
}
const KLASS = { CASH: "CASH", STOCK: "SHARE", BONUS: "SHARE", RIGHTS: "RIGHTS" };
/**
 * T-314 — quyền CafeF đã đưa tin mà nguồn chính (VNDirect) chưa có, xét THEO TỪNG LOẠI quyền: VSC 05/01/2027 có cổ tức cổ phiếu nhưng thiếu quyền mua.
 * Nguồn chính có quyền cùng loại trong ±5 ngày ở ngày khác thì là việc của `crossCheck` (lệch ngày), không báo thiếu. Một nguồn: chỉ để báo, không tính hạn mua.
 */
export function cafefMissingRights(t, rows, events, today, isTradingDay = defaultTrading) {
  const out = new Map(), since = addDays(today, -60);
  for (const [reported, title] of [...(rows ?? [])].sort((a, b) => (a[0] < b[0] ? 1 : -1))) {
    if (reported < since || reported > today) continue;
    const p = cafefTitleRights(t, reported, title); if (!p || p.ex < addDays(today, -30) || !isTradingDay(p.ex)) continue;
    for (const k of ["CASH", "SHARE", "RIGHTS"]) {
      const mine = p.rights.filter((r) => KLASS[r.cat] === k), near = (events ?? []).filter((e) => e.ex && KLASS[e.cat] === k && Math.abs(Date.parse(e.ex) - Date.parse(p.ex)) <= 5 * 864e5);
      if (near.length && (k !== "SHARE" || near.length >= mine.length || near.some((e) => e.ex !== p.ex))) continue;
      const left = near.length ? mine.filter((r) => !near.some((e) => e.ratio && Math.abs(e.ratio - r.ratio) < 0.5)) : mine;
      for (const r of left) { const key = `${p.ex}|${r.cat}|${r.ratio ?? ""}`; if (!out.has(key)) out.set(key, { t, ex: p.ex, ...r, reported, title: String(title).trim() }); }
    }
  }
  return [...out.values()].sort((a, b) => a.ex.localeCompare(b.ex));
}
