// Bộ não AI Thần đèn B1 (docs/than-den/04): Markdown, kho, ghi chú, tác nhân Ghi chép, route /api/brain.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import { frontmatter, vnNum, vnPct, safeNodeName, table, EVIDENCE, BRAIN_ROOT } from "../src/market/brain/md.js";
import { createVault, safeRel, brainDirFromEnv, BRAIN_STATE_FILE } from "../src/market/brain/vault.js";
import { sessionNote, tickerRowsOf, mergeHistory, tickerNote, catalystNote, wishLedgerNote, hlLedgerNote, sectorNotes, vnDay, paths, fullPath } from "../src/market/brain/notes.js";
import { createScribe } from "../src/market/brain/scribe.js";
import { createBrainRouter } from "../src/routes/brain.js";

const FX = JSON.parse(fs.readFileSync(new URL("./fixtures/genie-prod-2026-12-10.json", import.meta.url), "utf8"));
const clone = (x) => JSON.parse(JSON.stringify(x));
const dec = (extra = {}) => ({ ...clone(FX.decision), freshness: undefined, ...extra });

test("md: frontmatter luôn đặt chuỗi trong nháy (ĐẠT, ngày, dấu hai chấm, nháy, xuống dòng); số kiểu Việt", () => {
  const fm = frontmatter({ evidence: "ĐẠT", date: "2026-12-10", t: 'a: "b"\nc', n: 3, ok: true, none: null, tags: ["x"], empty: [] });
  assert.match(fm, /evidence: "ĐẠT"/); assert.match(fm, /date: "2026-12-10"/); assert.match(fm, /t: "a: \\"b\\" c"/);
  assert.match(fm, /n: 3\nok: true\nnone: null\ntags:\n {2}- "x"\nempty: \[\]/);
  assert.equal(vnNum(1234567.891, 2), "1.234.567,89"); assert.equal(vnNum(-0.5, 1), "−0,5"); assert.equal(vnNum(null), "—");
  assert.equal(vnPct(0.0482, 1), "4,8%"); assert.equal(vnPct(0.01, 2, true), "+1,00%");
  assert.equal(safeNodeName("A|B[c]/d:e"), "A B c d e");
  assert.match(table(["a"], [["x|y"]]), /\| x\/y \|/);
});

