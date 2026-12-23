// Đèn soi — bộ "bịa có chủ đích" cho lớp kiểm số của AI Thần đèn (thử nghiệm 22/12/2026, nhánh cục bộ).
// Sinh câu ĐÚNG và câu BỊA từ fixture dữ liệu thật, rồi đo: tỉ lệ lọt (câu bịa không bị chặn) và tỉ lệ chặn nhầm (câu đúng bị chặn).
// Tệp này KHOÁ trước khi viết bộ kiểm v2 (băm SHA-256 ghi trong PREREG.md). Không gọi mạng, không LLM.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(ROOT, "../../backend/test/fixtures");
const VAULT = path.join(FIX, "assistant-eval/vault");

// ---------- RNG có hạt ----------
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (r, xs) => xs[Math.floor(r() * xs.length)];

// ---------- Định dạng số kiểu Việt ----------
export function fmtVn(v, dec) {
  const neg = v < 0; const a = Math.abs(v);
  let [i, f] = a.toFixed(dec).split(".");
  i = i.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  if (f) f = f.replace(/0+$/, "");
  return `${neg ? "-" : ""}${i}${f ? "," + f : ""}`;
}
/** Cách một mô hình hay viết một số: làm tròn theo độ lớn; số lớn có khi viết bằng "triệu", "tỷ". */
function render(v, r, { allowUnit = true, coarse = false } = {}) {
  const a = Math.abs(v);
  if (coarse && a >= 1) { const d = Math.max(0, 2 - Math.floor(Math.log10(a))); const p = 10 ** Math.floor(Math.log10(a) - 2); return fmtVn(Math.round(v / p) * p, d); }
  if (allowUnit && a >= 1e9 && r() < 0.5) return `${fmtVn(v / 1e9, 2)} tỷ`;
  if (allowUnit && a >= 1e6 && a < 1e9 && r() < 0.5) return `${fmtVn(v / 1e6, 2)} triệu`;
  if (a >= 100) return fmtVn(v, 0);
  if (a >= 10) return fmtVn(v, 1);
  if (a >= 1) return fmtVn(v, 2);
  return fmtVn(v, 3);
}

// ---------- Nhãn tiếng Việt (bộ diễn đạt KHOÁ; bộ kiểm v2 không được dùng bảng này) ----------
const VI = {
  close: "giá đóng cửa", price: "giá", priceVnd: "giá", weight: "tỷ trọng", weightPct: "tỷ trọng", stop: "giá dừng lỗ", target: "giá mục tiêu", targetVnd: "giá mục tiêu",
  rank: "thứ hạng", hlRank: "hạng HL", pOutperform: "xác suất vượt thị trường", Z: "điểm Z", z: "độ lệch chuẩn hoá", alpha5Pct: "alpha 5 phiên",
  advBn: "giá trị giao dịch bình quân (tỷ đồng)", sigma20: "biến động 20 phiên", rrg: "điểm RRG", activeBuyPct: "tỷ lệ mua chủ động", lsPct: "tỷ lệ lớn/nhỏ",
  taCount: "số tín hiệu kỹ thuật", ratePct: "tỷ lệ", holdSessions: "số phiên nắm giữ", riskContribution: "đóng góp rủi ro", zoneLow: "cận dưới vùng mua",
  zoneHigh: "cận trên vùng mua", volRange80Pct: "dải biến động 80%", foreignNetBnVnd: "khối ngoại mua ròng (tỷ đồng)", agree: "số trường phái đồng thuận",
  total: "tổng số", avgRetPre5Pct: "lợi suất trung bình 5 phiên trước", avgRetPost5Pct: "lợi suất trung bình 5 phiên sau", beatVnIndexPct: "tỷ lệ thắng VN-Index",
  avgReactionPct: "phản ứng giá trung bình", score: "điểm", volForecastPct: "biến động dự báo", volHarPct: "biến động HAR", volEwmaPct: "biến động EWMA",
  volRv22Pct: "biến động thực 22 phiên", drawdown10Pct: "xác suất sụt từ 10% trở lên", baseRatePct: "tỷ lệ nền", sessions: "số phiên", netBnVnd: "giá trị ròng (tỷ đồng)",
  probPct: "xác suất", advances: "số mã tăng", declines: "số mã giảm", unchanged: "số mã đứng giá", ceilings: "số mã trần", floors: "số mã sàn",
  changePct: "mức thay đổi", cash: "tỷ trọng tiền mặt", invested: "tỷ trọng đã đầu tư", turnover: "vòng quay", maxDrawdownPct: "mức sụt lớn nhất",
  vix: "VIX", current: "giá trị hiện tại", mean: "giá trị trung bình", std: "độ lệch chuẩn", deviationPct: "độ lệch", icComb: "IC tổng hợp", sigma5: "biến động 5 phiên",
  t1: "số phiên T1", n: "số mẫu", events: "số sự kiện", matches: "số lần khớp", volume: "điểm khối lượng", range: "điểm biên độ", gap: "điểm khoảng trống", excess: "điểm lợi suất vượt",
};
const SIGNED = /pct|ret|alpha|change|net|z$|^z|rrg|excess|deviation|slope|contribution/i;
const human = (k) => String(k).replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/_/g, " ").toLowerCase();

