// Elite 10 — trung tâm quyết định (E1 2026-10-17): sổ đăng ký tín hiệu.
//   GET  /api/elite/signals          danh mục tín hiệu (tab nguồn, ý nghĩa, bậc bằng chứng ban đầu, ghi chú bằng chứng)
//   GET  /api/elite/panel[?date=]    bảng tín hiệu mã × tín hiệu của một phiên (mặc định phiên mới nhất)
//   GET  /api/elite/panel/:ticker    các tín hiệu của một mã ở phiên mới nhất
//   POST /api/elite/admin/build      dựng lại bảng phiên mới nhất (Bearer MARKET_ADMIN_TOKEN; ?force=1 ghi đè)
// E2: GET  /api/elite/evidence       bằng chứng từng tín hiệu (IC theo kỳ hạn, q BH, bậc A/B/C theo E2-prereg.md)
//     POST /api/elite/admin/evidence  cập nhật chuỗi IC + bậc (admin)
// E3: GET  /api/elite/decision        Điểm Elite + danh mục Elite 10 phiên mới nhất (?date=) — E3-prereg.md
//     GET  /api/elite/decision/:ticker điểm và đóng góp từng tín hiệu của một mã
//     GET  /api/elite/evidence-registry  A4: phán quyết kiểm định của từng lớp Elite HL (chỉ đọc, có nguồn commit)
//     GET  /api/elite/dilution/:ticker  PX0: vòng đời đợt pha loãng ≥ 10% của một mã (pha, lịch sử, độ trễ niêm yết) — mô tả
//     GET  /api/elite/px-ledger         PX-L: sổ theo dõi tiến các đợt pha loãng (THĂM DÒ)
//     GET  /api/elite/liquidity/:ticker LQ-v1: số đo thanh khoản + chuỗi GTGD 60 phiên (mô tả, không đổi danh mục)
//     GET  /api/elite/ledger          sổ theo dõi tiến của danh mục (khoá lúc dựng, chấm sau d+1+h)
//     POST /api/elite/admin/decision  dựng quyết định + chấm sổ (admin)
// E5: GET  /api/elite/tools           công cụ chat elite_* cho Claude/Gemini (Project A) — cùng hợp đồng /api/world-sectors/tools
//     POST /api/elite/tools/:name
// E7: GET  /api/elite/retro           kiểm định hồi cứu walk-forward (E7-prereg.md); POST /admin/retro chạy lại (admin)
// E6: GET  /api/elite/risk            rủi ro danh mục Elite 10 (Ledoit–Wolf, đóng góp rủi ro, VaR/CVaR, beta, ENB, căng thẳng)
import express from "express";
import { evidenceRegistry } from "../market/elite/evidenceRegistry.js";
import { isAdmin } from "./macro.js";
import { featureGate } from "../market/featureFlags.js";
import { SIGNAL_SPECS } from "../market/elite/signalRegistry.js";
import { recentStoreError, storeErrorVi } from "../market/elite/storeHealth.js";

