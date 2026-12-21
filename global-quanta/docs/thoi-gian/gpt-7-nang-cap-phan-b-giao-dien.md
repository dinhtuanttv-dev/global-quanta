<!-- T-077 · GPT (Codex CLI) · 2026-12-20 06:26 UTC -->

| Tệp | Mới/sửa | Mục đích | Hạng mục |
|---|---|---|---|
| `backend/src/market/featureFlags.js` | Sửa | Cờ Gateway độc lập, mặc định tắt | 1 |
| `backend/test/featureFlags.test.js` | Sửa | Kiểm tra cờ và hợp đồng mặc định | 1, 10 |
| `src/hooks/useMarketFeatures.ts` | Sửa | Bật v2 khi cả hai cờ đúng | 1 |
| `src/components/MainTabs/TaVnIndex/TaCommandCenterTab.tsx` | Sửa | Truyền nguồn gốc chuỗi VNINDEX hiện có | 2 |
| `src/components/MainTabs/TaVnIndex/TVChartPanel.tsx` | Sửa | Nối cờ, benchmark và điều hướng biểu đồ | 1, 2, 6 |
| `src/lib/time-center/stageTime.ts` | Sửa | Cho phép lấy toàn bộ lịch sử Stage khi được yêu cầu | 4 |
| `src/lib/time-center/historyV2.ts` | Bổ sung Phần A | Giữ các đoạn Stage và đường nhịp tham chiếu | 4, 8 |
| `src/lib/time-center/seasonTimeV2.ts` | Bổ sung Phần A | Trả quan sát tháng đã qua bộ lọc của worker | 5, 8 |
| `src/components/MainTabs/TaVnIndex/timeCenter/useTimeCenter.ts` | Sửa | Tải lười, lịch nhiều khoảng, khóa job, snapshot độc lập | 2, 6 |
| `src/components/MainTabs/TaVnIndex/timeCenter/TimeCenterPanel.tsx` | Sửa | Phân nhánh v1/v2, tái sử dụng D/G/H | 1–9 |
| `src/components/MainTabs/TaVnIndex/timeCenter/TimeV2Shared.tsx` | Mới | Định dạng, bảng, chip chất lượng, trạng thái thiếu mẫu | 3–9 |
| `src/components/MainTabs/TaVnIndex/timeCenter/TimeNav.tsx` | Mới | Thanh neo, scroll-spy, lưu trạng thái thu gọn | 9 |
| `src/components/MainTabs/TaVnIndex/timeCenter/AnswersBlock.tsx` | Mới | Tối đa sáu câu trả lời và căn cứ | 3 |
| `src/components/MainTabs/TaVnIndex/timeCenter/DurationCharts.tsx` | Mới | Histogram, dải phân vị, lịch sử nhịp và Stage | 4 |
| `src/components/MainTabs/TaVnIndex/timeCenter/SeasonHeatmap.tsx` | Mới | KTC, Wilson, BH, lưới tháng, heatmap và bảng số | 5 |
| `src/components/MainTabs/TaVnIndex/timeCenter/EventsBlockV2.tsx` | Mới | Lịch độc lập từng nguồn, điều hướng và ICS | 6 |
| `src/components/MainTabs/TaVnIndex/timeCenter/MarketTimeBlock.tsx` | Mới | Benchmark, tương quan và thời gian dưới đỉnh | 7 |
| `src/components/MainTabs/TaVnIndex/timeCenter/TimeSpace3D.tsx` | Sửa | Giữ cảnh cũ, bổ sung bộ chọn chế độ | 8 |
| `src/components/MainTabs/TaVnIndex/timeCenter/TimeSpaceLayers.tsx` | Mới | Chiếu 3D nhịp và mặt mùa vụ bằng SVG | 8 |
| `src/components/MainTabs/TaVnIndex/timeCenter/TimeCenterV2.tsx` | Mới | Bố cục tổng thể A–H | 3–9 |
| `src/components/MainTabs/TaVnIndex/timeCenter/timeCenterV2.css` | Mới | QUANTA UI, responsive, bàn phím và in | 9 |
| `tests/time-center/TimeCenterV2.test.tsx` | Mới | Hồi quy DOM, worker, nguồn, 3D, ICS và tương tác | 10 |
| `tests/time-center/marketFeaturesV2.test.tsx` | Mới | Ma trận bật/tắt cờ frontend | 1, 10 |

# T-077 · Phần B — Giao diện và tích hợp

Các đường dẫn dưới đây tính từ `global-quanta/`.

Phụ thuộc Phần A tại `docs/thoi-gian/gpt-6-nang-cap-phan-a-logic.md`. Giữ nguyên `timeCenter.worker.ts` của Phần A, bao gồm lời gọi `buildTimeCenterInWorker`.

## 1. Công tắc tính năng

```js
// FILE: global-quanta/backend/src/market/featureFlags.js

// Công tắc Gateway được đọc khi khởi động.
// Cổng 0 đã chạy trên main từ #537, mặc định bật.
// Các tính năng còn lại mặc định tắt.
// FEATURE_TIME_CENTER bật tab Thời gian.
// FEATURE_TIME_CENTER_V2 bật giao diện nâng cấp khi tab Thời gian đã bật.

export const FEATURE_ENV = Object.freeze({
  cong0: "FEATURE_CONG0",
  cycle3d: "FEATURE_CYCLE3D",
  journal: "FEATURE_JOURNAL",
  cycle3dPha: "FEATURE_CYCLE3D_PHA",
  ihs: "FEATURE_IHS",
  genieChatV2: "FEATURE_GENIE_CHAT_V2",
  genieVoice: "FEATURE_GENIE_VOICE",
  stockGroups: "FEATURE_STOCK_GROUPS",
  sectorRadar: "FEATURE_SECTOR_RADAR",
  impactV2: "FEATURE_IMPACT_V2",
  watchlistPulse: "FEATURE_WATCHLIST_PULSE",
  streamSession: "FEATURE_STREAM_SESSION",
  streamBatch: "FEATURE_STREAM_BATCH",
  universeTiers: "FEATURE_UNIVERSE_TIERS",
  pringInsight: "FEATURE_PRING_INSIGHT",
  pringLedger2: "FEATURE_PRING_LEDGER2",
  pringRegistry: "FEATURE_PRING_REGISTRY",
  taFlowCenter: "FEATURE_TA_FLOW_CENTER",
  taFlowState: "FEATURE_TA_FLOW_STATE",
  pringInsightV2: "FEATURE_PRING_INSIGHT_V2",
  insightMap: "FEATURE_INSIGHT_MAP",
  flowLedger: "FEATURE_FLOW_LEDGER",
  flowPressure: "FEATURE_FLOW_PRESSURE",
  bookRecorder: "FEATURE_BOOK_RECORDER",
  flowBand: "FEATURE_FLOW_BAND",
  timeCenter: "FEATURE_TIME_CENTER",
  timeCenterV2: "FEATURE_TIME_CENTER_V2",
});

export const FEATURE_DEFAULTS = Object.freeze({
  cong0: true,
  cycle3d: false,
  journal: false,
  cycle3dPha: false,
  ihs: false,
  genieChatV2: false,
  genieVoice: false,
  stockGroups: false,
  sectorRadar: false,
  impactV2: false,
  watchlistPulse: false,
  streamSession: false,
  streamBatch: false,
  universeTiers: false,
  pringInsight: false,
  pringLedger2: false,
  pringRegistry: false,
  taFlowCenter: false,
  taFlowState: false,
  pringInsightV2: false,
  insightMap: false,
  flowLedger: false,
  flowPressure: false,
  bookRecorder: false,
  flowBand: false,
  timeCenter: false,
  timeCenterV2: false,
});

const ON = /^(1|true|on|yes)$/i;
const OFF = /^(0|false|off|no)$/i;

const read = (v, dflt) => {
  const s = String(v ?? "").trim();
  return ON.test(s) ? true : OFF.test(s) ? false : dflt;
};

/** @returns {Record<keyof typeof FEATURE_ENV, boolean>} */
export function readFeatureFlags(env = process.env) {
  return Object.fromEntries(
    Object.entries(FEATURE_ENV).map(([key, name]) => [
      key,
      read(env[name], FEATURE_DEFAULTS[key]),
    ]),
  );
}

export const CYCLE3D_SCHOOL_NAMES = Object.freeze([
  "weinstein",
  "cong0",
  "wyckoff",
  "timeCycle",
  "elliott",
]);

/** @returns {{ schools: string[] | undefined, ignored: string[], warnMs: number, warnHeapMb: number, phaSymbols: Set<string> | undefined, phaIgnored: string[] }} */
export function readCycle3dOps(env = process.env) {
  const raw = String(env.FEATURE_CYCLE3D_SCHOOLS ?? "").trim();
  const names = raw ? raw.split(/[\s,;]+/).filter(Boolean) : [];

  const schools = names.filter(n => CYCLE3D_SCHOOL_NAMES.includes(n));
  const ignored = names.filter(n => !CYCLE3D_SCHOOL_NAMES.includes(n));

  const pos = (v, d) => {
    const x = Number(v);
    return Number.isFinite(x) && x > 0 ? x : d;
  };

  const phaRaw = String(env.FEATURE_CYCLE3D_PHA_SYMBOLS ?? "").trim();

  const phaNames = phaRaw
    ? phaRaw.split(/[\s,;]+/).filter(Boolean).map(x => x.toUpperCase())
    : [];

  const phaOk = phaNames.filter(x => /^[A-Z0-9]{2,10}$/.test(x));

  return {
    schools: schools.length ? [...new Set(schools)] : undefined,
    ignored,
    warnMs: pos(env.CYCLE3D_WARN_MS, 60_000),
    warnHeapMb: pos(env.CYCLE3D_WARN_HEAP_MB, 350),
    phaSymbols: phaOk.length ? new Set(phaOk) : undefined,
    phaIgnored: phaNames.filter(x => !/^[A-Z0-9]{2,10}$/.test(x)),
  };
}

export function phaseFollowUp({ features, cong0, cycle3d }) {
  if (features.cycle3d) {
    return {
      name: "scanPhaseStack",
      asOf: async () => {
        const a = (await cycle3d.summary())?.asOf ?? null;

        if (!features.cong0) return a;

        const b = (await cong0.summary())?.asOf ?? null;
        return a && b ? (a < b ? a : b) : null;
      },
    };
  }

  return {
    name: "scanCong0",
    asOf: async () => (await cong0.summary())?.asOf ?? null,
  };
}

export function phaseJobs({
  features,
  cong0,
  cycle3d,
  cong0Schedule,
  cycle3dSchedule,
}) {
  if (features.cycle3d) {
    return { jobs: cycle3d.jobs, schedule: cycle3dSchedule };
  }

  if (features.cong0) {
    return { jobs: cong0.jobs, schedule: cong0Schedule };
  }

  return { jobs: {}, schedule: [] };
}

const GATE_MSG = {
  cong0: "Cổng 0 đang tắt trên Gateway (FEATURE_CONG0=0).",
  cycle3d: "Cycle3D chưa bật trên Gateway (FEATURE_CYCLE3D).",
  journal: "Nhật ký chưa bật trên Gateway (FEATURE_JOURNAL).",
  ihs: "Bộ lọc Vai đầu vai ngược chưa bật trên Gateway (FEATURE_IHS).",
  stockGroups: "Nhóm cổ phiếu chưa bật trên Gateway (FEATURE_STOCK_GROUPS).",
  sectorRadar: "Radar dẫn dắt ngành chưa bật trên Gateway (FEATURE_SECTOR_RADAR).",
  impactV2: "Tác động ngành & cổ phiếu v2 chưa bật trên Gateway (FEATURE_IMPACT_V2).",
  watchlistPulse: "Số nền ngôi sao Danh mục chưa bật trên Gateway (FEATURE_WATCHLIST_PULSE).",
  pringInsight: "Pring Insight chưa bật trên Gateway (FEATURE_PRING_INSIGHT).",
  pringLedger2: "Sổ Pring PRL-v1 chưa bật trên Gateway (FEATURE_PRING_LEDGER2).",
  pringRegistry: "Registry challenger Pring chưa bật trên Gateway (FEATURE_PRING_REGISTRY).",
  taFlowCenter: "Trung tâm Dòng tiền chưa bật trên Gateway (FEATURE_TA_FLOW_CENTER).",
  taFlowState: "Trạng thái dòng tiền (FS-v1) chưa bật trên Gateway (FEATURE_TA_FLOW_STATE).",
  pringInsightV2: "Pring Insight v2 chưa bật trên Gateway (FEATURE_PRING_INSIGHT_V2).",
  insightMap: "Bản đồ mức giá chưa bật trên Gateway (FEATURE_INSIGHT_MAP).",
  flowLedger: "Sổ phiên đối soát chưa bật trên Gateway (FEATURE_FLOW_LEDGER).",
  flowPressure: "Áp lực dòng tiền chưa bật trên Gateway (FEATURE_FLOW_PRESSURE).",
  bookRecorder: "Ghi sổ lệnh theo phút chưa bật trên Gateway (FEATURE_BOOK_RECORDER).",
  flowBand: "Dải sai số tỷ lệ chủ động chưa bật trên Gateway (FEATURE_FLOW_BAND).",
  timeCenter: "Trung tâm Thời gian chưa bật trên Gateway (FEATURE_TIME_CENTER).",
  timeCenterV2: "Thời gian v2 chưa bật trên Gateway (FEATURE_TIME_CENTER_V2).",
};

export function featureGate(features, key) {
  const on = (features ?? FEATURE_DEFAULTS)[key] ?? FEATURE_DEFAULTS[key];

  return on
    ? null
    : { status: 404, body: { error: GATE_MSG[key], disabled: true } };
}
```

```js
// FILE: global-quanta/backend/test/featureFlags.test.js

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import {
  readFeatureFlags,
  FEATURE_ENV,
  FEATURE_DEFAULTS,
  readCycle3dOps,
  phaseFollowUp,
  phaseJobs,
  featureGate,
} from "../src/market/featureFlags.js";

const EXPECTED_ENV = {
  cong0: "FEATURE_CONG0",
  cycle3d: "FEATURE_CYCLE3D",
  journal: "FEATURE_JOURNAL",
  cycle3dPha: "FEATURE_CYCLE3D_PHA",
  ihs: "FEATURE_IHS",
  genieChatV2: "FEATURE_GENIE_CHAT_V2",
  genieVoice: "FEATURE_GENIE_VOICE",
  stockGroups: "FEATURE_STOCK_GROUPS",
  sectorRadar: "FEATURE_SECTOR_RADAR",
  impactV2: "FEATURE_IMPACT_V2",
  watchlistPulse: "FEATURE_WATCHLIST_PULSE",
  streamSession: "FEATURE_STREAM_SESSION",
  streamBatch: "FEATURE_STREAM_BATCH",
  universeTiers: "FEATURE_UNIVERSE_TIERS",
  pringInsight: "FEATURE_PRING_INSIGHT",
  pringLedger2: "FEATURE_PRING_LEDGER2",
  pringRegistry: "FEATURE_PRING_REGISTRY",
  taFlowCenter: "FEATURE_TA_FLOW_CENTER",
  taFlowState: "FEATURE_TA_FLOW_STATE",
  pringInsightV2: "FEATURE_PRING_INSIGHT_V2",
  insightMap: "FEATURE_INSIGHT_MAP",
  flowLedger: "FEATURE_FLOW_LEDGER",
  flowPressure: "FEATURE_FLOW_PRESSURE",
  bookRecorder: "FEATURE_BOOK_RECORDER",
  flowBand: "FEATURE_FLOW_BAND",
  timeCenter: "FEATURE_TIME_CENTER",
  timeCenterV2: "FEATURE_TIME_CENTER_V2",
};

const EXPECTED_DEFAULTS = Object.fromEntries(
  Object.keys(EXPECTED_ENV).map(key => [key, key === "cong0"]),
);

test("tên biến cố định và không trùng nhau", () => {
  assert.deepEqual(FEATURE_ENV, EXPECTED_ENV);
  assert.equal(
    new Set(Object.values(FEATURE_ENV)).size,
    Object.keys(EXPECTED_ENV).length,
  );
});

test("mặc định chỉ Cổng 0 bật", () => {
  assert.deepEqual(readFeatureFlags({}), EXPECTED_DEFAULTS);
  assert.deepEqual(FEATURE_DEFAULTS, EXPECTED_DEFAULTS);
  assert.equal(Object.isFrozen(FEATURE_DEFAULTS), true);
  assert.equal(Object.isFrozen(FEATURE_ENV), true);
});

test("FEATURE_CONG0 chỉ tắt khi có giá trị tắt rõ ràng", () => {
  for (const v of ["0", "false", "OFF", " no "]) {
    assert.equal(readFeatureFlags({ FEATURE_CONG0: v }).cong0, false);
  }

  for (const v of ["1", "true", "", "2", "abc", undefined]) {
    assert.equal(readFeatureFlags({ FEATURE_CONG0: v }).cong0, true);
  }
});

for (const [key, name] of Object.entries(EXPECTED_ENV)) {
  if (key === "cong0") continue;

  test(`${name} mặc định tắt và chỉ nhận giá trị bật hợp lệ`, () => {
    for (const v of ["1", "true", "TRUE", " on ", "yes"]) {
      assert.deepEqual(readFeatureFlags({ [name]: v }), {
        ...EXPECTED_DEFAULTS,
        [key]: true,
      });
    }

    for (const v of ["0", "", "false", "off", "no", "2", undefined]) {
      assert.equal(readFeatureFlags({ [name]: v })[key], false);
    }
  });
}

test("cờ Thời gian và cờ v2 độc lập trên Gateway", () => {
  for (const timeCenter of [false, true]) {
    for (const timeCenterV2 of [false, true]) {
      const flags = readFeatureFlags({
        FEATURE_TIME_CENTER: timeCenter ? "1" : "0",
        FEATURE_TIME_CENTER_V2: timeCenterV2 ? "1" : "0",
      });

      assert.deepEqual(flags, {
        ...EXPECTED_DEFAULTS,
        timeCenter,
        timeCenterV2,
      });
    }
  }
});

test("bật Cycle3D và tắt Cổng 0", () => {
  assert.deepEqual(
    readFeatureFlags({ FEATURE_CYCLE3D: "1", FEATURE_CONG0: "0" }),
    { ...EXPECTED_DEFAULTS, cong0: false, cycle3d: true },
  );
});

test("journal bị chặn khi tắt", () => {
  assert.equal(featureGate(readFeatureFlags({}), "journal").status, 404);
  assert.equal(featureGate(undefined, "journal").body.disabled, true);
  assert.equal(
    featureGate(readFeatureFlags({ FEATURE_JOURNAL: "1" }), "journal"),
    null,
  );
});

test("tham số vận hành Cycle3D", () => {
  assert.deepEqual(readCycle3dOps({}), {
    schools: undefined,
    ignored: [],
    warnMs: 60_000,
    warnHeapMb: 350,
    phaSymbols: undefined,
    phaIgnored: [],
  });

  const o = readCycle3dOps({
    FEATURE_CYCLE3D_SCHOOLS: "weinstein, cong0;timeCycle weinstein abc",
    CYCLE3D_WARN_MS: "90000",
    CYCLE3D_WARN_HEAP_MB: "-5",
  });

  assert.deepEqual(o.schools, ["weinstein", "cong0", "timeCycle"]);
  assert.deepEqual(o.ignored, ["abc"]);
  assert.equal(o.warnMs, 90_000);
  assert.equal(o.warnHeapMb, 350);

  assert.equal(
    readCycle3dOps({ FEATURE_CYCLE3D_SCHOOLS: "abc" }).schools,
    undefined,
  );
});

test("danh sách mã pha được chuẩn hóa và bỏ giá trị sai", () => {
  const o = readCycle3dOps({
    FEATURE_CYCLE3D_PHA_SYMBOLS: " fpt, HPG;vnm  F@T x",
  });

  assert.deepEqual([...o.phaSymbols].sort(), ["FPT", "HPG", "VNM"]);
  assert.deepEqual(o.phaIgnored, ["F@T", "X"]);

  for (const value of ["  ", "!!"]) {
    assert.equal(
      readCycle3dOps({ FEATURE_CYCLE3D_PHA_SYMBOLS: value }).phaSymbols,
      undefined,
    );
  }
});

test("bù job pha chọn đúng nguồn và ngày cũ nhất", async () => {
  const cong0 = { summary: async () => ({ asOf: "2026-12-11" }) };
  const cycle3d = { summary: async () => ({ asOf: "2026-12-10" }) };

  const main = phaseFollowUp({
    features: { cong0: true, cycle3d: false },
    cong0,
    cycle3d,
  });

  assert.equal(main.name, "scanCong0");
  assert.equal(await main.asOf(), "2026-12-11");

  const both = phaseFollowUp({
    features: { cong0: true, cycle3d: true },
    cong0,
    cycle3d,
  });

  assert.equal(both.name, "scanPhaseStack");
  assert.equal(await both.asOf(), "2026-12-10");

  const missing = phaseFollowUp({
    features: { cong0: true, cycle3d: true },
    cong0: { summary: async () => null },
    cycle3d,
  });

  assert.equal(await missing.asOf(), null);

  const only = phaseFollowUp({
    features: { cong0: false, cycle3d: true },
    cong0: { summary: async () => null },
    cycle3d,
  });

  assert.equal(await only.asOf(), "2026-12-10");
});

test("job và lịch của các lớp pha", async () => {
  const { CONG0_SCHEDULE } = await import(
    "../src/market/cong0/cong0Service.js"
  );

  const { CYCLE3D_SCHEDULE } = await import(
    "../src/market/cycle3d/cycle3dService.js"
  );

  const cong0 = { jobs: { scanCong0() {} } };
  const cycle3d = { jobs: { scanPhaseStack() {} } };

  const pick = features => phaseJobs({
    features,
    cong0,
    cycle3d,
    cong0Schedule: CONG0_SCHEDULE,
    cycle3dSchedule: CYCLE3D_SCHEDULE,
  });

  const main = pick(readFeatureFlags({}));

  assert.deepEqual(Object.keys(main.jobs), ["scanCong0"]);
  assert.deepEqual(main.schedule, [{
    name: "scanCong0",
    at: "15:50",
    tradingDayOnly: true,
  }]);

  const both = pick(readFeatureFlags({ FEATURE_CYCLE3D: "1" }));

  assert.deepEqual(Object.keys(both.jobs), ["scanPhaseStack"]);
  assert.deepEqual(both.schedule, [{
    name: "scanPhaseStack",
    at: "15:50",
    tradingDayOnly: true,
  }]);

  const off = pick(readFeatureFlags({ FEATURE_CONG0: "0" }));

  assert.deepEqual(off, { jobs: {}, schedule: [] });
});

test("chặn route theo công tắc", () => {
  assert.equal(featureGate(readFeatureFlags({}), "cong0"), null);
  assert.equal(featureGate(undefined, "cong0"), null);

  assert.deepEqual(
    featureGate(readFeatureFlags({ FEATURE_CONG0: "off" }), "cong0"),
    {
      status: 404,
      body: {
        error: "Cổng 0 đang tắt trên Gateway (FEATURE_CONG0=0).",
        disabled: true,
      },
    },
  );

  assert.equal(featureGate(readFeatureFlags({}), "cycle3d").status, 404);

  assert.equal(
    featureGate(readFeatureFlags({ FEATURE_CYCLE3D: "yes" }), "cycle3d"),
    null,
  );
});

test("runtime và routes dùng chung các hàm công tắc", () => {
  const rt = fs.readFileSync(
    new URL("../src/market/runtime.js", import.meta.url),
    "utf8",
  );

  const mk = fs.readFileSync(
    new URL("../src/routes/market.js", import.meta.url),
    "utf8",
  );

  assert.match(rt, /phaseJobs\(\{ features, cong0, cycle3d/);
  assert.match(rt, /followUps: \[phaseFollowUp\(\{ features, cong0, cycle3d \}\)[,\]]/);
  assert.match(rt, /const stockGroups = features\.stockGroups \? createGroupService\(\{ service \}\) : null;/);
  assert.match(rt, /\.\.\.\(stockGroups \? GROUPS_SCHEDULE : \[\]\)/);
  assert.match(rt, /\.\.\.\(stockGroups \? \[\{ name: "buildStockGroups"/);
  assert.match(rt, /const sectorRadar = features\.sectorRadar \? createRadarService\(\{ service \}\) : null;/);
  assert.match(rt, /afterBuild: sectorRadar \? sectorRadar\.onAlphaBuilt : null/);

  assert.equal(
    (mk.match(/gated\(res, rt, "sectorRadar"\)/g) ?? []).length,
    1,
  );

  assert.match(rt, /\.\.\.phaseSchedule/);
  assert.doesNotMatch(rt, /\.\.\.CONG0_SCHEDULE/);

  assert.equal(
    (mk.match(/gated\(res, rt, "cong0"\)/g) ?? []).length,
    2,
  );

  assert.equal(
    (mk.match(/gated\(res, rt, "cycle3d"\)/g) ?? []).length,
    2,
  );

  assert.match(mk, /router\.get\("\/features"/);
  assert.match(mk, /res\.json\(getMarketRuntime\(\)\.features/);
});

test("hai cờ AI Thần đèn độc lập trên Gateway", () => {
  assert.equal(
    readFeatureFlags({ FEATURE_GENIE_CHAT_V2: "1" }).genieVoice,
    false,
  );

  assert.equal(
    readFeatureFlags({ FEATURE_GENIE_VOICE: "1" }).genieChatV2,
    false,
  );
});
```

```ts
// FILE: global-quanta/src/hooks/useMarketFeatures.ts

import useSWR from "swr";
import { marketUrl } from "../services/marketDataClient";

export interface MarketFeatures {
  cong0: boolean;
  cycle3d: boolean;
  journal: boolean;
  ihs: boolean;
  genieChatV2: boolean;
  genieVoice: boolean;
  stockGroups: boolean;
  sectorRadar: boolean;
  impactV2: boolean;
  watchlistPulse: boolean;
  streamSession: boolean;
  streamBatch: boolean;
  universeTiers: boolean;
  pringInsight: boolean;
  taFlowCenter: boolean;
  taFlowState: boolean;
  pringInsightV2: boolean;
  flowPressure: boolean;
  bookRecorder: boolean;
  flowBand: boolean;
  timeCenter: boolean;
  timeCenterV2: boolean;
}

export const FEATURES_DEFAULT: MarketFeatures = Object.freeze({
  cong0: true,
  cycle3d: false,
  journal: false,
  ihs: false,
  genieChatV2: false,
  genieVoice: false,
  stockGroups: false,
  sectorRadar: false,
  impactV2: false,
  watchlistPulse: false,
  streamSession: false,
  streamBatch: false,
  universeTiers: false,
  pringInsight: false,
  taFlowCenter: false,
  taFlowState: false,
  pringInsightV2: false,
  flowPressure: false,
  bookRecorder: false,
  flowBand: false,
  timeCenter: false,
  timeCenterV2: false,
});

export function parseMarketFeatures(value: unknown): MarketFeatures {
  const body: Partial<MarketFeatures> =
    value !== null && typeof value === "object"
      ? value as Partial<MarketFeatures>
      : {};

  return {
    cong0: body.cong0 !== false,
    cycle3d: body.cycle3d === true,
    journal: body.journal === true,
    ihs: body.ihs === true,
    genieChatV2: body.genieChatV2 === true,

    genieVoice:
      body.genieChatV2 === true &&
      body.genieVoice === true,

    stockGroups: body.stockGroups === true,
    sectorRadar: body.sectorRadar === true,
    impactV2: body.impactV2 === true,
    watchlistPulse: body.watchlistPulse === true,
    streamSession: body.streamSession === true,
    streamBatch: body.streamBatch === true,
    universeTiers: body.universeTiers === true,
    pringInsight: body.pringInsight === true,
    taFlowCenter: body.taFlowCenter === true,

    taFlowState:
      body.taFlowCenter === true &&
      body.taFlowState === true,

    pringInsightV2:
      body.pringInsight === true &&
      body.pringInsightV2 === true,

    flowPressure:
      body.taFlowCenter === true &&
      body.flowPressure === true,

    bookRecorder: body.bookRecorder === true,

    flowBand:
      body.taFlowCenter === true &&
      body.flowPressure === true &&
      body.flowBand === true,

    timeCenter: body.timeCenter === true,

    timeCenterV2:
      body.timeCenter === true &&
      body.timeCenterV2 === true,
  };
}

const fetchFeatures = async (url: string): Promise<MarketFeatures> => {
  const res = await fetch(url, { cache: "no-store" });

  if (!res.ok) return FEATURES_DEFAULT;

  return parseMarketFeatures(await res.json().catch(() => ({})));
};

export function useMarketFeatures(): MarketFeatures {
  const { data } = useSWR<MarketFeatures>(
    marketUrl("/api/market/features"),
    fetchFeatures,
    {
      revalidateOnFocus: false,
      dedupingInterval: 5 * 60_000,
      shouldRetryOnError: false,
    },
  );

  return data ?? FEATURES_DEFAULT;
}
```