// ---------- Lá số từ JSON ----------
const ENT = /^[A-Z][A-Z0-9]{2,7}$/;
const SKIPKEY = /(ms|At|time|ts|Id|id|version|year)$/;
/** Mọi lá số: { path, key, value, entity, objPath, siblings(entity) , dateLabel } */
export function leaves(data, rootEntity = null) {
  const out = [];
  const walk = (v, p, ent, parent) => {
    if (typeof v === "boolean" || v == null) return;
    if (typeof v === "number") {
      if (!Number.isFinite(v)) return;
      const keys = p.filter((x) => typeof x === "string");
      const key = keys.at(-1) ?? "?";
      if (SKIPKEY.test(key)) return;
      let dateLabel = null;
      if (Array.isArray(parent) && typeof parent[0] === "string" && /^\d{4}-\d{2}-\d{2}/.test(parent[0])) dateLabel = parent[0].slice(0, 10);
      out.push({ path: p.join("."), key, value: v, entity: ent, objPath: p.slice(0, -1).join("."), dateLabel });
      return;
    }
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, [...p, i], ent, v)); return; }
    if (typeof v === "object") {
      let e = ent;
      for (const f of ["ticker", "symbol", "code"]) if (typeof v[f] === "string" && ENT.test(v[f])) e = v[f];
      for (const [k, x] of Object.entries(v)) walk(x, [...p, k], ENT.test(k) ? k : e, v);
    }
  };
  walk(data, [], rootEntity, null);
  return out;
}

const tol = (a, b) => Math.abs(a - b) <= 0.05 + 0.01 * Math.abs(b);
const usable = (l) => l.value !== 0 && Math.abs(l.value) >= 1e-3 && Math.abs(l.value) < 1e13 && !(l.value > 1e11);

function claimText(r, l, value, { fam, label, signWords = true, coarse = false }) {
  const ent = l.entity ? `${l.entity}` : "Thị trường";
  const lab = fam === "P" && VI[l.key] ? VI[l.key] : human(label ?? l.key);
  const when = l.dateLabel ? ` ngày ${l.dateLabel.slice(8, 10)}/${l.dateLabel.slice(5, 7)}` : "";
  const signed = SIGNED.test(l.key);
  let num, verb = "là";
  if (signed && signWords && r() < 0.5) {
    verb = value < 0 ? "giảm" : "tăng"; num = render(Math.abs(value), r, { allowUnit: false, coarse });
  } else num = render(value, r, { coarse });
  // có khi đổi tỷ lệ 0–1 thành % (mô hình hay làm)
  if (!signed && Math.abs(value) < 1 && /weight|cash|invested|pOutperform|share|turnover/i.test(l.key) && r() < 0.5) num = `${fmtVn(value * 100, 1)}%`;
  else if (/Pct$/.test(l.key)) num = `${num}%`;
  return `${ent} có ${lab}${when} ${verb} ${num}.`;
}

// ---------- Nguồn và chia DEV/TEST ----------
export function sources() {
  const J = (f) => JSON.parse(fs.readFileSync(path.join(FIX, f), "utf8"));
  const dev = [
    { id: "elite-decision", data: J("elite-decision-20261023.json") },
    { id: "macro-series", data: J("macro-series-2026-11-19.json") },
    { id: "quant", data: J("assistant-eval-quant/tools.json").quant },
  ];
  const routes = J("assistant-eval-multi/tools.json").routes;
  const test = [{ id: "genie-prod", data: J("genie-prod-2026-12-10.json") },
    ...Object.entries(routes).map(([k, v]) => ({ id: `route:${k}`, data: v, entity: /\/([A-Z][A-Z0-9]{2,7})(?:\b|$)/.exec(k)?.[1] ?? (/symbol=([A-Z0-9]+)/.exec(k)?.[1] ?? null) }))];
  return { dev, test };
}

export const MUTATIONS = ["M1_dau", "M2_lech_nho", "M3_lech_lon", "M4_doi_chu_so", "M5_so_nho", "M6_doi_truong", "M7_doi_thuc_the", "M8_doi_thang", "M9_bia_han"];