export function createEliteRouter({ getImpact = null, getDilution = null, getProfileFa = null, getHlWatch = null, getFeatures = () => null, getPanel, getCashGate = null, getEvidence = null, getDecision = null, getChatTools = null, getRisk = null, getRetro = null, getBuyTiming = null, getEliteZones = null, getUserFilters = null, getToShadow = null, getHlLedger = null, getLeadership = null, getScannerItem = null, getEvolution = null, getProfile = null, verifyUser = null, knownSignals = new Set(), adminToken = () => process.env.MARKET_ADMIN_TOKEN || "" }) {
  const router = express.Router();
  // Không có dữ liệu: nếu kho dữ liệu vừa lỗi -> 503 kèm nguyên nhân thật; ngược lại 404 "chưa tính".
  const missing = (res, msg) => {
    const err = recentStoreError();
    return err ? res.status(503).json({ error: storeErrorVi(err), storeUnavailable: true }) : res.status(404).json({ error: msg });
  };
  const wrap = (fn) => async (req, res) => {
    try {
      await fn(req, res);
    } catch (e) {
      res.status(500).json({ error: String(e?.message ?? e).slice(0, 300) });
    }
  };

  // B1: GET /api/elite/buy-timing[?tickers=A,B]  Timeline điểm mua (Project A) qua bộ đệm Gateway, tính lại theo hôm nay.
  //     GET /api/elite/buy-timing/status          trạng thái bộ đệm (lần lấy, lỗi, lùi thử lại).
  router.get("/buy-timing", wrap(async (req, res) => {
    if (!getBuyTiming) return res.status(404).json({ error: "Chưa bật Timeline điểm mua qua Gateway." });
    const raw = typeof req.query.tickers === "string" ? req.query.tickers : "";
    const tickers = raw ? raw.split(",").map((t) => t.trim().toUpperCase()).filter((t) => /^[A-Z0-9]{3,10}$/.test(t)).slice(0, 60) : null;
    const doc = await getBuyTiming().get({ tickers });
    res.set("Cache-Control", "public, max-age=120");
    res.json(doc);
  }));
  // Elite 10 (30/10/2026): vùng mua TỐI ƯU của từng mã từ kho Cổ tức (đạt kiểm định / gần đạt / thăm dò, giữ cả vùng đã qua).
  router.get("/buy-zones", wrap(async (req, res) => {
    if (!getEliteZones) return res.status(404).json({ error: "Chưa bật vùng mua Elite qua Gateway." });
    const tickers = String(req.query.tickers ?? "").split(",").map((t) => t.trim().toUpperCase()).filter((t) => /^[A-Z][A-Z0-9]{2}$/.test(t)).slice(0, 40);
    if (!tickers.length) return res.status(400).json({ error: "Cần ?tickers=A,B" });
    const body = await getEliteZones()(tickers);
    if (!body) return res.status(503).json({ error: "Kho Cổ tức chưa có dữ liệu." });
    res.set("Cache-Control", "public, max-age=120");
    res.json(body);
  }));
  // Bộ lọc Elite theo tài khoản (30/10/2026): GET / PUT /my-filter · GET /my-portfolio (danh mục từ bộ lọc, cùng thuật toán chính thức).
  const authed = (fn) => async (req, res) => {
    try {
      if (!verifyUser || !getUserFilters) return res.status(404).json({ error: "Chưa bật bộ lọc theo tài khoản." });
      const uid = await verifyUser(req.headers.authorization);
      res.set("Cache-Control", "no-store");
      await fn(uid, req, res);
    } catch (e) {
      const code = Number(e?.statusCode ?? e?.status) || 500;
      res.status(code >= 400 && code < 600 ? code : 500).json({ error: String(e?.message ?? e).slice(0, 300) });
    }
  };
  router.get("/my-filter", authed(async (uid, req, res) => { res.json(await getUserFilters().get(uid)); }));
  router.put("/my-filter", authed(async (uid, req, res) => {
    if (JSON.stringify(req.body ?? {}).length > 20_000) return res.status(413).json({ error: "Bộ lọc quá lớn." });
    res.json(await getUserFilters().save(uid, req.body ?? {}, knownSignals));
  }));
  router.get("/my-portfolio", authed(async (uid, req, res) => {
    const saved = await getUserFilters().get(uid);
    if (!saved.filter) return res.status(404).json({ error: "Chưa lưu bộ lọc." });
    const last = saved.ledger?.entries?.[saved.ledger.entries.length - 1] ?? null;
    const r = getDecision ? await getDecision().personalPortfolio(saved.filter, last?.holdings ?? []) : null;
    if (!r) return missing(res, "Chưa có quyết định Elite 10.");
    res.json({ ...r, filter: saved.filter, active: saved.active, savedAt: saved.savedAt, ledger: saved.ledger });
  }));
  // Elite × TO Giai đoạn II: sổ ảo COMP-r1 (CORE / GUARD / SLEEVE / COMP) + DIV-IC + EX-r1 — THĂM DÒ, không đổi danh mục.
  router.get("/to-shadow", wrap(async (req, res) => {
    if (!getToShadow?.()) return res.status(404).json({ error: "Chưa bật sổ ảo Elite × Săn cổ tức." });
    res.set("Cache-Control", "public, max-age=300");
    res.json(await getToShadow().summary());
  }));
  // HL-v1: sổ theo dõi tiến của quy tắc hợp lưu đa yếu tố (THĂM DÒ, không đổi danh mục).
  router.get("/confluence/ledger", wrap(async (req, res) => {
    if (!getHlLedger?.()) return res.status(404).json({ error: "Chưa bật sổ theo dõi HL-v1." });
    res.set("Cache-Control", "public, max-age=300");
    res.json(getHlLedger().summary());
  }));
  router.get("/buy-timing/status", (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json(getBuyTiming ? getBuyTiming().status() : { enabled: false });
  });

  router.get("/signals", (req, res) => {
    res.set("Cache-Control", "public, max-age=3600");
    res.json({ signals: SIGNAL_SPECS });
  });

  router.get("/panel", wrap(async (req, res) => {
    const date = typeof req.query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : null;
    const doc = await getPanel().panel(date);
    if (!doc) return missing(res, date ? `Chưa có bảng tín hiệu phiên ${date}.` : "Chưa có bảng tín hiệu nào.");
    res.set("Cache-Control", "public, max-age=300");
    res.json(doc);
  }));

  router.get("/panel/:ticker", wrap(async (req, res) => {
    const ticker = String(req.params.ticker || "").toUpperCase();
    if (!/^[A-Z0-9]{3,10}$/.test(ticker)) return res.status(400).json({ error: "Mã không hợp lệ." });
    const doc = await getPanel().panel();
    if (!doc) return missing(res, "Chưa có bảng tín hiệu nào.");
    const row = doc.rows.find((r) => r.ticker === ticker);
    if (!row) return res.status(404).json({ error: `${ticker} không nằm trong vũ trụ Siêu quét phiên ${doc.date}.` });
    res.set("Cache-Control", "public, max-age=300");
    res.json({ date: doc.date, version: doc.version, asOf: doc.asOf, missingSources: doc.missingSources, signals: doc.signals, ...row });
  }));

  router.get("/evidence", wrap(async (req, res) => {
    const ev = getEvidence ? await getEvidence().evidence() : null;
    if (!ev) return missing(res, "Chưa có kết quả engine bằng chứng.");
    res.set("Cache-Control", "public, max-age=600");
    res.json(ev);
  }));

  const admin = (req, res, next) => (isAdmin(req, adminToken()) ? next() : res.status(401).json({ error: "Cần MARKET_ADMIN_TOKEN hợp lệ." }));
  router.post("/admin/confluence-ledger", admin, wrap(async (req, res) => {
    if (!getHlLedger?.()) return res.status(404).json({ error: "Chưa bật sổ theo dõi HL-v1." });
    res.json(await getHlLedger().tick());
  }));
  // EV-4 (27/11/2026): tiến hoá bằng chứng tab 4 — SQS, nhãn xu hướng, IC theo chế độ thị trường, đề xuất cần duyệt. Chỉ mô tả.
  router.get("/evidence-evolution", wrap(async (req, res) => {
    const doc = getEvolution ? await getEvolution().get() : null;
    if (!doc) return missing(res, "Chưa có kết quả tiến hoá bằng chứng (cần kết quả engine E2).");
    res.set("Cache-Control", "public, max-age=600");
    res.json(doc);
  }));
  router.post("/admin/evidence-evolution", admin, wrap(async (req, res) => {
    if (!getEvolution) return res.status(503).json({ error: "Chưa cấu hình tiến hoá bằng chứng." });
    const doc = await getEvolution().get({ refresh: true });
    res.json(doc ? { version: doc.version, generatedAt: doc.generatedAt, signals: doc.signals.length, proposals: doc.proposals.length, currentRegime: doc.currentRegime } : { error: "Chưa có kết quả E2." });
  }));
  router.post("/admin/evidence", admin, wrap(async (req, res) => {
    if (!getEvidence) return res.status(503).json({ error: "Engine bằng chứng chưa cấu hình." });
    const ev = await getEvidence().update({ retryEmpty: req.query.retryEmpty === "1" });
    res.json({ version: ev.version, calendarLast: ev.calendarLast, tests: ev.tests, counts: ev.counts });
  }));

  /** Cổng tiền mặt CG-r1: trạng thái phiên đã đóng mới nhất + kết quả kiểm định đăng ký trước + sổ tiến bóng. */
  router.get("/cash-gate", wrap(async (req, res) => {
    if (!getCashGate) return res.status(503).json({ error: "Chưa cấu hình Cổng tiền mặt." });
    res.set("Cache-Control", "public, max-age=600");
    res.json(await getCashGate().status());
  }));

  /** Độ phủ dữ liệu bằng chứng (R0): phát hiện khi số ngày đo tụt bất thường. */
  let coverageMemo = null;
  router.get("/coverage", wrap(async (req, res) => {
    if (!getEvidence?.().coverage) return res.status(503).json({ error: "Engine bằng chứng chưa cấu hình." });
    if (!coverageMemo || Date.now() - coverageMemo.at > 10 * 60_000) coverageMemo = { at: Date.now(), doc: await getEvidence().coverage() };
    res.set("Cache-Control", "public, max-age=600");
    res.json(coverageMemo.doc);
  }));

  router.get("/decision", wrap(async (req, res) => {
    const date = typeof req.query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : null;
    const doc = getDecision ? await getDecision().decision(date) : null;
    if (!doc) return missing(res, "Chưa có quyết định Elite 10.");
    res.set("Cache-Control", "public, max-age=300");
    // Số liệu hiển thị (ngưỡng tầng 1, chi phí sổ) + độ mới so với lịch phiên — chỉ cho phiên mới nhất mới có ý nghĩa "độ mới".
    res.json(getDecision().present ? await getDecision().present(doc, { withFreshness: !date }) : doc);
  }));

  // A4: sổ bằng chứng của từng lớp (tĩnh, có nguồn) — Tường bằng chứng của Bảng quyết định.
  router.get("/evidence-registry", (req, res) => { res.set("Cache-Control", "public, max-age=3600, s-maxage=86400"); res.json(evidenceRegistry()); });

  // D4: Tác động lên cổ phiếu (Hồ sơ 360° › Tổng hợp) — chỉ gom, dấu lấy từ sổ bằng chứng, không cộng vào Điểm Elite.
  router.get("/impact/:ticker", wrap(async (req, res) => {
    if (!getImpact) return res.status(503).json({ error: "Chưa bật." });
    const t = String(req.params.ticker ?? "").toUpperCase(); if (!/^[A-Z0-9]{3,10}$/.test(t)) return res.status(400).json({ error: "Mã không hợp lệ." });
    res.set("Cache-Control", "public, max-age=300, s-maxage=300"); res.json(await getImpact().ticker(t));
  }));

  // PX0 / PX-L: vòng đời đợt pha loãng (chỉ hiển thị; PX-r1 KHÔNG ĐẠT) và sổ theo dõi tiến.
  router.get("/px-ledger", wrap(async (req, res) => {
    if (!getDilution) return res.status(503).json({ error: "Chưa bật." });
    res.set("Cache-Control", "public, max-age=300, s-maxage=900"); res.json(await getDilution().ledger());
  }));
  router.get("/dilution/:ticker", wrap(async (req, res) => {
    if (!getDilution) return res.status(503).json({ error: "Chưa bật." });
    const t = String(req.params.ticker ?? "").toUpperCase(); if (!/^[A-Z0-9]{3,10}$/.test(t)) return res.status(400).json({ error: "Mã không hợp lệ." });
    const d = await getDilution().ticker(t); if (!d) return missing(res, "Chưa có bảng tín hiệu.");
    res.set("Cache-Control", "public, max-age=300, s-maxage=900"); res.json(d);
  }));

  // LQ-v1: số đo thanh khoản + chuỗi GTGD 60 phiên của một mã (Hồ sơ 360°) — mô tả, không đổi danh mục.
  router.get("/liquidity/:ticker", wrap(async (req, res) => {
    const ticker = String(req.params.ticker || "").toUpperCase();
    if (!/^[A-Z0-9]{3,10}$/.test(ticker)) return res.status(400).json({ error: "Mã không hợp lệ." });
    const d = getDecision?.().liquidity ? await getDecision().liquidity(ticker) : null;
    if (!d) return missing(res, "Chưa có quyết định Elite.");
    res.set("Cache-Control", "public, max-age=300, s-maxage=900"); res.json(d);
  }));

  // HS360-v3 H3 (27/11/2026): ảnh chụp Hồ sơ 360° của một mã — một lần gọi, khoá theo phiên, chỉ đọc (docs/ho-so-360-v3/04).
  router.get("/profile/:ticker", wrap(async (req, res) => {
    if (!getProfile) return res.status(503).json({ error: "Chưa bật ảnh chụp hồ sơ." });
    const t = String(req.params.ticker ?? "").toUpperCase();
    if (!/^[A-Z0-9]{3,10}$/.test(t)) return res.status(400).json({ error: "Mã không hợp lệ." });
    const doc = await getProfile().get(t);
    if (!doc) return missing(res, "Chưa có bảng tín hiệu nào.");
    if (doc.notFound) return res.status(404).json({ error: `${t} không nằm trong vũ trụ bảng tín hiệu phiên ${doc.session}.` });
    res.set("Cache-Control", "public, max-age=300");
    res.json(doc);
  }));

  router.get("/decision/:ticker", wrap(async (req, res) => {
    const ticker = String(req.params.ticker || "").toUpperCase();
    if (!/^[A-Z0-9]{3,10}$/.test(ticker)) return res.status(400).json({ error: "Mã không hợp lệ." });
    const doc0 = getDecision ? await getDecision().decision() : null;
    const doc = doc0 && getDecision().withLiquidity ? await getDecision().withLiquidity(doc0) : doc0;
    if (!doc) return missing(res, "Chưa có quyết định Elite 10.");
    const score = doc.scores.find((x) => x.ticker === ticker);
    if (!score) return res.status(404).json({ error: `${ticker} không nằm trong vũ trụ phiên ${doc.date}.` });
    res.set("Cache-Control", "public, max-age=300");
    res.json({ date: doc.date, version: doc.version, icComb: doc.icComb, weights: doc.weights, inPortfolio: doc.portfolio.some((x) => x.ticker === ticker), universe: doc.universe, ...score });
  }));

  // HL-RADAR P4 (20/11/2026): GET /api/elite/hl-history?days=10 — lịch sử gọn danh mục Elite HL theo phiên (xu hướng + tua lại).
  router.get("/hl-history", wrap(async (req, res) => {
    const h = getDecision?.().hlHistory ? await getDecision().hlHistory(req.query.days) : null;
    if (!h) return missing(res, "Chưa có lịch sử danh mục Elite HL.");
    res.set("Cache-Control", "public, max-age=300");
    res.json(h);
  }));

  router.get("/rank-history", wrap(async (req, res) => {
    const h = getDecision?.().rankHistory ? await getDecision().rankHistory(req.query.days) : null;
    if (!h?.dates.length) return missing(res, "Chưa có lịch sử quyết định Elite 10.");
    res.set("Cache-Control", "public, max-age=300");
    res.json(h);
  }));

  // PZ-v2: ảnh chụp vị trí giá của phiên (mặc định phiên mới nhất) và nhật ký chuyển trạng thái của bảng Theo dõi chờ nền.
  const ISO_DATE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
  router.get("/hl/watch", wrap(async (req, res) => {
    const d = typeof req.query.date === "string" && ISO_DATE.test(req.query.date) ? req.query.date : null;
    const s = getHlWatch ? await getHlWatch().snapshot(d) : null;
    if (!s) return missing(res, "Chưa có dữ liệu vị trí giá.");
    res.set("Cache-Control", "public, max-age=600");
    res.json(s);
  }));
  // T-294 (FEATURE_TA_TIME_ZONE): vị trí giá của một mã cho chart Kỹ thuật (chỉ đọc).
  router.get("/price-zone/:ticker", wrap(async (req, res) => {
    const off = featureGate(getFeatures(), "taTimeZone"); if (off) return res.status(off.status).json(off.body);
    const t = String(req.params.ticker ?? "").toUpperCase(); if (!/^[A-Z0-9]{3,10}$/.test(t)) return res.status(400).json({ error: "Mã không hợp lệ." });
    const d = getHlWatch ? await getHlWatch().one(t) : null; if (!d) return missing(res, "Chưa có dữ liệu vị trí giá.");
    res.set("Cache-Control", "public, max-age=300"); res.json(d);
  }));
  router.get("/hl/watch/log", wrap(async (req, res) => {
    const d = typeof req.query.date === "string" && ISO_DATE.test(req.query.date) ? req.query.date : null;
    if (!getHlWatch) return missing(res, "Chưa có dữ liệu vị trí giá.");
    res.set("Cache-Control", "public, max-age=600");
    res.json({ entries: await getHlWatch().log(d) });
  }));
  router.get("/ledger", wrap(async (req, res) => {
    const l = getDecision ? await getDecision().ledger(req.query.book === "flow" ? "flow" : null) : null;
    if (!l) return missing(res, "Sổ theo dõi chưa có bản ghi.");
    res.set("Cache-Control", "public, max-age=600");
    res.json(l);
  }));

  router.post("/admin/decision", admin, wrap(async (req, res) => {
    if (!getDecision) return res.status(503).json({ error: "Engine quyết định chưa cấu hình." });
    const d = await getDecision().build({ force: req.query.force === "1" });
    res.json({ date: d.date, icComb: d.icComb, universe: d.universe, version: d.version, portfolio: d.portfolio.map((x) => `${x.ticker} ${(x.weight * 100).toFixed(1)}%`), cash: d.hl?.cash ?? null, flowPortfolio: (d.flowPortfolio ?? []).map((x) => x.ticker), label: d.ledgerSummary?.label });
  }));

  router.get("/risk", wrap(async (req, res) => {
    const r = getRisk ? await getRisk().risk() : null;
    if (!r) return missing(res, "Chưa có danh mục Elite 10 để tính rủi ro.");
    res.set("Cache-Control", "public, max-age=600");
    res.json(r);
  }));

  router.get("/retro", wrap(async (req, res) => {
    const r = getRetro ? await getRetro().result() : null;
    if (!r) return missing(res, "Chưa chạy kiểm định hồi cứu E7.");
    res.set("Cache-Control", "public, max-age=3600");
    res.json(r);
  }));
  router.get("/retro-v3", wrap(async (req, res) => {
    const r = getRetro?.().resultV3 ? await getRetro().resultV3() : null;
    if (!r) return missing(res, "Chưa chạy kiểm định hồi cứu E7-v3.");
    res.set("Cache-Control", "public, max-age=3600");
    res.json(r);
  }));
  router.post("/admin/retro-v3", admin, wrap(async (req, res) => {
    if (!getRetro?.().runV3) return res.status(503).json({ error: "Chưa cấu hình kiểm định hồi cứu." });
    const r = await getRetro().runV3();
    res.json({ version: r.version, period: r.period, criteria: r.criteria, verdictVi: r.verdictVi, dsr: r.deflatedSharpe.dsr, pbo: r.pbo.pbo, runtimeMs: r.runtimeMs, data: r.data });
  }));
  router.post("/admin/retro", admin, wrap(async (req, res) => {
    if (!getRetro) return res.status(503).json({ error: "Chưa cấu hình kiểm định hồi cứu." });
    const r = await getRetro().run();
    res.json({ version: r.version, period: r.period, label: r.label, verdictVi: r.verdictVi, runtimeMs: r.runtimeMs, data: r.data });
  }));

  // LS-r1: điểm dẫn dắt LS-v1 — Hồ sơ 360° (khối "Sức mạnh dẫn dắt"), trạng thái, dựng bằng chứng, cổng H4 (chạy nền một lần).
  // PFA-v1 — Hồ sơ 360° · Doanh nghiệp & Sự kiện (chỉ đọc; dữ liệu khoá theo phiên E1, đổi tối đa 1 lần/ngày -> đệm CDN).
  const pfaDate = (q) => (/^d{4}-d{2}-d{2}$/.test(String(q ?? "")) ? String(q) : null);
  router.get("/profile-fa/warnings", wrap(async (req, res) => {
    if (!getProfileFa) return res.status(503).json({ error: "Chưa bật." });
    const d = await getProfileFa().warnings(pfaDate(req.query.date)); if (!d) return missing(res, "Chưa có hồ sơ của phiên này.");
    res.set("Cache-Control", "public, max-age=300, s-maxage=900"); res.json(d);
  }));
  router.get("/profile-fa/status", (req, res) => { res.set("Cache-Control", "no-store"); res.json(getProfileFa ? getProfileFa().status() : { enabled: false }); });
  router.get("/profile-fa/:ticker", wrap(async (req, res) => {
    if (!getProfileFa) return res.status(503).json({ error: "Chưa bật." });
    const t = String(req.params.ticker ?? "").toUpperCase(); if (!/^[A-Z0-9]{3,10}$/.test(t)) return res.status(400).json({ error: "Mã không hợp lệ." });
    const d = await getProfileFa().ticker(t, pfaDate(req.query.date)); if (!d) return missing(res, "Chưa có hồ sơ của phiên này.");
    res.set("Cache-Control", "public, max-age=300, s-maxage=900"); res.json(d);
  }));
  router.post("/admin/profile-fa", admin, wrap(async (req, res) => {
    if (!getProfileFa) return res.status(503).json({ error: "Chưa bật." });
    const d = await getProfileFa().build({ force: req.query.force === "1" }); res.json({ asOf: d.asOf, coverage: d.coverage, ms: d.ms, sources: d.sources });
  }));
  router.get("/leadership/status", wrap(async (req, res) => { if (!getLeadership) return res.status(503).json({ error: "Chưa bật." }); res.json(await getLeadership().status()); }));
  router.get("/leadership/:ticker", wrap(async (req, res) => {
    if (!getLeadership) return res.status(503).json({ error: "Chưa bật." });
    const t = String(req.params.ticker ?? "").toUpperCase(); if (!/^[A-Z0-9]{3,10}$/.test(t)) return res.status(400).json({ error: "Mã không hợp lệ." });
    const ev = getEvidence ? await getEvidence().evidence().catch(() => null) : null;
    const sc = getScannerItem ? await getScannerItem(t).catch(() => null) : null;
    res.json({ ...(await getLeadership().ticker(t, { evidence: ev })), scanner: sc });
  }));
  router.post("/admin/leadership/build", admin, wrap(async (req, res) => { const d = await getLeadership().build(); res.json({ version: d.version, from: d.from, to: d.to, tickers: d.tickers, ms: d.ms }); }));
  router.post("/admin/leadership/gate", admin, wrap(async (req, res) => { res.status(202).json(getLeadership().runGate()); }));

  router.get("/tools", (req, res) => {
    if (!getChatTools) return res.status(503).json({ error: "Chưa bật công cụ." });
    res.set("Cache-Control", "public, max-age=300");
    res.json(getChatTools().specs());
  });
  router.post("/tools/:name", wrap(async (req, res) => {
    if (!getChatTools) return res.status(503).json({ error: "Chưa bật công cụ." });
    res.set("Cache-Control", "no-store");
    res.json(await getChatTools().run(String(req.params.name || ""), req.body ?? {}));
  }));

  router.post("/admin/build", (req, res, next) => (isAdmin(req, adminToken()) ? next() : res.status(401).json({ error: "Cần MARKET_ADMIN_TOKEN hợp lệ." })), wrap(async (req, res) => {
    const doc = await getPanel().build({ force: req.query.force === "1" });
    res.json({ date: doc.date, universe: doc.universe, coverage: doc.coverage, missingSources: doc.missingSources, builtAt: doc.builtAt });
  }));

  return router;
}