## 2. Chuỗi VNINDEX và điều hướng biểu đồ

`TaCommandCenterTab.tsx:38` đã gọi `useTaSeries("VNINDEX")` cho cổ phiếu. `TVChartPanel.tsx:162,234,501` đã có `benchmarkBars`. Giữ nguyên yêu cầu hiện có và truyền thêm provenance để loại nến chưa hoàn tất, nhận diện nguồn cũ.

```tsx
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/TaCommandCenterTab.tsx

"use client";

import type { NoteFocus } from "./smartnote/PatternNotesBlock";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { RefreshCw, AlertCircle } from "lucide-react";
import { useTaLive } from "../../../hooks/useTaLive";
import {
  mergeLiveDaily,
  vnDay,
} from "../../../lib/ta-command-center/liveBar";

import type {
  OhlcvBar,
  PatternMatch,
} from "../../../lib/ta-command-center/types";

import {
  useTaSeries,
  PRICE_BASIS_LABEL,
  SeriesLoadError,
} from "../../../hooks/useTaSeries";

import TVChartPanel, { type ChartHighlight } from "./TVChartPanel";
import { TA_INDICES } from "./TickerSelector";

const ANALYSIS_LIVE_MS = 60_000;

interface Props {
  ticker: string;
  onRequestTickerChange?: (ticker: string) => void;
  highlightPattern?: PatternMatch | null;
  highlight?: ChartHighlight | null;
  tickerSlot?: ReactNode;
  noteFocus?: NoteFocus | null;
  paneVisible?: boolean;
}

export default function TaCommandCenterTab({
  ticker,
  onRequestTickerChange,
  highlightPattern,
  highlight,
  tickerSlot,
  noteFocus = null,
  paneVisible = true,
}: Props) {
  const {
    bars,
    isLoading,
    error,
    priceBasis,
    corporateActions,
    warnings,
    provenance,
    quality,
    retry,
  } = useTaSeries(ticker);

  const isIndex = TA_INDICES.some(x => x.symbol === ticker);

  // Dùng chung chuỗi VNINDEX của Wyckoff và Trung tâm Thời gian.
  const benchmark = useTaSeries(isIndex ? null : "VNINDEX");

  const lastBar = bars.length ? bars[bars.length - 1] : null;

  const live = useTaLive(
    ticker,
    isIndex,
    lastBar && lastBar.date === vnDay() ? lastBar : null,
  );

  const [analysisLive, setAnalysisLive] = useState<{
    ticker: string;
    bar: OhlcvBar;
  } | null>(null);

  const appliedAt = useRef(0);

  useEffect(() => {
    if (!live.bar) return;

    const now = Date.now();
    const cur = analysisLive?.ticker === ticker ? analysisLive.bar : null;

    if (
      cur &&
      cur.date === live.bar.date &&
      now - appliedAt.current < ANALYSIS_LIVE_MS
    ) return;

    appliedAt.current = now;
    setAnalysisLive({ ticker, bar: live.bar });
  }, [live.bar, ticker]); // eslint-disable-line react-hooks/exhaustive-deps

  const chartBars = useMemo(
    () => mergeLiveDaily(
      bars,
      analysisLive?.ticker === ticker ? analysisLive.bar : null,
    ),
    [bars, analysisLive, ticker],
  );

  if (isLoading || error) {
    return (
      <div className="space-y-2">
        {tickerSlot && (
          <div className="ws-bar ws-head">{tickerSlot}</div>
        )}

        <div
          className={`h-64 flex items-center justify-center gap-2 text-xs ${
            error ? "text-red-300" : "text-slate-400"
          }`}
        >
          {error ? (
            <span
              role="alert"
              className="inline-flex flex-wrap items-center justify-center gap-2"
              data-testid="series-error"
              data-kind={
                error instanceof SeriesLoadError ? error.kind : "unknown"
              }
            >
              {ticker}: {error.message}

              {error instanceof SeriesLoadError &&
              error.kind === "notFound" ? null : (
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={retry}
                >
                  Thử lại
                </button>
              )}
            </span>
          ) : (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              Đang tải dữ liệu {ticker}…
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <TVChartPanel
      bars={chartBars}
      liveBar={live.bar}
      liveAt={live.receivedAt}
      liveQuote={live.quote}
      liveSession={live.status?.session ?? null}
      ticker={ticker}
      onRequestTickerChange={onRequestTickerChange}
      highlightPattern={highlightPattern}
      highlight={highlight}
      noteFocus={noteFocus}
      corporateActions={corporateActions}
      benchmarkBars={benchmark.bars.length ? benchmark.bars : null}
      benchmarkProvenance={benchmark.provenance}
      tickerSlot={tickerSlot}
      paneVisible={paneVisible}
      dataContext={{
        priceBasis,
        label: PRICE_BASIS_LABEL[priceBasis],
        warnings,
        provenance,
        quality,
      }}
    />
  );
}
```

### TVChartPanel.tsx

| Tệp | Đoạn cũ NGUYÊN VĂN | Đoạn mới |
|---|---|---|
| `src/components/MainTabs/TaVnIndex/TVChartPanel.tsx:162` | `benchmarkBars?: OhlcvBar[] \| null;` | `benchmarkBars?: OhlcvBar[] \| null;`<br>`  benchmarkProvenance?: SeriesProvenance \| null;` |
| `TVChartPanel.tsx:234` | `benchmarkBars = null, tickerSlot, dataContext = null` | `benchmarkBars = null, benchmarkProvenance = null, tickerSlot, dataContext = null` |
| `TVChartPanel.tsx:249` | `const { pringInsightV2, timeCenter } = useMarketFeatures();` | `const { pringInsightV2, timeCenter, timeCenterV2 } = useMarketFeatures();` |
| `TVChartPanel.tsx:1895` | `<TimeCenterPanel active={timeActive} ticker={ticker} seriesTicker={ticker} dailyBars={bars} priceBasis={dataContext?.priceBasis ?? null}` | `<TimeCenterPanel active={timeActive} ticker={ticker} seriesTicker={ticker} dailyBars={bars} priceBasis={dataContext?.priceBasis ?? null}`<br>`          v2={timeCenterV2 === true}`<br>`          benchmarkBars={timeCenterV2 ? benchmarkBars : null}`<br>`          benchmarkProvenance={timeCenterV2 ? benchmarkProvenance : null}`<br>`          onJump={timeCenterV2 ? jumpToTimeEvent : undefined}`<br>`          canJump={timeCenterV2 ? canJumpToTimeEvent : undefined}` |

Chèn sau `jumpToDate`, trước `const dockPanels: Record<DockTab, ReactNode> = {` tại dòng 1804.

```tsx
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/TVChartPanel.tsx

  // T-077. Nhận ngày sự kiện gốc từ lịch.
  // D dùng ngày phiên, W dùng thứ Hai, M dùng phiên đầu có dữ liệu.
  // Không thay đổi khung biểu đồ khi bấm sự kiện.

  const timeEventBarDate = (date: string): string | null => {
    if (!timeCenterV2 || isIntradayTf(timeframe)) return null;

    if (!bars.some(bar => bar.date === date)) return null;

    if (timeframe === "W") {
      const monday = mondayOf(date);

      return currentBars.some(bar => bar.date === monday)
        ? monday
        : null;
    }

    if (timeframe === "M") {
      const month = date.slice(0, 7);

      return currentBars.find(bar => bar.date.slice(0, 7) === month)
        ?.date ?? null;
    }

    return currentBars.some(bar => bar.date === date) ? date : null;
  };

  const canJumpToTimeEvent = (date: string) =>
    timeEventBarDate(date) !== null;

  const jumpToTimeEvent = (date: string) => {
    const target = timeEventBarDate(date);

    if (target !== null) jumpToDate(target);
  };
```

`TimeframeController.ts:41–45` gắn nến tháng vào phiên đầu có dữ liệu. Chế độ trong phiên không có ánh xạ duy nhất từ ngày sự kiện tới nến phút nên ẩn nút.

## 3. Bổ sung dữ liệu trình bày từ worker

### 3.1. Toàn bộ lịch sử Stage

`stageTime.ts:246–250` giới hạn 12 đoạn. Bổ sung tham số cuối tùy chọn, giữ nguyên mặc định của v1.

```ts
// FILE: global-quanta/src/lib/time-center/stageTime.ts

import type { Analysis3 } from "../quant-core/mtf3/frame";
import {
  STAGE4_LABEL,
  STRUCT,
  type Stage4,
} from "../quant-core/mtf3/structure";

import { RIBBON } from "../quant-core/mtf3/ribbon";
import { stagesMa30, W30 } from "../quant-core/phaseCore/weinstein";

import {
  distribution,
  field,
  frameBars,
  frameUnit,
  na,
  priceWarning,
  type Distribution,
  type Field,
  type Frame,
  type TimeContext,
} from "./types";

import { knownDateForBar } from "./timeContext";

export const MTF_MIN_BARS = RIBBON.ma + STRUCT.slope200Len;
export const W30_MIN_BARS = W30.ma + W30.slopeLen;

type AvailableStage = Exclude<Stage4, "NA">;
type StageMethod = "MTF3_MA200" | "WEINSTEIN_MA30";

export interface StageSegment {
  readonly stage: AvailableStage;
  readonly from: string;
  readonly to: string;
  readonly knownAt: string;
  readonly duration: number;
  readonly current: boolean;
  readonly clipped: boolean;
}

export interface StageReading {
  readonly frame: Frame;
  readonly method: StageMethod;
  readonly availableBars: Field<number>;
  readonly requiredBars: Field<number>;
  readonly stage: Field<AvailableStage>;
  readonly label: Field<string>;
  readonly age: Field<number>;
  readonly start: Field<string>;
  readonly knownAt: Field<string>;
  readonly knownAge: Field<number>;
  readonly history: Distribution;
  readonly segments: Field<readonly StageSegment[]>;
}

export interface StageTime {
  readonly D: StageReading;
  readonly W: StageReading;
  readonly M: StageReading;
  readonly W30: StageReading;
}

interface StageRun {
  stage: AvailableStage;
  start: number;
  confirmed: number;
  end: number;
  clipped: boolean;
}

function empty(
  frame: Frame,
  method: StageMethod,
  n: number,
  required: number,
  reason: string,
): StageReading {
  return {
    frame,
    method,
    availableBars: field(n, `Số nến ${frame} đã đóng`),
    requiredBars: field(required, "Ngưỡng tối thiểu theo cấu hình engine"),
    stage: na(reason),
    label: na(reason),
    age: na(reason),
    start: na(reason),
    knownAt: na(reason),
    knownAge: na(reason),
    history: distribution([]),
    segments: na(reason),
  };
}

export function stageReading(
  ctx: TimeContext,
  frame: Frame,
  method: StageMethod,
  states: readonly Stage4[],
  ages: readonly number[],
  fullHistory = false,
): StageReading {
  const bars = frameBars(ctx, frame);
  const n = bars.length;
  const t = n - 1;

  const required = method === "WEINSTEIN_MA30"
    ? W30_MIN_BARS
    : MTF_MIN_BARS;

  if (method === "WEINSTEIN_MA30" && frame !== "W") {
    return empty(frame, method, n, required, "MA30 tuần chỉ áp dụng cho khung W");
  }

  if (ctx.closedDaily.length < 30 || n < required) {
    return empty(
      frame,
      method,
      n,
      required,
      `Có ${n}/${required} nến ${frame} đã đóng, chưa đủ tính Stage`,
    );
  }

  const current = states[t];
  const age = ages[t];

  if (
    !current ||
    current === "NA" ||
    !Number.isInteger(age) ||
    age <= 0 ||
    age > n
  ) {
    return empty(frame, method, n, required, "Engine chưa xác định Stage hợp lệ");
  }

  const runs: StageRun[] = [];
  let run: StageRun | undefined;
  let cut = true;

  for (let i = 0; i <= t; i++) {
    const stage = states[i];
    const engineAge = ages[i];

    if (
      !stage ||
      stage === "NA" ||
      !Number.isInteger(engineAge) ||
      engineAge < 1 ||
      engineAge > i + 1
    ) {
      if (run) run.end = i - 1;

      run = undefined;
      cut = true;
      continue;
    }

    if (!run || run.stage !== stage) {
      const start = i - engineAge + 1;

      if (run) run.end = start - 1;

      run = {
        stage,
        start,
        confirmed: i,
        end: i,
        clipped: cut,
      };

      runs.push(run);
      cut = false;
    } else {
      run.end = i;
    }
  }

  const active = runs[runs.length - 1];

  if (!active || active.stage !== current) {
    return empty(frame, method, n, required, "Không dựng được giai đoạn hiện tại");
  }

  const start = t - age + 1;

  const knownAt = knownDateForBar(
    ctx,
    frame,
    bars[active.confirmed].date,
  );

  if (!knownAt || knownAt > ctx.asOfSession) {
    return empty(
      frame,
      method,
      n,
      required,
      "Giai đoạn chưa được xác nhận tại mốc xét",
    );
  }

  const segments: StageSegment[] = [];
  const reference: number[] = [];

  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    const next = runs[i + 1];

    if (r.start < 0 || r.end < r.start || r.end > t) continue;

    const known = knownDateForBar(ctx, frame, bars[r.confirmed].date);

    if (!known || known > ctx.asOfSession) continue;

    const currentRun = r === active;
    const duration = currentRun ? age : r.end - r.start + 1;

    segments.push({
      stage: r.stage,
      from: bars[r.start].date,
      to: bars[r.end].date,
      knownAt: known,
      duration,
      current: currentRun,
      clipped: r.clipped,
    });

    if (
      !currentRun &&
      !r.clipped &&
      r.stage === current &&
      next &&
      !next.clipped
    ) {
      const endKnown = knownDateForBar(
        ctx,
        frame,
        bars[next.confirmed].date,
      );

      if (endKnown && endKnown < ctx.asOfSession && duration > 0) {
        reference.push(duration);
      }
    }
  }

  const warning = priceWarning(ctx);

  const clipped = active.clipped &&
    "Giai đoạn đầu quan sát được có thể đã bắt đầu trước lịch sử hiện có";

  const unit = frameUnit(frame);

  const read = <T>(value: T, reason: string): Field<T> =>
    field(value, reason, warning, clipped);

  return {
    frame,
    method,
    availableBars: field(n, `Số nến ${frame} đã đóng`, warning),
    requiredBars: field(required, "Ngưỡng tối thiểu của phương pháp"),
    stage: read(current, "Stage do engine xác nhận"),
    label: read(STAGE4_LABEL[current], "Nhãn Stage nguyên gốc"),

    age: read(
      age,
      `Đang ở ${unit} thứ ${age} của Stage theo engine`,
    ),

    start: read(
      bars[start].date,
      "Ngày bắt đầu suy ra từ tuổi Stage gốc",
    ),

    knownAt: read(knownAt, "Ngày đầu hệ thống biết Stage hiện tại"),

    knownAge: read(
      t - active.confirmed,
      `Số khoảng ${unit} đã qua sau xác nhận`,
    ),

    history: distribution(reference, age, warning),

    segments: field(
      fullHistory ? segments : segments.slice(-12),
      fullHistory
        ? "Toàn bộ giai đoạn xác nhận được trong chuỗi tham chiếu"
        : "Tối đa 12 giai đoạn, tách ngày hình thành và ngày biết",
      warning,
    ),
  };
}

export function stageTime(
  ctx: TimeContext,
  analysis: Analysis3,
): StageTime {
  function mtf(frame: Frame): StageReading {
    const s = analysis[frame].stage;

    return stageReading(
      ctx,
      frame,
      "MTF3_MA200",
      s.stage,
      s.stageAge,
    );
  }

  const weekly = stagesMa30(ctx.closedWeekly.map(b => ({ ...b })));

  return {
    D: mtf("D"),
    W: mtf("W"),
    M: mtf("M"),

    W30: stageReading(
      ctx,
      "W",
      "WEINSTEIN_MA30",
      weekly.stage,
      weekly.age,
    ),
  };
}
```

### 3.2. Điểm ghép vào bản thảo Phần A

Các dòng sau thuộc tài liệu Phần A dài hơn 5.000 dòng. Áp dụng khi trích các khối tương ứng, trước khi tích hợp UI.

| Tệp và dòng trong `gpt-6-nang-cap-phan-a-logic.md` | Đoạn cũ NGUYÊN VĂN | Đoạn mới |
|---|---|---|
| `historyV2.ts:848` | `export interface SwingReference {` | `export interface SwingReference {`<br>`  readonly paths: readonly SwingPath[];` |
| `historyV2.ts:918` | `const completed: CompletedLeg[] = [];` | `const completed: CompletedLeg[] = [];`<br>`  const paths: SwingPath[] = [];` |
| `historyV2.ts:955` | `durations.push(leg.duration);` | `durations.push(leg.duration);`<br>`    const path = makeSwingPath(bars, a.index, b.index, leg.knownAt);`<br>`    if (path) paths.push(path);` |
| `historyV2.ts:995` | `      completed,` | `      completed,`<br>`      paths,` |
| `historyV2.ts:1165` | `    ...current,` | `    ...current,`<br>`    segments: stageReading(ctx, tf, current.method, states, ages, true).segments,` |
| `historyV2.ts:1200` | `return stageReading(ctx, "M", "MTF3_MA200", s.stage, s.stageAge);` | `return stageReading(ctx, "M", "MTF3_MA200", s.stage, s.stageAge, true);` |
| `seasonTimeV2.ts:1735` | `export interface SeasonTimeV2 extends SeasonTime {` | `export interface SeasonTimeV2 extends SeasonTime {`<br>`  readonly observations: readonly SeasonObservation[];` |
| `seasonTimeV2.ts:2113` | `    monthEndWarnings: monthWarnings,` | `    observations: monthRows,`<br>`    monthEndWarnings: monthWarnings,` |

Tại `historyV2.ts`, chèn trước `export interface SwingReference`.

```ts
// FILE: global-quanta/src/lib/time-center/historyV2.ts

export interface SwingPath {
  readonly from: string;
  readonly to: string;
  readonly knownAt: string;
  readonly duration: number;
  readonly values: readonly number[];
}

/**
 * Mốc 0 là giá đóng cửa tại cực trị.
 * Chỉ gọi sau khi nhịp vượt qua bộ lọc của swingReference.
 * Mỗi nhịp chỉ giữ lợi suất tích lũy theo tuổi nến.
 */
function makeSwingPath(
  bars: readonly Readonly<Bar>[],
  start: number,
  end: number,
  knownAt: string,
): SwingPath | null {
  if (start < 0 || end <= start || end >= bars.length) return null;

  const initial = bars[start].close;

  if (!Number.isFinite(initial) || initial <= 0) return null;

  const values: number[] = [];

  for (let i = start; i <= end; i++) {
    const value = bars[i].close / initial - 1;

    if (!Number.isFinite(value)) return null;

    values.push(value);
  }

  return {
    from: bars[start].date,
    to: bars[end].date,
    knownAt,
    duration: end - start,
    values,
  };
}
```

`observations` dùng trực tiếp `monthRows` tại Phần A:2005–2010. Lưới, mặt 3D và bảng số dùng đúng các tháng còn lại sau kiểm tra hai đầu kỳ, kể cả khi một tháng bị loại do thiếu phiên cuối.

`stageWithHistory` giữ tuổi hiện tại của chuỗi TA. `segments` là lịch sử phương pháp trên chuỗi tham chiếu đã đối chiếu. Giao diện ghi rõ hai phạm vi này.

## 4. Hook tải dữ liệu và worker