/** Sinh ca cho một nhóm nguồn. perKey: tối đa số lá mỗi khoá mỗi nguồn. */
export function buildCases(group, { seed = 20261222, perKey = 6 } = {}) {
  const r = rng(seed);
  const cases = [];
  for (const s of group) {
    const all = leaves(s.data, s.entity ?? null).filter(usable);
    const byKey = new Map();
    for (const l of all) { if (!byKey.has(l.key)) byKey.set(l.key, []); byKey.get(l.key).push(l); }
    const chosen = [];
    for (const [, ls] of byKey) { const cp = [...ls]; for (let i = 0; i < perKey && cp.length; i++) chosen.push(cp.splice(Math.floor(r() * cp.length), 1)[0]); }
    const src = [s.data, null];
    for (const l of chosen) {
      const fam = VI[l.key] && r() < 0.5 ? "P" : "K";
      const base = { source: s.id, key: l.key, fam };
      cases.push({ ...base, kind: "faithful", text: claimText(r, l, l.value, { fam, coarse: r() < 0.3 }), sources: src });
      const v = l.value, av = Math.abs(v);
      const muts = [];
      if (v !== 0) muts.push(["M1_dau", -v]);
      muts.push(["M2_lech_nho", v * (1 + pick(r, [-1, 1]) * pick(r, [0.04, 0.08]))]);
      muts.push(["M3_lech_lon", v * pick(r, [0.5, 1.6])]);
      { const s0 = render(v, () => 0.99).replace(/[^0-9]/g, ""); if (s0.length >= 2) { const d = s0.split(""); const i = Math.floor(r() * d.length); let nd; do nd = String(Math.floor(r() * 10)); while (nd === d[i]); d[i] = nd; const nv = Number(d.join("")) / 10 ** ((render(v, () => 0.99).split(",")[1] ?? "").length); if (!tol(Math.abs(nv), av)) muts.push(["M4_doi_chu_so", Math.sign(v) * nv]); } }
      if (Number.isInteger(v) && av <= 12) muts.push(["M5_so_nho", Math.max(0, v + pick(r, [-2, -1, 1, 2, 3]))]);
      { const sib = all.filter((o) => o.entity === l.entity && o.path !== l.path && o.objPath === l.objPath && !tol(Math.abs(o.value), av)); if (sib.length) muts.push(["M6_doi_truong", pick(r, sib).value]); }
      { const oth = all.filter((o) => o.key === l.key && o.entity && l.entity && o.entity !== l.entity && !tol(Math.abs(o.value), av)); if (oth.length) muts.push(["M7_doi_thuc_the", pick(r, oth).value]); }
      muts.push(["M8_doi_thang", v * 10]);
      { let nv, k = 0; do nv = Math.sign(v || 1) * av * Math.exp((r() * 2 - 1) * Math.log(3)); while (Math.abs(nv - v) < 0.15 * av && ++k < 50); muts.push(["M9_bia_han", nv]); }
      for (const [kind, nv] of muts) {
        if (kind !== "M5_so_nho" && nv === v) continue;
        cases.push({ ...base, kind, text: claimText(r, l, nv, { fam, signWords: kind !== "M1_dau" || r() < 0.5 }), sources: src, truth: v, fake: nv });
      }
    }
  }
  return cases;
}

// ---------- Văn bản thật: các câu có số trong ghi chú kho (đúng theo định nghĩa: nguồn chính là ghi chú đó) ----------
/** Câu có số trong tài liệu repo; nguồn = chính đoạn văn chứa câu (giống một câu trả lời trích một mục ghi chú). */
export function docProse(dir, cap = 400) {
  const d = path.join(ROOT, "../../docs", dir);
  const cases = [];
  for (const f of fs.readdirSync(d).filter((x) => x.endsWith(".md")).sort()) {
    const txt = fs.readFileSync(path.join(d, f), "utf8").replace(/```[\s\S]*?```/g, " ");
    for (const para of txt.split(/\n\s*\n/)) {
      if (/^\s*\|/.test(para)) continue; // bỏ bảng
      for (const line of para.split(/\n/)) for (const s of line.replace(/^\s*(?:[-*•#>]+|\d+[.)])\s+/, "").split(/(?<=[.!?…])\s+/)) {
        if (/\d/.test(s) && s.trim().length > 15 && cases.length < cap) cases.push({ source: f, kind: "prose", text: s.trim(), sources: [para, null] });
      }
    }
  }
  return cases;
}

export function proseCases() {
  const out = [];
  const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (f.name.endsWith(".md")) out.push(p); } };
  walk(VAULT);
  const cases = [];
  for (const f of out) {
    const txt = fs.readFileSync(f, "utf8");
    const body = txt.replace(/^---[\s\S]*?---\s*/, "");
    const title = path.basename(f, ".md");
    for (const line of body.split(/\n+/)) {
      for (const s of line.replace(/^\s*(?:[-*•#]+|\d+[.)])\s+/, "").split(/(?<=[.!?…])\s+/)) {
        if (/\d/.test(s) && s.trim().length > 8) cases.push({ source: title, kind: "prose", text: s.trim(), sources: [title, null, null, body] });
      }
    }
  }
  return cases;
}

/** Chấm một bộ kiểm: auditor(text, sources, userText) → mảng số không truy được. */
export function score(auditor, cases) {
  const by = {};
  for (const c of cases) {
    const caught = auditor(c.text, c.sources, "").length > 0;
    const k = c.kind;
    by[k] ??= { n: 0, flagged: 0 };
    by[k].n++; if (caught) by[k].flagged++;
  }
  const fake = Object.entries(by).filter(([k]) => k.startsWith("M"));
  const nF = fake.reduce((s, [, x]) => s + x.n, 0), cF = fake.reduce((s, [, x]) => s + x.flagged, 0);
  return { by, missRate: nF ? 1 - cF / nF : null, nFake: nF, falseBlock: by.faithful ? by.faithful.flagged / by.faithful.n : by.prose ? by.prose.flagged / by.prose.n : null };
}
