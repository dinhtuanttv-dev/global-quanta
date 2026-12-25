# T-235 · Đặc tả triển khai Bản tin tổng hợp (PR 1–2)

Tác tử phân tích chỉ đọc viết bản này. Claude đã kiểm lại các điểm chính (xem README §3). Đường dẫn tính từ `global-quanta/`, gốc kiểm `3db4c06e`. **Luật nhãn tầng 1 lấy theo README §5 (luật đã đo)**, không theo bản đề xuất ban đầu ở mục 3a dưới đây.

## 0. Kiến trúc

- `TVChartPanel.tsx:1669` có `return` sớm (`bars.length === 0`). Mọi biến bố cục (`classic`, `isMobile`, `inspectorMode`, `briefCloses`…) đều khai báo sau dòng này, nên **không** thêm hook ở đó.
- `InspectorBrief` tự gọi `useMemo(composeBrief)`, `useEliteDecision`, Price Action và `analyze3` cục bộ. Component chỉ mount khi `ws.inspectorTab === "overview"` (:1842) hoặc ở sheet "Thêm" (:2539). Mount cũng có nghĩa là đang hiển thị.
- Đọc cờ `taBrief` bằng `useMarketFeatures()` gần :262, tức trước :1669.

## 1. Đầu vào có sẵn trong TVChartPanel

| Đầu vào | Biến / dòng | Khi dock đóng |
|---|---|---|
| Nến D (đã gộp giá trực tiếp), tối đa 750 nến | prop `bars` :247 | Có |
| Nến khung đang xem / nến đang vẽ | `currentBars` :323 / `displayBars` :688 | Có |
| SMC, VSA, Wyckoff v2 (Worker, theo khung đang xem) | `smc` :309, `vsa` :310, `wyckoffResult` :311 | Có |
| Wyckoff Pro | `wyScreen` :1028 | Chỉ khung D, ≥ 60 nến |
| RSI / MACD / ADX | :457–459 | Có |
| Elliott v3 (một dòng) | `elliottProText` :1000 | Có |
| Smart Note | `notesDoc` :1100 | Có |
| Ghim | `notePin` :1104 | Khi `snPin` bật |
| Price Action | `paLayer` :1208 | Chỉ khi bật lớp. Engine tính lại cục bộ tốn 0 request (`usePaInstruments` luôn tải) |
| Elite HL | không có; `useEliteDecision` chỉ ở `EliteHlStrip.tsx:111` | Gọi lại dùng chung khoá SWR `"elite-decision"`, 0 request |
| MTF v3 Gateway | `structure` :411 | Chỉ khi bật lớp `structure` |
| KPI phiên | `sessionKpis()` hàm thuần (`workspace/sessionKpis.ts:24`) | composeBrief tự gọi |
| OB gần giá | `nearestActiveOb(smc.obMap, displayBars)` (`obNote.ts:19`) | Một nguồn OB duy nhất |
| Điều hướng | `openDock` :1545, `openCard` :1921, `onDrawNote` :1853, `onDrawOb` :1944 | Có |

## 2. MTF khi lớp structure tắt

- Tính cục bộ `analyze3(bars)` rồi `context3At(a, last)` (`mtf3/frame.ts`). Không gọi `buildStructure3`, vì hàm này tính thêm `bases` và `decision`.
- Độ phức tạp O(n). `trailingPct` có cửa sổ 120, nên ước 2–10 ms (**chưa đo**; PR 1 ghi `performance.now()` trong test). Không cần Worker: dùng `useMemo` + `useDeferredValue`, khoá theo `ticker|ngày cuối|số nến`.
- 750 nến D tương đương khoảng 150 tuần, chưa tới 200 tuần, nên giai đoạn W/M ra `NA`. Khi tính cục bộ chỉ hiện Dow D/W, giai đoạn D và dải EMA D/W; khung M ghi "chưa đủ lịch sử (cần lớp MTF)".
- Có `structure.data` thì dùng bản Gateway. Luôn hiện chip nguồn (`local · 750 nến` hoặc `gateway`).
- Prop `bars` luôn là chuỗi D, kể cả khi chart đang ở khung W hoặc 1H. SMC, VSA, Wyckoff v2 và chỉ báo thuộc khung đang xem, nên mỗi khối phải ghi khung của nó.

## 3. Kiểu dữ liệu, hàm thuần

Thư mục `src/lib/ta-command-center/brief/`: `types.ts`, `composeBrief.ts`, `consensus.ts` (bản TS của `dependencyGroup` + `filterConsensus`), `wording.ts`.