```ts
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/useTimeCenter.ts

import { useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";

import { getMarketGateway } from "../../../../config/marketGateway";
import { useCorpEventsTicker } from "../../../../hooks/useCorpEvents";
import { useKqkdCalendar } from "../../../../hooks/useKqkd";

import {
  useElliottHistory,
  type ElliottHistory,
} from "../../../../hooks/useElliottHistory";

import type {
  TaSeries,
  SeriesProvenance,
} from "../../../../hooks/useTaSeries";

import { fetchGatewayHolidays } from "../../../../lib/cotuc/vn-trading-calendar";
import { isIndexTicker } from "../../../../lib/price-action/market";

import {
  buildTimeCenter,
  closeTimestamp,
  liveEventSnapshots,
  refreshTimeCenter,
  validDate,
  vnClock,
  type CalendarSnapshot,
  type EventSnapshot,
  type InputBar,
  type SourceSnapshot,
  type TimeCenterInput,
  type TimeCenterModel,
} from "../../../../lib/time-center";

export interface TimeCenterProps {
  active: boolean;
  ticker: string;
  seriesTicker: string;
  dailyBars: readonly InputBar[];
  priceBasis: TaSeries["priceBasis"] | null;
  provenance?: TaSeries["provenance"];
  warnings?: readonly string[];
  history?: ElliottHistory | null;
  isIndex?: boolean;
  exchange?: string | null;
  now: number;
  replayDate?: string | null;
  loading?: boolean;
  error?: string | null;
  flowPressure?: boolean;

  v2?: boolean;
  benchmarkBars?: readonly InputBar[] | null;
  benchmarkProvenance?: SeriesProvenance | null;
  onJump?: (date: string) => void;
  canJump?: (date: string) => boolean;

  archive?: Pick<
    TimeCenterInput,
    | "calendar"
    | "eventSnapshots"
    | "sourceSnapshots"
    | "exchangeHistory"
    | "halts"
    | "haltCoverage"
    | "pointInTimePrices"
    | "longDaily"
    | "longProvenance"
    | "benchmarkDaily"
    | "benchmarkProvenance"
  >;
}

export interface TimeHistoryState {
  history: ElliottHistory | null;
  loading: boolean;
  warning: string | null;
}

export interface TimeCenterResult {
  model: TimeCenterModel | null;
  loading: boolean;
  error: string | null;
  calendarLoading: boolean;
  calendarWarning: string | null;
  eventsLoading: boolean;
  eventsWarning: string | null;
  history: ElliottHistory | null;

  longLoading?: boolean;
  longWarning?: string | null;
  corporateLoading?: boolean;
  earningsLoading?: boolean;
  corporateError?: boolean;
  earningsError?: boolean;
  retry?: () => void;
}

interface Calculation {
  job: TimeCenterInput;
  model?: TimeCenterModel;
  error?: string;
}

const CALENDAR_OPTIONS = {
  revalidateOnFocus: false,
  dedupingInterval: 60 * 60_000,
  shouldRetryOnError: false,
};

const CALCULATION_ERROR =
  "Không tính được dữ liệu thời gian. Có thể thử lại sau khi làm mới chuỗi giá.";

const WORKER_ERROR =
  "Không khởi động được bộ tính nền. Hãy thử lại hoặc kiểm tra quyền chạy worker của trình duyệt.";

function validHistory(
  history: ElliottHistory | null | undefined,
  ticker: string,
): history is ElliottHistory {
  return Boolean(
    history &&
    typeof history.symbol === "string" &&
    history.symbol.trim().toUpperCase() === ticker &&
    history.tf === "D" &&
    !history.stale &&
    Array.isArray(history.bars) &&
    history.bars.length,
  );
}

/**
 * Chỉ mount hook này từ nhánh V2ActiveTimeCenter.
 * Nhánh v1 không đăng ký thêm hook Elliott, kể cả với khóa null.
 */
export function useTimeHistory(props: TimeCenterProps): TimeHistoryState {
  const ticker = props.ticker.trim().toUpperCase();

  const enabled =
    props.v2 === true &&
    props.active &&
    !props.loading &&
    !props.error &&
    props.replayDate == null &&
    props.seriesTicker.trim().toUpperCase() === ticker &&
    /^[A-Z0-9]{2,12}$/.test(ticker) &&
    Number.isFinite(props.now) &&
    getMarketGateway().enabled;

  const supplied = validHistory(props.history, ticker)
    ? props.history
    : null;

  // Hook và URL giống hệt Wyckoff Pro.
  // Nếu đã có D hợp lệ thì sử dụng ngay, không đăng ký fetcher thứ hai.
  const query = useElliottHistory(
    enabled && !supplied ? ticker : null,
    "D",
  );

  if (!enabled) {
    return { history: null, loading: false, warning: null };
  }

  if (supplied) {
    return { history: supplied, loading: false, warning: null };
  }

  const history = validHistory(query.data, ticker) ? query.data : null;

  return {
    history,
    loading: !history && query.isLoading,
    warning: query.error
      ? "Không tải được lịch sử dài. Đang dùng chuỗi TA của biểu đồ."
      : query.data && !history
        ? "Lịch sử dài sai mã, sai khung, đã cũ hoặc không có nến."
        : null,
  };
}

export interface CalendarRange {
  from: string;
  to: string;
}

export function calendarRanges(
  startYear: number,
  endYear: number,
): CalendarRange[] {
  if (
    !Number.isInteger(startYear) ||
    !Number.isInteger(endYear) ||
    startYear < 1900 ||
    endYear > 2200 ||
    startYear > endYear
  ) return [];

  const result: CalendarRange[] = [];

  for (let end = endYear; end >= startYear; end -= 6) {
    result.push({
      from: `${Math.max(startYear, end - 5)}-01-01`,
      to: `${end}-12-31`,
    });
  }

  return result;
}

/**
 * Gateway chấp nhận tối đa sáu năm mỗi yêu cầu.
 * Các đoạn được lấy từ năm gần nhất trở về trước.
 * Chỉ công bố khoảng liên tục thực sự nhận đủ.
 */
export async function loadTimeCalendar(
  baseUrl: string,
  startYear: number,
  endYear: number,
): Promise<CalendarSnapshot> {
  const ranges = calendarRanges(startYear, endYear);

  if (!ranges.length) {
    throw new Error("Khoảng lịch giao dịch không hợp lệ.");
  }

  const results = await Promise.all(
    ranges.map(async range => {
      try {
        const data = await fetchGatewayHolidays(
          baseUrl,
          range.from,
          range.to,
        );

        if (
          !data ||
          data.from !== range.from ||
          data.to !== range.to ||
          !(data.holidays instanceof Set)
        ) return null;

        return data;
      } catch {
        return null;
      }
    }),
  );

  const holidays = new Set<string>();
  let from = "";
  let to = "";

  for (const result of results) {
    if (!result) break;

    if (!to) to = result.to;

    from = result.from;

    for (const date of result.holidays) {
      if (validDate(date) && date >= result.from && date <= result.to) {
        holidays.add(date);
      }
    }
  }

  if (!from || !to) {
    throw new Error("Chưa nhận được lịch giao dịch Gateway.");
  }

  const knownAt = Date.now();

  return {
    from,
    to,
    holidays,
    knownAt,
    version: `gateway-${from}-${to}-${knownAt}`,
  };
}

function closedAnchor(
  now: number,
  calendar: CalendarSnapshot | null | undefined,
): number {
  const clock = vnClock(now);

  const boundary = clock.minute >= 915
    ? closeTimestamp(clock.date)
    : Date.parse(`${clock.date}T00:00:00+07:00`);

  return Math.max(boundary, calendar?.knownAt ?? 0);
}

function markLastPartial(
  bars: readonly InputBar[],
  partial: boolean,
): readonly InputBar[] {
  if (!partial || !bars.length) return bars;

  return [
    ...bars.slice(0, -1),
    { ...bars[bars.length - 1], partial: true },
  ];
}

/**
 * Khóa theo nội dung, giữ cả sửa giá ở giữa chuỗi.
 * Không tuần tự hóa trường ngoài hợp đồng InputBar.
 * Giá đang chạy không làm đổi khóa trước mốc đóng nến.
 */
export function closedBarsKey(
  bars: readonly InputBar[],
  observedAt: number,
): string {
  const clock = vnClock(observedAt);
  const parts: string[] = [];

  for (const bar of bars) {
    if (
      bar.knownAt !== undefined &&
      (!Number.isFinite(bar.knownAt) || bar.knownAt > observedAt)
    ) continue;

    if (
      validDate(bar.date) &&
      (
        bar.date > clock.date ||
        (bar.date === clock.date && clock.minute < 915)
      )
    ) continue;

    if (bar.partial || bar.complete === false) {
      parts.push(JSON.stringify([bar.date, "incomplete"]));
      continue;
    }

    parts.push(JSON.stringify([
      bar.date,
      String(bar.open),
      String(bar.high),
      String(bar.low),
      String(bar.close),
      String(bar.volume),
      bar.exchange ?? null,
      bar.knownAt ?? null,
    ]));
  }

  return parts.join("\n");
}

/**
 * Giữ tham chiếu nếu nội dung đầu vào có ý nghĩa tính toán không đổi.
 * Lưu một phiên bản duy nhất cho mỗi hook.
 */
function useClosedBars(
  source: readonly InputBar[] | undefined,
  observedAt: number,
  stable: boolean,
): readonly InputBar[] | undefined {
  const key = useMemo(
    () => stable && source
      ? closedBarsKey(source, observedAt)
      : null,
    [source, observedAt, stable],
  );

  const memo = useRef<{
    key: string;
    bars: readonly InputBar[];
  } | null>(null);

  const previous = memo.current;

  const selected = stable && source && key !== null &&
    previous?.key === key
    ? previous.bars
    : source;

  useEffect(() => {
    memo.current = stable && selected && key !== null
      ? { key, bars: selected }
      : null;
  }, [key, selected, stable]);

  return selected;
}

function useCalculation(
  job: TimeCenterInput | null,
  attempt: number,
) {
  const [answer, setAnswer] = useState<Calculation | null>(null);

  useEffect(() => {
    if (!job) {
      setAnswer(null);
      return;
    }

    const request = job;
    let alive = true;
    let settled = false;
    let worker: Worker | undefined;
    let timer: number | undefined;

    function complete(
      model: TimeCenterModel | null,
      reason = CALCULATION_ERROR,
    ) {
      if (!alive || settled) return;

      settled = true;
      worker?.terminate();

      const matches = Boolean(
        model &&
        model.context.ticker === request.ticker &&
        model.context.observedAt === request.observedAt &&
        Boolean(model.v2) === (request.v2 === true),
      );

      setAnswer(
        model && matches
          ? { job: request, model }
          : { job: request, error: reason },
      );
    }

    function fallback() {
      worker?.terminate();

      if (!alive || settled || timer !== undefined) return;

      // V2 không chạy phân tích chuỗi dài trên main thread.
      if (request.v2) {
        complete(null, WORKER_ERROR);
        return;
      }

      timer = window.setTimeout(() => {
        if (!alive || settled) return;

        try {
          complete(buildTimeCenter(request));
        } catch {
          complete(null);
        }
      }, 0);
    }

    try {
      worker = new Worker(
        new URL("./timeCenter.worker.ts", import.meta.url),
        { type: "module" },
      );

      worker.onmessage = (event: MessageEvent<TimeCenterModel | null>) => {
        complete(event.data);
      };

      worker.onerror = event => {
        event.preventDefault();
        fallback();
      };

      worker.onmessageerror = fallback;
      worker.postMessage(request);
    } catch {
      fallback();
    }

    return () => {
      alive = false;
      worker?.terminate();

      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [job, attempt]);

  return answer?.job === job ? answer : null;
}

function firstYear(
  series: readonly InputBar[] | undefined,
  fallback: number,
): number {
  let year = fallback;

  for (const bar of series ?? []) {
    if (!validDate(bar.date)) continue;

    const y = Number(bar.date.slice(0, 4));

    if (y >= 1990 && y < year) year = y;
  }

  return year;
}

const EMPTY_SOURCES: readonly SourceSnapshot[] = [];

export function useTimeCenter(
  props: TimeCenterProps,
  purchaseDate: string,
  long?: TimeHistoryState,
): TimeCenterResult {
  const {
    active,
    dailyBars,
    seriesTicker,
    priceBasis,
    exchange,
    archive,
    replayDate,
    provenance,
    loading,
    error,
  } = props;

  const v2 = props.v2 === true;
  const ticker = props.ticker.trim().toUpperCase();

  const replay = replayDate != null;
  const replayValid = !replay || validDate(replayDate);

  const isIndex = props.isIndex === true || isIndexTicker(ticker);

  const validNow =
    Number.isFinite(props.now) &&
    Number.isFinite(new Date(props.now).getTime());

  const now = replay && replayValid
    ? closeTimestamp(replayDate)
    : validNow ? props.now : 0;

  const matches = seriesTicker.trim().toUpperCase() === ticker;

  const enabled = active &&
    !loading &&
    !error &&
    ticker.length > 0 &&
    matches &&
    replayValid &&
    validNow;

  const gateway = getMarketGateway();
  const remote = enabled && !replay && gateway.enabled;

  const company = remote &&
    !isIndex &&
    /^[A-Z0-9]{3,10}$/.test(ticker);

  const year = Number(vnClock(now).date.slice(0, 4));

  const historyCandidate = v2 ? long?.history : props.history;

  const historyForTicker =
    !replay && validHistory(historyCandidate, ticker)
      ? historyCandidate
      : null;

  const rawLong = !v2
    ? undefined
    : replay
      ? archive?.longDaily
      : historyForTicker?.bars;

  const rawBenchmark = !v2 || isIndex
    ? undefined
    : replay
      ? archive?.benchmarkDaily
      : props.benchmarkBars ?? undefined;

  const startYear = useMemo(
    () => v2
      ? firstYear(
          rawLong,
          firstYear(dailyBars, firstYear(rawBenchmark, year - 4)),
        )
      : year - 4,
    [v2, rawLong, dailyBars, rawBenchmark, year],
  );

  const waitingLong = v2 && remote && Boolean(long?.loading);

  const holidays = useSWR<CalendarSnapshot>(
    remote && !waitingLong
      ? v2
        ? ["time-center-calendar-v2", gateway.baseUrl, startYear, year + 1]
        : ["time-center-calendar-v1", gateway.baseUrl, year]
      : null,

    async () => loadTimeCalendar(
      gateway.baseUrl,
      startYear,
      year + 1,
    ),

    CALENDAR_OPTIONS,
  );

  const corp = useCorpEventsTicker(company ? ticker : null);

  const corpStatus = useSWR(
    company ? `corp-events:${ticker}` : null,
    null,
  );

  const kqkd = useKqkdCalendar(company);
  const earnings = kqkd.data;

  // Ép hai nguồn có thời điểm nhận riêng.
  const corporateSource = useMemo(() => {
    if (
      !v2 ||
      !company ||
      !corp ||
      corp.ticker.trim().toUpperCase() !== ticker ||
      !Array.isArray(corp.events)
    ) return EMPTY_SOURCES;

    return liveEventSnapshots({
      ticker,
      corporate: {
        ticker: corp.ticker,
        events: corp.events,
        receivedAt: Date.now(),
      },
    });
  }, [v2, company, corp, ticker]);

  const earningsSource = useMemo(() => {
    if (!v2 || !company || !earnings) return EMPTY_SOURCES;

    return liveEventSnapshots({
      ticker,
      earnings: {
        data: earnings,
        receivedAt: Date.now(),
      },
    });
  }, [v2, company, earnings, ticker]);

  const sources = useMemo<readonly SourceSnapshot[]>(
    () => replay
      ? archive?.sourceSnapshots ?? EMPTY_SOURCES
      : [...corporateSource, ...earningsSource],
    [replay, archive?.sourceSnapshots, corporateSource, earningsSource],
  );

  // Hợp đồng snapshot chung của v1 được giữ nguyên.
  const snapshot = useMemo<EventSnapshot | null>(() => {
    if (
      v2 ||
      !company ||
      corp?.ticker !== ticker ||
      !Array.isArray(corp.events) ||
      !earnings?.current?.quarter ||
      !earnings.next?.quarter ||
      !Array.isArray(earnings.current.rows) ||
      !Array.isArray(earnings.next.rows)
    ) return null;

    return {
      ticker,
      knownAt: Date.now(),
      archived: false,

      corporate: corp.events
        .filter(event => event.t === ticker)
        .map(event => ({
          id: event.id,
          t: event.t,
          ex: event.ex,
          record: event.record,
          pay: event.pay,
          disclosed: event.disclosed,
          changed: event.changed,
          check: event.check,
        })),

      earnings: [earnings.current, earnings.next].flatMap(season =>
        season.rows
          .filter(row => row.t === ticker)
          .map(row => ({
            t: row.t,
            status: row.status,
            date: row.date,
            source: row.source,
            expected: row.expected,
            band: row.band,
            ownN: row.ownN,
            fiscal: season.quarter.fiscal,
          })),
      ),
    };
  }, [v2, company, ticker, corp, earnings]);

  const calendar = replay ? archive?.calendar : holidays.data;

  const observedAt = replay
    ? now
    : Math.max(
        now,
        calendar?.knownAt ?? 0,
        snapshot?.knownAt ?? 0,
        ...sources.map(source => source.knownAt),
      );

  const anchor = replay
    ? observedAt
    : closedAnchor(observedAt, calendar);

  const partialToday = Boolean(provenance?.partialToday);

  const inputBars = useMemo(
    () => markLastPartial(dailyBars, partialToday),
    [dailyBars, partialToday],
  );

  const inputBenchmark = useMemo(() => {
    if (!rawBenchmark) return undefined;

    return markLastPartial(
      rawBenchmark,
      !replay && Boolean(props.benchmarkProvenance?.partialToday),
    );
  }, [rawBenchmark, replay, props.benchmarkProvenance?.partialToday]);

  const bars = useClosedBars(inputBars, anchor, v2);
  const longDaily = useClosedBars(rawLong, anchor, v2);
  const benchmarkDaily = useClosedBars(inputBenchmark, anchor, v2);

  const benchmarkStale =
    !replay && props.benchmarkProvenance?.isStale === true;

  const waitingCalendar = Boolean(
    v2 && remote && !calendar && holidays.isLoading,
  );

  const job = useMemo<TimeCenterInput | null>(() => {
    if (
      !enabled ||
      !bars ||
      waitingLong ||
      waitingCalendar
    ) return null;

    return {
      ticker,
      seriesTicker,
      bars,
      observedAt: anchor,
      priceBasis: priceBasis ?? "",
      replay,
      isIndex,
      exchange: replay ? null : exchange,
      calendar: calendar ?? null,
      exchangeHistory: archive?.exchangeHistory,
      halts: archive?.halts,
      pointInTimePrices: replay && archive?.pointInTimePrices === true,

      ...(v2 ? {
        v2: true,

        longDaily,

        longProvenance: replay
          ? archive?.longProvenance
          : longDaily
            ? { ticker, tf: "D" as const, stale: false }
            : undefined,

        benchmarkDaily,

        benchmarkProvenance: replay
          ? archive?.benchmarkProvenance
          : benchmarkDaily
            ? {
                ticker: "VNINDEX" as const,
                stale: benchmarkStale,
              }
            : undefined,

        haltCoverage: archive?.haltCoverage,
      } : {}),
    };
  }, [
    enabled,
    bars,
    waitingLong,
    waitingCalendar,
    ticker,
    seriesTicker,
    anchor,
    priceBasis,
    replay,
    isIndex,
    exchange,
    calendar,
    archive?.exchangeHistory,
    archive?.halts,
    archive?.pointInTimePrices,
    archive?.longProvenance,
    archive?.benchmarkProvenance,
    archive?.haltCoverage,
    v2,
    longDaily,
    benchmarkDaily,
    benchmarkStale,
  ]);

  const [attempt, setAttempt] = useState(0);

  const calculation = useCalculation(job, attempt);
  const base = calculation?.model;

  const assembled = useMemo<{
    model: TimeCenterModel | null;
    error: string | null;
  }>(() => {
    if (!base || !enabled) return { model: null, error: null };

    try {
      return {
        model: refreshTimeCenter(base, {
          observedAt,
          purchaseDate: purchaseDate || null,

          eventSnapshots: replay
            ? archive?.eventSnapshots
            : snapshot ? [snapshot] : [],

          sourceSnapshots: v2 ? sources : undefined,
          halts: archive?.halts,
          haltCoverage: archive?.haltCoverage,
        }),
        error: null,
      };
    } catch {
      return {
        model: null,
        error: "Không ghép được lịch và ngữ cảnh thời gian.",
      };
    }
  }, [
    base,
    enabled,
    observedAt,
    purchaseDate,
    replay,
    archive?.eventSnapshots,
    archive?.halts,
    archive?.haltCoverage,
    snapshot,
    sources,
    v2,
  ]);

  let inputError: string | null = null;

  if (active && !loading) {
    if (error) inputError = error;
    else if (!ticker) inputError = "Chưa chọn mã chứng khoán.";
    else if (!matches) inputError = "Chuỗi giá chưa khớp mã đang xem.";
    else if (!validNow || !replayValid) {
      inputError = "Thời điểm quan sát không hợp lệ.";
    }
  }

  const corporateLoading = Boolean(
    company &&
    !corporateSource.length &&
    !corpStatus.error &&
    corpStatus.isLoading,
  );

  const earningsLoading = Boolean(
    company &&
    !earningsSource.length &&
    !kqkd.error &&
    kqkd.isLoading,
  );

  const eventsLoading = v2
    ? corporateLoading || earningsLoading
    : Boolean(
        company &&
        !snapshot &&
        !corpStatus.error &&
        !kqkd.error &&
        (corpStatus.isLoading || kqkd.isLoading),
      );

  let eventsWarning: string | null = null;

  if (enabled && !isIndex) {
    if (
      replay &&
      !archive?.eventSnapshots?.length &&
      !(v2 && archive?.sourceSnapshots?.length)
    ) {
      eventsWarning = "Chưa có bản lưu sự kiện tại thời điểm hồi phát.";
    } else if (!replay && !gateway.enabled) {
      eventsWarning = "Gateway đang tắt. Chưa có lịch doanh nghiệp.";
    } else if (!v2 && company && (corpStatus.error || kqkd.error)) {
      eventsWarning = snapshot
        ? "Không làm mới được lịch. Đang hiển thị bản đã nhận."
        : "Chưa nhận đủ lịch quyền và lịch KQKD.";
    } else if (!v2 && company && !snapshot && !eventsLoading) {
      eventsWarning = "Chưa có bản lịch đầy đủ của mã.";
    }
  }

  let calendarWarning: string | null = null;

  if (enabled && !calendar && !holidays.isLoading && !waitingLong) {
    calendarWarning =
      "Đang dùng lịch theo quy tắc Việt Nam. Ngày nghỉ nối có thể chưa đầy đủ.";
  } else if (
    v2 &&
    calendar &&
    (calendar.from > `${startYear}-01-01` ||
      calendar.to < `${year}-12-31`)
  ) {
    calendarWarning =
      `Lịch Gateway chỉ phủ ${calendar.from} đến ${calendar.to}. ` +
      "Các khoảng ngoài phạm vi dùng quy tắc ước tính.";
  }

  return {
    model: assembled.model,

    loading: active && !inputError &&
      (Boolean(loading) || (enabled && !calculation)),

    error: inputError ??
      calculation?.error ??
      assembled.error ??
      null,

    calendarLoading: remote && holidays.isLoading,
    calendarWarning,

    eventsLoading,
    eventsWarning,

    history: historyForTicker,

    longLoading: waitingLong,
    longWarning: v2 ? long?.warning ?? null : null,

    corporateLoading,
    earningsLoading,

    corporateError: Boolean(company && corpStatus.error),
    earningsError: Boolean(company && kqkd.error),

    retry: () => {
      if (holidays.error) void holidays.mutate();

      setAttempt(value => value + 1);
    },
  };
}
```

// CLAUDE-KIỂM: `knownAt` của lịch và snapshot trực tiếp là thời điểm nhận cục bộ. SWR hiện chưa cung cấp thời điểm phát hành bản dữ liệu lịch sử. Không đánh dấu những bản này là `archived`.

// CLAUDE-KIỂM: Gateway `/trading-calendar` trả khoảng ngày đã yêu cầu nhưng có thể sử dụng nguồn RULE cho một số ngày. Mô hình hiện coi phạm vi Gateway là có lịch. Cần giữ riêng provenance OBSERVED/OFFICIAL/RULE nếu bổ sung hợp đồng chi tiết sau này.

// CLAUDE-KIỂM: Nhánh v2 chọn báo lỗi khi module worker không khả dụng để tránh chạy phân tích lịch sử dài trên luồng giao diện. Nhánh v1 vẫn có dự phòng đồng bộ.

## 5. Thành phần dùng chung

```tsx
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/TimeV2Shared.tsx

import {
  useId,
  useState,
  type ReactNode,
} from "react";

import type {
  Field,
  Quality,
  TimeCenterModel,
  TimeCenterV2,
} from "../../../../lib/time-center";

export type V2Model = TimeCenterModel & {
  readonly v2: TimeCenterV2;
};

export function hasV2(model: TimeCenterModel): model is V2Model {
  return model.v2 !== undefined;
}

export const qualityNames: Record<Quality, string> = {
  ok: "Đủ",
  partial: "Hạn chế",
  na: "Chưa đủ",
};

export function num(
  value: number | null | undefined,
  digits = 1,
): string {
  return value == null || !Number.isFinite(value)
    ? "—"
    : value.toLocaleString("vi-VN", {
        maximumFractionDigits: digits,
      });
}

export function pct(
  value: number | null | undefined,
  digits = 1,
): string {
  return value == null || !Number.isFinite(value)
    ? "—"
    : `${num(value * 100, digits)}%`;
}

export function rank(
  value: number | null | undefined,
): string {
  return value == null ? "—" : `${num(value)}%`;
}

export function dateVi(date?: string | null): string {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return "—";

  return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
}

export function NumField({
  field,
  format = num,
  suffix = "",
}: {
  field: Field<number>;
  format?: (value: number) => string;
  suffix?: string;
}) {
  return (
    <span
      className="tv2-number"
      data-quality={field.quality}
      title={field.reason}
      aria-label={
        field.value === null
          ? field.reason
          : `${format(field.value)}${suffix}. ${field.reason}`
      }
    >
      {field.value === null ? "—" : `${format(field.value)}${suffix}`}
    </span>
  );
}

export function QualityPill({
  axis,
  label,
  quality,
  reason,
  value,
}: {
  axis: "data" | "sample" | "validation";
  label: string;
  quality: Quality;
  reason: string;
  value?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);

  return (
    <span
      className="tv2-tip"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        className="tv2-chip"
        data-axis={axis}
        data-quality={quality}
        title={reason}
        aria-describedby={id}
        aria-expanded={open}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={event => {
          if (event.key === "Escape") {
            setOpen(false);
            event.stopPropagation();
          }
        }}
      >
        <i aria-hidden="true" />
        {label} · {value ?? qualityNames[quality]}
      </button>

      <span
        id={id}
        role="tooltip"
        className="tv2-tooltip"
        hidden={!open}
      >
        {reason}
      </span>
    </span>
  );
}

export function SmallTable({
  caption,
  headings,
  children,
  testId,
}: {
  caption: string;
  headings: readonly string[];
  children: ReactNode;
  testId?: string;
}) {
  return (
    <div
      className="tc-table-wrap tv2-table"
      role="region"
      aria-label={caption}
      tabIndex={0}
    >
      <table data-testid={testId}>
        <caption>{caption}</caption>

        <thead>
          <tr>
            {headings.map((heading, index) => (
              <th key={`${index}-${heading}`} scope="col">
                {heading}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function MissingSample({
  n,
  minimum,
  purpose,
}: {
  n: number;
  minimum: number;
  purpose: string;
}) {
  if (n >= minimum) return null;

  return (
    <p className="tv2-missing">
      Có {n}/{minimum} mẫu. Cần thêm {minimum - n} mẫu để {purpose}.
    </p>
  );
}

export function Stat({
  label,
  value,
  note,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
}) {
  return (
    <div className="tv2-stat">
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}

export function EmptyRow({
  columns,
  children,
}: {
  columns: number;
  children: ReactNode;
}) {
  return (
    <tr>
      <td colSpan={columns} className="tv2-empty">
        {children}
      </td>
    </tr>
  );
}
```

## 6. Thanh neo A–H và trạng thái thu gọn

```tsx
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/TimeNav.tsx

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";

export const TIME_SECTIONS = [
  ["A", "Câu trả lời"],
  ["B", "Nhịp"],
  ["C", "Stage"],
  ["D", "Chu kỳ"],
  ["E", "Mùa vụ"],
  ["F", "Sự kiện"],
  ["G", "Phiên"],
  ["H", "Thị trường"],
] as const;

export type TimeSectionId = typeof TIME_SECTIONS[number][0];

const STORAGE_KEY = "gq.time-center.v2.collapsed.1";

function readCollapsed(): TimeSectionId[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];

    return Array.isArray(parsed)
      ? TIME_SECTIONS
          .map(([id]) => id)
          .filter(id => parsed.includes(id))
      : [];
  } catch {
    return [];
  }
}

function scrollParent(element: HTMLElement): HTMLElement | null {
  let parent = element.parentElement;

  while (parent && parent !== document.body) {
    const style = getComputedStyle(parent);

    if (
      /(auto|scroll|overlay)/.test(style.overflowY) &&
      parent.scrollHeight > parent.clientHeight
    ) return parent;

    parent = parent.parentElement;
  }

  return null;
}

export function TimeNav({
  blocks,
}: {
  blocks: Record<TimeSectionId, ReactNode>;
}) {
  const prefix = useId();
  const root = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);

  const [current, setCurrent] = useState<TimeSectionId>("A");
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [printing, setPrinting] = useState(false);

  const ids = useCallback(
    (id: TimeSectionId) => `${prefix}-tc-${id}`,
    [prefix],
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(collapsed));
    } catch {
      // Trình duyệt có thể từ chối lưu trữ.
    }
  }, [collapsed]);

  useEffect(() => {
    const before = () => setPrinting(true);
    const after = () => setPrinting(false);

    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);

    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);

  useEffect(() => {
    const element = root.current;

    if (!element) return;

    let frame = 0;

    const update = () => {
      frame = 0;

      const top = (nav.current?.getBoundingClientRect().bottom ?? 0) + 16;

      let active: TimeSectionId = "A";

      for (const [id] of TIME_SECTIONS) {
        const block = document.getElementById(ids(id));

        if (block && block.getBoundingClientRect().top <= top) {
          active = id;
        }
      }

      const parent = scrollParent(element);

      if (
        parent &&
        parent.scrollHeight > parent.clientHeight &&
        parent.scrollTop + parent.clientHeight >= parent.scrollHeight - 2
      ) active = "H";

      setCurrent(active);
    };

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);

    const observer = typeof ResizeObserver === "function"
      ? new ResizeObserver(schedule)
      : null;

    observer?.observe(element);

    schedule();

    return () => {
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      observer?.disconnect();

      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [ids, collapsed]);

  const go = (id: TimeSectionId) => {
    setCollapsed(previous => previous.filter(item => item !== id));
    setCurrent(id);

    window.requestAnimationFrame(() => {
      const block = document.getElementById(ids(id));

      if (!block) return;

      const parent = scrollParent(block);
      const gap = (nav.current?.offsetHeight ?? 48) + 8;

      if (parent) {
        parent.scrollTop +=
          block.getBoundingClientRect().top -
          parent.getBoundingClientRect().top -
          gap;
      } else {
        block.scrollIntoView?.({ block: "start", behavior: "auto" });
      }

      block.focus({ preventScroll: true });
    });
  };

  return (
    <div ref={root} className="tv2-layout">
      <nav
        ref={nav}
        className="tv2-nav"
        aria-label="Điều hướng Trung tâm Thời gian"
        data-testid="time-v2-nav"
      >
        {TIME_SECTIONS.map(([id, title]) => (
          <a
            key={id}
            href={`#${ids(id)}`}
            aria-label={`${id}. ${title}`}
            aria-current={current === id ? "location" : undefined}
            onClick={event => {
              event.preventDefault();
              go(id);
            }}
          >
            <b>{id}</b>
            <span>{title}</span>
          </a>
        ))}
      </nav>

      {TIME_SECTIONS.map(([id, title]) => {
        const closed = !printing && collapsed.includes(id);
        const bodyId = `${ids(id)}-body`;

        return (
          <div
            key={id}
            className="tv2-section"
            id={ids(id)}
            tabIndex={-1}
            data-section={id}
          >
            <div className="tv2-section-control">
              {closed && <strong>{id} · {title}</strong>}

              <button
                type="button"
                aria-expanded={!closed}
                aria-controls={bodyId}
                aria-label={`${closed ? "Mở" : "Thu gọn"} ${id}. ${title}`}
                onClick={() => {
                  setCollapsed(previous => previous.includes(id)
                    ? previous.filter(item => item !== id)
                    : [...previous, id],
                  );
                }}
              >
                <span aria-hidden="true">{closed ? "+" : "−"}</span>
                {closed ? "Mở" : "Thu gọn"}
              </button>
            </div>

            <div id={bodyId} hidden={closed}>
              {blocks[id]}
            </div>
          </div>
        );
      })}
    </div>
  );
}
```

## 7. Khối A

```tsx
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/AnswersBlock.tsx

import { useId, useState } from "react";

import {
  DESCRIPTION,
  sampleQuality,
  worst,
  type AnswerId,
  type Field,
  type Quality,
  type TimeAnswer,
} from "../../../../lib/time-center";

import { PRICE_BASIS_LABEL } from "../../../../hooks/useTaSeries";

import type {
  TimeCenterProps,
  TimeCenterResult,
} from "./useTimeCenter";

import {
  QualityPill,
  dateVi,
  type V2Model,
} from "./TimeV2Shared";

const TITLES: Record<AnswerId, string> = {
  swing: "Nhịp hiện tại dài đến đâu?",
  stage: "Giai đoạn hiện tại đã kéo dài bao lâu?",
  confirmation: "Hệ thống xác nhận trễ bao lâu?",
  "higher-frame": "Khung lớn đang ở đâu?",
  event: "Mốc tiếp theo là gì?",
  insufficient: "Dữ liệu còn thiếu gì?",
};

interface AnswerEvidence {
  data: Quality;
  sample: Quality;
  dataReason: string;
  sampleReason: string;
}