test("R23 kho: chặn đường dẫn thoát thư mục / sai đuôi; chỉ ghi khi nội dung đổi; ghi nguyên tử ra đĩa", async () => {
  for (const bad of ["../x.md", `${BRAIN_ROOT}/../x.md`, `/etc/passwd`, `${BRAIN_ROOT}/a.txt`, "Khác/a.md", `${BRAIN_ROOT}//a.md`, "_state/x.md"]) assert.equal(safeRel(bad), null, bad);
  assert.equal(safeRel(`${BRAIN_ROOT}/10-Ma/VPL.md`), `${BRAIN_ROOT}/10-Ma/VPL.md`);
  assert.equal(brainDirFromEnv({ RAILWAY_VOLUME_MOUNT_PATH: "/data/" }), "/data/brain");
  assert.equal(brainDirFromEnv({ RAILWAY_VOLUME_MOUNT_PATH: "/data", BRAIN_STORE: "off" }), null);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "brain-"));
  try {
    const v = createVault({ dir });
    assert.equal(await v.write(`${BRAIN_ROOT}/10-Ma/VPL.md`, "a"), true);
    assert.equal(await v.write(`${BRAIN_ROOT}/10-Ma/VPL.md`, "a"), false);
    await assert.rejects(v.write("../x.md", "a"));
    assert.equal(fs.readFileSync(path.join(dir, BRAIN_ROOT, "10-Ma", "VPL.md"), "utf8"), "a");
    assert.deepEqual(fs.readdirSync(path.join(dir, BRAIN_ROOT, "10-Ma")), ["VPL.md"]); // không sót tệp tạm
    const st = await createVault({ dir }).status(); // tạo lại: quét đĩa
    assert.equal(st.notes, 1); assert.equal(st.persistent, true); assert.deepEqual(st.folders, { "10-Ma": 1 });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("R27/R28 ghi chú phiên: nhãn bằng chứng; thanh trên chỉ dùng khi CÙNG phiên; HL yếu vs VIX trung tính → nêu không cùng hướng", () => {
  const same = sessionNote(dec(), { topbar: FX.topbar }).md;
  assert.match(same, /evidence: "MÔ TẢ"/); assert.match(same, /## Danh mục Elite HL \(THĂM DÒ\)/);
  assert.match(same, /không cùng hướng/); assert.match(same, /Thanh khoản tới 10:30/); assert.match(same, /thiên hướng giảm/);
  assert.match(same, /\[\[VPL\]\] — Hạng HL 2/); assert.doesNotMatch(same, /pOutperform|tin cậy/);
  const other = clone(FX.topbar); other.liquidity.data.date = "2026-12-11";
  const n2 = sessionNote(dec(), { topbar: other }).md;
  assert.match(n2, /không có bản lưu cho phiên này/); assert.doesNotMatch(n2, /VN-Index\*\*/);
  assert.match(sessionNote(dec(), { retro: true }).md, /evidence: "HỒI CỨU"/);
  assert.equal(sessionNote(dec()).path, "00-Phien/Phiên 2026-12-10.md");
});

test("R24 lịch sử mã chỉ thêm: phiên đã có không bị ghi đè; dòng hồi cứu được đánh dấu; ứng viên Elite 10 ghi rõ là hệ khác", () => {
  const rows = tickerRowsOf(dec(), { retro: true });
  const vpl = rows.find((r) => r.ticker === "VPL");
  assert.equal(vpl.role, "HL"); assert.equal(vpl.retro, true); assert.equal(vpl.pz, "BUY_ZONE");
  const { ticker, ...r1 } = vpl;
  const h = mergeHistory([], [r1]);
  const h2 = mergeHistory(h, [{ ...r1, close: 1 }, { ...r1, date: "2026-12-11", retro: false }]);
  assert.equal(h2.length, 2); assert.equal(h2[0].close, r1.close); // phiên 10/12 giữ nguyên
  const md = tickerNote("VPL", h2).md;
  assert.match(md, /Elite HL hạng 2 \(hồi cứu\)/); assert.match(md, /Đang giữ/); assert.match(md, /sessions: 2/);
  const cand = tickerNote("MST", [{ date: "2026-12-10", role: "CAND", rank: 19, close: 8100, stop: 7118, status: "full", sector: "2300" }]).md;
  assert.match(cand, /Ứng viên Elite 10, hạng Elite 19/); assert.match(cand, /Danh mục Elite 10 đã đủ chỗ/); assert.match(cand, /\[\[ICB 2300 · Xây dựng & Vật liệu\]\]/);
});

test("Ghi chú xúc tác đặt tên theo NGÀY QUÉT giờ VN, giá tham chiếu tách riêng, nhãn MÔ TẢ; sổ mang đúng nhãn của sổ", () => {
  const n = catalystNote({ scannedAt: "2026-12-10T20:00:00Z", marketData: { dataAsOf: "2026-12-10" }, sectors: [{ sector: "Ngan hang", netScore: 28.76, tickerCount: 29 }], upcomingEvents: [], upMovers: [{ ticker: "FPT", label: "tin" }] });
  assert.equal(vnDay("2026-12-10T20:00:00Z"), "2026-12-11");
  assert.equal(n.path, "30-Vi-mo/Xúc tác 2026-12-11.md"); assert.match(n.md, /priceAsOf: "2026-12-10"/); assert.match(n.md, /evidence: "MÔ TẢ"/); assert.match(n.md, /28,8/);
  assert.equal(catalystNote(null), null);
  const base = { summary: { verdict: "CHƯA ĐỦ MẪU", show: false, labelVi: "CHƯA ĐỦ MẪU — cần ≥ 30", methodVi: "m", horizons: { 20: { n: 0, show: false } } } };
  assert.match(wishLedgerNote(base).md, /evidence: "THĂM DÒ"/);
  assert.match(wishLedgerNote({ summary: { ...base.summary, verdict: "KHÔNG ĐẠT" } }).md, /evidence: "KHÔNG ĐẠT"/);
  assert.match(hlLedgerNote({ date: "2026-12-10", ledgerSummary: { horizons: { 5: { n: 7, meanExcess: 0.0189, hitRate: 0.857 } } } }).md, /evidence: "THĂM DÒ"[\s\S]*\| T\+5 \| 7 \| \+1,89% \| 85,7%/);
  assert.equal(hlLedgerNote({ date: "x" }), null);
});

test("Ghi chú ngành chỉ cho ngành có mã HL / ứng viên; góc RRG phổ biến nhất (bậc C, MÔ TẢ)", () => {
  const d = dec({ scores: [{ ticker: "VPI", sectorKey: "8600", rank: 5, Z: 1.2, rrgQuadrant: -2 }, { ticker: "VHM", sectorKey: "8600", rank: 42, Z: 0.7, rrgQuadrant: -2 }, { ticker: "XXX", sectorKey: "9500", rank: 90, Z: 0.1, rrgQuadrant: 1 }], candidates: [{ ticker: "VHM", rank: 42, sectorKey: "8600" }] });
  const ns = sectorNotes(d);
  assert.deepEqual(ns.map((n) => n.path), ["20-Nganh/ICB 8600 · Bất động sản.md"]);
  assert.match(ns[0].md, /Elite HL: \[\[VPI\]\]/); assert.match(ns[0].md, /hệ khác HL\): \[\[VHM\]\]/); assert.match(ns[0].md, /Tụt hậu/);
});

test("Ghi chép: lần đầu dựng lại lịch sử (phiên dựng muộn → HỒI CỨU), lần hai không ghi gì; trạng thái + sổ HL từ tài liệu mới nhất", async () => {
  const mk = (date, builtAt) => dec({ date, builtAt, candidates: [] });
  const docs = { "2026-12-08": mk("2026-12-08", "2026-12-09T04:00:00Z"), "2026-12-09": mk("2026-12-09", "2026-12-09T10:00:00Z"), "2026-12-10": mk("2026-12-10", "2026-12-10T10:00:00Z") };
  const latest = { ...docs["2026-12-10"], ledgerSummary: { horizons: { 5: { n: 7, meanExcess: 0.01, hitRate: 0.8 } } } };
  const svc = { decision: async (d) => (d ? docs[d] ?? null : latest) };
  const vault = createVault();
  const scribe = createScribe({ vault, getDecision: () => svc, getTopbar: async () => FX.topbar, getCatalysts: async () => null, getWishLedger: async () => null, log: { warn() {} }, rules: { backfillFrom: "2026-12-08", maxBackfill: 10 } });
  const r1 = await scribe.run();
  assert.equal(r1.ok, true); assert.deepEqual(r1.sessions, ["2026-12-08", "2026-12-09", "2026-12-10"]);
  assert.match(await vault.read(fullPath(paths.session("2026-12-08"))), /evidence: "HỒI CỨU"/);
  assert.match(await vault.read(fullPath(paths.session("2026-12-09"))), /evidence: "MÔ TẢ"/);
  assert.match(await vault.read(fullPath(paths.ticker("VPL"))), /\| \[\[Phiên 2026-12-08\]\] \| Elite HL hạng 2 \(hồi cứu\)/);
  assert.ok(await vault.read(fullPath(paths.ledger("Elite HL"))));
  const r2 = await scribe.run();
  assert.equal(r2.written, 0); assert.deepEqual(r2.sessions, []);
  const st = await scribe.status();
  assert.equal(st.state.sessions, 3); assert.equal(st.state.lastSession, "2026-12-10"); assert.ok(st.vault.notes >= 3 + 10);
  assert.ok((await vault.readJson(BRAIN_STATE_FILE)).backfilledAt);
});

test("Route /api/brain: status JSON, note trả markdown, chặn đường dẫn thoát thư mục, 404 khi thiếu", async () => {
  const vault = createVault();
  await vault.write(fullPath("10-Ma/VPL.md"), "# VPL\n");
  const app = express();
  app.use("/api/brain", createBrainRouter({ getScribe: () => ({ status: async () => ({ ok: 1 }) }), getVault: () => vault }));
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  try {
    const base = `http://127.0.0.1:${server.address().port}/api/brain`;
    assert.deepEqual(await (await fetch(`${base}/status`)).json(), { ok: 1 });
    const n = await fetch(`${base}/note?path=${encodeURIComponent("10-Ma/VPL.md")}`);
    assert.equal(n.status, 200); assert.match(n.headers.get("content-type"), /markdown/); assert.equal(await n.text(), "# VPL\n");
    assert.equal((await fetch(`${base}/note?path=${encodeURIComponent("../_state/brain-state.json")}`)).status, 400);
    assert.equal((await fetch(`${base}/note?path=${encodeURIComponent("10-Ma/XXX.md")}`)).status, 404);
    assert.deepEqual((await (await fetch(`${base}/list?prefix=10-Ma`)).json()).notes, [`${BRAIN_ROOT}/10-Ma/VPL.md`]);
  } finally { server.close(); }
});