```ts
export type Dir = "up" | "down" | "range" | "mixed" | "none";
export type SlotState = "ready" | "missing" | "loading" | "error" | "idle";
export interface BriefSource { id: "bars"|"worker"|"mtf-local"|"mtf-gw"|"notes"|"wyscreen"|"pa"|"elite"|"volume"|"research";
  asOf: string | null; stale: boolean; tf: string | null; note?: string }
export interface GroupVerdict { group: "structure"|"stage"|"pricevol"|"pattern"; dir: Dir; state: SlotState;
  text: string; reason?: string; sources: BriefSource["id"][] }
export interface TaBriefV1 {
  v: 1; ticker: string; tf: string; asOf: string | null;
  headline: { text: string; kind: "aligned"|"conflict"|"insufficient"; coverage: { have: number; of: 4 } };
  groups: Record<GroupVerdict["group"], GroupVerdict>;
  conflicts: { a: GroupVerdict["group"]; b: GroupVerdict["group"]; detail: string }[];
  missing: { group: GroupVerdict["group"]; reason: string }[];
  structure: { D: FrameLite|null; W: FrameLite|null; M: FrameLite|null; origin: "gateway"|"local"|null; bars: number };
  stage: { wyPro: {...} | null; wyckoff: { phaseVi: string; status: string } | null; elliott: string | null };
  pattern: { top: BriefPattern | null; alternates: BriefPattern[]; consensus: { bull: number; bear: number; mixed: number } };
  pricevol: { volRatio: number|null; aboveEma50: boolean|null; lastVsa: {...} | null; gw: FlowGw | null };
  setup: { ob: ObNote | null; plan: NoteModel["plan"]; pa: {...} | null; mtfLevels: number[] };
  momentum: { rsi; macdHist; adx; adxVi; atrPct; elite: { group: "portfolio"|"queue"|"watch"|null; rank: number|null } | null };
  sources: BriefSource[]; evidence: "Mô tả, chưa kiểm định";
}
export function composeBrief(input: BriefInput): TaBriefV1; // thuần, không I/O
```

### 3a. Luật nhóm

Dùng luật ở **README §5**. Bản đề xuất ban đầu (Dow D/W, Wyckoff v2 `active`, VSA ≤ 10 nến) chỉ còn là dòng phụ trong các khối. Mâu thuẫn chỉ tính khi **hai nhóm đều có hướng** và ngược chiều. `range` và `mixed` (ví dụ D lên, W xuống) là lệch nội bộ nhóm, không tạo mâu thuẫn. Nhóm thiếu dữ liệu vào `missing[]` kèm lý do cụ thể: "chưa đủ nến", "Smart Note chưa tải", "không có mô hình còn hiệu lực", "chưa nạp".

### 3b. Mô hình đúng nhất

1. `rankByShape(models)` (`shapeScore.ts:59-63`).
2. Sắp ổn định: bậc 0 lên trước; cùng bậc thì mô hình cùng khung với chart lên trước (1H/15m/M coi như D).
3. Gom bằng `clusterBy(…, noteClusterKey)`. Chuyển `noteClusterKey` vào lib, nhưng vẫn export lại ở `PatternNotesBlock`.
4. Có ghim và model ghim còn tồn tại: đưa cụm của nó lên đầu (`pinned: true`), kể cả khi ở bậc 2. Việc tự bỏ ghim đã do `decidePin` xử lý.
5. `top` là đại diện cụm đầu; thêm 2 cụm kế tiếp làm phương án thay thế. Chip ghi "chuẩn hình NN/100 · không phải xác suất".
6. Chỉ dùng `notesDoc` khi `notesDoc.symbol === ticker`. Đồng thuận lấy TARGET là hết hiệu lực, đúng như `consensus.js` (khác `lifeTier`). Có test đối chiếu với tệp JS.

### 3c. Độ mới dữ liệu

`ref` là ngày của nến D cuối. Một nguồn là `stale` khi `asOf < ref`.

| Nguồn | asOf lấy từ |
|---|---|
| notes | `notesDoc.dataAsOf`; từng model có `m.stale` |
| mtf-gw | `structure.data.asOf` |
| wyscreen | `wyScreen.asOf` |
| elite | `freshness.sessionsBehind ≥ 1` |
| volume / research | **chưa kiểm tên trường** |

### 3d. Từ ngữ

Cấm `/mua|bán|khuyến nghị|xác suất|tin cậy|chắc chắn|%\s*thắng/i` trong mọi chuỗi bản tin sinh ra. Price Action hiện "setup tăng: chờ kích hoạt / vừa kích hoạt". Dấu `%` chỉ dùng cho ATR% và biên độ.

## 4. Giao diện

Tệp `src/components/MainTabs/TaVnIndex/workspace/InspectorBrief.tsx`, testid gốc `inspector-brief`. Tiền tố `tb-`, vì `brief-*` đã dùng ở `SessionBrief` và `overviewMove.test.tsx`.

Thứ tự khối:

1. `tb-headline` (sticky): dòng kết luận, Spark 20 nến (export thêm từ `SessionBrief.tsx`, giữ nguyên hành vi), `tb-coverage`, `tb-stale`, badge.
2. `tb-conflicts`, `tb-missing`: chỉ hiện khi danh sách khác rỗng.
3. `tb-sec-structure`: nút "Mở MTF".
4. `tb-sec-stage`: các nút "Mở Wyckoff" / "Mở Elliott".
5. `tb-sec-pattern`: nút "Xem thẻ" gọi `openCard(top.id)`; nút "Vẽ" gọi `onDrawNote(top)`.
6. `tb-sec-pricevol`: nút "Mở Dòng tiền".
7. `tb-sec-setup`: plan của mô hình đầu bảng; OB một dòng kèm ghi "OBP-r1 không đạt" và nút "Vẽ"; Price Action; mức giá MTF.
8. `tb-sec-momentum`: RSI · MACD · ADX · ATR%, chip Elite HL lấy theo `eliteStripGroups` (`EliteHlStrip.tsx:19-38`).
9. `tb-evidence`.