function evidenceOf(
  model: V2Model,
  answer: TimeAnswer,
): AnswerEvidence {
  const { context, structure, stage, v2 } = model;
  const n = answer.n;

  let fields: readonly Field<unknown>[] = [];
  let sample: Quality = "ok";
  let sampleReason = "";
  let reference = false;

  switch (answer.id) {
    case "swing":
      fields = [
        structure.D.minor.age,
        structure.D.minor.history.percentile,
        v2.units.marketSessions,
        v2.units.missingSessions,
        v2.units.confirmedAgo,
      ];

      sample = structure.D.minor.history.percentile.detail?.sampleQuality ??
        sampleQuality(n, 20, 20);

      sampleReason =
        `${n} nhịp hoàn tất cùng hướng và cùng cấp. ` +
        "Cần 20 nhịp để tính phân vị.";

      reference = true;
      break;

    case "stage":
      fields = [stage.D.age, stage.D.history.median];

      sample = stage.D.history.median.detail?.sampleQuality ??
        sampleQuality(n);

      sampleReason =
        `${n} giai đoạn đã kết thúc cùng loại. ` +
        "Từ 10 đoạn có trung vị, từ 20 đoạn có dải phân vị.";

      reference = true;
      break;

    case "confirmation":
      fields = [
        v2.swings.D.minor.currentLag,
        v2.swings.D.minor.lagHistory.median,
        v2.units.confirmationLag,
      ];

      sample = v2.swings.D.minor.lagHistory.median.detail?.sampleQuality ??
        sampleQuality(n);

      sampleReason =
        `${n} cực trị đã xác nhận cùng loại. ` +
        "Độ trễ đo từ nến cực trị đến nến xác nhận.";

      reference = true;
      break;

    case "higher-frame": {
      const required = stage.W.requiredBars.value ?? 220;

      fields = [stage.W.availableBars];

      sample = n >= required ? "ok" : "partial";

      sampleReason =
        `${n}/${required} tuần đóng cho MTF3-W. ` +
        `Weinstein cần ${stage.W30.requiredBars.value ?? 34} tuần.`;

      reference = true;
      break;
    }

    case "event":
      fields = [v2.agenda.nearest];

      sample = n > 0 ? "ok" : "na";

      sampleReason =
        `${n} mốc chưa kết thúc sau khi loại xung đột. ` +
        "Đây là số sự kiện trong lịch.";

      break;

    case "insufficient": {
      const currentMonth = Number(context.today.slice(5, 7));

      const month = v2.season.months.find(item => item.key === currentMonth);

      fields = month ? [month.n] : [];

      sample = "partial";

      sampleReason =
        `n=${n} là số quan sát tháng ${currentMonth}. ` +
        "Các ngưỡng còn thiếu được ghi riêng trong câu trả lời.";

      break;
    }
  }

  const data = worst(
    ...fields.map(field => field.detail?.dataQuality ?? field.quality),
    ...(answer.id === "event" ? [] : [context.quality]),
    ...(reference && v2.longHistory.used
      ? [v2.longHistory.dataQuality]
      : []),
  );

  const reasons = [
    ...fields.map(field => field.reason),
    ...(answer.id === "event" ? [] : context.warnings),
    ...(reference ? v2.longHistory.warnings : []),
  ].filter(Boolean);

  return {
    data,
    sample,
    dataReason: [...new Set(reasons)].join(". ") || answer.basis,
    sampleReason,
  };
}

function AnswerCard({
  answer,
  model,
}: {
  answer: TimeAnswer;
  model: V2Model;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const evidence = evidenceOf(model, answer);

  return (
    <article
      className="tv2-card tv2-answer"
      data-answer={answer.id}
      data-quality={answer.quality}
    >
      <header className="tv2-card-head">
        <h4>{TITLES[answer.id]}</h4>

        <span className="tv2-count" title={evidence.sampleReason}>
          n={answer.n}
        </span>
      </header>

      <p className="tv2-answer-text">{answer.text}</p>

      <div className="tv2-chips">
        <QualityPill
          axis="data"
          label="Dữ liệu"
          quality={evidence.data}
          reason={evidence.dataReason}
        />

        <QualityPill
          axis="sample"
          label="Mẫu"
          quality={evidence.sample}
          reason={evidence.sampleReason}
        />

        <QualityPill
          axis="validation"
          label="Kiểm định"
          value="Mô tả"
          quality="partial"
          reason={
            "Chưa có kiểm định ngoài mẫu xác nhận giá trị dự báo. " +
            "Các con số mô tả lịch sử của mã."
          }
        />
      </div>

      <button
        type="button"
        className="tv2-link-button"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded(value => !value)}
      >
        {expanded ? "Ẩn căn cứ" : "Xem căn cứ"}
      </button>

      <div className="tv2-evidence" id={id} hidden={!expanded}>
        <p>{answer.basis}</p>
        <p>{evidence.dataReason}</p>
        <p>{evidence.sampleReason}</p>
        <p>{DESCRIPTION}</p>
      </div>
    </article>
  );
}

export default function AnswersBlock({
  model,
  data,
  props,
}: {
  model: V2Model;
  data: TimeCenterResult;
  props: TimeCenterProps;
}) {
  const { context, v2 } = model;
  const history = v2.longHistory;

  const warnings = [...new Set([
    ...context.warnings,
    ...history.warnings,
    ...(props.warnings ?? []),
    data.longWarning,
    data.calendarWarning,
    props.provenance?.isStale
      ? "Chuỗi TA đang cũ. Kiểm tra phiên dữ liệu cuối."
      : null,
  ].filter((item): item is string => Boolean(item)))];

  return (
    <section
      className="tc-section tv2-answers"
      data-testid="time-block-a"
      aria-label="A. Câu trả lời"
    >
      <header className="tv2-heading">
        <span className="tc-letter" aria-hidden="true">A</span>

        <div>
          <h2>Thời gian · {context.ticker}</h2>
          <h3>Câu trả lời</h3>
        </div>

        <span className="tc-evidence">{DESCRIPTION}</span>
      </header>

      <div className="tv2-meta">
        <span>Dữ liệu đến {dateVi(context.dataThrough)}</span>
        <span>{context.closedDaily.length} nến D gần đây</span>

        <span>
          {props.priceBasis
            ? PRICE_BASIS_LABEL[props.priceBasis]
            : "Chưa rõ cơ sở giá"}
        </span>

        {context.replay && (
          <strong>Hồi phát · {dateVi(context.today)}</strong>
        )}
      </div>

      <div className="tv2-source-line">
        <strong>
          {history.used ? "Tham chiếu Elliott D" : "Tham chiếu TA"}
        </strong>

        {history.used ? (
          <span>
            {dateVi(history.from)} – {dateVi(history.through)}
            {" · "}{history.nD} D
            {" · "}{history.nW} W
            {" · "}{history.nM} M
          </span>
        ) : (
          <span>{context.closedDaily.length} nến ngày đã đóng</span>
        )}

        <span title={history.basis.reason}>
          Đối chiếu {history.basis.comparedReturns} lợi suất
        </span>
      </div>

      {!context.closedDaily.length && (
        <p
          className="tc-empty"
          role="status"
          data-testid="time-center-empty"
        >
          Chưa có nến ngày hoàn tất. Cần tối thiểu 30 nến D để mô tả
          mùa vụ và 220 nến D để khởi động MTF3-D.
        </p>
      )}

      {v2.agenda.conflicts > 0 && (
        <p className="tc-warning">
          Có {v2.agenda.conflicts} mốc đang mâu thuẫn giữa các nguồn.
          Các mốc này đã được loại khỏi lựa chọn gần nhất và hội tụ.
        </p>
      )}

      {warnings.length > 0 && (
        <div className="tv2-warning-list">
          {warnings.map(warning => <p key={warning}>{warning}</p>)}
        </div>
      )}

      <div className="tv2-grid">
        {v2.answers.slice(0, 6).map(answer => (
          <AnswerCard
            key={answer.id}
            answer={answer}
            model={model}
          />
        ))}
      </div>

      {!v2.answers.length && (
        <p className="tc-empty">
          Chưa đủ điều kiện tạo câu trả lời. Phân bố cần ít nhất 10 mẫu,
          phân vị cần 20 mẫu và Stage MTF3 cần 220 nến của từng khung.
        </p>
      )}
    </section>
  );
}
```

## 8. Khối B/C và biểu đồ thời lượng

```tsx
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/DurationCharts.tsx

import { useMemo, useState } from "react";

import {
  frameUnit,
  type Distribution,
} from "../../../../lib/time-center";

import TimeSpace3D from "./TimeSpace3D";

import {
  EmptyRow,
  MissingSample,
  NumField,
  SmallTable,
  Stat,
  dateVi,
  num,
  rank,
  type V2Model,
} from "./TimeV2Shared";

interface Bin {
  from: number;
  to: number;
  count: number;
}

export function histogramBins(
  values: readonly number[],
  current: number | null,
): Bin[] {
  const clean = values.filter(value =>
    Number.isFinite(value) && value >= 0,
  );

  if (!clean.length) return [];

  const max = Math.max(1, current ?? 0, ...clean);
  const width = Math.max(1, Math.ceil((max + 1) / 12));

  const bins = Array.from(
    { length: Math.ceil((max + 1) / width) },
    (_, i) => ({
      from: i * width,
      to: (i + 1) * width - 1,
      count: 0,
    }),
  );

  for (const value of clean) {
    const index = Math.min(bins.length - 1, Math.floor(value / width));

    bins[index].count++;
  }

  return bins;
}

export function DurationHistogram({
  values,
  current,
  distribution,
  label,
  unit,
}: {
  values: readonly number[];
  current: number | null;
  distribution: Distribution;
  label: string;
  unit: string;
}) {
  const bins = useMemo(
    () => histogramBins(values, current),
    [values, current],
  );

  const n = distribution.n.value ?? 0;

  if (!bins.length || n < 10) {
    return (
      <div className="tv2-chart-empty">
        <strong>{label}</strong>

        <MissingSample
          n={n}
          minimum={10}
          purpose="mô tả phân bố"
        />
      </div>
    );
  }

  const maxCount = Math.max(1, ...bins.map(bin => bin.count));
  const upper = bins[bins.length - 1].to + 1;

  const left = 30;
  const width = 304;
  const floor = 108;
  const top = 22;

  const x = (value: number) => left + width * value / upper;

  const p25 = distribution.p25.value;
  const p75 = distribution.p75.value;
  const median = distribution.median.value;

  const summary = bins.map(bin =>
    `${bin.from}–${bin.to} ${unit}, ${bin.count} mẫu`,
  ).join(". ");

  return (
    <figure className="tv2-histogram">
      <figcaption>
        <strong>{label}</strong>
        <span>n={n}</span>
      </figcaption>

      <svg
        viewBox="0 0 360 144"
        role="img"
        aria-label={`${label}. ${summary}. Hiện tại ${num(current)} ${unit}.`}
      >
        {p25 !== null && p75 !== null && (
          <rect
            x={x(p25)}
            y={top}
            width={Math.max(1, x(p75) - x(p25))}
            height={floor - top}
            className="tv2-band"
          />
        )}

        {[0, 0.5, 1].map(fraction => {
          const y = floor - fraction * (floor - top);

          return (
            <g key={fraction}>
              <line
                className="tv2-guide"
                x1={left}
                x2={left + width}
                y1={y}
                y2={y}
              />

              <text x={left - 5} y={y + 4} textAnchor="end">
                {num(maxCount * fraction, 0)}
              </text>
            </g>
          );
        })}

        {bins.map(bin => {
          const height = (floor - top) * bin.count / maxCount;

          return (
            <rect
              key={bin.from}
              x={x(bin.from) + 1}
              y={floor - height}
              width={Math.max(1, x(bin.to + 1) - x(bin.from) - 2)}
              height={height}
              rx={2}
              className="tv2-bar"
            >
              <title>
                {bin.from}–{bin.to} {unit} · {bin.count} mẫu
              </title>
            </rect>
          );
        })}

        {median !== null && (
          <line
            className="tv2-median"
            x1={x(median)}
            x2={x(median)}
            y1={top}
            y2={floor}
          />
        )}

        {current !== null && (
          <g>
            <line
              className="tv2-current"
              x1={x(current)}
              x2={x(current)}
              y1={top - 3}
              y2={floor}
            />

            <circle
              className="tv2-current-point"
              cx={x(current)}
              cy={top - 3}
              r={3}
            />

            <text
              x={Math.min(308, Math.max(52, x(current)))}
              y={13}
              textAnchor="middle"
            >
              {num(current)}
            </text>
          </g>
        )}

        <text x={left} y={126}>0</text>

        <text x={left + width / 2} y={126} textAnchor="middle">
          {num(upper / 2, 0)}
        </text>

        <text x={left + width} y={126} textAnchor="end">
          {num(upper, 0)}
        </text>

        <text x={left + width / 2} y={141} textAnchor="middle">
          {unit}
        </text>
      </svg>

      <div className="tv2-legend">
        <span><i className="tv2-key-current" />Hiện tại {num(current)}</span>
        <span><i className="tv2-key-median" />Trung vị {num(median)}</span>

        {p25 !== null && p75 !== null && (
          <span>
            <i className="tv2-key-band" />
            P25–P75 {num(p25)}–{num(p75)}
          </span>
        )}
      </div>

      <MissingSample n={n} minimum={20} purpose="hiện phân vị" />

      <details className="tc-details">
        <summary>Bảng tần số</summary>

        <SmallTable
          caption={`Tần số · ${label}`}
          headings={["Từ", "Đến", "Số mẫu"]}
        >
          {bins.map(bin => (
            <tr key={bin.from}>
              <th scope="row">{bin.from}</th>
              <td>{bin.to}</td>
              <td>{bin.count}</td>
            </tr>
          ))}
        </SmallTable>
      </details>
    </figure>
  );
}

const SWINGS = [
  ["D", "minor", "D · nhỏ"],
  ["D", "major", "D · lớn"],
  ["W", "minor", "W · nhỏ"],
  ["W", "major", "W · lớn"],
] as const;

