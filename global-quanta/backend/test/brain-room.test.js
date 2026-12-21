// Bộ não Obsidian T-077 (FEATURE_BRAIN_ROOM): Phòng họp AI vào kho — 50-Phong-hop từ vòng nền, 40-So/ARL-v1 từ sổ phán quyết.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { BRAIN_ROOT } from "../src/market/brain/md.js";
import { createVault } from "../src/market/brain/vault.js";
import { fullPath } from "../src/market/brain/notes.js";
import { createScribe } from "../src/market/brain/scribe.js";
import { createLibrarian } from "../src/market/brain/librarian.js";
import { roomNote, arlLedgerNote, roomPath } from "../src/market/brain/roomNotes.js";
import { summarize, ledgerEntry, scoreEntries } from "../src/market/elite/aiRoomLedger.js";

const FX = JSON.parse(fs.readFileSync(new URL("./fixtures/genie-prod-2026-12-10.json", import.meta.url), "utf8"));
const clone = (x) => JSON.parse(JSON.stringify(x));

const claim = (side, text, validation, extra = {}) => ({ id: `${side}-${text.length}`, side, text, validation, classification: "ENGINE_OUTPUT", uncertainty: "MEDIUM", refs: ["elite.hl.rank", "pa.trend"], invalidation: null, ...extra });
const record = (session = "2026-12-18") => ({
  session, publication: `${session}|v|b|p`, state: "READY", lanes: { BULL: "gemini", BEAR: "gemini", JUDGE: "claude" },
  projection: { snap: { snapshotId: "snap-12345678", funnel: { membership: { state: "CORE", rank: 2 } } } },
  roles: {
    BULL: { claims: [claim("BULL", "Giá đóng cửa trên MA20 ba phiên liên tiếp.", "REFS_MATCHED", { invalidation: "Đóng cửa dưới MA20." }), claim("BULL", "Hạng HL 2.", "REFS_MATCHED")] },
    BEAR: { claims: [claim("BEAR", "Thanh khoản giảm so với trung bình.", "REFS_MATCHED"), claim("BEAR", "BỊA: lợi nhuận quý tăng 300%.", "UNSUPPORTED")] },
    JUDGE: { claims: [claim("JUDGE", "Phe mua có nhiều luận điểm khớp ref hơn.", "STRUCTURAL_ONLY", { classification: "MODEL_INTERPRETATION" })] },
  },
});

test("Ghi chú Phòng họp: chỉ giữ lời văn luận điểm đã qua bộ kiểm; luận điểm bị loại không bao giờ vào kho; cán cân = khớp ref phe mua − phe bán", () => {
  const n = roomNote("VPL", record(), { withText: true });
  assert.equal(n.path, roomPath("2026-12-18", "VPL"));
  assert.equal(n.path, "50-Phong-hop/Phòng họp 2026-12-18 VPL.md");
  assert.match(n.md, /type: "phong-hop"/); assert.match(n.md, /evidence: "THĂM DÒ"/); assert.match(n.md, /balance: 1\n/);
  assert.match(n.md, /Giá đóng cửa trên MA20 ba phiên liên tiếp\./);
  assert.match(n.md, /Vô hiệu khi: Đóng cửa dưới MA20\./);
  assert.match(n.md, /Phe mua có nhiều luận điểm khớp ref hơn/); // STRUCTURAL_ONLY vẫn giữ
  assert.doesNotMatch(n.md, /BỊA/);
  assert.match(n.md, /1 bị bộ kiểm loại/);
  assert.match(n.md, /\[\[VPL\]\]/); assert.match(n.md, /\[\[Phiên 2026-12-18\]\]/); assert.match(n.md, /\[\[ARL-v1\]\]/);
});

test("Ghi chú Phòng họp khi đọc kho chưa cần đăng nhập: chỉ số đếm, không có lời văn AI", () => {
  const n = roomNote("VPL", record(), { withText: false });
  assert.doesNotMatch(n.md, /MA20/);
  assert.match(n.md, /2 luận điểm: 2 khớp ref/);
  assert.match(n.md, /FEATURE_BRAIN_PRIVATE/);
  assert.equal(roomNote("VPL", { session: "sai" }), null);
});