Khi cờ bật: gỡ `SessionBrief` (`dataSummary`), `DataSummaryAiResult` và nút `/narrate`. Gộp `obNote` cùng 6 thẻ `ov-*` vào các khối trên. Nút AI chỉ hiện khi `snV3` bật, đã đăng nhập và có `top`; nút gọi `explainPatternModels(ticker, [top.id])`, tức route `/explain`. Khi cờ tắt: `InspectorOverview` y hệt main. Hai chỗ render (:1843, :2539) chọn component theo cờ. Không đụng `SmartNotePanel.dataSummary`, vì bố cục cổ điển ở :2360 còn dùng.

## 5. Nhịp 2 (PR 3)

- Cờ: `backend/src/market/featureFlags.js` (`FEATURE_ENV`, `FEATURE_DEFAULTS`) và `src/hooks/useMarketFeatures.ts`, với `taBriefAutoload = taBrief && taBriefAutoload`. Sửa cả 3 `deepEqual` trong `backend/test/featureFlags.test.js`.
- Debounce mã 500 ms. Chỉ nạp khi tab trình duyệt đang hiện.
- `useStructure3(structureOn ? null : sym)`: lớp MTF đã bật thì dùng `structure.data` truyền vào, không gọi lần hai.
- `useVolumeAnalysis(sym, true, "summary")`: cùng khoá với FlowCenter.
- `useResearchSym`: export từ `flowCenter/FlowCenter.tsx:63`. **Không** dùng `useResearchSymbol`.
- Lỗi hoặc timeout chỉ làm khối liên quan chuyển `error`. Mỗi khối có `min-height` để bố cục không xô lệch.

## 6. Test

**`brief/composeBrief.test.ts`:**

- Thiếu hết nguồn: kết quả `insufficient`, độ phủ 0/4.
- Cấu trúc tăng + mô hình giảm: đúng một mâu thuẫn.
- Cấu trúc `missing` không tạo mâu thuẫn.
- D lên + W xuống: `mixed`.
- Không in `confidenceScore`.
- Ưu tiên nguồn Gateway; không có thì dùng nguồn cục bộ, khung M ghi "chưa đủ lịch sử".
- Thứ tự mô hình đúng bậc → khung → điểm.
- 3 tam giác thành 1 cụm.
- Ghim đứng đầu kể cả ở bậc 2.
- `notesDoc` của mã khác: bỏ qua.
- Consensus TS khớp `consensus.js` (import JS từ backend như `genie/core/cardsContract.test.ts:9`).
- TARGET không tính phiếu.
- Nguồn stale hiện chip.
- OB lấy từ `nearestActiveOb`.
- Mọi chuỗi đầu ra không khớp regex cấm.
- `analyze3` trên 750 nến < 50 ms (chỉ cảnh báo).
- Luật tầng 1 khớp `bt/measure.mjs` trên fixture.

**`workspace/InspectorBrief.test.tsx`** (mock `useEliteDecision`, `useStructure3`, `useVolumeAnalysis`):

- Có `tb-headline` + 6 khối; không có `brief-ai`.
- Không có chữ "Tin cậy".
- Các nút gọi đúng callback.
- Autoload tắt: hook nhận `null`.
- Debounce: đổi mã liên tục thì chỉ nạp khoá cuối.
- Lỗi volume chỉ hỏng khối của nó.

**Test có thể vỡ:**

- Chắc chắn vỡ: `backend/test/featureFlags.test.js`.
- Cần chạy lại: các test đọc nguồn TVChartPanel (`chartExtrasUi`, `chartProC0`, `toolbarV2`, `studiesUi`, `FlowCenter.test`, `PringInsightSource.test`), cùng `overviewMove.test.tsx` và `sessionKpis.test.tsx`.

## 7. Rủi ro

- **`analyze3` tính lại theo giá trực tiếp:** dùng `useDeferredValue` và khoá memo theo ngày.
- **Price Action chạy lần hai:** chưa đo. Nếu > 30 ms thì dời sang nhịp 2, khi đó chỉ hiện nút mở dock.
- **Nhịp 2:** khi cache trượt, `/structure3` chạy `analyze3` 1300 nến trên Gateway. Cờ con mặc định tắt.
- **Mã dùng chung** (`rankByShape`, `clusterBy`, `nearestActiveOb`, `analyze3`, `sessionKpis`): chỉ đọc, không sửa công thức.
- **Chưa chắc:** tên trường asOf/CMF của `VolumeAnalysis`/`ResearchSymbol`; CPU thật của Price Action và `analyze3`; EMA100 tuần trên ~150 tuần.