export function StructureV2({ model }: { model: V2Model }) {
  const { structure, v2 } = model;
  const units = v2.units;

  const [selection, setSelection] = useState(0);

  const [frame, size, label] = SWINGS[selection];
  const reference = v2.swings[frame][size];
  const selected = structure[frame][size];

  const history = useMemo(
    () => [...reference.completed].reverse(),
    [reference.completed],
  );

  return (
    <section
      className="tc-section"
      data-testid="time-block-b"
      aria-label="B. Cấu trúc thời gian"
    >
      <header className="tv2-heading">
        <span className="tc-letter" aria-hidden="true">B</span>

        <div>
          <h3>Nhịp và thời gian xác nhận</h3>
          <p className="tc-muted">
            Cực trị, thời điểm xác nhận và thời lượng được ghi riêng.
          </p>
        </div>
      </header>

      <div className="tv2-grid tv2-stats">
        <Stat label="Tuổi nhịp nhỏ D" value={<NumField field={units.candles} suffix=" nến" />} />

        <Stat
          label="Thời gian thị trường"
          value={<NumField field={units.marketSessions} suffix=" phiên" />}
          note={`Thiếu ${num(units.missingSessions.value)} phiên`}
        />

        <Stat
          label="Thời gian lịch"
          value={<NumField field={units.calendarDays} suffix=" ngày" />}
        />

        <Stat
          label="Độ trễ xác nhận"
          value={<NumField field={units.confirmationLag} suffix=" phiên" />}
          note={`Đã biết ${num(units.confirmedAgo.value)} phiên`}
        />
      </div>

      <SmallTable
        caption="Nhịp hiện tại và phân bố nhịp cùng hướng, cùng cấp"
        headings={[
          "Khung",
          "Hướng",
          "Cực trị",
          "Xác nhận",
          "Tuổi",
          "Đã biết",
          "Trễ",
          "Nhịp trước",
          "Tỷ lệ",
          "n",
          "Min",
          "P25",
          "Trung vị",
          "P75",
          "Max",
          "Phân vị",
        ]}
      >
        {SWINGS.map(([tf, level, name]) => {
          const swing = structure[tf][level];
          const d = swing.history;
          const ref = v2.swings[tf][level];

          return (
            <tr key={name}>
              <th scope="row">{name}</th>

              <td>
                {swing.direction.value === "UP"
                  ? "Tăng"
                  : swing.direction.value === "DOWN" ? "Giảm" : "—"}
              </td>

              <td>{dateVi(swing.pivotDate.value)}</td>
              <td>{dateVi(swing.confirmedDate.value)}</td>

              <td><NumField field={swing.age} /></td>
              <td><NumField field={swing.knownAge} /></td>
              <td><NumField field={ref.currentLag} /></td>
              <td><NumField field={swing.previousDuration} /></td>
              <td><NumField field={swing.durationRatio} suffix="×" /></td>
              <td><NumField field={d.n} /></td>
              <td><NumField field={d.min} /></td>
              <td><NumField field={d.p25} /></td>
              <td><NumField field={d.median} /></td>
              <td><NumField field={d.p75} /></td>
              <td><NumField field={d.max} /></td>
              <td><NumField field={d.percentile} format={rank} /></td>
            </tr>
          );
        })}
      </SmallTable>

      <p className="tc-muted">
        D và W đo bằng khoảng nến của từng khung. Phân vị mô tả vị trí
        tuổi hiện tại giữa các nhịp đã hoàn tất của chính mã.
      </p>

      <div className="tv2-grid">
        {SWINGS.map(([tf, level, name]) => {
          const swing = structure[tf][level];
          const ref = v2.swings[tf][level];

          return (
            <div className="tv2-card" key={name}>
              <DurationHistogram
                values={ref.durations}
                current={swing.age.value}
                distribution={swing.history}
                label={`Độ dài nhịp ${name}`}
                unit={`nến ${tf}`}
              />

              <p className="tc-muted">
                Trung vị trễ xác nhận{" "}
                <NumField field={ref.lagHistory.median} suffix={` nến ${tf}`} />
                {" · "}n={ref.confirmationLags.length}
              </p>
            </div>
          );
        })}
      </div>

      <div className="tv2-toolbar">
        <h4>Nhịp đã hoàn tất</h4>

        <div role="group" aria-label="Chọn cấp nhịp" className="tv2-controls">
          {SWINGS.map(([, , name], index) => (
            <button
              key={name}
              type="button"
              aria-pressed={selection === index}
              onClick={() => setSelection(index)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      <SmallTable
        caption={`Lịch sử nhịp ${label}`}
        headings={["Hướng", "Từ", "Đến", "Ngày biết", "Độ dài"]}
      >
        {history.map((leg, index) => (
          <tr key={`${leg.from}-${leg.to}-${index}`}>
            <th scope="row">{leg.direction === "UP" ? "Tăng" : "Giảm"}</th>
            <td>{dateVi(leg.from)}</td>
            <td>{dateVi(leg.to)}</td>
            <td>{dateVi(leg.knownAt)}</td>
            <td>{leg.duration} nến {frame}</td>
          </tr>
        ))}

        {!history.length && (
          <EmptyRow columns={5}>
            Chưa có nhịp hoàn tất được xác nhận ở cấp này.
          </EmptyRow>
        )}
      </SmallTable>

      <p className="tc-muted">
        Bảng liệt kê mọi hướng. Phân bố chỉ dùng các nhịp cùng hướng
        đã vượt bộ lọc thời điểm xác nhận.
        {" "}Mẫu tham chiếu n={selected.history.n.value ?? 0}.
      </p>

      <SmallTable
        caption="Xu hướng Dow và thời gian tích lũy nền"
        headings={[
          "Khung",
          "Dow",
          "Từ",
          "Tuổi Dow",
          "Mẫu nền",
          "Đầu nền",
          "Cuối nền",
          "Số nến",
          "Tuần lịch",
          "Đang tạo",
          "Vượt nền",
        ]}
      >
        {(["D", "W"] as const).map(tf => {
          const { base, dow } = structure[tf];

          return (
            <tr key={tf}>
              <th scope="row">{tf}</th>
              <td>{dow.label.value ?? "—"}</td>
              <td>{dateVi(dow.since.value)}</td>
              <td><NumField field={dow.age} /></td>
              <td>{base.pattern.value ?? "—"}</td>
              <td>{dateVi(base.start.value)}</td>
              <td>{dateVi(base.end.value)}</td>
              <td><NumField field={base.bars} /></td>
              <td><NumField field={base.calendarWeeks} /></td>

              <td>
                {base.ongoing.value === null
                  ? "—"
                  : base.ongoing.value ? "Có" : "Không"}
              </td>

              <td>{base.breakout.value ?? "—"}</td>
            </tr>
          );
        })}
      </SmallTable>

      <TimeSpace3D model={model} />
    </section>
  );
}

export function StageV2({ model }: { model: V2Model }) {
  const { stage, v2 } = model;

  const methods = [
    ["MTF3-D", stage.D],
    ["MTF3-W", stage.W],
    ["MTF3-M", stage.M],
    ["Weinstein W30", stage.W30],
  ] as const;

  const rows = methods.flatMap(([method, reading]) =>
    (reading.segments.value ?? []).map(segment => ({
      method,
      reading,
      segment,
    })),
  ).sort((a, b) =>
    b.segment.from.localeCompare(a.segment.from) ||
    a.method.localeCompare(b.method),
  );

  const weeks = stage.W.availableBars.value ?? 0;
  const months = stage.M.availableBars.value ?? 0;

  return (
    <section
      className="tc-section"
      data-testid="time-block-c"
      aria-label="C. Giai đoạn thị trường"
    >
      <header className="tv2-heading">
        <span className="tc-letter" aria-hidden="true">C</span>
        <h3>Giai đoạn thị trường</h3>
      </header>

      <div className="tv2-source-line">
        <strong>Khung lớn</strong>

        <span>
          MTF3-W {weeks}/{stage.W.requiredBars.value ?? 220}
          {" · "}{stage.W.label.value ?? "Chưa đủ dữ liệu"}
        </span>

        <span>
          MTF3-M {months}/{stage.M.requiredBars.value ?? 220}
          {" · "}{stage.M.label.value ?? "Chưa đủ dữ liệu"}
        </span>
      </div>

      <SmallTable
        caption="Stage hiện tại theo phương pháp"
        headings={[
          "Phương pháp",
          "Stage",
          "Trạng thái",
          "Bắt đầu",
          "Ngày biết",
          "Tuổi",
          "Đã biết",
          "n",
          "Trung vị",
          "P25–P75",
          "Phân vị",
          "Có / cần",
        ]}
      >
        {methods.map(([method, reading]) => {
          const d = reading.history;

          return (
            <tr key={method}>
              <th scope="row">{method}</th>

              <td title={reading.stage.reason}>
                {reading.stage.value ?? "—"}
              </td>

              <td>{reading.label.value ?? reading.label.reason}</td>
              <td>{dateVi(reading.start.value)}</td>
              <td>{dateVi(reading.knownAt.value)}</td>

              <td><NumField field={reading.age} /></td>
              <td><NumField field={reading.knownAge} /></td>
              <td><NumField field={d.n} /></td>
              <td><NumField field={d.median} /></td>

              <td>
                {d.p25.value !== null && d.p75.value !== null
                  ? `${num(d.p25.value)}–${num(d.p75.value)}`
                  : "—"}
              </td>

              <td><NumField field={d.percentile} format={rank} /></td>

              <td>
                {reading.availableBars.value ?? 0}/
                {reading.requiredBars.value ?? "—"}
              </td>
            </tr>
          );
        })}
      </SmallTable>

      {methods.map(([method, reading]) => {
        const count = reading.availableBars.value ?? 0;
        const required = reading.requiredBars.value ?? 0;

        return count < required ? (
          <p key={method} className="tv2-missing">
            {method} cần {required} {frameUnit(reading.frame)} đã đóng,
            hiện có {count}. Còn thiếu {required - count}.
          </p>
        ) : null;
      })}

      <h4>Lịch sử chuyển giai đoạn</h4>

      <p className="tc-muted">
        {v2.longHistory.used
          ? "Lịch sử tham chiếu lấy từ D dài đã đối chiếu. Tuổi hiện tại D và Weinstein W30 giữ theo chuỗi TA gần đây."
          : "Lịch sử được dựng từ chuỗi TA đã đóng."}
        {" "}Đoạn thiếu đầu kỳ và đoạn đang chạy được ghi riêng.
      </p>

      <SmallTable
        caption={`Toàn bộ lịch sử Stage · ${rows.length} đoạn`}
        testId="time-v2-stage-history"
        headings={[
          "Phương pháp",
          "Stage",
          "Từ",
          "Đến",
          "Ngày biết",
          "Độ dài",
          "Trạng thái",
        ]}
      >
        {rows.map(({ method, reading, segment }, index) => (
          <tr key={`${method}-${segment.from}-${index}`}>
            <th scope="row">{method}</th>
            <td>{segment.stage}</td>
            <td>{dateVi(segment.from)}</td>
            <td>{dateVi(segment.to)}</td>
            <td>{dateVi(segment.knownAt)}</td>

            <td>
              {segment.duration} {frameUnit(reading.frame)}
            </td>

            <td>
              {segment.current ? "Đang diễn ra" : "Đã kết thúc"}
              {segment.clipped && " · Thiếu đầu kỳ"}
            </td>
          </tr>
        ))}

        {!rows.length && (
          <EmptyRow columns={7}>
            Chưa có giai đoạn xác nhận được trong phạm vi dữ liệu.
          </EmptyRow>
        )}
      </SmallTable>

      <MissingSample
        n={stage.D.history.n.value ?? 0}
        minimum={10}
        purpose="hiện trung vị Stage D cùng loại"
      />
    </section>
  );
}
```

## 9. Khối E — Mùa vụ

```tsx
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/SeasonHeatmap.tsx

import {
  useMemo,
  useState,
  type KeyboardEvent,
} from "react";

import type {
  Interval,
  SeasonBucket,
  SeasonObservation,
  Significance,
} from "../../../../lib/time-center";

import {
  NumField,
  SmallTable,
  num,
  pct,
  type V2Model,
} from "./TimeV2Shared";

const SIGNIFICANCE: Record<Significance, string> = {
  "goi-y": "Gợi ý thống kê",
  "chua-co-y-nghia": "Chưa có ý nghĩa",
  "chua-du-mau": "Chưa đủ điều kiện",
};

export interface MonthMatrix {
  years: number[];
  rows: (number | null)[][];
  maxAbs: number;
}

export function monthMatrix(
  observations: readonly SeasonObservation[],
): MonthMatrix {
  const map = new Map<number, (number | null)[]>();
  let maxAbs = 0;

  for (const item of observations) {
    if (
      !Number.isInteger(item.block) ||
      !Number.isInteger(item.g) ||
      item.g < 0 ||
      item.g >= 12 ||
      !Number.isFinite(item.x)
    ) continue;

    let row = map.get(item.block);

    if (!row) {
      row = Array<number | null>(12).fill(null);
      map.set(item.block, row);
    }

    row[item.g] = item.x;
    maxAbs = Math.max(maxAbs, Math.abs(item.x));
  }

  const years = [...map.keys()].sort((a, b) => a - b);

  return {
    years,
    rows: years.map(year => map.get(year)!),
    maxAbs: Math.max(maxAbs, 0.0001),
  };
}

function intervalText(interval?: Interval | null) {
  return interval
    ? `${pct(interval[0])} đến ${pct(interval[1])}`
    : "—";
}

function ErrorBar({
  interval,
  center,
  maxAbs,
  label,
}: {
  interval: Interval | null | undefined;
  center: number | null | undefined;
  maxAbs: number;
  label: string;
}) {
  if (!interval || center == null) {
    return <span className="tc-muted">—</span>;
  }

  const x = (value: number) =>
    68 + 60 * Math.max(-1, Math.min(1, value / maxAbs));

  const left = x(interval[0]);
  const right = x(interval[1]);

  return (
    <div className="tv2-errorbar">
      <svg
        viewBox="0 0 136 22"
        role="img"
        aria-label={`${label}. ${intervalText(interval)}`}
      >
        <line x1={8} x2={128} y1={11} y2={11} className="tv2-guide" />
        <line x1={68} x2={68} y1={2} y2={20} className="tv2-zero" />

        <line
          x1={left}
          x2={right}
          y1={11}
          y2={11}
          className="tv2-ci-line"
        />

        {[left, right].map((value, index) => (
          <line
            key={index}
            x1={value}
            x2={value}
            y1={6}
            y2={16}
            className="tv2-ci-line"
          />
        ))}

        <circle cx={x(center)} cy={11} r={3} className="tv2-ci-dot" />
      </svg>

      <span>{intervalText(interval)}</span>
    </div>
  );
}

function inferenceScale(buckets: readonly SeasonBucket[]): number {
  let maximum = 0.001;

  for (const bucket of buckets) {
    for (const interval of [
      bucket.inference?.medianCI95.value,
      bucket.inference?.effectCI95.value,
    ]) {
      if (!interval) continue;

      maximum = Math.max(
        maximum,
        Math.abs(interval[0]),
        Math.abs(interval[1]),
      );
    }
  }

  return maximum;
}

function SignificanceBadge({ bucket }: { bucket: SeasonBucket }) {
  const significance = bucket.significance ?? "chua-du-mau";

  return (
    <span
      className="tv2-significance"
      data-significance={significance}
      title={bucket.inference?.q.reason}
    >
      {SIGNIFICANCE[significance]}
    </span>
  );
}

function MonthCard({
  bucket,
  scale,
  current,
}: {
  bucket: SeasonBucket;
  scale: number;
  current: boolean;
}) {
  const d = bucket.distribution;
  const inference = bucket.inference;
  const n = bucket.n.value ?? 0;

  return (
    <article
      className="tv2-card tv2-month"
      data-current-month={current || undefined}
    >
      <header className="tv2-card-head">
        <h4>{bucket.label}</h4>
        <span className="tv2-count">n={n}</span>
      </header>

      <strong className="tv2-month-value">
        <NumField field={d.median} format={pct} />
      </strong>

      <small>Trung vị lợi suất tháng</small>

      {n >= 10 ? (
        <>
          <div className="tv2-meta">
            <span>Min {pct(d.min.value)}</span>
            <span>Max {pct(d.max.value)}</span>
          </div>

          <div>
            <small>KTC 95% trung vị</small>

            <ErrorBar
              interval={inference?.medianCI95.value}
              center={d.median.value}
              maxAbs={scale}
              label={`${bucket.label}, KTC trung vị`}
            />
          </div>
        </>
      ) : (
        <p className="tv2-missing">
          Cần thêm {10 - n} mẫu để hiện trung vị và min/max.
        </p>
      )}

      {n >= 20 ? (
        <div className="tv2-month-detail">
          <span>
            P25–P75 {pct(d.p25.value)} – {pct(d.p75.value)}
          </span>

          <span>Dương {pct(bucket.positiveShare.value)}</span>

          <span>
            Wilson 90% {intervalText(inference?.wilson90.value)}
          </span>
        </div>
      ) : (
        <p className="tv2-missing">
          Cần thêm {20 - n} mẫu để hiện phân vị và tỷ lệ dương.
        </p>
      )}

      <div>
        <small>Chênh lệch trung vị và KTC 95%</small>

        <ErrorBar
          interval={inference?.effectCI95.value}
          center={inference?.effect.value}
          maxAbs={scale}
          label={`${bucket.label}, KTC chênh lệch`}
        />
      </div>

      <div className="tv2-meta">
        <span>p {num(inference?.p.value, 4)}</span>
        <span>q (BH) {num(inference?.q.value, 4)}</span>
      </div>

      <SignificanceBadge bucket={bucket} />
    </article>
  );
}

function WeekdayTable({
  buckets,
}: {
  buckets: readonly SeasonBucket[];
}) {
  const scale = inferenceScale(buckets);

  return (
    <SmallTable
      caption="Lợi suất theo thứ trong tuần"
      headings={[
        "Thứ",
        "n",
        "Trung bình",
        "Trung vị",
        "Min",
        "Max",
        "P25",
        "P75",
        "Dương",
        "Wilson 90%",
        "KTC 95% trung vị",
        "Chênh lệch",
        "KTC 95% chênh lệch",
        "p",
        "q (BH)",
        "Đánh giá",
      ]}
    >
      {buckets.map(bucket => {
        const d = bucket.distribution;
        const inference = bucket.inference;
        const n = bucket.n.value ?? 0;

        return (
          <tr key={bucket.key}>
            <th scope="row">{bucket.label}</th>
            <td>{n}</td>
            <td><NumField field={bucket.mean} format={pct} /></td>
            <td><NumField field={d.median} format={pct} /></td>
            <td>{n >= 10 ? pct(d.min.value) : "—"}</td>
            <td>{n >= 10 ? pct(d.max.value) : "—"}</td>
            <td>{pct(d.p25.value)}</td>
            <td>{pct(d.p75.value)}</td>
            <td>{pct(bucket.positiveShare.value)}</td>
            <td>{intervalText(inference?.wilson90.value)}</td>

            <td>
              <ErrorBar
                interval={inference?.medianCI95.value}
                center={d.median.value}
                maxAbs={scale}
                label={`${bucket.label}, KTC trung vị`}
              />
            </td>

            <td>{pct(inference?.effect.value)}</td>

            <td>
              <ErrorBar
                interval={inference?.effectCI95.value}
                center={inference?.effect.value}
                maxAbs={scale}
                label={`${bucket.label}, KTC chênh lệch`}
              />
            </td>

            <td>{num(inference?.p.value, 4)}</td>
            <td title={inference?.q.reason}>{num(inference?.q.value, 4)}</td>
            <td><SignificanceBadge bucket={bucket} /></td>
          </tr>
        );
      })}
    </SmallTable>
  );
}

export function MonthNumberTable({
  matrix,
  caption = "Lợi suất tháng theo năm",
}: {
  matrix: MonthMatrix;
  caption?: string;
}) {
  return (
    <SmallTable
      caption={caption}
      headings={[
        "Năm",
        ...Array.from({ length: 12 }, (_, i) => `T${i + 1}`),
      ]}
      testId="time-v2-month-table"
    >
      {matrix.years.map((year, row) => (
        <tr key={year}>
          <th scope="row">{year}</th>

          {matrix.rows[row].map((value, column) => (
            <td key={column}>
              {pct(value, 2)}
            </td>
          ))}
        </tr>
      ))}
    </SmallTable>
  );
}

export function MonthHeatmap({
  observations,
}: {
  observations: readonly SeasonObservation[];
}) {
  const matrix = useMemo(
    () => monthMatrix(observations),
    [observations],
  );

  const [selected, setSelected] = useState({ row: 0, column: 0 });

  if (!matrix.years.length) {
    return (
      <p className="tc-empty">
        Chưa có hai tháng liên tiếp đạt điều kiện tính lợi suất.
      </p>
    );
  }

  const row = Math.min(selected.row, matrix.rows.length - 1);
  const column = selected.column;

  const cellWidth = 48;
  const cellHeight = 25;
  const left = 56;
  const top = 28;

  const describe = (r: number, c: number) => {
    const value = matrix.rows[r][c];

    return `Tháng ${c + 1}/${matrix.years[r]} · ${
      value === null ? "Không có quan sát hợp lệ" : pct(value, 2)
    }`;
  };

  const move = (event: KeyboardEvent<SVGSVGElement>) => {
    let r = row;
    let c = column;

    switch (event.key) {
      case "ArrowLeft":
        c--;
        break;

      case "ArrowRight":
        c++;
        break;

      case "ArrowUp":
        r--;
        break;

      case "ArrowDown":
        r++;
        break;

      case "Home":
        c = 0;
        break;

      case "End":
        c = 11;
        break;

      default:
        return;
    }

    event.preventDefault();

    setSelected({
      row: Math.max(0, Math.min(matrix.rows.length - 1, r)),
      column: Math.max(0, Math.min(11, c)),
    });
  };

  return (
    <figure className="tv2-heatmap">
      <figcaption>
        <strong>Lợi suất tháng × năm</strong>
        {" · "}Mỗi ô là một tháng đã hoàn tất.
      </figcaption>

      <div className="tv2-heat-scroll">
        <svg
          width={left + 12 * cellWidth + 8}
          height={top + matrix.years.length * cellHeight + 8}
          tabIndex={0}
          role="group"
          aria-label="Bản đồ lợi suất. Dùng bốn phím mũi tên để đọc từng ô."
          onKeyDown={move}
          data-testid="time-v2-heatmap"
        >
          {Array.from({ length: 12 }, (_, c) => (
            <text
              key={c}
              x={left + (c + 0.5) * cellWidth}
              y={17}
              textAnchor="middle"
            >
              T{c + 1}
            </text>
          ))}

          {matrix.years.map((year, r) => (
            <g key={year}>
              <text
                x={left - 8}
                y={top + r * cellHeight + 17}
                textAnchor="end"
              >
                {year}
              </text>

              {matrix.rows[r].map((value, c) => {
                const intensity = value === null
                  ? 0
                  : Math.min(1, Math.abs(value) / matrix.maxAbs);

                const active = row === r && column === c;

                const x = left + c * cellWidth;
                const y = top + r * cellHeight;

                return (
                  <g
                    key={c}
                    onMouseEnter={() => setSelected({ row: r, column: c })}
                    onClick={() => setSelected({ row: r, column: c })}
                  >
                    <title>{describe(r, c)}</title>

                    <rect
                      x={x + 1}
                      y={y + 1}
                      width={cellWidth - 2}
                      height={cellHeight - 2}
                      rx={3}
                      className={
                        value === null
                          ? "tv2-cell-missing"
                          : "tv2-cell"
                      }
                      fillOpacity={value === null ? 1 : 0.08 + intensity * 0.66}
                      stroke={active ? "var(--q-text)" : "none"}
                      strokeWidth={active ? 1.5 : 0}
                    />

                    <text
                      x={x + cellWidth / 2}
                      y={y + 17}
                      textAnchor="middle"
                      className="tv2-cell-text"
                    >
                      {value === null
                        ? "—"
                        : `${value > 0 ? "+" : ""}${num(value * 100, 1)}`}
                    </text>
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
      </div>

      <output className="tv2-readout" aria-live="polite">
        {describe(row, column)}
      </output>

      <p className="tc-muted">
        Đơn vị %. Độ đậm biểu thị độ lớn tuyệt đối trên thang đối xứng
        từ −{pct(matrix.maxAbs)} đến +{pct(matrix.maxAbs)}.
        Dấu cộng và trừ biểu thị hướng. Dấu — biểu thị thiếu dữ liệu.
      </p>

      <details className="tc-details">
        <summary>Bảng số liệu tháng × năm</summary>
        <MonthNumberTable matrix={matrix} />
      </details>
    </figure>
  );
}

export default function SeasonV2({ model }: { model: V2Model }) {
  const { season, longHistory } = model.v2;

  const scale = inferenceScale(season.months);
  const month = Number(model.context.today.slice(5, 7));

  return (
    <section
      className="tc-section"
      data-testid="time-block-e"
      aria-label="E. Mùa vụ"
    >
      <header className="tv2-heading">
        <span className="tc-letter" aria-hidden="true">E</span>

        <div>
          <h3>Mùa vụ</h3>

          <p className="tc-muted">
            {season.completedMonths.value ?? 0} lợi suất tháng hoàn tất
            {" · "}{season.eligibleDailyReturns.value ?? 0} lợi suất ngày
            {" · "}Loại tháng {season.excludedMTD.value ?? "—"}
          </p>
        </div>
      </header>

      <div className="tv2-method">
        <strong>Khoảng tin cậy chứa 0 = chưa có ý nghĩa thống kê</strong>

        <p>
          Đọc quy tắc này với KTC 95% của chênh lệch trung vị so với
          toàn mẫu cùng kỳ đo. Wilson 90% mô tả tỷ lệ quan sát dương.
        </p>

        <p>
          BH điều chỉnh riêng họ 12 tháng và họ 5 thứ.
          Huy hiệu gợi ý cần q ≤ 0,10 và KTC chênh lệch nằm về một phía
          của 0. Đây là thống kê mô tả lịch sử.
        </p>

        <p>
          Các thanh lỗi trong cùng nhóm dùng chung thang đo.
          Vạch giữa là 0. Chấm tròn biểu thị ước lượng trung tâm.
        </p>
      </div>

      {season.inferenceMode !== "worker" && (
        <p className="tc-warning">
          Chưa chạy lấy mẫu trong worker. KTC bootstrap, p và q có thể để trống.
        </p>
      )}

      {season.excludedIncompleteMonths > 0 && (
        <p className="tc-warning">
          Đã loại {season.excludedIncompleteMonths} lợi suất do thiếu
          phiên cuối kỳ ở một trong hai đầu tháng.
          SEAS ghi nhận {season.seasCompletedMonths} quan sát trước bước này.
        </p>
      )}

      <div className="tv2-grid tv2-month-grid">
        {season.months.map(bucket => (
          <MonthCard
            key={bucket.key}
            bucket={bucket}
            scale={scale}
            current={bucket.key === month}
          />
        ))}
      </div>

      <WeekdayTable buckets={season.weekdays} />

      {longHistory.used ? (
        <MonthHeatmap observations={season.observations} />
      ) : (
        <p className="tv2-missing">
          Bản đồ tháng × năm sẽ hiện khi chuỗi D dài vượt bước đối chiếu
          cơ sở giá và ngày cuối.
        </p>
      )}

      {season.monthEndWarnings.length > 0 && (
        <details className="tc-details">
          <summary>
            Kiểm tra phiên cuối tháng · {season.monthEndWarnings.length} mốc
          </summary>

          <SmallTable
            caption="Các tháng thiếu phiên cuối kỳ"
            headings={[
              "Tháng",
              "Quan sát cuối",
              "Phiên dự kiến",
              "Thiếu",
              "Lịch",
            ]}
          >
            {season.monthEndWarnings.map(item => (
              <tr key={item.month}>
                <th scope="row">{item.month}</th>
                <td>{dateVi(item.observed)}</td>
                <td>{dateVi(item.expected)}</td>
                <td>{item.missingSessions}</td>
                <td>{item.verified ? "Gateway" : "Ước tính"}</td>
              </tr>
            ))}
          </SmallTable>
        </details>
      )}
    </section>
  );
}
```

## 10. Khối F — Lịch sự kiện

```tsx
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/EventsBlockV2.tsx

import { useMemo, useState } from "react";

import {
  toIcs,
  vnClock,
  type CalendarEventV2,
  type SourceState,
} from "../../../../lib/time-center";

import type {
  TimeCenterProps,
  TimeCenterResult,
} from "./useTimeCenter";

import { dateVi, type V2Model } from "./TimeV2Shared";

type Filter = "all" | "upcoming" | "past" | "conflict";

const FILTERS: readonly [Filter, string][] = [
  ["all", "Tất cả"],
  ["upcoming", "Chưa kết thúc"],
  ["past", "Đã qua"],
  ["conflict", "Mâu thuẫn"],
];

export function downloadTimeIcs(
  ticker: string,
  events: readonly CalendarEventV2[],
): boolean {
  const content = toIcs(events);

  if (!content.includes("BEGIN:VEVENT")) return false;

  const symbol = ticker
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 20);

  const blob = new Blob([content], {
    type: "text/calendar;charset=utf-8",
  });

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  try {
    anchor.href = url;
    anchor.download = `${symbol || "QUANTA"}-lich-su-kien.ics`;
    anchor.hidden = true;

    document.body.appendChild(anchor);
    anchor.click();

    return true;
  } finally {
    anchor.remove();

    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }
}

function SourceStatus({
  name,
  state,
  received,
  loading,
  error,
}: {
  name: string;
  state: SourceState;
  received: number | null;
  loading?: boolean;
  error?: boolean;
}) {
  const available = state === "available";

  const status = state === "not-applicable"
    ? "Không áp dụng"
    : available
      ? error ? "Có bản đã nhận · Lỗi làm mới" : "Đã nhận"
      : loading
        ? "Đang tải"
        : error ? "Không tải được" : "Chưa có bản dữ liệu";

  return (
    <div
      className="tv2-source-status"
      data-quality={available && !error ? "ok" : available || loading ? "partial" : "na"}
    >
      <strong>{name}</strong>
      <span>{status}</span>

      {received !== null && (
        <small>Nhận lúc {vnClock(received).iso}</small>
      )}
    </div>
  );
}

function eventRange(event: CalendarEventV2): string {
  const from = event.from.value;
  const to = event.to.value;

  if (!from || !to) return "Chưa xác định ngày";

  return from === to
    ? dateVi(from)
    : `${dateVi(from)} – ${dateVi(to)}`;
}

function EventCard({
  event,
  dates,
  onJump,
  canJump,
  onExport,
}: {
  event: CalendarEventV2;
  dates: ReadonlySet<string>;
  onJump?: (date: string) => void;
  canJump?: (date: string) => boolean;
  onExport: (events: readonly CalendarEventV2[]) => void;
}) {
  const date = event.jumpDate;

  const jumpable = Boolean(
    date &&
    !event.conflict &&
    !event.estimated &&
    dates.has(date) &&
    onJump &&
    (!canJump || canJump(date)),
  );

  const settlement = event.settlementPosition.value;

  return (
    <article
      className="tv2-event"
      data-conflict={event.conflict || undefined}
      data-event-kind={event.kind}
      data-event-id={event.id}
    >
      <div className="tv2-event-date">
        <strong>{eventRange(event)}</strong>

        <span>
          {event.estimated ? "Dự kiến" : "Ngày đã ghi nhận"}
        </span>
      </div>

      <div className="tv2-event-content">
        <h4>{event.label.value ?? event.kind}</h4>

        {(event.rightType || event.category) && (
          <p className="tc-muted">
            Loại quyền · {[event.rightType, event.category]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}

        {event.conflict ? (
          <p className="tc-warning">
            Ngày mâu thuẫn giữa các nguồn. Cần đối chiếu công bố gốc.
          </p>
        ) : (
          <strong className="tv2-countdown">
            {event.countdownText.value ?? event.countdownText.reason}
          </strong>
        )}

        {settlement && !event.conflict && (
          <p className="tc-muted">
            Ngày thanh toán giả định nằm{" "}
            {settlement === "BEFORE"
              ? "trước"
              : settlement === "INSIDE" ? "trong" : "sau"}
            {" "}khoảng sự kiện.
          </p>
        )}

        {event.quality !== "ok" && (
          <p className="tc-muted">{event.reason}</p>
        )}
      </div>

      <div className="tv2-event-actions">
        {jumpable && date && onJump && (
          <button
            type="button"
            onClick={() => onJump(date)}
            aria-label={`Tới nến ${date} · ${event.label.value ?? event.kind}`}
          >
            Tới nến
          </button>
        )}

        <button
          type="button"
          disabled={event.conflict}
          title={
            event.conflict
              ? "Không xuất mốc có ngày mâu thuẫn"
              : "Tải sự kiện cả ngày theo chuẩn iCalendar"
          }
          onClick={() => onExport([event])}
        >
          Xuất lịch (.ics)
        </button>
      </div>
    </article>
  );
}

export default function EventsBlockV2({
  model,
  data,
  props,
}: {
  model: V2Model;
  data: TimeCenterResult;
  props: TimeCenterProps;
}) {
  const { context, v2 } = model;
  const { agenda } = v2;

  const [filter, setFilter] = useState<Filter>("all");
  const [notice, setNotice] = useState("");

  const dates = useMemo(
    () => new Set(context.closedDaily.map(bar => bar.date)),
    [context.closedDaily],
  );

  const events = useMemo(() => {
    const list = agenda.events.filter(event => {
      if (filter === "conflict") return event.conflict;

      if (filter === "past") return event.status.value === "PAST";

      if (filter === "upcoming") return event.status.value !== "PAST";

      return true;
    });

    const future = list.filter(event => event.status.value !== "PAST");
    const past = list.filter(event => event.status.value === "PAST");

    return [...future, ...past.reverse()];
  }, [agenda.events, filter]);

  function exportEvents(items: readonly CalendarEventV2[]) {
    try {
      const success = downloadTimeIcs(context.ticker, items);

      setNotice(success
        ? "Đã tạo tệp lịch."
        : "Không có mốc hợp lệ để xuất lịch.");
    } catch {
      setNotice("Trình duyệt chưa tải được tệp lịch.");
    }
  }

  return (
    <section
      className="tc-section"
      data-testid="time-block-f"
      aria-label="F. Lịch sự kiện"
    >
      <header className="tv2-heading">
        <span className="tc-letter" aria-hidden="true">F</span>

        <div>
          <h3>Lịch sự kiện</h3>
          <p className="tc-muted">
            Quyền, ĐHĐCĐ, cuộc họp và kết quả kinh doanh
          </p>
        </div>
      </header>

      <div className="tv2-grid">
        <SourceStatus
          name="Quyền và cuộc họp"
          state={agenda.corporate}
          received={agenda.corporateKnownAt}
          loading={data.corporateLoading}
          error={data.corporateError}
        />

        <SourceStatus
          name="Kết quả kinh doanh"
          state={agenda.earnings}
          received={agenda.earningsKnownAt}
          loading={data.earningsLoading}
          error={data.earningsError}
        />
      </div>

      {data.eventsWarning && (
        <p className="tc-warning">{data.eventsWarning}</p>
      )}

      {agenda.conflicts > 0 && (
        <p className="tc-warning">
          {agenda.conflicts} mốc có ngày mâu thuẫn.
          Các mốc này được giữ để đối chiếu và bị loại khỏi tệp lịch.
        </p>
      )}

      {agenda.nearest.value && (
        <div className="tv2-source-line">
          <strong>Mốc gần nhất</strong>

          <span>{agenda.nearest.value.label.value}</span>

          <span>
            {agenda.nearest.value.countdownText.value ??
              agenda.nearest.value.countdownText.reason}
          </span>
        </div>
      )}

      {!context.isIndex && (
        <div className="tv2-toolbar">
          <div
            className="tv2-controls"
            role="group"
            aria-label="Lọc lịch sự kiện"
          >
            {FILTERS.map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!events.some(event => !event.conflict)}
            onClick={() => exportEvents(events)}
          >
            Xuất các mốc đang xem (.ics)
          </button>
        </div>
      )}

      <div role="status" aria-live="polite" className="tv2-notice">
        {notice}
      </div>

      <div className="tv2-event-list">
        {events.map(event => (
          <EventCard
            key={`${event.id}-${event.from.value}-${event.to.value}`}
            event={event}
            dates={dates}
            onJump={props.onJump}
            canJump={props.canJump}
            onExport={exportEvents}
          />
        ))}
      </div>

      {!events.length && (
        <p className="tc-empty">
          {context.isIndex
            ? "Chỉ số không áp dụng lịch quyền và lịch doanh nghiệp."
            : data.eventsLoading
              ? "Đang nhận lịch sự kiện…"
              : agenda.events.length
                ? "Không có sự kiện phù hợp bộ lọc."
                : agenda.nearest.reason}
        </p>
      )}

      <p className="tc-muted">
        Tới nến chỉ khả dụng với ngày thực đã có nến đóng trên biểu đồ.
        Lịch dự kiến có thể thay đổi khi doanh nghiệp công bố thông tin mới.
      </p>
    </section>
  );
}
```

## 11. Khối H — Benchmark và thời gian dưới đỉnh

```tsx
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/MarketTimeBlock.tsx

import { useMemo } from "react";

import type {
  BenchmarkResult,
  DrawdownTime,
} from "../../../../lib/time-center";

import { DurationHistogram } from "./DurationCharts";

import {
  EmptyRow,
  NumField,
  SmallTable,
  Stat,
  dateVi,
  num,
  pct,
  type V2Model,
} from "./TimeV2Shared";

function CorrelationChart({
  benchmark,
}: {
  benchmark: BenchmarkResult;
}) {
  const points = benchmark.rolling60;
  const visible = points.slice(-180);

  if (!visible.length) {
    return (
      <p className="tv2-missing">
        {benchmark.correlation60.reason}
      </p>
    );
  }

  const x = (i: number) =>
    34 + 298 * i / Math.max(1, visible.length - 1);

  const y = (value: number) =>
    64 - Math.max(-1, Math.min(1, value)) * 48;

  return (
    <figure className="tv2-correlation">
      <figcaption>Tương quan trượt · 60 phiên</figcaption>

      <svg
        viewBox="0 0 360 144"
        role="img"
        aria-label={
          `Tương quan 60 phiên từ ${visible[0].date} ` +
          `đến ${visible[visible.length - 1].date}. ` +
          `Giá trị cuối ${num(benchmark.correlation60.value, 3)}.`
        }
      >
        {[-1, 0, 1].map(value => (
          <g key={value}>
            <line
              x1={34}
              x2={332}
              y1={y(value)}
              y2={y(value)}
              className={value === 0 ? "tv2-zero" : "tv2-guide"}
            />

            <text x={25} y={y(value) + 4} textAnchor="end">
              {value}
            </text>
          </g>
        ))}

        <polyline
          points={visible.map((point, i) =>
            `${x(i)},${y(point.value)}`,
          ).join(" ")}
          className="tv2-correlation-line"
          fill="none"
          strokeWidth={2}
        />

        <circle
          cx={x(visible.length - 1)}
          cy={y(visible[visible.length - 1].value)}
          r={3}
          className="tv2-current-point"
        />

        <text x={34} y={134}>{dateVi(visible[0].date)}</text>

        <text x={332} y={134} textAnchor="end">
          {dateVi(visible[visible.length - 1].date)}
        </text>
      </svg>

      <details className="tc-details">
        <summary>Bảng tương quan trượt</summary>

        <SmallTable
          caption="Tương quan 60 phiên theo ngày"
          headings={["Ngày", "Tương quan"]}
        >
          {[...points].reverse().map(point => (
            <tr key={point.date}>
              <th scope="row">{dateVi(point.date)}</th>
              <td>{num(point.value, 4)}</td>
            </tr>
          ))}
        </SmallTable>
      </details>
    </figure>
  );
}

function BenchmarkCard({ model }: { model: V2Model }) {
  const benchmark = model.v2.benchmark;

  return (
    <article className="tv2-card" data-testid="time-v2-benchmark">
      <h4>So với VN-Index</h4>

      {!benchmark ? (
        <p className="tc-empty">
          {model.context.isIndex
            ? "Chế độ chỉ số chưa có chuỗi đối chiếu riêng."
            : model.context.replay
              ? "Chưa có bản lưu VN-Index đúng thời điểm hồi phát."
              : "Chưa nhận được chuỗi ngày VN-Index từ biểu đồ."}
        </p>
      ) : (
        <>
          <p className="tc-muted">
            {benchmark.commonDates} ngày chung
            {" · "}Đến {dateVi(benchmark.through)}
          </p>

          <div className="tv2-grid tv2-comparison">
            <Stat
              label={model.context.ticker}
              value={benchmark.stock.stage.value ?? "—"}
              note={
                <NumField field={benchmark.stock.age} suffix=" phiên" />
              }
            />

            <Stat
              label="VN-Index"
              value={benchmark.index.stage.value ?? "—"}
              note={
                <NumField field={benchmark.index.age} suffix=" phiên" />
              }
            />
          </div>

          <div className="tv2-source-line">
            <strong>Tương quan 60 phiên</strong>

            <NumField
              field={benchmark.correlation60}
              format={value => num(value, 3)}
            />
          </div>

          <CorrelationChart benchmark={benchmark} />

          {benchmark.phaseDifferenceDeg.value !== null ? (
            <div className="tv2-method">
              <strong>
                Lệch pha chu kỳ{" "}
                <NumField field={benchmark.phaseDifferenceDeg} suffix="°" />
              </strong>

              <p>
                Chu kỳ mã {num(benchmark.stockPeriod.value)} phiên
                {" · "}VN-Index {num(benchmark.indexPeriod.value)} phiên.
              </p>

              <p>{benchmark.phaseDifferenceDeg.reason}</p>
            </div>
          ) : (
            <p className="tv2-missing">
              Pha chu kỳ · {benchmark.phaseDifferenceDeg.reason}
            </p>
          )}

          {benchmark.warnings.map(warning => (
            <p key={warning} className="tc-warning">{warning}</p>
          ))}
        </>
      )}
    </article>
  );
}

function DrawdownCard({ drawdown }: { drawdown: DrawdownTime }) {
  const values = useMemo(
    () => drawdown.completed.map(item => item.underwaterSessions),
    [drawdown.completed],
  );

  const current = drawdown.current;

  return (
    <article className="tv2-card" data-testid="time-v2-drawdown">
      <h4>Thời lượng dưới đỉnh</h4>

      <p className="tc-muted">{drawdown.label} · Chuỗi TA gần đây</p>

      <div className="tv2-grid tv2-comparison">
        <Stat
          label="Đợt hiện tại"
          value={
            <NumField field={drawdown.currentUnderwater} suffix=" phiên" />
          }
          note={current
            ? `Đỉnh ${dateVi(current.peakDate)}`
            : "Chưa có đợt đang chạy"}
        />

        <Stat
          label="So với đỉnh"
          value={<NumField field={drawdown.currentDepth} format={pct} />}
          note={current
            ? `Sâu nhất ${pct(current.depth)}`
            : "Theo giá đóng cửa"}
        />
      </div>

      <DurationHistogram
        values={values}
        current={current?.underwaterSessions ?? null}
        distribution={drawdown.underwaterHistory}
        label="Số phiên dưới đỉnh của các đợt đã hoàn tất"
        unit="phiên"
      />

      <p>
        Trung vị từ đỉnh đến phục hồi{" "}
        <NumField field={drawdown.recoveryHistory.median} suffix=" phiên" />
        {" · "}n={drawdown.n}
      </p>

      {current && (
        <p className="tc-muted">
          Đợt hiện tại chưa phục hồi và được loại khỏi mẫu lịch sử.
        </p>
      )}

      <SmallTable
        caption="Các đợt dưới đỉnh đã hoàn tất"
        headings={["Đỉnh", "Đáy", "Phục hồi", "Dưới đỉnh", "Độ sâu"]}
      >
        {[...drawdown.completed].reverse().map(item => (
          <tr key={`${item.peakDate}-${item.recoveryDate}`}>
            <th scope="row">{dateVi(item.peakDate)}</th>
            <td>{dateVi(item.troughDate)}</td>
            <td>{dateVi(item.recoveryDate)}</td>
            <td>{item.underwaterSessions} phiên</td>
            <td>{pct(item.depth)}</td>
          </tr>
        ))}

        {!drawdown.completed.length && (
          <EmptyRow columns={5}>
            Chưa có đợt phục hồi hoàn tất.
          </EmptyRow>
        )}
      </SmallTable>

      <p className="tc-muted">{drawdown.reason}</p>
    </article>
  );
}

export default function MarketTimeBlock({ model }: { model: V2Model }) {
  return (
    <div className="tv2-grid tv2-market">
      <BenchmarkCard model={model} />
      <DrawdownCard drawdown={model.v2.drawdown} />
    </div>
  );
}
```

## 12. Không gian 3D

### 12.1. Điểm sửa `TimeSpace3D.tsx`

Tệp hiện có 878 dòng. Giữ nguyên `makeTimeSpace`, `useReducedMotion`, `renderScene`, xử lý kéo, bàn phím, lớp nhãn và bảng tương đương của cảnh giá.

| Tệp | Đoạn cũ NGUYÊN VĂN | Đoạn mới |
|---|---|---|
| `src/components/MainTabs/TaVnIndex/timeCenter/TimeSpace3D.tsx:26` | `interface Props {` | `import TimeSpaceLayers from "./TimeSpaceLayers";`<br>`import { hasV2 } from "./TimeV2Shared";`<br><br>`interface Props {` |
| `TimeSpace3D.tsx:364` | `export default function TimeSpace3D({ model }: Props) {` | `function PriceTimeSpace({ model }: Props) {` |

Thêm cuối tệp.

```tsx
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/TimeSpace3D.tsx

export default function TimeSpace3D({ model }: Props) {
  if (!hasV2(model)) return <PriceTimeSpace model={model} />;

  return (
    <TimeSpaceLayers
      model={model}
      priceScene={<PriceTimeSpace model={model} />}
    />
  );
}
```

### 12.2. Hai lớp chiếu mới

```tsx
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/TimeSpaceLayers.tsx

import {
  useId,
  useMemo,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import type { SwingPath } from "../../../../lib/time-center";

import {
  MonthNumberTable,
  monthMatrix,
  type MonthMatrix,
} from "./SeasonHeatmap";

import {
  EmptyRow,
  SmallTable,
  dateVi,
  num,
  pct,
  type V2Model,
} from "./TimeV2Shared";

type Mode = "price" | "swings" | "season";

interface Camera {
  yaw: number;
  pitch: number;
  zoom: number;
}

interface Point {
  x: number;
  y: number;
  z: number;
}

const HOME: Camera = {
  yaw: -0.38,
  pitch: 0.42,
  zoom: 1,
};

const clampValue = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value));

function projector(camera: Camera) {
  const cy = Math.cos(camera.yaw);
  const sy = Math.sin(camera.yaw);
  const cp = Math.cos(camera.pitch);
  const sp = Math.sin(camera.pitch);

  return ({ x, y, z }: Point) => {
    const horizontal = x * cy - z * sy;
    const depth = x * sy + z * cy;

    const vertical = y * cp - depth * sp;
    const distance = y * sp + depth * cp;

    return {
      x: 360 + horizontal * 210 * camera.zoom,
      y: 190 - vertical * 135 * camera.zoom,
      depth: distance,
    };
  };
}

function makeCurrentPath(model: V2Model): SwingPath | null {
  const swing = model.structure.D.minor;
  const from = swing.pivotDate.value;
  const knownAt = swing.confirmedDate.value;

  if (!from || !knownAt || swing.age.value === null) return null;

  const bars = model.context.closedDaily;
  const start = bars.findIndex(bar => bar.date === from);

  if (start < 0 || bars[start].close <= 0) return null;

  const initial = bars[start].close;

  return {
    from,
    to: bars[bars.length - 1].date,
    knownAt,
    duration: bars.length - start - 1,
    values: bars.slice(start).map(bar => bar.close / initial - 1),
  };
}

function BaseGrid({ camera }: { camera: Camera }) {
  const project = projector(camera);

  const line = (from: Point, to: Point, key: string) => {
    const a = project(from);
    const b = project(to);

    return (
      <line
        key={key}
        x1={a.x}
        x2={b.x}
        y1={a.y}
        y2={b.y}
        className="tv2-guide"
      />
    );
  };

  return (
    <g aria-hidden="true">
      {Array.from({ length: 7 }, (_, i) => {
        const value = -1 + i / 3;

        return (
          <g key={i}>
            {line(
              { x: value, y: 0, z: -1 },
              { x: value, y: 0, z: 1 },
              `x-${i}`,
            )}

            {line(
              { x: -1, y: 0, z: value },
              { x: 1, y: 0, z: value },
              `z-${i}`,
            )}
          </g>
        );
      })}
    </g>
  );
}

function SwingScene({
  paths,
  current,
  camera,
  selected,
  onSelect,
}: {
  paths: readonly SwingPath[];
  current: SwingPath | null;
  camera: Camera;
  selected: number;
  onSelect: (index: number) => void;
}) {
  const project = projector(camera);
  const all = current ? [...paths, current] : [...paths];

  const maxAge = Math.max(1, ...all.map(path => path.duration));

  let maximum = 0.001;

  for (const path of all) {
    for (const value of path.values) {
      maximum = Math.max(maximum, Math.abs(value));
    }
  }

  const lines = all.map((path, index) => {
    const active = current !== null && index === all.length - 1;
    const z = active ? 1 : -1 + 1.8 * index / Math.max(paths.length - 1, 1);

    const points = path.values.map((value, age) =>
      project({
        x: -1 + 2 * age / maxAge,
        y: 0.82 * value / maximum,
        z,
      }),
    );

    return {
      path,
      index,
      active,
      points,
      depth: project({ x: 0, y: 0, z }).depth,
    };
  });

  lines.sort((a, b) =>
    Number(a.active) - Number(b.active) ||
    a.depth - b.depth,
  );

  return (
    <>
      <BaseGrid camera={camera} />

      {lines.map(({ path, points, index, active }) => {
        const last = points[points.length - 1];

        if (!last) return null;

        const highlighted = active || index === selected;

        return (
          <g
            key={`${path.from}-${index}`}
            onMouseEnter={() => onSelect(index)}
            onClick={() => onSelect(index)}
            className="tv2-scene-item"
          >
            <title>
              {active ? "Hiện tại" : dateVi(path.from)}
              {" · "}{path.duration} nến
              {" · "}{pct(path.values[path.values.length - 1])}
            </title>

            <polyline
              fill="none"
              points={points.map(point => `${point.x},${point.y}`).join(" ")}
              stroke={
                active
                  ? "var(--q-warn)"
                  : highlighted
                    ? "var(--q-text)"
                    : "var(--tc-accent)"
              }
              strokeWidth={active ? 3 : highlighted ? 2.5 : 1.5}
              opacity={highlighted ? 1 : 0.55}
              vectorEffect="non-scaling-stroke"
            />

            <circle
              cx={last.x}
              cy={last.y}
              r={active ? 4 : 2.5}
              fill={active ? "var(--q-warn)" : "var(--q-text-2)"}
            />
          </g>
        );
      })}
    </>
  );
}

function SeasonScene({
  matrix,
  camera,
  selected,
  onSelect,
}: {
  matrix: MonthMatrix;
  camera: Camera;
  selected: number;
  onSelect: (index: number) => void;
}) {
  const project = projector(camera);

  const pointAt = (row: number, column: number) => {
    const value = matrix.rows[row]?.[column];

    if (value == null) return null;

    return project({
      x: -1 + 2 * column / 11,
      y: 0.85 * value / matrix.maxAbs,
      z: -1 + 2 * row / Math.max(1, matrix.rows.length - 1),
    });
  };

  const surfaces: {
    key: string;
    points: string;
    depth: number;
    magnitude: number;
  }[] = [];

  for (let r = 0; r < matrix.rows.length - 1; r++) {
    for (let c = 0; c < 11; c++) {
      const a = pointAt(r, c);
      const b = pointAt(r, c + 1);
      const d = pointAt(r + 1, c);
      const e = pointAt(r + 1, c + 1);

      // Chừa lỗ tại quan sát thiếu.
      if (!a || !b || !d || !e) continue;

      const points = [a, b, e, d];

      const magnitude = [
        matrix.rows[r][c],
        matrix.rows[r][c + 1],
        matrix.rows[r + 1][c],
        matrix.rows[r + 1][c + 1],
      ].reduce<number>((sum, value) => sum + Math.abs(value ?? 0), 0);

      surfaces.push({
        key: `${r}-${c}`,
        points: points.map(p => `${p.x},${p.y}`).join(" "),
        depth: points.reduce((sum, p) => sum + p.depth, 0) / 4,
        magnitude: magnitude / (4 * matrix.maxAbs),
      });
    }
  }

  surfaces.sort((a, b) => a.depth - b.depth);

  return (
    <>
      <BaseGrid camera={camera} />

      {surfaces.map(surface => (
        <polygon
          key={surface.key}
          points={surface.points}
          fill="var(--tc-accent)"
          fillOpacity={0.12 + 0.5 * surface.magnitude}
          stroke="var(--q-line-3)"
          strokeWidth={0.7}
        />
      ))}

      {matrix.rows.map((row, r) =>
        row.map((value, c) => {
          const point = pointAt(r, c);

          if (!point || value === null) return null;

          const index = r * 12 + c;

          return (
            <circle
              key={`${r}-${c}`}
              cx={point.x}
              cy={point.y}
              r={index === selected ? 4.5 : 2.5}
              fill={
                index === selected
                  ? "var(--q-warn)"
                  : "var(--q-text-2)"
              }
              className="tv2-scene-item"
              onClick={() => onSelect(index)}
              onMouseEnter={() => onSelect(index)}
            >
              <title>
                Tháng {c + 1}/{matrix.years[r]} · {pct(value, 2)}
              </title>
            </circle>
          );
        }),
      )}
    </>
  );
}

function SwingNumberTable({
  paths,
  current,
}: {
  paths: readonly SwingPath[];
  current: SwingPath | null;
}) {
  const rows = current ? [...paths, current] : [...paths];

  return (
    <>
      <SmallTable
        caption="Nhịp cùng pha theo tuổi nến"
        testId="time-v2-space-swings-table"
        headings={[
          "Nhịp",
          "Từ",
          "Đến",
          "Xác nhận",
          "Độ dài",
          "Lợi suất cuối",
        ]}
      >
        {rows.map((path, index) => (
          <tr key={`${path.from}-${index}`}>
            <th scope="row">
              {path === current ? "Hiện tại" : index + 1}
            </th>

            <td>{dateVi(path.from)}</td>
            <td>{dateVi(path.to)}</td>
            <td>{dateVi(path.knownAt)}</td>
            <td>{path.duration} nến</td>
            <td>{pct(path.values[path.values.length - 1], 2)}</td>
          </tr>
        ))}

        {!rows.length && (
          <EmptyRow columns={6}>
            Chưa có đường nhịp hợp lệ.
          </EmptyRow>
        )}
      </SmallTable>

      {rows.length > 0 && (
        <details className="tc-details">
          <summary>Lợi suất tại từng tuổi nến</summary>

          <SmallTable
            caption="Dữ liệu đường nhịp theo tuổi"
            headings={["Nhịp", "Tuổi", "Lợi suất từ cực trị"]}
          >
            {rows.flatMap((path, index) =>
              path.values.map((value, age) => (
                <tr key={`${index}-${age}`}>
                  <th scope="row">
                    {path === current ? "Hiện tại" : dateVi(path.from)}
                  </th>

                  <td>{age}</td>
                  <td>{pct(value, 2)}</td>
                </tr>
              )),
            )}
          </SmallTable>
        </details>
      )}
    </>
  );
}

export default function TimeSpaceLayers({
  model,
  priceScene,
}: {
  model: V2Model;
  priceScene: ReactNode;
}) {
  const helpId = useId();
  const [mode, setMode] = useState<Mode>("price");
  const [camera, setCamera] = useState<Camera>(HOME);
  const [selected, setSelected] = useState(0);

  const allPaths = model.v2.swings.D.minor.paths;

  // Giới hạn hình học để tránh mặt 3D quá dày.
  // Histogram và bảng B vẫn sử dụng toàn bộ mẫu.
  const paths = useMemo(() => allPaths.slice(-24), [allPaths]);

  const current = useMemo(
    () => makeCurrentPath(model),
    [
      model.context.closedDaily,
      model.structure.D.minor,
    ],
  );

  const matrix = useMemo(
    () => monthMatrix(model.v2.season.observations),
    [model.v2.season.observations],
  );

  const hasSeason = model.v2.longHistory.used && matrix.rows.length > 0;

  const actualMode = mode === "season" && !hasSeason ? "price" : mode;

  const modes: readonly [Mode, string][] = [
    ["price", "Giá D/W/M"],
    ["swings", "Nhịp cùng pha"],
    ["season", "Tháng × năm"],
  ];

  const changeMode = (next: Mode) => {
    setMode(next);
    setSelected(0);
    setCamera(HOME);
  };

  const moveCamera = (yaw: number, pitch: number, zoom = 1) => {
    setCamera(previous => ({
      yaw: clampValue(previous.yaw + yaw, -1.2, 1.2),
      pitch: clampValue(previous.pitch + pitch, -0.85, 0.85),
      zoom: clampValue(previous.zoom * zoom, 0.65, 1.35),
    }));
  };

  const count = actualMode === "swings"
    ? paths.length + Number(Boolean(current))
    : matrix.rows.length * 12;

  const active = Math.max(0, Math.min(selected, count - 1));

  const keyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    switch (event.key) {
      case "ArrowLeft":
        moveCamera(-0.12, 0);
        break;

      case "ArrowRight":
        moveCamera(0.12, 0);
        break;

      case "ArrowUp":
        moveCamera(0, 0.10);
        break;

      case "ArrowDown":
        moveCamera(0, -0.10);
        break;

      case "+":
      case "=":
        moveCamera(0, 0, 1.1);
        break;

      case "-":
        moveCamera(0, 0, 1 / 1.1);
        break;

      case "Home":
        setCamera(HOME);
        break;

      case "PageUp":
        setSelected(Math.max(0, active - 1));
        break;

      case "PageDown":
        setSelected(Math.min(Math.max(count - 1, 0), active + 1));
        break;

      default:
        return;
    }

    event.preventDefault();
  };

  const selectedPath = active < paths.length ? paths[active] : current;
  const selectedYear = Math.floor(active / 12);
  const selectedMonth = active % 12;

  const readout = actualMode === "swings"
    ? selectedPath
      ? `${selectedPath === current ? "Hiện tại" : dateVi(selectedPath.from)} · ` +
        `${selectedPath.duration} nến · ` +
        `${pct(selectedPath.values[selectedPath.values.length - 1], 2)}`
      : "Chưa có nhịp phù hợp"
    : matrix.years[selectedYear] !== undefined
      ? `Tháng ${selectedMonth + 1}/${matrix.years[selectedYear]} · ` +
        pct(matrix.rows[selectedYear][selectedMonth], 2)
      : "Chưa có quan sát";

  return (
    <section
      className="tv2-space"
      aria-label="Không gian thời gian ba chiều"
      data-testid="time-v2-space"
    >
      <div className="tv2-toolbar">
        <h4>Không gian thời gian</h4>

        <div
          role="group"
          aria-label="Chế độ không gian thời gian"
          className="tv2-controls"
        >
          {modes.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={actualMode === key}
              disabled={key === "season" && !hasSeason}
              onClick={() => changeMode(key)}
              title={
                key === "season" && !hasSeason
                  ? "Cần chuỗi dài đã đối chiếu và lợi suất tháng hợp lệ"
                  : label
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {actualMode === "price" ? priceScene : (
        <>
          <div className="tv2-axes">
            {actualMode === "swings" ? (
              <>
                <span>X · Tuổi nến D</span>
                <span>Y · Lợi suất từ cực trị</span>
                <span>Z · Nhịp lịch sử cùng hướng</span>
              </>
            ) : (
              <>
                <span>X · Tháng 1–12</span>
                <span>Y · Lợi suất tháng</span>
                <span>Z · Năm</span>
              </>
            )}
          </div>

          {actualMode === "swings" && (
            <p className="tc-muted">
              Hiện {paths.length}/{allPaths.length} nhịp tham chiếu gần nhất.
              Nhịp hiện tại được đánh dấu bằng nét đậm màu cảnh báo.
            </p>
          )}

          <div className="tv2-controls" role="group" aria-label="Góc nhìn 3D">
            <button type="button" onClick={() => moveCamera(-0.12, 0)}>
              Xoay trái
            </button>

            <button type="button" onClick={() => moveCamera(0.12, 0)}>
              Xoay phải
            </button>

            <button type="button" onClick={() => moveCamera(0, 0.10)}>
              Nâng góc
            </button>

            <button type="button" onClick={() => moveCamera(0, -0.10)}>
              Hạ góc
            </button>

            <button
              type="button"
              disabled={camera.zoom <= 0.65}
              onClick={() => moveCamera(0, 0, 1 / 1.1)}
            >
              Thu nhỏ
            </button>

            <button
              type="button"
              disabled={camera.zoom >= 1.35}
              onClick={() => moveCamera(0, 0, 1.1)}
            >
              Phóng to
            </button>

            <button type="button" onClick={() => setCamera(HOME)}>
              Đặt lại
            </button>
          </div>

          {count > 0 ? (
            <svg
              className="tv2-scene"
              viewBox="0 0 720 380"
              tabIndex={0}
              role="group"
              aria-label={
                actualMode === "swings"
                  ? "Không gian nhịp lịch sử cùng pha"
                  : "Mặt mùa vụ tháng theo năm"
              }
              aria-describedby={helpId}
              onKeyDown={keyDown}
              data-testid="time-v2-projection"
            >
              {actualMode === "swings" ? (
                <SwingScene
                  paths={paths}
                  current={current}
                  camera={camera}
                  selected={active}
                  onSelect={setSelected}
                />
              ) : (
                <SeasonScene
                  matrix={matrix}
                  camera={camera}
                  selected={active}
                  onSelect={setSelected}
                />
              )}
            </svg>
          ) : (
            <p className="tc-empty">
              Chưa có nhịp cùng pha đủ điều kiện hiển thị.
            </p>
          )}

          <p id={helpId} className="tc-muted">
            Dùng phím mũi tên để xoay, +/− để thu phóng, Home để đặt lại,
            Page Up và Page Down để đọc lần lượt dữ liệu.
          </p>

          <output aria-live="polite" className="tv2-readout">
            {readout}
          </output>

          {actualMode === "swings" ? (
            <SwingNumberTable paths={paths} current={current} />
          ) : (
            <MonthNumberTable
              matrix={matrix}
              caption="Số liệu mặt mùa vụ tháng × năm"
            />
          )}
        </>
      )}
    </section>
  );
}
```

Không thay đổi `src/lib/kqkd/canvas3d.ts`. Hai cảnh mới dùng phép chiếu SVG riêng, nhãn trục nằm ngoài vùng hình học. Không tự xoay, không tạo vòng lặp animation.

## 13. Khung tổng thể v2

```tsx
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/TimeCenterV2.tsx

import type { ReactNode } from "react";

import { DESCRIPTION } from "../../../../lib/time-center";

import type {
  TimeCenterProps,
  TimeCenterResult,
} from "./useTimeCenter";

import AnswersBlock from "./AnswersBlock";
import { StructureV2, StageV2 } from "./DurationCharts";
import SeasonV2 from "./SeasonHeatmap";
import EventsBlockV2 from "./EventsBlockV2";
import MarketTimeBlock from "./MarketTimeBlock";
import { TimeNav } from "./TimeNav";
import type { V2Model } from "./TimeV2Shared";

import "./timeCenterV2.css";

interface Props {
  model: V2Model;
  data: TimeCenterResult;
  props: TimeCenterProps;
  cycle: ReactNode;
  session: ReactNode;
  convergence: ReactNode;
}

export default function TimeCenterV2({
  model,
  data,
  props,
  cycle,
  session,
  convergence,
}: Props) {
  return (
    <div
      className="q-ui tc-root tv2"
      data-testid="time-center-panel"
      data-time-version="2"
      aria-label={`Trung tâm Thời gian ${model.context.ticker}`}
    >
      <TimeNav
        blocks={{
          A: <AnswersBlock model={model} data={data} props={props} />,
          B: <StructureV2 model={model} />,
          C: <StageV2 model={model} />,
          D: cycle,
          E: <SeasonV2 model={model} />,
          F: <EventsBlockV2 model={model} data={data} props={props} />,
          G: session,

          H: (
            <div className="tv2-h">
              <MarketTimeBlock model={model} />
              {convergence}
            </div>
          ),
        }}
      />

      <footer className="tc-footer tv2-footer">
        <span>{DESCRIPTION}</span>
        <span>{model.v2.version}</span>

        <span>
          Dữ liệu · Mẫu · Kiểm định được đánh giá riêng.
        </span>
      </footer>
    </div>
  );
}

export function TimeCenterV2Loading({
  ticker,
  data,
}: {
  ticker: string;
  data: TimeCenterResult;
}) {
  const message = data.longLoading
    ? "Đang nhận lịch sử ngày…"
    : data.calendarLoading
      ? "Đang ghép lịch giao dịch…"
      : "Đang tính phân bố và kiểm tra dữ liệu…";

  return (
    <div
      className="q-ui tc-root tv2"
      data-testid="time-center-panel"
      data-time-version="2"
      aria-busy="true"
    >
      <div
        className="tc-section"
        role="status"
        data-testid="time-center-loading"
      >
        <h2>Thời gian · {ticker}</h2>
        <p>{message}</p>

        <div className="tv2-grid" aria-hidden="true">
          {Array.from({ length: 4 }, (_, i) => (
            <div className="tv2-card tv2-skeleton" key={i}>
              <i />
              <i />
              <i />
            </div>
          ))}
        </div>

        <p className="tc-muted">{DESCRIPTION}</p>
      </div>
    </div>
  );
}
```

## 14. Điểm tích hợp TimeCenterPanel.tsx

Tệp hiện có 1.523 dòng. Các khối v1 còn nguyên, bao gồm `SummaryBlock`, `StructureBlock`, `StageBlock`, `SeasonBlock` và `CalendarBlock`.

| Tệp | Đoạn cũ NGUYÊN VĂN | Đoạn mới |
|---|---|---|
| `src/components/MainTabs/TaVnIndex/timeCenter/TimeCenterPanel.tsx:27` | `  useTimeCenter,` | `  useTimeCenter,`<br>`  useTimeHistory,`<br>`  type TimeHistoryState,` |
| `TimeCenterPanel.tsx:31` | `import "./timeCenter.css";` | `import "./timeCenter.css";`<br>`import TimeCenterV2, { TimeCenterV2Loading } from "./TimeCenterV2";`<br>`import { hasV2 } from "./TimeV2Shared";` |
| `TimeCenterPanel.tsx:1110` | `    () => settlementTime(context, purchaseDate \|\| null),` | `    () => model.v2?.agenda.settlement ?? settlementTime(context, purchaseDate \|\| null),` |
| `TimeCenterPanel.tsx:1111` | `    [context, purchaseDate],` | `    [context, purchaseDate, model.v2?.agenda.settlement],` |
| `TimeCenterPanel.tsx:1252` | `                    <Value field={settlement.haltedAtSettlement} format={yesNo} />` | `                    {model.v2 && settlement.haltedAtSettlement.value === null ? (<span title={settlement.haltedAtSettlement.reason}>Chưa xác minh</span>) : (<Value field={settlement.haltedAtSettlement} format={yesNo} />)}` |
| `TimeCenterPanel.tsx:1370` | `            <dd>{model.version}</dd>` | `            <dd>{model.v2?.version ?? model.version}</dd>` |
| `TimeCenterPanel.tsx:1415` | `        {data.history && (` | `        {data.history && !model.v2 && (` |
| `TimeCenterPanel.tsx:1433` | `function ActiveTimeCenter(props: TimeCenterProps) {` | `function ActiveTimeCenter(props: TimeCenterProps & { long?: TimeHistoryState }) {` |
| `TimeCenterPanel.tsx:1436` | `  const data = useTimeCenter(props, purchaseDate);` | `  const data = useTimeCenter(props, purchaseDate, props.long);` |
| `TimeCenterPanel.tsx:1445` | `          {data.error}` | `          {data.error}`<br>`          {props.v2 && data.retry && !props.error && (<button type="button" onClick={data.retry}>Thử lại</button>)}` |
| `TimeCenterPanel.tsx:1451` | `  if (data.loading \|\| !model) {` | `  if (props.v2 && (data.loading \|\| !model)) return <TimeCenterV2Loading ticker={props.ticker} data={data} />;`<br><br>`  if (data.loading \|\| !model) {` |
| `TimeCenterPanel.tsx:1515` | `export default function TimeCenterPanel(props: TimeCenterProps) {` | `function V2ActiveTimeCenter(props: TimeCenterProps) {`<br>`  const long = useTimeHistory(props);`<br>`  return <ActiveTimeCenter {...props} long={long} />;`<br>`}`<br><br>`export default function TimeCenterPanel(props: TimeCenterProps) {` |
| `TimeCenterPanel.tsx:1517` | `  if (!props.active) return null;` | `  if (!props.active) return null;`<br><br>`  if (props.v2) {`<br>`    return <V2ActiveTimeCenter key={JSON.stringify([props.ticker, props.replayDate, props.priceBasis])} {...props} />;`<br>`  }` |

Chèn đoạn sau trong `ActiveTimeCenter`, ngay sau nhánh tải và trước `return` chứa `<SummaryBlock model={model} data={data} props={props} />`.

```tsx
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/TimeCenterPanel.tsx

  if (props.v2 && hasV2(model)) {
    return (
      <TimeCenterV2
        model={model}
        data={data}
        props={props}
        cycle={<CycleBlock model={model} />}

        session={
          <SessionBlock
            model={model}
            purchaseDate={purchaseDate}
            onPurchaseDate={setPurchaseDate}
            flowPressure={props.flowPressure === true}
          />
        }

        convergence={
          <ConvergenceBlock model={model} data={data} />
        }
      />
    );
  }
```

// CLAUDE-KIỂM: Dùng nội dung đoạn cũ để định vị thay thế. Một số số dòng sẽ dịch chuyển sau khi thêm import. Điều kiện `data.history && !model.v2` chỉ áp dụng đoạn chú thích ở dòng 1415, giữ dòng nguồn số nến ở 1405.

## 15. CSS QUANTA UI

```css
/* FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/timeCenterV2.css */

.q-ui.tc-root.tv2 {
  --tv2-gap: 8px;
  --tv2-pad: 16px;
  --tv2-radius: 12px;
  --tv2-surface: var(--q-surface-2);
  --tv2-raised: var(--q-surface-3);
  --tv2-border: var(--q-line-2);
  --tv2-muted: var(--q-text-3);
  --tv2-ink: var(--q-text);
  --tv2-chart: var(--tc-accent);
  --tv2-current: var(--q-warn, #fbbf24);
  gap: 16px;
  font-size: 12px;
  line-height: 1.55;
  font-variant-numeric: tabular-nums;
  isolation: isolate;
}

.tv2 [hidden] {
  display: none !important;
}

.tv2 :where(
  p,
  li,
  td,
  th,
  caption,
  figcaption,
  small,
  label,
  output
) {
  font-size: max(11px, 1em);
}

.tv2 :where(
  button,
  input,
  summary,
  a,
  svg[tabindex],
  [tabindex]
):focus-visible {
  outline: 2px solid var(--q-text);
  outline-offset: 3px;
}

.tv2 :where(button, a, summary) {
  -webkit-tap-highlight-color: transparent;
}

.tv2 button {
  min-height: 32px;
  padding: 6px 12px;
  font-size: 12px;
  border-radius: 8px;
}

.tv2 button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.tv2 .tc-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: var(--tv2-pad);
  border-radius: var(--tv2-radius);
  min-width: 0;
}

.tv2-layout {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 16px;
  align-items: start;
  min-width: 0;
}

.tv2-nav,
.tv2-section,
.tv2-footer {
  grid-column: 1 / -1;
  min-width: 0;
}

.tv2-nav {
  position: sticky;
  top: 0;
  z-index: 14;
  display: flex;
  align-items: stretch;
  gap: 4px;
  padding: 8px;
  border: 1px solid var(--tv2-border);
  border-radius: 12px;
  background: var(--q-surface-1, var(--q-surface-2));
  overflow-x: auto;
  scrollbar-width: thin;
  overscroll-behavior-inline: contain;
}

.tv2-nav a {
  display: inline-flex;
  flex: 1 0 auto;
  justify-content: center;
  align-items: center;
  gap: 8px;
  min-height: 36px;
  padding: 8px 12px;
  text-decoration: none;
  color: var(--q-text-2);
  white-space: nowrap;
  border-radius: 8px;
  border: 1px solid transparent;
  font-size: 12px;
}

.tv2-nav a b {
  color: var(--q-text);
  font-size: 12px;
  font-weight: 650;
}

.tv2-nav a[aria-current="location"] {
  color: var(--q-text);
  background: var(--tv2-raised);
  border-color: var(--q-line-3);
  box-shadow: inset 0 -2px 0 var(--tc-accent);
}

.tv2-nav a:hover {
  background: var(--tv2-raised);
}

.tv2-section {
  position: relative;
  scroll-margin-top: 72px;
}

.tv2-section-control {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: flex-end;
  margin-bottom: 8px;
}

.tv2-section-control strong {
  margin-right: auto;
  font-size: 14px;
  color: var(--q-text);
}

.tv2-section-control button {
  display: inline-flex;
  gap: 8px;
  min-height: 28px;
  padding: 4px 8px;
  align-items: center;
  background: transparent;
  color: var(--q-text-2);
  font-size: 11px;
  border-color: var(--tv2-border);
}

.tv2-section-control button span {
  font-size: 15px;
  line-height: 1;
}

.tv2-heading,
.tv2-toolbar,
.tv2-card-head,
.tv2-meta,
.tv2-chips,
.tv2-controls,
.tv2-source-line,
.tv2-legend,
.tv2-axes,
.tv2-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.tv2-heading {
  gap: 16px;
}

.tv2-heading > div {
  flex: 1 1 200px;
}

.tv2-heading h2 {
  font-size: 20px;
  line-height: 1.35;
  letter-spacing: normal;
}

.tv2-heading h2 + h3 {
  margin-top: 4px;
  font-size: 13px;
  color: var(--q-text-2);
}

.tv2-heading h3 {
  font-size: 16px;
  color: var(--q-text);
}

.tv2-heading .tc-letter {
  flex: 0 0 auto;
}

.tv2-toolbar,
.tv2-card-head {
  justify-content: space-between;
}

.tv2-toolbar h4,
.tv2-card-head h4 {
  flex: 1 1 140px;
}

.tv2-grid {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  min-width: 0;
  align-items: stretch;
}

.tv2-grid > * {
  grid-column: span 6;
  min-width: 0;
}

.tv2-grid.tv2-stats > *,
.tv2-grid.tv2-month-grid > * {
  grid-column: span 3;
}

.tv2-grid.tv2-comparison {
  gap: 8px;
}

.tv2-card,
.tv2-source-status,
.tv2-stat {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  padding: 16px;
  background: var(--tv2-surface);
  border: 1px solid var(--tv2-border);
  border-radius: var(--tv2-radius);
  min-width: 0;
}

.tv2-card {
  position: relative;
}

.tv2-card h4 {
  font-size: 14px;
  line-height: 1.45;
}

.tv2-card p,
.tv2-method p,
.tv2-source-status,
.tv2-event-content,
.tv2-warning-list,
.tv2-readout {
  overflow-wrap: anywhere;
}

.tv2-stat > span,
.tv2-stat small,
.tv2-meta,
.tv2-axes,
.tv2-legend,
.tv2-card small,
.tv2-source-status small {
  font-size: 11px;
  color: var(--tv2-muted);
}

.tv2-stat > strong {
  font-size: 20px;
  line-height: 1.35;
  font-weight: 650;
  color: var(--tv2-ink);
  overflow-wrap: anywhere;
}

.tv2-stat > strong .tv2-number {
  font-size: inherit;
}

.tv2-source-line {
  gap: 8px 16px;
  padding: 12px 16px;
  color: var(--q-text-2);
  background: var(--tv2-raised);
  border: 1px solid var(--tv2-border);
  border-radius: 8px;
}

.tv2-source-line strong {
  color: var(--tv2-ink);
}

.tv2-source-status[data-quality="ok"] {
  border-left: 3px solid var(--q-up, #34d399);
}

.tv2-source-status[data-quality="partial"],
.tv2-event[data-conflict="true"] {
  border-left: 3px solid var(--tv2-current);
}

.tv2-source-status[data-quality="na"] {
  border-left: 3px solid var(--q-line-3);
}

.tv2-count,
.tv2-significance,
.tv2 .tv2-chip {
  display: inline-flex;
  width: fit-content;
  max-width: 100%;
  align-items: center;
  gap: 6px;
  border: 1px solid var(--tv2-border);
  border-radius: 8px;
  padding: 4px 8px;
  color: var(--q-text-2);
  background: var(--tv2-raised);
  font-size: 11px;
  font-weight: 500;
  line-height: 1.45;
}

.tv2-count {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.tv2 .tv2-chip {
  min-height: 28px;
  cursor: help;
}

.tv2-chip i,
.tv2-legend i {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--q-text-3);
}

.tv2-chip[data-quality="ok"] i {
  background: var(--q-up, #34d399);
}

.tv2-chip[data-quality="partial"] i {
  background: var(--tv2-current);
}

.tv2-chip[data-quality="na"] i {
  background: var(--q-text-4, var(--q-text-3));
}

.tv2-answer {
  gap: 16px;
}

.tv2-answer-text {
  font-size: 14px;
  line-height: 1.65;
  color: var(--tv2-ink);
  flex: 1 1 auto;
}

.tv2-answer[data-answer="insufficient"] {
  border-left: 3px solid var(--tv2-current);
}

.tv2-tip {
  display: inline-flex;
  position: relative;
  min-width: 0;
}

.tv2-tooltip {
  position: absolute;
  z-index: 24;
  left: 0;
  bottom: calc(100% + 8px);
  padding: 12px;
  width: max-content;
  max-width: min(260px, 70vw);
  border: 1px solid var(--q-line-3);
  border-radius: 8px;
  color: var(--q-text);
  background: var(--q-surface-1, var(--q-surface-2));
  box-shadow: 0 8px 24px rgb(0 0 0 / 24%);
  font-size: 12px;
  overflow-wrap: anywhere;
  pointer-events: none;
}

.tv2-chips .tv2-tip:last-child .tv2-tooltip {
  right: 0;
  left: auto;
}

.tv2 button.tv2-link-button {
  align-self: flex-start;
  background: transparent;
  color: var(--q-text);
  border-color: var(--q-line-3);
}

.tv2-evidence,
.tv2-method,
.tv2-warning-list,
.tv2-chart-empty {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 16px;
  background: var(--tv2-raised);
  border: 1px solid var(--tv2-border);
  border-radius: 8px;
  font-size: 12px;
}

.tv2-evidence {
  border-left: 2px solid var(--tc-accent);
}

.tv2-warning-list {
  border-left: 3px solid var(--tv2-current);
}

.tv2-method strong,
.tv2-chart-empty strong {
  color: var(--tv2-ink);
}

.tv2-missing,
.tv2-empty {
  color: var(--tv2-muted);
  font-size: 12px;
}

.tv2-number {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.tv2-number[data-quality="na"] {
  color: var(--tv2-muted);
}

.tv2-table {
  max-height: 384px;
  overflow: auto;
  scrollbar-width: thin;
  overscroll-behavior: contain;
}

.tv2-table table {
  width: 100%;
  font-size: 12px;
  border-collapse: separate;
  border-spacing: 0;
  font-variant-numeric: tabular-nums;
}

.tv2-table caption {
  text-align: left;
  padding: 12px 16px;
  color: var(--q-text);
  font-weight: 600;
  font-size: 12px;
}

.tv2-table :where(th, td) {
  padding: 8px 12px;
  font-size: 12px;
  line-height: 1.5;
  vertical-align: middle;
}

.tv2-table thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--q-surface-3);
  color: var(--q-text-2);
  font-weight: 600;
}

.tv2-table tbody th {
  text-align: left;
  font-weight: 500;
  color: var(--q-text);
}

.tv2-table tbody tr:hover > * {
  background: var(--q-surface-3);
}

.tv2-table .tv2-empty {
  white-space: normal;
  text-align: center;
  padding: 24px;
}

.tv2-histogram,
.tv2-correlation,
.tv2-heatmap,
.tv2-space {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.tv2-histogram figcaption {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.tv2-histogram figcaption strong,
.tv2-heatmap figcaption strong {
  color: var(--q-text);
  font-size: 13px;
}

.tv2-histogram > svg,
.tv2-correlation > svg {
  display: block;
  width: 100%;
  height: auto;
  max-height: 216px;
  overflow: visible;
}

.tv2 :where(
  .tv2-histogram,
  .tv2-correlation,
  .tv2-heatmap,
  .tv2-scene
) text {
  font-family: var(--q-font-sans);
  font-weight: 500;
  font-size: 12px;
  fill: var(--q-text-2);
  font-variant-numeric: tabular-nums;
}

.tv2-guide {
  stroke: var(--q-line-3);
  stroke-width: 1;
}

.tv2-zero {
  stroke: var(--q-text-3);
  stroke-width: 1;
  stroke-dasharray: 3 3;
}

.tv2-band {
  fill: var(--tv2-chart);
  fill-opacity: 0.14;
}

.tv2-bar,
.tv2-cell {
  fill: var(--tv2-chart);
}

.tv2-median {
  stroke: var(--q-text);
  stroke-width: 1.5;
  stroke-dasharray: 4 3;
}

.tv2-current {
  stroke: var(--tv2-current);
  stroke-width: 2;
}

.tv2-current-point {
  fill: var(--tv2-current);
}

.tv2-correlation-line {
  stroke: var(--tv2-chart);
}

.tv2-legend {
  gap: 8px 16px;
}

.tv2-legend > span {
  display: inline-flex;
  gap: 6px;
  align-items: center;
}

.tv2-legend .tv2-key-current {
  background: var(--tv2-current);
}

.tv2-legend .tv2-key-median {
  background: var(--q-text);
}

.tv2-legend .tv2-key-band {
  background: var(--tv2-chart);
  border-radius: 2px;
}

.tv2-month {
  gap: 8px;
}

.tv2-month[data-current-month="true"] {
  border-color: var(--q-line-3);
  box-shadow: inset 0 3px 0 var(--tc-accent);
}

.tv2-month-value {
  font-size: 22px;
  color: var(--q-text);
  line-height: 1.3;
}

.tv2-month-detail {
  display: grid;
  gap: 4px;
  font-size: 11px;
}

.tv2-errorbar {
  display: flex;
  gap: 4px;
  align-items: flex-start;
  flex-direction: column;
  font-size: 11px;
}

.tv2-errorbar svg {
  width: 136px;
  max-width: 100%;
  height: 22px;
}

.tv2-ci-line {
  stroke: var(--tv2-chart);
  stroke-width: 2;
}

.tv2-ci-dot {
  fill: var(--q-text);
}

.tv2-significance[data-significance="goi-y"] {
  border-color: var(--q-warn, #fbbf24);
  color: var(--q-text);
}

.tv2-significance[data-significance="chua-du-mau"] {
  border-style: dashed;
}

.tv2-heat-scroll {
  width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: thin;
  overscroll-behavior-inline: contain;
}

.tv2-heat-scroll > svg {
  display: block;
  max-width: none;
}

.tv2-cell-missing {
  fill: var(--q-surface-3);
}

.tv2-heatmap .tv2-cell-text {
  fill: var(--q-text);
  font-size: 11px;
  pointer-events: none;
}

.tv2-readout {
  display: block;
  min-height: 36px;
  padding: 8px 12px;
  background: var(--tv2-raised);
  border-radius: 8px;
  color: var(--q-text);
  font-size: 12px;
}

.tv2-event-list {
  display: grid;
  gap: 8px;
}

.tv2-event {
  display: grid;
  grid-template-columns: minmax(144px, 2fr) minmax(0, 5fr) auto;
  gap: 16px;
  align-items: center;
  padding: 16px;
  border: 1px solid var(--tv2-border);
  border-radius: 12px;
  background: var(--tv2-surface);
}

.tv2-event-date,
.tv2-event-content,
.tv2-event-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.tv2-event-date strong,
.tv2-countdown {
  color: var(--q-text);
}

.tv2-event-date span {
  font-size: 11px;
  color: var(--tv2-muted);
}

.tv2-event-actions {
  justify-content: center;
}

.tv2-event-actions button {
  white-space: nowrap;
}

.tv2-notice:empty {
  display: none;
}

.tv2-notice {
  font-size: 12px;
  color: var(--q-text-2);
}

.tv2-h {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.tv2-market > .tv2-card {
  gap: 16px;
}

.tv2-space {
  padding: 16px;
  border: 1px solid var(--tv2-border);
  border-radius: 12px;
  background: var(--tv2-surface);
  gap: 16px;
}

.tv2-axes {
  gap: 8px 16px;
  padding: 8px 12px;
  border-radius: 8px;
  background: var(--tv2-raised);
}

.tv2-scene {
  width: 100%;
  height: auto;
  max-height: 440px;
  background: var(--q-surface-1, var(--q-surface-2));
  border-radius: 8px;
  border: 1px solid var(--tv2-border);
}

.tv2-scene-item {
  cursor: pointer;
}

.tv2-skeleton {
  min-height: 144px;
  justify-content: center;
}

.tv2-skeleton i {
  display: block;
  height: 12px;
  width: 100%;
  border-radius: 4px;
  background: var(--q-line-2);
  animation: tv2-pulse 1.6s ease-in-out infinite;
}

.tv2-skeleton i:first-child {
  width: 48%;
  height: 16px;
}

.tv2-skeleton i:last-child {
  width: 72%;
}

@keyframes tv2-pulse {
  0%, 100% {
    opacity: 0.5;
  }

  50% {
    opacity: 0.95;
  }
}

@container (max-width: 1100px) {
  .tv2-grid.tv2-month-grid > * {
    grid-column: span 4;
  }

  .tv2-grid.tv2-stats > * {
    grid-column: span 6;
  }
}

@container (max-width: 800px) {
  .tv2-grid.tv2-month-grid > * {
    grid-column: span 6;
  }

  .tv2-grid.tv2-market > * {
    grid-column: span 12;
  }

  .tv2-event {
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  }

  .tv2-event-actions {
    grid-column: 1 / -1;
    flex-direction: row;
    justify-content: flex-start;
    flex-wrap: wrap;
  }

  .tv2-nav a {
    gap: 6px;
    padding: 8px;
  }
}

@container (max-width: 620px) {
  .tv2-layout,
  .tv2-grid {
    gap: 8px;
  }

  .tv2-grid > *,
  .tv2-grid.tv2-month-grid > * {
    grid-column: span 12;
  }

  .tv2-grid.tv2-stats > *,
  .tv2-grid.tv2-comparison > * {
    grid-column: span 6;
  }

  .tv2 .tc-section,
  .tv2 .tv2-card,
  .tv2 .tv2-space,
  .tv2 .tv2-source-status {
    padding: 12px;
  }

  .tv2 .tv2-stat {
    padding: 8px;
  }

  .tv2-stat > strong {
    font-size: 17px;
  }

  .tv2-nav {
    padding: 4px;
  }

  .tv2-nav a {
    flex: 1 0 34px;
    padding: 8px 6px;
    justify-content: center;
  }

  .tv2-nav a > span {
    display: none;
  }

  .tv2-heading {
    gap: 8px;
  }

  .tv2-heading h2 {
    font-size: 18px;
  }

  .tv2-answer-text {
    font-size: 13px;
  }

  .tv2-event {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
    padding: 12px;
  }

  .tv2-event-actions {
    flex-direction: row;
    align-items: center;
  }

  .tv2-controls button,
  .tv2-event-actions button {
    min-height: 40px;
  }

  .tv2-tooltip {
    max-width: min(208px, 68vw);
  }

  .tv2-table :where(th, td) {
    padding: 8px;
    font-size: 11px;
  }

  .tv2-source-line {
    padding: 8px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tv2 *,
  .tv2 *::before,
  .tv2 *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}

@media print {
  .q-ui.tc-root.tv2 {
    --tv2-ink: #111;
    --tv2-muted: #444;
    --tv2-surface: #fff;
    --tv2-raised: #fff;
    --tv2-border: #bbb;
    --tv2-chart: #555;
    --tv2-current: #111;
    --q-text: #111;
    --q-text-2: #222;
    --q-text-3: #444;
    --q-surface-1: #fff;
    --q-surface-2: #fff;
    --q-surface-3: #fff;
    --q-line-2: #bbb;
    --q-line-3: #999;
    color: #111;
    background: #fff;
    width: 100%;
    container-type: normal;
  }

  .tv2-nav,
  .tv2-section-control,
  .tv2-event-actions,
  .tv2-controls,
  .tv2-link-button,
  .tv2-tooltip,
  .tv2-skeleton {
    display: none !important;
  }

  .tv2-layout,
  .tv2-h {
    display: block;
  }

  .tv2-section,
  .tv2 .tc-section {
    margin-bottom: 16px;
  }

  .tv2-section > [hidden],
  .tv2-evidence[hidden] {
    display: block !important;
  }

  .tv2 .tv2-chip {
    border: 1px solid #999;
    background: #fff;
    color: #111;
  }

  .tv2 .tv2-table,
  .tv2 .tc-table-wrap,
  .tv2 .tv2-heat-scroll {
    max-height: none;
    overflow: visible;
  }

  .tv2-table table {
    width: 100%;
    min-width: 0;
    table-layout: auto;
  }

  .tv2-table :where(th, td) {
    white-space: normal;
    overflow-wrap: anywhere;
    padding: 4px;
    font-size: 11px;
  }

  .tv2-table thead th {
    position: static;
  }

  .tv2-table thead {
    display: table-header-group;
  }

  .tv2 .tv2-card,
  .tv2 .tv2-event,
  .tv2 .tv2-stat,
  .tv2 figure,
  .tv2 tr {
    break-inside: avoid;
  }

  .tv2 h2,
  .tv2 h3,
  .tv2 h4,
  .tv2 caption {
    break-after: avoid;
  }

  .tv2 .tv2-heat-scroll svg {
    max-width: 100%;
    height: auto;
  }

  .tv2 .tv2-grid {
    gap: 8px;
  }

  .tv2 .tv2-grid > * {
    grid-column: span 6;
  }

  .tv2 .tv2-market > * {
    grid-column: span 12;
  }

  .tv2 .tv2-cell {
    fill: #555;
  }

  .tv2 .tv2-cell-text {
    fill: #111;
  }

  .tv2 .tv2-scene {
    max-height: 320px;
  }

  .tv2 * {
    animation: none !important;
    box-shadow: none !important;
  }
}
```

## 16. Test Vitest

```tsx
// FILE: global-quanta/tests/time-center/marketFeaturesV2.test.tsx

import { describe, expect, it } from "vitest";

import {
  FEATURES_DEFAULT,
  parseMarketFeatures,
} from "../../src/hooks/useMarketFeatures";

describe("T-077 · Công tắc Thời gian v2", () => {
  it("mặc định giữ cả hai cờ tắt", () => {
    expect(FEATURES_DEFAULT.timeCenter).toBe(false);
    expect(FEATURES_DEFAULT.timeCenterV2).toBe(false);
    expect(parseMarketFeatures({})).toEqual(FEATURES_DEFAULT);
  });

  it.each([
    [false, false, false],
    [false, true, false],
    [true, false, false],
    [true, true, true],
  ])(
    "timeCenter=%s, timeCenterV2=%s → v2=%s",
    (timeCenter, timeCenterV2, expected) => {
      const result = parseMarketFeatures({ timeCenter, timeCenterV2 });

      expect(result.timeCenter).toBe(timeCenter);
      expect(result.timeCenterV2).toBe(expected);
    },
  );

  it("Gateway cũ chỉ trả cờ v1", () => {
    expect(parseMarketFeatures({ timeCenter: true })).toMatchObject({
      timeCenter: true,
      timeCenterV2: false,
    });
  });

  it.each(["1", "true", 1, null, undefined, {}, []])(
    "không chấp nhận giá trị v2 sai kiểu %j",
    value => {
      expect(parseMarketFeatures({
        timeCenter: true,
        timeCenterV2: value,
      }).timeCenterV2).toBe(false);
    },
  );

  it("phản hồi lỗi giữ mặc định", () => {
    expect(parseMarketFeatures(null)).toEqual(FEATURES_DEFAULT);
    expect(parseMarketFeatures("invalid")).toEqual(FEATURES_DEFAULT);
  });

  it("giữ điều kiện phụ thuộc của các tính năng khác", () => {
    const result = parseMarketFeatures({
      genieVoice: true,
      flowBand: true,
      flowPressure: true,
      taFlowState: true,
      pringInsightV2: true,
    });

    expect(result.genieVoice).toBe(false);
    expect(result.flowBand).toBe(false);
    expect(result.flowPressure).toBe(false);
    expect(result.taFlowState).toBe(false);
    expect(result.pringInsightV2).toBe(false);
  });
});
```

```tsx
// FILE: global-quanta/tests/time-center/TimeCenterV2.test.tsx

import { act } from "react";

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { SWRConfig } from "swr";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "./rtlShim";

import {
  buildTimeCenter,
  closeTimestamp,
  type CalendarSnapshot,
  type InputBar,
  type SourceSnapshot,
  type TimeCenterInput,
  type TimeCenterModel,
} from "../../src/lib/time-center";

import TimeCenterPanel from "../../src/components/MainTabs/TaVnIndex/timeCenter/TimeCenterPanel";

import TimeSpace3D from "../../src/components/MainTabs/TaVnIndex/timeCenter/TimeSpace3D";

import {
  calendarRanges,
  closedBarsKey,
  loadTimeCalendar,
  type TimeCenterProps,
} from "../../src/components/MainTabs/TaVnIndex/timeCenter/useTimeCenter";

import {
  histogramBins,
} from "../../src/components/MainTabs/TaVnIndex/timeCenter/DurationCharts";

import {
  monthMatrix,
} from "../../src/components/MainTabs/TaVnIndex/timeCenter/SeasonHeatmap";

const mocks = vi.hoisted(() => ({
  gateway: false,
  elliott: vi.fn(),
  corp: vi.fn(),
  earnings: vi.fn(),
  pressure: vi.fn(),
  holidays: vi.fn(),
  taSeries: vi.fn(),
}));

vi.mock("../../src/config/marketGateway", () => ({
  getMarketGateway: () => ({
    enabled: mocks.gateway,
    baseUrl: "https://gateway.test",
    scannerSource: "projectA",
  }),
}));

vi.mock("../../src/hooks/useElliottHistory", () => ({
  useElliottHistory: mocks.elliott,
}));

vi.mock("../../src/hooks/useCorpEvents", () => ({
  useCorpEventsTicker: mocks.corp,
}));

vi.mock("../../src/hooks/useKqkd", () => ({
  useKqkdCalendar: mocks.earnings,
}));

vi.mock("../../src/hooks/useTaSeries", async importOriginal => {
  const actual = await importOriginal<
    typeof import("../../src/hooks/useTaSeries")
  >();

  return {
    ...actual,
    useTaSeries: mocks.taSeries,
  };
});

vi.mock(
  "../../src/components/MainTabs/TaVnIndex/flowCenter/PressureViews",
  () => ({
    usePressure: mocks.pressure,
  }),
);

vi.mock(
  "../../src/lib/cotuc/vn-trading-calendar",
  async importOriginal => {
    const actual = await importOriginal<
      typeof import("../../src/lib/cotuc/vn-trading-calendar")
    >();

    return {
      ...actual,
      fetchGatewayHolidays: mocks.holidays,
    };
  },
);

function makeBars(n: number): InputBar[] {
  const result: InputBar[] = [];

  for (let offset = 0; result.length < n; offset++) {
    const date = new Date(Date.UTC(2009, 0, 2 + offset));

    if (date.getUTCDay() % 6 === 0) continue;

    const i = result.length;

    const close = 100 +
      7 * Math.sin(i * 0.17) +
      3 * Math.cos(i * 0.061) +
      i * 0.003;

    result.push({
      date: date.toISOString().slice(0, 10),
      open: close,
      high: close + 0.8,
      low: close - 0.8,
      close,
      volume: 1000 + i,
    });
  }

  return result;
}

const full = makeBars(3481);
const recent = full.slice(-750);

const last = recent[recent.length - 1].date;
const observedAt = closeTimestamp(last);

const inside = recent[recent.length - 20].date;
const outside = full[10].date;
const conflictDate = recent[recent.length - 15].date;

const calendar: CalendarSnapshot = {
  from: "2009-01-01",
  to: "2030-12-31",
  holidays: new Set<string>(),
  version: "test-calendar",
  knownAt: 0,
};

function corporateSnapshot(
  ticker: string,
): SourceSnapshot {
  const row = {
    t: ticker,
    ex: null,
    record: null,
    pay: null,
    disclosed: null,
    changed: null,
  };

  return {
    source: "corporate",
    ticker,
    archived: true,
    knownAt: observedAt - 86_400_000,

    rows: [
      {
        ...row,
        id: "meeting-1",
        meeting: inside,
        label: "ĐHĐCĐ thường niên",
        type: "MEETING",
        cat: "AGM",
        check: { level: "CONFIRMED_2" },
      },

      {
        ...row,
        id: "old-1",
        ex: outside,
        label: "Cổ tức tiền mặt",
        type: "CASH",
        cat: "DIVIDEND",
      },

      {
        ...row,
        id: "conflict-1",
        ex: conflictDate,
        label: "Quyền có ngày mâu thuẫn",
        type: "CASH",
        cat: "DIVIDEND",
        check: { level: "CONFLICT" },
      },
    ],
  };
}

function fixture(
  overrides: Partial<TimeCenterProps> = {},
): TimeCenterProps {
  return {
    active: true,
    v2: true,
    ticker: "HPG",
    seriesTicker: "HPG",
    dailyBars: recent,
    priceBasis: "ADJUSTED_CUMULATIVE",
    now: observedAt,
    exchange: "HOSE",
    replayDate: last,

    archive: {
      calendar,
      pointInTimePrices: true,

      exchangeHistory: [{
        from: "2009-01-01",
        knownAt: 0,
        exchange: "HOSE",
      }],

      longDaily: full,

      longProvenance: {
        ticker: "HPG",
        tf: "D",
        pointInTime: true,
      },

      benchmarkDaily: recent,

      benchmarkProvenance: {
        ticker: "VNINDEX",
      },

      sourceSnapshots: [corporateSnapshot("HPG")],
    },

    ...overrides,
  };
}

function inputOf(props: TimeCenterProps): TimeCenterInput {
  return {
    ticker: props.ticker,
    seriesTicker: props.seriesTicker,
    bars: props.dailyBars,
    priceBasis: props.priceBasis ?? "",
    observedAt: props.replayDate
      ? closeTimestamp(props.replayDate)
      : props.now,

    replay: props.replayDate != null,
    v2: props.v2,

    ...props.archive,
  };
}

function mount(overrides: Partial<TimeCenterProps> = {}) {
  const provider = new Map();

  const ui = (props: TimeCenterProps) => (
    <SWRConfig
      value={{
        provider: () => provider,
        revalidateOnFocus: false,
        shouldRetryOnError: false,
      }}
    >
      <TimeCenterPanel {...props} />
    </SWRConfig>
  );

  const result = render(ui(fixture(overrides)));

  return {
    ...result,

    update: (props: Partial<TimeCenterProps>) => {
      result.rerender(ui(fixture(props)));
    },
  };
}

/**
 * Worker giả chạy phép tính mô tả thật.
 * Bootstrap và BH có test logic riêng của Phần A.
 * Không mất thời gian lấy mẫu trong từng test DOM.
 */
class TestWorker {
  static instances: TestWorker[] = [];
  static auto = true;

  request?: TimeCenterInput;
  terminated = false;

  onmessage: ((event: MessageEvent<TimeCenterModel | null>) => void) | null =
    null;

  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: (() => void) | null = null;

  constructor() {
    TestWorker.instances.push(this);
  }

  postMessage(input: TimeCenterInput) {
    this.request = input;

    if (TestWorker.auto) {
      queueMicrotask(() => {
        if (!this.terminated) this.reply();
      });
    }
  }

  reply() {
    if (!this.request) throw new Error("Thiếu job");

    this.onmessage?.({
      data: buildTimeCenter(this.request),
    } as MessageEvent<TimeCenterModel>);
  }

  terminate() {
    this.terminated = true;
  }
}

beforeEach(() => {
  vi.clearAllMocks();

  mocks.gateway = false;

  TestWorker.instances = [];
  TestWorker.auto = true;

  vi.stubGlobal("Worker", TestWorker);

  vi.spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockImplementation(() => null);

  mocks.elliott.mockReturnValue({
    enabled: false,
    data: null,
    error: undefined,
    isLoading: false,
  });

  mocks.corp.mockReturnValue(null);

  mocks.earnings.mockReturnValue({
    data: null,
    error: null,
    isLoading: false,
  });

  mocks.pressure.mockReturnValue({
    data: null,
    error: null,
    isLoading: false,
  });

  mocks.holidays.mockImplementation(
    async (_base: string, from: string, to: string) => ({
      from,
      to,
      holidays: new Set<string>(),
    }),
  );

  localStorage.removeItem("gq.time-center.v2.collapsed.1");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();

  localStorage.removeItem("gq.time-center.v2.collapsed.1");
});

describe("T-077 · Tương thích v1", () => {
  it("v2=false và không truyền cờ tạo cùng DOM", async () => {
    const first = mount({ v2: false });

    await screen.findByTestId("time-block-h");

    const normalize = (html: string) =>
      html
        .replace(/:r[0-9a-z]+:/gi, ":id:")
        .replace(/_r_[0-9a-z]+_/gi, "_id_");

    const before = normalize(
      screen.getByTestId("time-center-panel").innerHTML,
    );

    expect(screen.queryByTestId("time-v2-nav")).toBeNull();
    expect(mocks.elliott).not.toHaveBeenCalled();

    first.update({ v2: undefined });

    await screen.findByTestId("time-block-h");

    const after = normalize(
      screen.getByTestId("time-center-panel").innerHTML,
    );

    expect(after).toBe(before);
    expect(mocks.elliott).not.toHaveBeenCalled();

    expect(TestWorker.instances[0].request?.v2).toBeUndefined();
    expect(TestWorker.instances[0].request?.longDaily).toBeUndefined();
  });

  it("dock ẩn không tạo worker và không gọi hook nguồn", () => {
    mount({ active: false, v2: true });

    expect(screen.queryByTestId("time-center-panel")).toBeNull();

    expect(TestWorker.instances).toHaveLength(0);
    expect(mocks.elliott).not.toHaveBeenCalled();
    expect(mocks.corp).not.toHaveBeenCalled();
    expect(mocks.earnings).not.toHaveBeenCalled();
    expect(mocks.holidays).not.toHaveBeenCalled();
    expect(mocks.taSeries).not.toHaveBeenCalled();
    expect(mocks.pressure).not.toHaveBeenCalled();
  });
});

describe("T-077 · Bố cục v2", () => {
  it("có đủ A–H, nhãn mô tả, lịch sử và các thẻ mới", async () => {
    mount();

    await screen.findByTestId("time-block-h");

    const root = screen.getByTestId("time-center-panel");

    expect(root.dataset.timeVersion).toBe("2");

    for (const id of "abcdefgh") {
      expect(screen.getByTestId(`time-block-${id}`)).toBeTruthy();
    }

    expect(screen.getByTestId("time-v2-nav")).toBeTruthy();
    expect(screen.getByTestId("time-v2-benchmark")).toBeTruthy();
    expect(screen.getByTestId("time-v2-drawdown")).toBeTruthy();
    expect(screen.getByTestId("time-v2-heatmap")).toBeTruthy();
    expect(screen.getByTestId("time-v2-stage-history")).toBeTruthy();

    expect(root.textContent).toContain("Mô tả, chưa kiểm định");
    expect(root.textContent).toContain("Câu trả lời");
    expect(root.textContent).toContain("So với VN-Index");
    expect(root.textContent).toContain("Thời lượng dưới đỉnh");
    expect(root.textContent).toContain("Độ trễ xác nhận");
    expect(root.textContent).toContain("MTF3-W");
    expect(root.textContent).toContain("/220");

    expect(root.textContent).toContain(
      "Khoảng tin cậy chứa 0 = chưa có ý nghĩa thống kê",
    );

    expect(root.textContent).not.toMatch(/NaN|Infinity|undefined/);

    const nav = screen.getByTestId("time-v2-nav");

    expect(nav.querySelectorAll("a")).toHaveLength(8);
  });

  it("mỗi câu có n và đúng ba chiều chất lượng", async () => {
    mount();

    const block = await screen.findByTestId("time-block-a");

    const cards = block.querySelectorAll<HTMLElement>("[data-answer]");

    expect(cards.length).toBeGreaterThan(0);
    expect(cards.length).toBeLessThanOrEqual(6);

    for (const card of cards) {
      const chips = card.querySelectorAll<HTMLElement>("[data-axis]");

      expect(chips).toHaveLength(3);

      expect([...chips].map(chip => chip.dataset.axis)).toEqual([
        "data",
        "sample",
        "validation",
      ]);

      expect(card.querySelector(".tv2-count")?.textContent).toMatch(/n=\d+/);

      for (const chip of chips) {
        expect(["ok", "partial", "na"]).toContain(chip.dataset.quality);
        expect(chip.title.length).toBeGreaterThan(8);

        const target = chip.getAttribute("aria-describedby");

        expect(target).toBeTruthy();
        expect(document.getElementById(target!)).toBeTruthy();
      }

      expect(chips[2].textContent).toContain("Mô tả");
    }
  });

  it("mở và đóng căn cứ bằng nút", async () => {
    mount();

    const root = await screen.findByTestId("time-block-a");
    const card = root.querySelector<HTMLElement>("[data-answer]")!;

    const button = within(card).getByRole("button", {
      name: "Xem căn cứ",
    });

    expect(button.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(button);

    const region = document.getElementById(
      button.getAttribute("aria-controls")!,
    )!;

    expect(region.hidden).toBe(false);
    expect(region.textContent!.length).toBeGreaterThan(20);

    fireEvent.click(button);

    expect(region.hidden).toBe(true);
  });

  it("ghi nhớ trạng thái thu gọn và mở lại từ thanh neo", async () => {
    mount();

    await screen.findByTestId("time-v2-nav");

    const button = screen.getByRole("button", {
      name: "Thu gọn E. Mùa vụ",
    });

    fireEvent.click(button);

    expect(button.getAttribute("aria-expanded")).toBe("false");

    expect(
      JSON.parse(localStorage.getItem("gq.time-center.v2.collapsed.1")!),
    ).toContain("E");

    const nav = screen.getByTestId("time-v2-nav");
    const link = nav.querySelector<HTMLElement>('a[aria-label="E. Mùa vụ"]')!;

    fireEvent.click(link);

    expect(button.getAttribute("aria-expanded")).toBe("true");
  });

  it("localStorage bị chặn vẫn hiển thị bảng", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });

    mount();

    expect(await screen.findByTestId("time-block-h")).toBeTruthy();
  });

  it("thiếu mẫu ghi rõ số lượng cần thêm", async () => {
    const small = recent.slice(-25);

    mount({
      dailyBars: small,
      archive: {
        calendar,
        pointInTimePrices: true,
      },
    });

    const block = await screen.findByTestId("time-block-e");

    expect(block.textContent).toMatch(/Cần thêm \d+ mẫu/);
    expect(screen.queryByTestId("time-v2-heatmap")).toBeNull();

    const stage = screen.getByTestId("time-block-c");

    expect(stage.textContent).toContain("220");
    expect(stage.textContent).toContain("Còn thiếu");
  });
});

describe("T-077 · Lịch sự kiện", () => {
  it("một nguồn doanh nghiệp vẫn hiện khi thiếu KQKD", async () => {
    mount();

    const block = await screen.findByTestId("time-block-f");

    expect(block.textContent).toContain("ĐHĐCĐ thường niên");
    expect(block.textContent).toContain("Chưa có bản dữ liệu");
    expect(block.textContent).toContain("Loại quyền");
    expect(block.textContent).toContain("CASH");
  });

  it("Tới nến chỉ hiện cho ngày thực nằm trong chuỗi", async () => {
    const onJump = vi.fn();

    mount({ onJump });

    const block = await screen.findByTestId("time-block-f");

    const buttons = block.querySelectorAll<HTMLButtonElement>(
      'button[aria-label^="Tới nến"]',
    );

    expect(buttons).toHaveLength(1);
    expect(buttons[0].getAttribute("aria-label")).toContain(inside);

    fireEvent.click(buttons[0]);

    expect(onJump).toHaveBeenCalledTimes(1);
    expect(onJump).toHaveBeenCalledWith(inside);

    expect(block.querySelector(
      `button[aria-label^="Tới nến ${outside}"]`,
    )).toBeNull();

    expect(block.querySelector(
      `button[aria-label^="Tới nến ${conflictDate}"]`,
    )).toBeNull();
  });

  it("ẩn nút khi khung chart không có nến tương ứng", async () => {
    mount({
      onJump: vi.fn(),
      canJump: () => false,
    });

    const block = await screen.findByTestId("time-block-f");

    expect(block.querySelector('button[aria-label^="Tới nến"]')).toBeNull();
  });

  it("tạo Blob ICS đúng tên, nội dung và thu hồi URL", async () => {
    const create = vi.fn(() => "blob:time-test");
    const revoke = vi.fn();

    const OriginalURL = globalThis.URL;

    class DownloadURL extends OriginalURL {
      static createObjectURL = create;
      static revokeObjectURL = revoke;
    }

    vi.stubGlobal("URL", DownloadURL);

    let fileName = "";
    let href = "";

    const click = vi.spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        fileName = this.download;
        href = this.href;
      });

    mount();

    const block = await screen.findByTestId("time-block-f");

    const meeting = block.querySelector<HTMLElement>(
      '[data-event-kind="MEETING"]',
    )!;

    fireEvent.click(
      within(meeting).getByRole("button", { name: "Xuất lịch (.ics)" }),
    );

    expect(click).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledTimes(1);
    expect(fileName).toBe("HPG-lich-su-kien.ics");
    expect(href).toContain("blob:time-test");

    const blob = (create.mock.calls[0] as unknown as [Blob])[0];

    expect(blob.type).toContain("text/calendar");

    const text = await blob.text();

    expect(text).toContain("BEGIN:VCALENDAR");
    expect(text).toContain("BEGIN:VEVENT");
    expect(text).toContain(`DTSTART;VALUE=DATE:${inside.replace(/-/g, "")}`);
    expect(text).toContain("END:VCALENDAR");
    expect(text).not.toContain("conflict-1");

    await waitFor(() => {
      expect(revoke).toHaveBeenCalledWith("blob:time-test");
    }, 2500);

    expect(document.querySelector('a[download$=".ics"]')).toBeNull();
  });

  it("mốc xung đột có cảnh báo và không xuất được", async () => {
    mount();

    const block = await screen.findByTestId("time-block-f");

    const conflict = block.querySelector<HTMLElement>(
      '[data-conflict="true"]',
    )!;

    expect(conflict.textContent).toContain("mâu thuẫn");

    const button = within(conflict).getByRole("button", {
      name: "Xuất lịch (.ics)",
    }) as HTMLButtonElement;

    expect(button.disabled).toBe(true);
  });

  it("khoảng đang diễn ra dùng số phiên tới cuối khoảng", async () => {
    const tomorrow = new Date(
      Date.parse(`${last}T00:00:00Z`) + 5 * 86_400_000,
    ).toISOString().slice(0, 10);

    const source: SourceSnapshot = {
      ticker: "HPG",
      source: "corporate",
      knownAt: observedAt - 1000,
      archived: true,

      rows: [{
        id: "meeting-live",
        t: "HPG",
        ex: null,
        pay: null,
        record: null,
        disclosed: null,
        changed: null,
        meeting: inside,
        end: tomorrow,
        label: "Họp trong khoảng",
      }],
    };

    mount({
      archive: {
        calendar,
        sourceSnapshots: [source],
      },
    });

    const block = await screen.findByTestId("time-block-f");

    expect(block.textContent).toMatch(
      /Đang trong khoảng, còn \d+ phiên đến cuối/,
    );

    expect(block.textContent).not.toMatch(/còn -\d+ phiên/i);
  });
});

describe("T-077 · Không gian 3D", () => {
  it("đổi cả ba chế độ và đọc được bảng số liệu", () => {
    const model = buildTimeCenter(inputOf(fixture()));

    render(<TimeSpace3D model={model} />);

    const root = screen.getByTestId("time-v2-space");

    const swings = within(root).getByRole("button", {
      name: "Nhịp cùng pha",
    });

    fireEvent.click(swings);

    expect(swings.getAttribute("aria-pressed")).toBe("true");

    expect(
      within(root).getByRole("table", {
        name: "Nhịp cùng pha theo tuổi nến",
      }),
    ).toBeTruthy();

    const projection = screen.getByTestId("time-v2-projection");

    fireEvent.keyDown(projection, { key: "ArrowRight" });
    fireEvent.keyDown(projection, { key: "+" });
    fireEvent.keyDown(projection, { key: "Home" });

    const season = within(root).getByRole("button", {
      name: "Tháng × năm",
    });

    fireEvent.click(season);

    expect(season.getAttribute("aria-pressed")).toBe("true");

    expect(
      within(root).getByRole("table", {
        name: "Số liệu mặt mùa vụ tháng × năm",
      }),
    ).toBeTruthy();

    fireEvent.click(
      within(root).getByRole("button", { name: "Giá D/W/M" }),
    );

    expect(screen.getByTestId("time-space-table")).toBeTruthy();
  });

  it("không mở mặt mùa vụ khi nguồn dài bị từ chối", () => {
    const model = buildTimeCenter({
      ...inputOf(fixture()),
      longDaily: [],
    });

    render(<TimeSpace3D model={model} />);

    const button = screen.getByRole("button", {
      name: "Tháng × năm",
    }) as HTMLButtonElement;

    expect(button.disabled).toBe(true);
  });

  it("ma trận giữ nguyên quan sát thiếu và giá trị 0", () => {
    const matrix = monthMatrix([
      { block: 2020, g: 0, x: 0 },
      { block: 2020, g: 2, x: -0.15 },
      { block: 2021, g: 0, x: 0.1 },
    ]);

    expect(matrix.years).toEqual([2020, 2021]);
    expect(matrix.rows[0][0]).toBe(0);
    expect(matrix.rows[0][1]).toBeNull();
    expect(matrix.rows[0][2]).toBe(-0.15);
    expect(matrix.maxAbs).toBe(0.15);
  });

  it("tổng số ô hợp lệ bằng số tháng của engine", () => {
    const model = buildTimeCenter(inputOf(fixture()));
    const season = model.v2!.season;
    const matrix = monthMatrix(season.observations);

    const count = matrix.rows.flat().filter(value => value !== null).length;

    expect(count).toBe(season.completedMonths.value);

    expect(count).toBe(
      season.months.reduce((total, bucket) =>
        total + (bucket.n.value ?? 0), 0),
    );
  });

  it("histogram không đưa nhịp đang chạy vào mẫu", () => {
    const bins = histogramBins([2, 2, 4, 8, 16], 60);

    expect(bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(5);
    expect(bins[bins.length - 1].to).toBeGreaterThanOrEqual(60);
  });
});

describe("T-077 · Worker, khóa nội dung và nguồn", () => {
  it("đổi mã hủy worker cũ và loại kết quả trả muộn", async () => {
    TestWorker.auto = false;

    const view = mount();

    expect(TestWorker.instances).toHaveLength(1);

    const old = TestWorker.instances[0];

    view.update({
      ticker: "FPT",
      seriesTicker: "FPT",
      archive: {
        calendar,
        pointInTimePrices: true,
      },
    });

    expect(old.terminated).toBe(true);

    const next = TestWorker.instances[TestWorker.instances.length - 1];

    expect(next.request?.ticker).toBe("FPT");

    await act(async () => {
      old.reply();
    });

    expect(screen.queryByTestId("time-block-a")).toBeNull();

    await act(async () => {
      next.reply();
    });

    const block = await screen.findByTestId("time-block-a");

    expect(block.textContent).toContain("FPT");
    expect(block.textContent).not.toContain("HPG");
  });

  it("tham chiếu mảng mới và đồng hồ cùng phía giờ đóng không tạo worker mới", async () => {
    const view = mount();

    await screen.findByTestId("time-block-h");

    const count = TestWorker.instances.length;

    view.update({
      dailyBars: recent.map(bar => ({ ...bar })),
      now: observedAt + 60_000,
    });

    await screen.findByTestId("time-block-h");

    expect(TestWorker.instances).toHaveLength(count);
  });

  it("thay đổi OHLCV giữa chuỗi phải tạo worker mới", async () => {
    const view = mount();

    await screen.findByTestId("time-block-h");

    const count = TestWorker.instances.length;

    const changed = recent.map((bar, index) =>
      index === 120 ? { ...bar, volume: bar.volume + 5 } : bar,
    );

    view.update({ dailyBars: changed });

    await waitFor(() => {
      expect(TestWorker.instances.length).toBeGreaterThan(count);
    });
  });

  it("nến đang chạy không đổi khóa, qua giờ đóng đổi khóa", () => {
    const before = observedAt - 60_000;

    const modified = recent.map((bar, index) =>
      index === recent.length - 1
        ? { ...bar, volume: bar.volume + 500 }
        : bar,
    );

    expect(closedBarsKey(recent, before))
      .toBe(closedBarsKey(modified, before));

    expect(closedBarsKey(recent, observedAt))
      .not.toBe(closedBarsKey(modified, observedAt));
  });

  it("đóng dock khi đang tính phải terminate worker", () => {
    TestWorker.auto = false;

    const view = mount();

    const worker = TestWorker.instances[0];

    view.update({ active: false });

    expect(worker.terminated).toBe(true);
    expect(screen.queryByTestId("time-center-panel")).toBeNull();
  });

  it("nguồn dài và VNINDEX đi vào worker, không fetch lại TA", async () => {
    mount();

    await screen.findByTestId("time-block-a");

    const request = TestWorker.instances[0].request!;

    expect(request.v2).toBe(true);
    expect(request.longDaily).toHaveLength(full.length);
    expect(request.benchmarkDaily).toHaveLength(recent.length);
    expect(request.benchmarkProvenance?.ticker).toBe("VNINDEX");

    expect(mocks.taSeries).not.toHaveBeenCalled();
  });

  it("hồi phát không gọi nguồn lịch sử trực tiếp", async () => {
    mocks.gateway = true;

    mount();

    await screen.findByTestId("time-block-a");

    expect(
      mocks.elliott.mock.calls.every(call => call[0] === null),
    ).toBe(true);

    expect(mocks.holidays).not.toHaveBeenCalled();

    expect(
      mocks.corp.mock.calls.every(call => call[0] === null),
    ).toBe(true);

    expect(
      mocks.earnings.mock.calls.every(call => call[0] === false),
    ).toBe(true);
  });

  it("v2 trực tiếp chỉ đăng ký Elliott D đúng mã", async () => {
    mocks.gateway = true;

    mocks.elliott.mockReturnValue({
      enabled: true,
      data: {
        symbol: "HPG",
        tf: "D",
        stale: false,
        bars: full,
        asOf: last,
      },
      isLoading: false,
      error: undefined,
    });

    mount({
      replayDate: null,
      archive: undefined,
      now: Date.now(),
      benchmarkBars: recent,
    });

    await waitFor(() => {
      expect(TestWorker.instances.length).toBeGreaterThan(0);
    });

    expect(mocks.elliott).toHaveBeenCalledWith("HPG", "D");

    expect(
      mocks.elliott.mock.calls.every(call => call[1] === "D"),
    ).toBe(true);

    expect(mocks.taSeries).not.toHaveBeenCalled();

    const request = TestWorker.instances[
      TestWorker.instances.length - 1
    ].request!;

    expect(request.longDaily).toHaveLength(full.length);
    expect(request.benchmarkDaily).toHaveLength(recent.length);

    expect(request.calendar?.from).toBe("2009-01-01");
  });

  it("đã có Elliott D hợp lệ thì không đăng ký tải lại", async () => {
    mocks.gateway = true;

    mount({
      replayDate: null,
      archive: undefined,
      now: Date.now(),

      history: {
        symbol: "HPG",
        tf: "D",
        asOf: last,
        fetchedAt: new Date().toISOString(),
        stale: false,
        sources: [],
        gaps: [],
        closeOnlyUntil: null,
        total: full.length,
        bars: [...full],
      },
    });

    await waitFor(() => {
      expect(TestWorker.instances.length).toBeGreaterThan(0);
    });

    expect(
      mocks.elliott.mock.calls.every(call => call[0] === null),
    ).toBe(true);
  });

  it("chặn lịch sử dài của mã cũ", async () => {
    mocks.gateway = true;

    mocks.elliott.mockReturnValue({
      enabled: true,
      data: {
        symbol: "FPT",
        tf: "D",
        stale: false,
        bars: full,
      },
      isLoading: false,
    });

    mount({
      replayDate: null,
      archive: undefined,
      now: Date.now(),
    });

    await waitFor(() => {
      expect(TestWorker.instances.length).toBeGreaterThan(0);
    });

    expect(TestWorker.instances[0].request?.longDaily).toBeUndefined();
  });

  it("v2 thiếu worker báo lỗi và không chạy phân tích dài trên UI", async () => {
    vi.stubGlobal("Worker", undefined);

    mount();

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toContain("bộ tính nền");
  });
});

describe("T-077 · Độ phủ lịch nghỉ", () => {
  it("chia thành các khoảng liên tục tối đa sáu năm", () => {
    expect(calendarRanges(2013, 2027)).toEqual([
      { from: "2022-01-01", to: "2027-12-31" },
      { from: "2016-01-01", to: "2021-12-31" },
      { from: "2013-01-01", to: "2015-12-31" },
    ]);
  });

  it("ghép đủ ngày nghỉ ở cả ba đoạn", async () => {
    mocks.holidays.mockImplementation(
      async (_base: string, from: string, to: string) => ({
        from,
        to,
        holidays: new Set([from]),
      }),
    );

    const result = await loadTimeCalendar(
      "https://gateway.test",
      2013,
      2027,
    );

    expect(mocks.holidays).toHaveBeenCalledTimes(3);
    expect(result.from).toBe("2013-01-01");
    expect(result.to).toBe("2027-12-31");
    expect(result.holidays.size).toBe(3);
  });

  it("mất đoạn giữa không công bố độ phủ giả", async () => {
    mocks.holidays.mockImplementation(
      async (_base: string, from: string, to: string) =>
        from === "2016-01-01"
          ? null
          : { from, to, holidays: new Set<string>() },
    );

    const result = await loadTimeCalendar(
      "https://gateway.test",
      2013,
      2027,
    );

    expect(result.from).toBe("2022-01-01");
    expect(result.to).toBe("2027-12-31");
  });

  it("mất đoạn gần nhất trả lỗi để dùng lịch quy tắc", async () => {
    mocks.holidays.mockResolvedValue(null);

    await expect(
      loadTimeCalendar("https://gateway.test", 2013, 2027),
    ).rejects.toThrow("Chưa nhận được lịch giao dịch Gateway");
  });
});
```

## 17. Kiểm chứng tích hợp

| Hạng mục | Lệnh hoặc phép kiểm | Điều kiện chấp nhận |
|---|---|---|
| Cờ Gateway | `node --test backend/test/featureFlags.test.js` | Cờ mới mặc định tắt, ma trận bốn tổ hợp đạt |
| Hồi quy giao diện | `npx vitest run tests/time-center/TimeCenterPanel.test.tsx` | Toàn bộ test T-075 giữ nguyên kết quả |
| Test mới | `npx vitest run tests/time-center/TimeCenterV2.test.tsx tests/time-center/marketFeaturesV2.test.tsx` | Không lẫn mã, không tải khi ẩn, ICS, điều hướng, chip, bảng số đạt |
| Logic | `npx vitest run src/lib/time-center` | Tiền tố, ngưỡng mẫu, đối chiếu giá, snapshot và BH đạt |
| Kiểu | `npx tsc --noEmit` | Không phát sinh lỗi kiểu |
| Giao diện | `node scripts/ui-lint.mjs` | Không tăng bất kỳ mục ngân sách nào |
| Build | `npm run build` | Vite tạo được module worker |
| E2E | `node scripts/e2e/time-center.e2e.mjs <URL>` | Kiểm tra HPG, FPT, VNM, VNINDEX trên môi trường được phép |
| Hiệu năng X9 | Theo dõi số lần tạo Worker khi giá trực tiếp đổi trong cùng phiên | Không tạo worker mới nếu nội dung nến đóng và đầu vào tính toán không đổi |
| Lịch sử dài | Đối chiếu độ phủ D/W/M với nguồn thực | Chỉ một khóa Elliott D cho mỗi mã, không gọi thêm Elliott W/M |
| Hồi phát | Chọn mốc trước và sau 15:15, đổi mã nhanh | Không nhận snapshot trực tiếp hoặc kết quả worker mã cũ |
| Điện thoại | Kiểm tra khung rộng 320, 375, 430 px | Hàng bảng cuộn trong vùng riêng, thanh neo và nút dùng được |
| Trợ năng | Tab, Enter, Escape, phím mũi tên, Page Up/Down, reduced-motion | Đọc được tất cả dữ liệu mà không cần chuột |
| In | Print preview A4 ngang | Hiện các khối đang thu gọn, tiêu đề bảng lặp, không in thanh điều khiển |

// CLAUDE-KIỂM: Đã đọc mã nguồn hiện tại và kiểm tra kiểu 12 mô-đun triển khai Phần A bằng TypeScript compiler trong bộ nhớ cùng các tệp khai báo của repo. Không phát hiện lỗi kiểu trong phép kiểm đó.

// CLAUDE-KIỂM: Đã chạy `node scripts/ui-lint.mjs` trên checkout hiện tại. Kết quả nền có `accent-text 182/181`, `gradient 55/55`, `uppercase 327/327`. CSS và JSX đề xuất không bổ sung lớp `text-q-accent`, `text-sky`, `text-cyan` hoặc gradient. Lỗi ngân sách có sẵn vẫn cần xử lý riêng.

// CLAUDE-KIỂM: Phần B là mã đề xuất ở chế độ chỉ đọc. Chưa trích vào `src/`, chưa chạy TypeScript, Vitest, build hoặc E2E trên bản tích hợp Phần B. Chưa có số đo thực tế về RSS, thời gian worker, mức sử dụng bộ nhớ và số yêu cầu mạng của bản nâng cấp.

// CLAUDE-KIỂM: Test worker giả xác minh ghép dữ liệu và hủy kết quả. Cần bổ sung phép đo trình duyệt thật để xác nhận SWR khử trùng yêu cầu giữa Wyckoff và Thời gian, cùng độ ổn định của lịch sử khi Gateway trả dữ liệu stale.

// CLAUDE-KIỂM: Chỉ trích các tệp sau khi áp dụng đồng thời các bổ sung Phần A ở mục 3.2. Không bật `FEATURE_TIME_CENTER_V2` trên môi trường đang phục vụ trước khi hoàn tất kiểm chứng.