test("Sổ ARL-v1 và kết quả chấm trong ghi chú Phòng họp dựng từ đúng hàm của sổ phán quyết", () => {
  const e = ledgerEntry("VPL", record("2026-12-01"), Date.parse("2026-12-01T12:00:00Z"));
  const cal = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-08", "2026-12-09", "2026-12-10"];
  const vn = cal.map((d, i) => [d, 1000 + i]);
  const series = new Map([["VPL", cal.map((d, i) => ({ date: d, closeAdj: 100 + 2 * i }))]]);
  const [scored] = scoreEntries([e], series, vn);
  assert.ok(scored.results[5]);
  const doc = { updatedAt: "2026-12-10T10:00:00Z", summary: summarize([scored]), entries: [scored] };
  const arl = arlLedgerNote(doc);
  assert.equal(arl.path, "40-So/ARL-v1.md");
  assert.match(arl.md, /ledger: "ARL-v1"/); assert.match(arl.md, /CHƯA ĐỦ MẪU/);
  assert.match(arl.md, /\| \[\[Phòng họp 2026-12-01 VPL\]\] \|/); // không dùng bí danh trong bảng: md.table thay "|" bằng "/"
  const n = roomNote("VPL", record("2026-12-01"), { entry: scored, withText: true });
  assert.match(n.md, /## Kết quả chấm ARL-v1/); assert.match(n.md, /\| T\+5 \|/);
  assert.equal(arlLedgerNote(null), null);
});

function scribeWith(flags, getRoom) {
  const latest = { ...clone(FX.decision), freshness: undefined, date: "2026-12-10", builtAt: "2026-12-10T10:00:00Z", candidates: [] };
  const svc = { decision: async (d) => (d ? (d === "2026-12-10" ? latest : null) : latest) };
  const vault = createVault();
  const scribe = createScribe({ vault, getDecision: () => svc, getRoom, flags: () => flags, log: { warn() {} }, rules: { backfillFrom: "2026-12-10", maxBackfill: 1 } });
  return { vault, scribe };
}

test("Ghi chép: công tắc tắt → không gọi getRoom, không có 50-Phong-hop (y như main); bật → ghi Phòng họp + ARL-v1, lượt hai không ghi lại", async () => {
  let calls = 0;
  const room = async () => { calls++; return { records: [{ ticker: "VPL", record: record("2026-12-10") }, { ticker: "XXX", record: null }], ledger: { updatedAt: "x", summary: summarize([]), entries: [] } }; };
  const off = scribeWith({}, room);
  const r0 = await off.scribe.run();
  assert.equal(r0.ok, true); assert.equal(calls, 0); assert.equal(r0.rooms, undefined);
  assert.deepEqual(await off.vault.list("50-Phong-hop"), []);

  const on = scribeWith({ room: true, private: true }, room);
  const r1 = await on.scribe.run();
  assert.equal(calls, 1); assert.equal(r1.rooms, 1);
  assert.deepEqual(await on.vault.list("50-Phong-hop"), [`${BRAIN_ROOT}/50-Phong-hop/Phòng họp 2026-12-10 VPL.md`]);
  assert.match(await on.vault.read(fullPath("50-Phong-hop/Phòng họp 2026-12-10 VPL.md")), /MA20/);
  assert.ok(await on.vault.read(fullPath("40-So/ARL-v1.md")));
  const r2 = await on.scribe.run();
  assert.equal(r2.written, 0);
  // Lỗi nguồn Phòng họp không làm hỏng lượt Ghi chép.
  const bad = scribeWith({ room: true }, async () => { throw new Error("KV hỏng"); });
  assert.equal((await bad.scribe.run()).ok, true);
});

test("Thủ thư AI Thần đèn không trích 50-Phong-hop (lời văn AI không làm nguồn cho AI trả lời người dùng)", async () => {
  const vault = createVault();
  await vault.write(fullPath("50-Phong-hop/Phòng họp 2026-12-18 VPL.md"), roomNote("VPL", record(), { withText: true }).md);
  await vault.write(fullPath("10-Ma/VPL.md"), "---\ntype: \"ma\"\nticker: \"VPL\"\nasOf: \"2026-12-18\"\n---\n\n# VPL\n\n## Phiên gần nhất 18/12/2026 (THĂM DÒ)\n- Giá đóng cửa trên MA20.\n");
  const lib = createLibrarian({ getVault: () => vault });
  const r = await lib.search("VPL MA20", { tickers: ["VPL"], today: "2026-12-18" });
  assert.ok(r.hits.length >= 1);
  assert.ok(r.hits.every((h) => !h.path.startsWith("50-Phong-hop/")));
});
