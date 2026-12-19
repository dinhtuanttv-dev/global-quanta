<!-- T-061 · GPT (Codex CLI) · 2026-12-19 02:49 UTC -->

# T-061 — Pring Insight v2 trên chart: Ba giải pháp giảm nhiễu và hoàn thiện mô phỏng

**Ngày review:** 19/12/2026  
**Phạm vi:** Tab Kỹ thuật, Smart Note, Pring Insight v2, Pattern Scanner và lớp phủ biểu đồ.  
**Phương pháp:** Ba tác tử đọc mã độc lập, sau đó đối chiếu kết quả và kiểm tra thêm hợp đồng dữ liệu Gateway.  
**Trạng thái:** Chỉ đọc mã. Không sửa hoặc tạo tệp, không chạy test, không truy cập môi trường production.

---

## 1. Kết luận nhanh

Cả ba tác tử đều xác định nguyên nhân chính nằm ở **cách lựa chọn mô hình, cách ghép các lớp vẽ và cách bố trí chữ**.

Có năm vấn đề cần xử lý đồng thời.

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Bấm chọn một mô hình nhưng vẫn vẽ toàn bộ mô hình khác | Cao | `pringScene.ts:91–117` | Lọc mô hình trước khi dựng hình |
| Chuỗi sự kiện và hình mô phỏng xuất hiện đồng thời | Cao | `TVChartPanel.tsx:563–566,987–992` | Tách cách hiển thị sự kiện khỏi mô phỏng |
| Nhãn điểm và ghi chú có thể bỏ qua cơ chế chống chồng chữ | Cao | `OverlayPrimitive.ts:190–200,339–377` | Đưa chữ Insight qua cơ chế bố trí riêng |
| Insight, Pattern Scanner và P5 có thể cùng vẽ | Cao | `buildScene.ts:335–340` | Điều phối nguồn vẽ tại `TVChartPanel` |
| Dữ liệu Insight chưa đủ để dựng toàn bộ mô phỏng như Bộ lọc | Cao | `insightShape.js:5–15` | Tái sử dụng phần dựng hình và bổ sung các trường dữ liệu còn thiếu |

**Khuyến nghị ưu tiên:** Kết hợp A và C. Mỗi lần chỉ vẽ chi tiết một mô hình, có chế độ xem chuỗi sự kiện riêng, dùng chung phần dựng hình với Pattern Scanner. Áp dụng một phần thuật toán tránh va chạm của B.

Không cần thay đổi engine nhận diện Pring, công thức tính mục tiêu, điều kiện xác nhận hay kết quả bộ lọc.

---

## 2. Những phát hiện chung đã kiểm chứng từ mã

Các đường dẫn trong báo cáo đều tính từ `global-quanta/`.

### 2.1. Vì sao có thể xuất hiện 4–5 mô hình cùng lúc?

Gateway cho phép tối đa sáu mô hình.

**`backend/src/market/strategies/pring/insightGeometry.js:11`**

```js
export const GEOMETRY = Object.freeze({ confirmedMax: 3, formingMax: 3 });
```

**`insightGeometry.js:47–60`**

- Lấy tối đa ba mô hình đang hình thành, sắp xếp theo khoảng cách tới mức phá vỡ.
- Lấy tối đa ba mô hình đã xác nhận, ưu tiên mới nhất.
- Ghép hai danh sách và chọn phần tử đầu tiên làm `mainKey`.

```js
const patterns = [...forming, ...confirmed];
return { dataAsOf: S.date[t], patterns, mainKey: patterns[0]?.key ?? null };
```

Frontend chuyển toàn bộ danh sách cho hàm dựng hình.

**`src/components/MainTabs/TaVnIndex/TVChartPanel.tsx:987–992`**

```ts
return pringInsightSceneItems(
  currentBars,
  timeframe === "W" ? toChartWeekly(g.patterns) : g.patterns,
  { focusKey: pringFocus }
);
```

Trong `src/lib/ta-command-center/chart/pringScene.ts:91–117`, thứ tự xử lý hiện tại là:

```ts
const levelKey = focusKey && shapes.some((s) => s.key === focusKey)
  ? focusKey : shapes[0].key;

for (const p of shapes) {
  // Dựng đường biên
  // Dựng các điểm
  // Dựng tên mô hình
  out.drawn++;

  if (p.key !== levelKey) continue;

  // Dựng các mức ngang
}
```

**Kết luận:** `focusKey` chỉ giới hạn các mức ngang. Các mô hình khác vẫn giữ đường biên, đường nối điểm và tiêu đề.

Điều này còn được xác nhận bởi test hiện có.

**`src/lib/ta-command-center/chart/pringInsightScene.test.ts:76–82`**

```ts
expect(pick.drawn).toBe(2);
```

Đây là hành vi đã được chủ động kiểm thử trong T-060. Khi thay đổi trải nghiệm, cần bổ sung test cho hành vi mới.

### 2.2. Vì sao chữ vẫn đè lên nến dù đã có `placeLabels`?

Có ba cơ chế hiển thị chữ khác nhau.

| Loại chữ | Cách vẽ hiện tại | Qua `placeLabels` |
|---|---|---|
| Tên mô hình, nhãn mức ngang | `addLabel` | Có |
| Tên điểm `Đỉnh 1`, `Vai trái`… | `ctx.fillText` trực tiếp | Không |
| Ghi chú `note` của Pattern Scanner | `ctx.fillText` trực tiếp | Không |
| Marker `P↑`, `P↓`, `T1`… | API marker của thư viện chart | Không |

**`src/lib/ta-command-center/chart/scene.ts:81–99`**

```ts
export const LABEL_BUDGET = 12;
```

```ts
if (placed.some((p) => overlaps(p, c))) continue;
```

`placeLabels` hiện chỉ:

1. Loại hộp chữ nằm ngoài vùng vẽ.
2. Sắp xếp theo độ ưu tiên và vị trí ngang.
3. Loại hộp chữ giao với hộp đã chọn.
4. Dừng khi hết ngân sách.

Hàm chưa nhận thông tin hình học nến, đường mô hình, vòng điểm hoặc marker.

**`scene.ts:103`**

```ts
user: 85, other: 10
```

Tên mô hình Insight đang dùng `LABEL_PRIORITY.user`, trong khi các mức phá vỡ, mục tiêu và vô hiệu dùng `LABEL_PRIORITY.other`.

Hệ quả là tên dài có thể được ưu tiên trước mức giá hữu ích.

**`src/lib/ta-command-center/chart/OverlayPrimitive.ts:368–377`**

```ts
ctx.arc(x, y, 8, 0, Math.PI * 2);
```

```ts
ctx.fillText(it.nodeLabels![i] ?? "", x, y + 3);
```

Các tên điểm mặc định được vẽ ngay tại vị trí điểm, trong vòng tròn bán kính 8 px. Những tên như `Vai trái` hoặc `Đỉnh 1` có thể rộng hơn đường kính vòng tròn.

Ngay cả `nodeStyle: "halo"` cũng dùng `strokeText` và `fillText` trực tiếp tại dòng 350–359.

**Kết luận:** Giảm `LABEL_BUDGET` hoặc chuyển toàn bộ điểm sang `halo` riêng lẻ sẽ chưa giải quyết được phản hồi về chữ.

Ngoài ra, hai nhãn đã thực sự được `placeLabels` chấp nhận về nguyên tắc không giao nhau theo hộp chữ mà hàm tính toán. Chưa có ảnh và dữ liệu chạy thực tế để xác định chính xác hai dòng chữ dài người dùng thấy chồng nhau thuộc cùng cơ chế nào.

### 2.3. Vì sao đường kéo dài đến mép chart?

Cần phân biệt đường biên và mức ngang.

**Đường biên**

`pringScene.ts:98–105` dựng `segment` với hai đầu hữu hạn.

```ts
a: { t: snap(d0), price: p0 },
b: { t: snap(l.d1), price: l.p1 }
```

Gateway cũng giới hạn ngày đầu mút tại phiên đánh giá.

**`backend/src/market/strategies/pring/index.js:42`**

```js
d1: S.date[Math.max(0, Math.min(l.i1, t))]
```

Riêng hình tam giác và nêm, `patterns.js:184–194` dựng hai biên từ `a` đến `b`. Vai-đầu-vai có viền cổ có thể kéo thêm tối đa 20 thanh sau vai phải, giới hạn bởi phiên đánh giá tại `patterns.js:110`.

**Mức ngang**

`pringScene.ts:121–123` dùng `t2: null` cho cả ba mức của mô hình đang hình thành.

`pringScene.ts:125–129` chỉ đặt điểm dừng cho mô hình đã xác nhận khi có kết cục phù hợp.

**`OverlayPrimitive.ts:99–107`**

```ts
const x2 = it.t2 ? o.x(it.t2) : W;
```

```ts
addLabel(it.label, x1 + 2, y - 2);
```

Vì vậy mức ngang có thể kéo tới mép phải, còn chữ chỉ lệch 2 px khỏi điểm đầu và đường giá.

**Kết luận:** Có bằng chứng trực tiếp về mức ngang kéo tới mép phải. Với tam giác VIC kéo từ tháng 7 tới vùng giá hiện tại, cần payload cụ thể để xác định đó là độ dài thật của mô hình, đầu mút bị kẹp hay một lớp vẽ khác.

### 2.4. Vì sao chuỗi sự kiện trộn với các điểm mô hình?

**`src/hooks/usePringInsight.ts:58–68`**

```ts
for (const e of doc.context.chain) {
  // BULL_CONFIRMED → P↑
  // BEAR_CONFIRMED → P↓
  // BULL_TRAP → Bẫy tăng
  // BEAR_FAILED → Bán thất bại
  // TARGET1 → T1
}
```

Chuỗi phía Gateway có giới hạn 12 sự kiện tại `backend/src/market/strategies/pring/insight.js:33,141–144`.

**`TVChartPanel.tsx:563–565`**

```ts
if (pringMarkDoc && timeframe === "D")
  markers.push(...pringChainMarkers(pringMarkDoc, ...));
```

`visibleDates` tại dòng 539 được tạo từ `currentBars`, tức tập ngày đã tải. Đây chưa phải phép kiểm tra vùng pixel đang nhìn thấy.

Marker được đưa sang thư viện bằng `TVChartManager.ts:664–668`, độc lập với `OverlayPrimitive`.

Trong khi đó, Smart Note đã có dòng thời gian và danh sách chi tiết tại `PringInsightBlock.tsx:145–164,226–229`.

**Kết luận:** Có thể giảm mạnh số chữ trên chart mà vẫn bảo toàn khả năng tra cứu sự kiện trong Smart Note.

### 2.5. Vì sao Insight và Bộ lọc vẽ khác nhau?

Hai đường dựng hình hiện tại độc lập.

| Thành phần | Insight v2 hiện tại | Pattern Scanner |
|---|---|---|
| Dải nền thân mô hình | Không | Có |
| Biên / viền cổ / cột cờ | Có | Có |
| Đoạn biên nối tới phá vỡ | Chưa có logic tương ứng | Có |
| Đường cong | Không | Có khi đủ dữ liệu |
| Điểm mô hình | Vòng tròn và chữ, nối zigzag | Chữ có viền, không nối zigzag |
| Đỉnh tam giác | Không | Có khi có `apexDate` |
| Vòng phá vỡ | Không | Có |
| Vạch xác nhận riêng | Không | Có |
| Thất bại 50% | Có cho hình đã xác nhận | Có khi có dữ liệu |
| Mục tiêu 1× | Có | Có |
| Mục tiêu 2×/3× | Không vẽ | Có khi có dữ liệu |
| Dấu ✓ đạt mục tiêu | Không | Có |
| Kịch bản vô hiệu của hình đang hình thành | Có | Chính sách khác |

Nguồn đối chiếu:

- `pringScene.ts:98–129`.
- `patternFullScene.ts:25–60`.
- `TVChartPanel.tsx:955–961,987–992`.

Một chi tiết quan trọng tại `patternFullScene.ts:31–33`:

```ts
const to = bo;
if (to != null && i1 !== i0 && to > i1) {
  // Kéo biên tới phá vỡ
}
```

Khi chưa phá vỡ, code hiện hành không tự kéo thêm biên. Test `patternFullScene.test.ts:29–35` cũng đã khóa quy tắc này.

Tái sử dụng mô phỏng cần tuân thủ hành vi thực tế trên.

### 2.6. Giới hạn dữ liệu phải xử lý trước khi cam kết mô phỏng đầy đủ

Đây là phát hiện quan trọng ngoài nhóm file chính.

**`backend/src/market/strategies/pring/insightShape.js:9–14`**

```js
breakout: p.breakout
  ? { date: p.breakout.date, price: r2(p.breakout.price) }
  : null,

failLevel: r2(p.failLevel),
targets: (p.targets ?? []).slice(0, 2).map(r2),
```

Gateway hiện rút gọn dữ liệu hình học.

| Trường | Dữ liệu Insight | Nhu cầu của `patternFullSceneItems` |
|---|---|---|
| `targets` | Tối đa 2 mức | Có thể tới 3 mức |
| `targetsHit` | Không gửi | Xác định dấu ✓ |
| `curve` | Không gửi | Mô hình tròn |
| `apexDate` | Không gửi | Vị trí đỉnh tam giác |
| `apexBarsAhead` | Có | Không thay thế trực tiếp `apexDate` |
| `confirmDate` | Cấp mô hình | `breakout.confirmDate` |
| `timeframe` | Lấy từ nhánh D/W | Thuộc `PatternFull` |

Kiểu đầy đủ nằm tại `src/hooks/usePatterns.ts:50–61`.

Các trường này phần lớn đã được engine tạo ra tại `backend/src/market/strategies/pring/index.js:35–44`.

Do đó có thể bổ sung dữ liệu cho lớp hiển thị v2 mà không phải thay công thức.

**Ràng buộc quan trọng:** Hình đã xác nhận được lưu tại đúng phiên xác nhận, xem `insight.js:59–75`. Kết cục về sau được tổng hợp riêng tại dòng 78–90.

Không lấy hình của lần quét Scanner hiện tại ghép tùy tiện vào mô hình lịch sử. Cách này có thể đưa thông tin xuất hiện sau ngày xác nhận vào hình cũ.

Cũng không nên ép kiểu `PringInsightShape as PatternFull` để vượt qua TypeScript.

---

# 3. Giải pháp A — Một mô hình mỗi lần, dùng chung bộ dựng hình Pattern Scanner

**Tác tử A · Ưu tiên sự rõ ràng và tính nhất quán của mô phỏng.**

## A1. Chẩn đoán

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| `for (const p of shapes)` dựng mọi hình trước khi kiểm tra `levelKey` | Cao | `pringScene.ts:91–117` | Chọn một hình trước vòng dựng |
| Bấm thẻ thay focus nhưng giữ các hình cũ | Cao | `PringInsightBlock.tsx:109,119–128,172` | Mỗi lần chọn thay toàn bộ hình Insight |
| Hai hàm dựng riêng gây khác biệt mô phỏng | Cao | `TVChartPanel.tsx:955–956,987–991` | Tách phần hình học dùng chung |
| Tên dài và tên điểm đi vào hai cơ chế vẽ chữ | Cao | `OverlayPrimitive.ts:339–377` | Giữ tiêu đề đầy đủ trong Smart Note |
| P5 và Scanner có thể cộng thêm hình | Cao | `buildScene.ts:335–338` | Tạm ẩn hai nguồn khi Insight chiếm vùng vẽ |
| DTO bị rút gọn | Cao | `insightShape.js:9–14` | Bổ sung các trường phục vụ hiển thị |

**Điều đã xác nhận:** Việc chọn hình hiện chưa giới hạn số hình được dựng.

**Điều suy đoán:** Trên phiên VIC, P5 có thể cùng bật và làm tăng số đường. Cần dữ liệu chạy thực tế để xác nhận.

## A2. Thiết kế trải nghiệm

### Mặc định

Trước khi bấm, chart giữ nguyên.

Khi bấm **Hiện trên chart**, chỉ một mô hình được vẽ.

Thứ tự lựa chọn:

1. `focusKey` hiện còn hợp lệ.
2. `mainKey` do Gateway cung cấp.
3. Phần tử đầu tiên của danh sách.

Ví dụ giao diện Smart Note:

> **Pring Insight — Đang xem 1/5**
>
> **Tam giác đối xứng** · Đang hình thành · Tiếp diễn  
> Phá vỡ 244.560 · Vô hiệu 216.740
>
> [Mức giá ✓] [Điểm mô hình ✓] [Tắt trên chart]
>
> **Chọn mô hình**
>
> ● Tam giác đối xứng · Đang hình thành  
> ○ Nêm tăng · 27/11  
> ○ Nêm giảm · 23/10  
> ○ Vai-đầu-vai · 19/10  
> ○ Nêm giảm · Đang hình thành

Các giá trên minh họa lại thông tin người dùng cung cấp.

Bấm Nêm tăng sẽ loại toàn bộ hình Tam giác đang vẽ, sau đó dựng Nêm tăng.

Bấm lại mô hình đang chọn sẽ đưa vùng mô hình vào tầm nhìn một lần. Không tự động căn lại sau mỗi lần người dùng zoom hoặc kéo.

### Quy tắc hình học

| Thành phần | Quy tắc đề xuất |
|---|---|
| Số mô hình | Tối đa một |
| Thân mô hình | Dải nền rất nhẹ, độ đậm khoảng 3–4% |
| Biên đang hình thành | Nét đứt |
| Biên đã xác nhận | Nét liền |
| Nối zigzag giữa các điểm | Bỏ mặc định |
| Đường kéo dài | Chỉ nối tới breakout thực tế nếu cần |
| Phá vỡ | Vòng rỗng 4–5 px tại tọa độ thật |
| Xác nhận | Dấu nhỏ hoặc nhãn ngắn khi có vị trí hợp lệ |
| Mục tiêu | T1 mặc định, T2/T3 bật trong tùy chọn Mô phỏng đầy đủ khi có dữ liệu |
| Chuỗi sự kiện | Đưa về `ChainStrip` trong Smart Note |

### Quy tắc nhãn

- Tên đầy đủ, ngày, vai trò, trạng thái và diễn giải nằm trong thẻ Smart Note.
- Trên chart chỉ giữ các tên ngắn như `Phá vỡ`, `XN`, `T1`, `Vô hiệu`, `Vai trái`.
- Giới hạn năm nhãn Insight trên desktop, ba nhãn khi vùng vẽ hẹp dưới 600 px.
- Không vượt phần ngân sách chung còn lại.
- Đo chữ bằng font thực tế trước khi đặt.
- Khoảng trống tối thiểu 4 px tới thân/râu nến và 6 px giữa hai hộp chữ.
- Thử vị trí trên, dưới, trái, phải trong phạm vi 24 px quanh neo.
- Không còn chỗ thì ẩn chữ và giữ nội dung đầy đủ trong thẻ.

Thứ tự ưu tiên:

`Phá vỡ → Vô hiệu/thất bại → T1 → Xác nhận → Điểm mô hình → Tên biên`.

Các con số pixel là thông số thiết kế đề xuất, cần kiểm bằng ảnh.

### Quy tắc điểm dừng

- Đường biên dừng tại đầu mút gốc.
- Đoạn nối thêm chỉ tới ngày breakout thật.
- Kịch bản đang hình thành dùng đoạn minh họa tối đa sáu khoảng nến, có thể dùng `SceneItem.kind === "future"`.
- Mức đã xác nhận dừng tại mốc sớm nhất giữa ngày kết cục, nến cuối đã đóng theo `dataAsOf` và 20 thanh sau xác nhận.
- Nếu hai đầu trùng nhau, dùng dấu mức ngắn.
- `scenario === null` không dựng bộ mức thay thế.

Giới hạn 20 thanh trên là chính sách hiển thị đề xuất dựa trên cửa sổ nghiên cứu hiện có, không thay đổi điều kiện engine.

## A3. Thay đổi mã cụ thể

### A3.1. Tách phần dựng hình dùng chung

**`src/lib/ta-command-center/chart/patternFullScene.ts`**

Giữ nguyên chữ ký public hiện có.

```ts
export function patternFullSceneItems(
  p: PatternFull,
  chartDates: readonly string[]
): SceneItem[]
```

Tách phần lõi.

```ts
export function patternGeometryItems(
  p: PatternGeometry,
  chartDates: readonly string[],
  style: "scanner" | "insight"
): SceneItem[]
```

`PatternGeometry` khai báo tập trường hình học tối thiểu, gồm điểm, biên, ngày, phá vỡ, xác nhận và các trường tùy chọn.

Nhánh Scanner tiếp tục sinh kết quả cũ.

Nhánh Insight dùng cùng hình học, có chính sách riêng cho chữ, giới hạn đường và kịch bản.

Không gọi nguyên hàm Scanner rồi giữ toàn bộ kết quả vì `patternFullScene.ts:45–50,59–60` còn tạo mức `t2: null` và ghi chú dài mang tên Pattern Scanner.

### A3.2. Thêm hàm dựng hình tập trung

**Tệp mới đề xuất:** `src/lib/ta-command-center/chart/pringInsightScene.ts`.

```ts
export function selectInsightPattern(
  geo: InsightGeometry | null | undefined,
  focusKey: string | null
): PringInsightShape | null
```

```ts
export function focusedPringSceneItems(
  bars: readonly OhlcvBar[],
  geo: InsightGeometry,
  opts: {
    tf: "D" | "W";
    focusKey: string | null;
    showLevels: boolean;
    showAllTargets: boolean;
  }
): PringInsightSceneResult
```

Quy ước kết quả:

- `drawn` chỉ nhận 0 hoặc 1.
- `dropped` và `clipped` chỉ tính mô hình được chọn.
- Mô hình không được chọn không tính là bị bỏ vì thiếu dữ liệu.
- Mô hình đã chọn nằm ngoài vùng nến tải thì báo rõ và giữ lựa chọn.

Tệp riêng giúp tránh import vòng vì `patternFullScene.ts:9` đã import `mondayOf` từ `pringScene.ts`.

### A3.3. Bổ sung dữ liệu hiển thị v2

**`backend/src/market/strategies/pring/insightShape.js:5–15`**

Đề xuất cho phép chiếu thêm các trường đã tồn tại trong kết quả quét.

```ts
targets: number[];
targetsHit?: { k: number; date: string }[];
apexDate?: string | null;
curve?: PatternCurve | null;
```

Giữ tối đa ba mục tiêu hợp lệ.

Chỉ truyền các trường mới qua đường geometry v2. Giữ nguyên các trường khác, `scenarioOf`, thứ tự mô hình và kết quả nhận diện.

Không tự dựng dấu ✓ nếu thiếu bằng chứng đạt mục tiêu tại thời điểm dữ liệu tương ứng.

### A3.4. Điều phối tại `TVChartPanel.tsx`

Các vùng cần chỉnh:

- `239–243`: trạng thái chọn.
- `535–566`: marker.
- `666`: đọc feature.
- `938–992`: nguồn vẽ.
- `1015–1033`: ghép scene.
- `1643–1653`: thao tác vẽ Smart Note.
- `1732–1735`: truyền trạng thái sang thẻ.

Khi có hình Insight thực sự vẽ được:

```ts
pring: insightActive ? null : pringScene
```

```ts
noteOverlay:
  insightActive && noteDrawn?.source === "patterns"
    ? null
    : noteItems
```

Giữ `layerState` và `noteDrawn` để có thể khôi phục.

Tạm ẩn Top-Fit và hội tụ gắn với mô hình Scanner đang bị che tại `TVChartPanel.tsx:965–982`. Giữ nguyên `pinAlerts` và cảnh báo cá nhân.

Khi người dùng chủ động bấm Vẽ của Scanner, thoát Insight và chuyển sang mô hình Scanner.

### A3.5. Bố trí chữ

**`scene.ts` và `OverlayPrimitive.ts`**

Bổ sung metadata tùy chọn cho Insight.

```ts
interface SceneLabel {
  text: string;
  color: string;
  priority: number;
  layout?: "pring-focus";
}
```

```ts
function placePringLabels(
  candidates: LabelBox[],
  occupied: LabelBox[],
  candleBoxes: CandleBox[],
  width: number,
  height: number,
  budget: number
): LabelBox[]
```

Các lớp cũ tiếp tục chạy `placeLabels` hiện tại.

Chỉ tạo vùng tránh nến khi có ứng viên Insight. Các điểm Insight không truyền `nodeLabels` sang nhánh `fillText` trực tiếp.

### A3.6. Giao diện Smart Note

**`PringInsightBlock.tsx:106–139,166–172`**

Dùng chung `selectInsightPattern` với chart.

Hiện tại thao tác bấm một mục có thể gọi `onFocus` tại cả dòng 127 và 172. Nên hợp nhất thành một callback chọn và vẽ.

## A4. Test cần bổ sung

| Test đề xuất trong `tests/` | Assertion chính |
|---|---|
| `pringFocusedScene.test.ts` | Sáu hình đầu vào chỉ sinh một bộ hình học, `drawn === 1` |
| `pringFocusedSelection.test.ts` | `focusKey` hợp lệ thắng `mainKey`, khóa cũ quay về mặc định hợp lệ |
| `pringFocusedLevels.test.ts` | Không có mức ngang vô hạn, đúng điểm dừng, `scenario:null` không sinh mức |
| `pringFocusedLabels.test.ts` | Khoảng cách nến ≥ 4 px, giữa nhãn ≥ 6 px, tối đa 5/3 nhãn |
| `pringFocusedPanel.test.tsx` | Chọn hình mới thay hình cũ, không phát marker chuỗi v2, Scanner được khôi phục khi tắt |
| `pringGeometryParity.test.ts` | Cùng dữ liệu đầu vào cho hình học tương ứng với Scanner |
| `pringFocusedFeatureFlag.test.tsx` | V2 tắt giữ nguyên UI, scene và marker PI-1 |

**Kiểm ảnh/E2E**

1. Fixture VIC có năm mô hình.
2. Bấm Hiện trên chart.
3. Đếm một dải nền, một bộ biên, một bộ mức.
4. Chuyển qua từng mô hình.
5. So với mô phỏng Bộ lọc của đúng mô hình và cùng thời điểm dữ liệu.
6. Bật P5 và Scanner trước khi bật Insight.
7. Kiểm tra khôi phục khi tắt.

Chụp desktop 1440×900 và điện thoại 390×844, trước và sau khi zoom/pan.

## A5. Ưu, nhược và công

| Tiêu chí | Đánh giá |
|---|---|
| Ưu điểm | Giải quyết trực tiếp hiện tượng nhiều mô hình chồng nhau, dễ hiểu, phù hợp điện thoại |
| Nhược điểm | Phải chuyển qua lại để so sánh nhiều mô hình |
| Rủi ro | Hồi quy Scanner nếu tách phần dựng hình không đúng, chi phí tính va chạm |
| Công | 2 PR frontend, thêm 1 PR DTO để đạt mô phỏng đầy đủ |

---

# 4. Giải pháp B — Giữ nhiều mô hình, đưa nhãn ra lề và phân tầng hiển thị

**Tác tử B · Ưu tiên khả năng so sánh nhiều mô hình trên cùng lịch sử giá.**

## B1. Chẩn đoán

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Mọi mô hình dùng đường có độ nổi gần tương đương | Cao | `pringScene.ts:95–105` | Tạo phân cấp giữa hình chính và hình tham chiếu |
| Chữ điểm nằm tại chính tọa độ giá | Cao | `OverlayPrimitive.ts:350–374` | Chuyển chữ ra lề riêng |
| `placeLabels` chỉ kiểm tra giao nhau giữa hộp | Cao | `scene.ts:89–99` | Bố trí chú thích ngoài vùng nến |
| `hline` neo chữ tại `x1 + 2, y - 2` | Cao | `OverlayPrimitive.ts:99–107` | Hiển thị giá tại lề theo đúng tọa độ giá |
| Marker có chữ nằm ngoài ngân sách | Cao | `usePringInsight.ts:61–66` | Đưa sự kiện về dòng thời gian và danh sách |
| Ngân sách chung thay đổi theo Elliott và Price Action | Trung bình | `buildScene.ts:343–347`, `TVChartPanel.tsx:1028–1032` | Tách ngân sách chú thích Pring khỏi các lớp cũ |

**Điều đã xác nhận:** Hệ thống hiện chưa có một vùng riêng dành cho thông tin của các mô hình Pring.

**Điều suy đoán:** Người dùng có thể vẫn muốn nhìn đồng thời lịch sử của nhiều mô hình nếu các đường phụ được giảm độ nổi và bỏ chữ.

Đây là giả định UX cốt lõi của B.

## B2. Thiết kế trải nghiệm

### Bố cục

```text
┌───────────────────────────────────────────┬────────────────────┐
│                                           │ PRING · 5 mô hình  │
│                 CHART GIÁ                 │                    │
│                                           │ ● Tam giác         │
│             ╲                             │   Đang hình thành  │
│       ╱      ╲        ╱                   │ ○ Nêm tăng 27/11   │
│      ╱        ╲      ╱                    │ ○ Nêm giảm 23/10   │
│     ╱          ╲    ╱                     │ ○ VĐV 19/10        │
│                                           │                    │
│       Biên chính rõ, biên phụ mờ          │ MỨC GIÁ            │
│                                           │ Phá vỡ    244.560  │
│                                           │ Vô hiệu   216.740  │
│                                           │ T1           …     │
└───────────────────────────────────────────┴────────────────────┘
```

Lề là thành phần giao diện nằm ngoài vùng nến và ngoài trục giá.

- Desktop dành khoảng 168 px chiều rộng.
- Chỉ mở bên phải nếu còn ít nhất 560 px cho chart.
- Màn hình hẹp chuyển thành danh sách thu gọn dưới chart.
- Bấm tên mô hình để đổi hình chính.
- Nút mắt cho phép ẩn từng hình.
- Ẩn hết tương đương tắt Insight.

### Phân cấp hình học

| Thành phần | Mô hình chính | Mô hình phụ |
|---|---|---|
| Độ rộng biên | 1,5 px | 1 px |
| Độ đậm | 75–90% | 20–30% |
| Dải nền | Có | Không |
| Điểm mô hình | Vòng nhỏ khi cần | Không |
| Tên điểm | Lề | Không |
| Phá vỡ, xác nhận | Có | Không |
| Mức giá | Có | Không |
| Đường nối zigzag | Không | Không |

Các đường trùng hoàn toàn hai đầu ngày và giá chỉ vẽ một lần, ưu tiên hình chính.

Vẫn cho phép tối đa sáu mô hình hợp lệ theo dữ liệu Gateway.

### Quy tắc nhãn ngoài lề

- Lề cách vùng nến tối thiểu 8 px.
- Mỗi hộp chữ cao 18 px.
- Khoảng trống tối thiểu 4 px giữa các hộp.
- Hai tâm hàng cách nhau tối thiểu 22 px.
- Đệm mép lề 6 px.
- Thử lần lượt tọa độ gốc, dịch ±22 px và ±44 px.
- Không đảo thứ tự giá khi điều chỉnh vị trí.
- Vạch chỉ dẫn nếu cần chỉ nằm bên trong lề.
- Không vẽ đường nối chú thích xuyên qua nến.
- Khi thiếu chỗ, gom thành `+n chi tiết`.
- Tên mô hình được rút gọn bằng phép đo chữ. Số giá luôn giữ nguyên.

Thứ tự ưu tiên:

`Phá vỡ → Vô hiệu/thất bại → T1 → Xác nhận/kết cục → Điểm chính → Hình phụ`.

Các mức nằm ngoài phạm vi giá đang nhìn không bị kẹp giả vào cạnh trên hoặc cạnh dưới.

### Quy tắc đường

- Giữ biên gốc của mỗi mô hình.
- Chỉ mô hình chính được thêm đoạn nét đứt tới breakout.
- Không có breakout thì không nối thêm.
- Mức ngang dừng tại `min(outcome.date, dataAsOf, ngày cuối đã tải)` với các mốc có tồn tại.
- Hình đang hình thành dừng tại ngày dữ liệu mới nhất.
- Nếu đoạn có độ dài bằng 0, dùng dấu ngang 8 px tại neo.
- Không thêm đường dự phóng vào vùng tương lai.

### Sự kiện và lớp Scanner

Ở v2, `ChainStrip` tiếp tục hiển thị chuỗi sự kiện.

Khi Insight đang có ít nhất một hình vẽ được, tạm ẩn P5 và lớp Smart Note nguồn `patterns`. Hiện nút **Xem Scanner** để chuyển sang chế độ vẽ của Scanner.

Giữ nguyên các cảnh báo cá nhân.

## B3. Thay đổi mã cụ thể

### B3.1. Bộ dựng hình so sánh

**`pringScene.ts` hoặc module riêng `pringComparisonScene.ts`**

```ts
export function buildPringComparison(
  bars: readonly OhlcvBar[],
  shapes: readonly PringInsightShape[],
  opts: {
    focusKey: string | null;
    mainKey: string | null;
    hiddenKeys: ReadonlySet<string>;
    asOf: string;
  }
): PringComparisonResult
```

```ts
interface PringComparisonResult {
  items: SceneItem[];
  annotations: PringAnnotation[];
  activeKey: string | null;
  drawn: number;
  dropped: number;
  clipped: number;
  hiddenByUser: number;
}
```

`items` giữ hình học. `annotations` giữ nội dung cần bố trí ngoài chart.

Dùng phần hình học chung của Scanner cho mô hình chính nếu có đủ dữ liệu. Hình phụ chỉ lấy các đoạn biên hợp lệ.

### B3.2. Bộ bố trí chú thích

**Tệp mới đề xuất:** `src/lib/ta-command-center/chart/pringRailLayout.ts`.

```ts
export function layoutPringRail(
  candidates: readonly ProjectedAnnotation[],
  width: number,
  height: number
): RailLayout
```

Hàm thuần nhận tọa độ đã được chiếu sang pixel.

Kết quả gồm:

- Danh sách bố trí được.
- Danh sách bị thu gọn.
- Tọa độ giá gốc.
- Tọa độ hàng hiển thị.

### B3.3. Tích hợp renderer

**`scene.ts:77`**

```ts
export interface Scene {
  items: SceneItem[];
  labelBudget?: number;
  pringAnnotations?: readonly PringAnnotation[];
}
```

**`OverlayPrimitive.ts:44–70,390–423`**

Chỉ thực hiện phép chiếu khi có `pringAnnotations`.

Có thể bổ sung callback tùy chọn.

```ts
setPringRailSink(
  sink: ((layout: RailLayout) => void) | null
): void
```

Sử dụng `o.x()` và `o.y()` thật của chart.

Đồng bộ lề qua `requestAnimationFrame`, cập nhật khi kết quả thay đổi. Tránh gọi cập nhật React state đồng bộ bên trong `draw()`.

Giữ nguyên `placeLabels`, `LABEL_PRIORITY` và `LABEL_BUDGET` của tất cả lớp khác.

### B3.4. Tích hợp giao diện

**`TVChartPanel.tsx:238–243,985–1033,1732–1735`**

Thêm trạng thái `hiddenKeys` và `activeKey`.

Đưa metadata chú thích vào scene sau `buildScene`, giữ nguyên ngân sách tùy chỉnh của Elliott và Price Action.

Bố trí lề bằng CSS cạnh vùng chart. Không dùng `setRightOffset` để thay thế chiều rộng lề vì `TVChartPanel.tsx:1034–1049` đang quản lý khoảng tương lai theo số nến cho các lớp khác.

**`PringInsightBlock.tsx:84–87,106–139`**

Mở rộng tùy chọn v2.

```ts
hiddenKeys?: ReadonlySet<string>;
activeKey?: string | null;
onToggleShape?: (key: string) => void;
onShowScanner?: () => void;
```

### B3.5. Phạm vi bảo vệ

- Không thay đổi cách bố trí chữ của Elliott, Wyckoff, SMC.
- Không thay đổi renderer khi `pringAnnotations` không tồn tại.
- Không tăng ngân sách nhãn chung.
- Không gọi thêm API Scanner chỉ để hiển thị lề.
- Dữ liệu mô phỏng đầy đủ áp dụng cùng phương án DTO của A.

## B4. Test cần bổ sung

| Test đề xuất trong `tests/` | Assertion chính |
|---|---|
| `pringComparison.test.ts` | Sáu hình vẫn có sáu bộ biên nếu khác nhau, chỉ một bộ mức |
| `pringComparisonVisibility.test.ts` | Ẩn từng hình, chuyển hình chính hợp lệ, ẩn hết thì tắt |
| `pringRailLayout.test.ts` | Sáu nhãn cùng tọa độ giá được tách hoặc thu gọn, không giao nhau |
| `pringRailOverflow.test.ts` | `placed + overflow` bằng tổng số ứng viên hợp lệ |
| `pringRailViewport.test.ts` | Không ghim giả giá ngoài khung, tọa độ cập nhật khi zoom/pan |
| `pringRailIsolation.test.ts` | Không có metadata Pring thì kết quả renderer cũ giữ nguyên |
| `pringComparisonIntegration.test.tsx` | P5, Scanner, cảnh báo và trạng thái ba bản Smart Note được quản lý đúng |

**Kiểm ảnh/E2E**

- Desktop 1440×900.
- Tablet 1024×768.
- Điện thoại 390×844.
- DPR 1 và 2.
- Nhiều mức giá gần nhau.
- Biểu đồ đảo trục, log, zoom gần và xa.
- Mở thêm RSI, Volume, kéo thay đổi kích thước inspector.
- Kiểm tra lề không che nến hoặc trục giá.
- Kiểm tra lề không trễ khi kéo nhanh.

## B5. Ưu, nhược và công

| Tiêu chí | Đánh giá |
|---|---|
| Ưu điểm | Giữ khả năng so sánh nhiều mô hình, loại gần như toàn bộ chữ Pring khỏi vùng nến |
| Nhược điểm | Các đường biên khác nhau vẫn có thể cắt nhau, mất chiều rộng chart |
| Rủi ro | Đồng bộ lề khi zoom/pan, độ trễ render, bố cục responsive, tác động renderer chung |
| Công | 3 PR frontend, thêm 1 PR DTO nếu yêu cầu đủ toàn bộ mô phỏng |

**Đánh giá riêng:** B giải quyết mạnh nhất phản hồi về vị trí chữ. Khả năng giải quyết phản hồi “mô hình gây nhiễu” thấp hơn A vì vẫn giữ nhiều mô hình cùng lúc.

---

# 5. Giải pháp C — Tách Bối cảnh và Chi tiết, hợp nhất nguồn vẽ Smart Note

**Tác tử C · Ưu tiên tách nhu cầu xem lịch sử sự kiện và xem mô phỏng mô hình.**

## C1. Chẩn đoán

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Một trạng thái bật đồng thời marker và hình học | Cao | `TVChartPanel.tsx:239–241,563–566,987–992` | Tách thành các chế độ loại trừ nhau |
| `noteDrawn` và `pringMarkDoc` tồn tại độc lập | Cao | `TVChartPanel.tsx:238–243` | Một bộ điều phối cho lớp vẽ tạm |
| Chart cộng P5, note, Insight và alert | Cao | `buildScene.ts:335–340` | Chọn nguồn trước khi gọi `buildScene` |
| Thẻ chọn mô hình chưa kiểm soát toàn bộ hình học | Cao | `PringInsightBlock.tsx:109–128,172` | Bấm chọn chuyển sang chế độ Chi tiết |
| `ChainEvent` không có khóa mô hình | Trung bình | `usePringInsight.ts:13` | Bấm sự kiện nhảy ngày, không suy đoán sai hình |
| Tuần chưa chuẩn hóa ngày kết cục | Trung bình | `pringScene.ts:51–57,84–90,125–126` | Chuẩn hóa trường ngày mở rộng trước khi ghim |

**Điều đã xác nhận:** Một thao tác Hiện trên chart đang kích hoạt hai loại thông tin có mục đích khác nhau.

**Điều suy đoán:** Người dùng sẽ dễ hiểu hơn nếu có một chế độ xem diễn biến theo thời gian và một chế độ xem chi tiết kỹ thuật.

## C2. Thiết kế trải nghiệm

### Ba trạng thái

```text
                     Hiện trên chart
         ┌────────────────────────────────┐
         │                                ▼
       [TẮT]                         [BỐI CẢNH]
         ▲                                │
         │                          Vẽ chi tiết
         │                                ▼
         └────────────────────────── [CHI TIẾT]
                    Tắt                │
                                       │
                                  Bối cảnh
                                       └──────► [BỐI CẢNH]
```

| Trạng thái | Trên chart | Trong Smart Note |
|---|---|---|
| Tắt | Không có lớp Insight | Đọc toàn bộ nội dung |
| Bối cảnh | Các chấm sự kiện gọn | Chuỗi, ngày, diễn giải, danh sách mô hình |
| Chi tiết | Một mô hình đầy đủ | Thông tin mô hình, mức giá, mục tiêu, kết cục |

### Chế độ Bối cảnh

Bấm **Hiện trên chart** mặc định chuyển sang Bối cảnh theo đề xuất gốc của tác tử C.

Chart chỉ hiện các dấu sự kiện nhỏ.

- Không đường biên mô hình.
- Không tiêu đề mô hình.
- Không mức ngang.
- Không chữ marker.
- Không tên `Đỉnh 1`, `Vai trái`…
- Có đầy đủ diễn giải trong Smart Note.

Quy tắc mốc:

| Thuộc tính | Đề xuất |
|---|---|
| Kích thước | Chấm bán kính 3 px |
| Khoảng cách tới râu nến | Tối thiểu 6 px |
| Khoảng cách giữa hai tâm | Tối thiểu 16 px |
| Desktop | Tối đa 8 chấm trong vùng nhìn |
| Màn hình hẹp dưới 600 px | Tối đa 4 chấm |
| Cùng nến | Gộp thành một chấm |
| Ưu tiên | Thất bại → Xác nhận → T1 → ngày mới hơn |

Trên D sử dụng `context.chain`.

Trên W chỉ dùng những mốc xác nhận và kết cục có trong `weekly.geometry`. Ghi rõ đây là các mốc của mô hình tuần. Không chuyển trực tiếp sự kiện D thành tín hiệu W.

Bấm ngày trong `ChainStrip` tiếp tục sử dụng `onJump`.

Nếu muốn bấm một sự kiện để mở ngay mô hình, cần bổ sung khóa liên kết từ Gateway. `ChainEvent` hiện chưa có khóa để đảm bảo ánh xạ chính xác.

### Chế độ Chi tiết

Bấm **Vẽ chi tiết** hoặc chọn một mô hình trong danh sách.

```text
Pring Insight

[ Bối cảnh ] [ Chi tiết ✓ ] [ Tắt ]

Nêm tăng · Tiếp diễn
Xác nhận 27/11/2026

[✓ Thân và biên] [✓ Điểm]
[✓ Phá vỡ]       [✓ Mục tiêu]

Mô hình khác
  Tam giác đối xứng · Đang hình thành
  Nêm giảm · 23/10
  Vai-đầu-vai · 19/10
```

Khi chuyển sang Chi tiết:

- Các chấm bối cảnh biến mất.
- Dựng duy nhất mô hình đã chọn.
- Dựng đầy đủ các lớp tương ứng với Bộ lọc khi có dữ liệu.
- Tên dài và nội dung nghiên cứu tiếp tục nằm trong Smart Note.
- Có nút quay về Bối cảnh.

### Quy tắc nhãn Chi tiết

- Tối đa sáu nhãn desktop, ba nhãn màn hình hẹp.
- Khoảng cách giữa hộp chữ tối thiểu 4 px.
- Khoảng cách tới thân/râu nến, chuông và nhãn hiện hữu tối thiểu 6 px.
- Thử bốn hướng quanh neo trong phạm vi 24 px.
- Ưu tiên phá vỡ/xác nhận, thất bại/vô hiệu, T1, điểm chính, mục tiêu phụ rồi tên biên.
- Ẩn nhãn thiếu chỗ và báo số lượng trong Smart Note.
- Giá chính xác và nội dung đầy đủ luôn có trong thẻ.

### Quy tắc đường Chi tiết

- Biên gốc kết thúc tại đầu mút đã xác định.
- Chỉ kéo đoạn nét đứt tới breakout thực tế.
- Mức xác nhận dừng tại kết cục hoặc phiên cuối đã đóng theo `dataAsOf`.
- Kịch bản đang hình thành dùng dấu ngang ngắn, tối đa 40 px trong phần trống bên phải neo.
- Không còn chỗ thì giữ mức trong thẻ.
- Không tự sinh kịch bản khi `scenario === null`.

### Hợp nhất nguồn vẽ Smart Note

C đề xuất một vùng vẽ tạm duy nhất.

| Hành động | Kết quả mong muốn |
|---|---|
| Đang vẽ Scanner, bật Insight | Tạm ẩn hình Scanner, giữ lựa chọn |
| Đang xem Insight, bấm Vẽ Scanner | Thoát Insight, hiện Scanner |
| Chọn mô hình Insight khác | Thay hình cũ |
| Tắt Insight | Khôi phục nguồn trước nếu còn đúng mã và khung |
| Đổi mã | Xóa trạng thái Insight cũ |
| Đổi D sang W | Chuyển về Bối cảnh đúng khung |
| Đổi sang intraday | Ngừng lớp vẽ Insight |
| Có cảnh báo cá nhân | Luôn giữ |

P5 được tạm ẩn trong lúc Insight chiếm vùng vẽ. Không thay đổi cấu hình lớp đã lưu.

## C3. Thay đổi mã cụ thể

### C3.1. Trạng thái tập trung

**`TVChartPanel.tsx:238–243`**

```ts
type InsightView =
  | { mode: "off" }
  | { mode: "context" }
  | { mode: "detail"; key: string };
```

Thêm hàm điều phối thuần.

```ts
function resolveSmartNoteOverlay(input: {
  enabled: boolean;
  view: InsightView;
  ticker: string;
  timeframe: string;
  doc: PringInsightDoc | null;
  noteDrawn: NoteModel | null;
  bars: readonly OhlcvBar[];
  replayAsOf?: string;
}): SmartNoteOverlayResolution
```

Kết quả gồm:

```ts
interface SmartNoteOverlayResolution {
  source: "none" | "note" | "context" | "detail";
  effectiveNote: NoteModel | null;
  activeShape: PringInsightShape | null;
  hideP5: boolean;
}
```

Dùng `effectiveNote` tại cả `noteItems` và phần Top-Fit/hội tụ của `alertOverlay`.

Giữ nguyên các cảnh báo tự tạo và cảnh báo tài khoản.

### C3.2. Tách luồng sự kiện

**`usePringInsight.ts:56–68`**

Giữ nguyên hàm PI-1.

```ts
pringChainMarkers(doc, colors)
```

Bổ sung hàm cho v2.

```ts
function buildPringContextEvents(
  doc: PringInsightDoc,
  timeframe: "D" | "W",
  asOf: string
): PringContextEvent[]
```

**`TVChartPanel.tsx:535–566`**

- PI-1 tiếp tục dùng `pringChainMarkers`.
- V2 Bối cảnh dùng tập sự kiện gọn.
- V2 Chi tiết không phát chuỗi marker Pring.

Không tác động marker của SMC, VSA, quyền, cấu trúc hay order flow.

Nếu cần khoảng cách pixel chính xác, các chấm v2 nên đi qua lớp phủ tùy chọn thay vì marker mặc định của thư viện.

### C3.3. Dựng hình Chi tiết

**Module đề xuất `pringInsightScene.ts`**

```ts
function insightDetailSceneItems(
  bars: readonly OhlcvBar[],
  shape: PringInsightShape,
  opts: {
    timeframe: "D" | "W";
    dataAsOf: string;
  }
): PringInsightSceneResult
```

Dùng chung `patternGeometryItems` với giải pháp A và các trường DTO mở rộng.

Phần riêng Insight phụ trách:

- Kịch bản.
- Kết cục.
- Ngày dữ liệu.
- Quy tắc giới hạn mức.
- Nhãn ngắn.
- Trạng thái hình thành/xác nhận.

### C3.4. Giao diện

**`PringInsightBlock.tsx:84–87,106–139,166–172,190–199,299–318`**

Thêm tùy chọn điều khiển chế độ.

```ts
view?: InsightView;
onViewChange?: (next: InsightView) => void;
```

Dùng trạng thái tại panel để inspector, giao diện classic và sheet di động luôn đồng bộ.

Khi tắt v2, không truyền chế độ mới vào luồng PI-1.

### C3.5. Bố trí chữ và mốc

**`scene.ts` và `OverlayPrimitive.ts`**

```ts
interface Scene {
  items: SceneItem[];
  labelBudget?: number;
  insightLayout?: InsightLayoutInput;
}
```

```ts
function placeInsightLabels(
  candidates: InsightLabelCandidate[],
  obstacles: Rect[],
  viewport: Viewport,
  budget: number
): InsightLayoutResult
```

Dùng:

- `currentBars` và `dataAsOf` cho hình học đã xác định.
- `displayBars` để tránh nến hiện đang hiển thị, kể cả nến live tại `TVChartPanel.tsx:629–633`.
- `o.x()` và `o.y()` để tính lại vị trí khi zoom/pan.

Chỉ chạy nhánh này khi có dữ liệu `insightLayout`.

## C4. Test cần bổ sung

| Test đề xuất trong `tests/` | Assertion chính |
|---|---|
| `pringInsightModes.test.ts` | Bối cảnh không có biên/mức, Chi tiết chỉ một hình, Tắt không còn lớp Insight |
| `pringContextEvents.test.ts` | Mốc cùng nến được gộp, đúng thứ tự ưu tiên, W không tái sử dụng chuỗi D |
| `pringSmartNoteOwnership.test.tsx` | Một nguồn vẽ tạm, khôi phục đúng lớp trước, giữ cảnh báo |
| `pringDetailGeometry.test.ts` | Đúng breakout, xác nhận, mức, điểm dừng, dữ liệu thiếu không tự sinh |
| `pringInsightLayout.test.ts` | Đúng khoảng cách 4/6/16 px và giới hạn 6/3 nhãn, 8/4 mốc |
| `pringInsightTimeframe.test.tsx` | D → W → intraday không rò dữ liệu cũ |
| `pringInsightReplay.test.ts` | Không hiển thị hình có ngày dữ liệu sau thời điểm replay |
| `pringInsightLegacy.test.tsx` | Khi tắt v2, PI-1 và các lớp khác giữ nguyên |

**Kiểm ảnh/E2E**

Chụp cùng vị trí chart ở bốn bước:

1. Tắt.
2. Bối cảnh.
3. Chi tiết.
4. Quay về Tắt.

Kiểm tra số mốc, số mô hình, chữ, trạng thái Scanner trước/sau, nút điều khiển ở cả ba bố cục Smart Note.

## C5. Ưu, nhược và công

| Tiêu chí | Đánh giá |
|---|---|
| Ưu điểm | Giữ được lịch sử sự kiện lẫn mô phỏng đầy đủ, tránh chồng hai loại thông tin |
| Nhược điểm | Có thêm lựa chọn chế độ, cần giải thích thao tác cho người dùng |
| Rủi ro | Trạng thái khôi phục nguồn vẽ, nhiều bản Smart Note, cập nhật dữ liệu bất đồng bộ |
| Công | 3 PR nhỏ, gồm điều phối chế độ, hình học/DTO và bố trí nhãn/E2E |

---

# 6. Các điều kiện kỹ thuật bắt buộc cho cả ba phương án

## 6.1. Giữ hàng rào `FEATURE_PRING_INSIGHT_V2`

`src/hooks/useMarketFeatures.ts:16,23` đã có mặc định tắt và điều kiện phụ thuộc cờ PI-1.

Luồng đề xuất:

```ts
const v2Enabled =
  features.pringInsight === true &&
  features.pringInsightV2 === true;
```

| `FEATURE_PRING_INSIGHT` | `FEATURE_PRING_INSIGHT_V2` | Hành vi yêu cầu |
|---|---|---|
| Tắt | Tắt | Không hiện khối, không gọi API Insight |
| Tắt | Bật | Không kích hoạt v2 |
| Bật | Tắt | Giữ PI-1, bao gồm marker chuỗi trên D |
| Bật | Bật | Áp dụng trải nghiệm mới |

Điểm cần lưu ý khi tích hợp:

`TVChartPanel.tsx:666` hiện khai báo `pringInsightV2` sau effect marker tại dòng 535–566.

Nếu đưa biến này vào dependency array của effect marker, cần di chuyển phần đọc feature lên trước effect. Nếu giữ nguyên thứ tự khai báo, có nguy cơ truy cập biến trước khi khởi tạo.

Giữ nguyên `usePringInsight.ts:49–53`, khóa SWR và endpoint nếu chỉ mở rộng dữ liệu DTO tương thích.

## 6.2. Sửa nguy cơ lệch ngày trên khung tuần

**`pringScene.ts:51–57`**

`toChartWeekly` hiện chuyển đổi:

- `startDate`.
- `endDate`.
- Ngày các điểm.
- Ngày các đầu mút.
- `breakout.date`.

Các trường mở rộng sau chưa được chuyển đổi tại hàm này:

- `confirmDate`.
- `outcome.date`.
- `dataAsOf` của geometry.
- `apexDate`, `curve.startDate` và `targetsHit[].date` nếu được bổ sung.

Trong khi đó `snap` tại `pringScene.ts:85–90` tìm nến đầu tiên có ngày lớn hơn hoặc bằng ngày đầu vào.

Ví dụ:

| Dữ liệu | Ngày |
|---|---|
| Kết cục Gateway | Thứ Sáu 27/11/2026 |
| Khóa nến tuần đúng | Thứ Hai 23/11/2026 |
| Ngày có thể nhận sau `snap` nếu chưa đổi | Thứ Hai 30/11/2026 |

Đề xuất thêm hàm chuẩn hóa chuyên biệt cho Insight.

```ts
function normalizeInsightGeometryDates(
  geometry: InsightGeometry,
  timeframe: "D" | "W"
): InsightGeometry
```

Chuyển ngày trên bản sao dành cho vẽ. Giữ ngày gốc cho văn bản và danh tính mô hình.

Không sửa ngầm hành vi của `toChartWeekly` cho tất cả caller cũ.

## 6.3. Không ghép nhầm mô hình giữa Scanner và Insight

Hai hệ thống đang sử dụng khóa khác nhau.

**`insightGeometry.js:36`**

```js
`${p.type}|${p.startDate}|${p.endDate}|${p.dir}`
```

**`src/lib/ta-command-center/patterns/patternInsights.ts:10`**

```ts
`patterns:${p.timeframe}:${p.type}:${p.startDate}`
```

Khóa Smart Note không chứa `endDate` và `dir`.

Một tam giác đối xứng có thể tồn tại theo hai hướng đánh giá, xem `patterns.js:173–176`.

Vì vậy không nên lấy `noteIdOf()` hoặc tên mô hình làm căn cứ duy nhất để ghép dữ liệu.

Nếu cần đối chiếu, sử dụng tối thiểu:

```ts
ticker + timeframe + type + dir + startDate + endDate
```

Với mô hình đã xác nhận, kiểm thêm ngày breakout, ngày xác nhận và thời điểm dữ liệu.

Ưu tiên dùng chính dữ liệu geometry của Insight lịch sử cho việc dựng hình.

## 6.4. Không đánh đồng mục tiêu dự kiến và kết quả đã đạt

Các mức T1/T2/T3 được tính từ hình học. Việc giá đã đạt các mức này là thông tin diễn biến theo thời gian.

`insight.js:78–90` hiện tổng hợp kết cục đầu tiên gồm T1 hoặc thất bại trong cửa sổ nghiên cứu.

Vì vậy:

- Có thể hiển thị giá T2/T3 nếu Gateway đã cung cấp.
- Chỉ đánh dấu ✓ khi có dữ liệu `targetsHit` hợp lệ.
- Không suy ra đạt mục tiêu từ giá hiện tại.
- Không tự dựng kịch bản khi `scenarioOf` trả `null`.
- Không diễn dịch `apexBarsAhead` thành một đỉnh đã xảy ra.
- Giữ cảnh báo mô tả, chưa kiểm định tại Smart Note.

Nếu muốn theo dõi đầy đủ trạng thái T2/T3 sau phiên xác nhận giống Scanner hiện tại, cần xác định riêng nguồn dữ liệu diễn biến sau xác nhận. Chỉ mở rộng DTO tại phiên xác nhận chưa đảm bảo có toàn bộ lịch sử đạt mục tiêu về sau.

## 6.5. Bảo vệ mã dùng chung

| Thành phần | Rủi ro khi sửa | Cách bảo vệ |
|---|---|---|
| `scene.ts` | Thay đổi ưu tiên và số nhãn của mọi lớp | Chỉ thêm trường tùy chọn |
| `placeLabels` | Làm lệch bố cục Elliott, Wyckoff, SMC | Giữ thuật toán hiện tại, thêm hàm riêng |
| `OverlayPrimitive.ts` | Tăng chi phí mỗi lần kéo/zoom | Chỉ chạy khi có metadata Insight |
| `patternFullScene.ts` | Bộ lọc bị đổi hình ngoài ý muốn | Giữ API public và test hồi quy |
| `buildScene.ts` | Ảnh hưởng thứ tự lớp | Điều phối đầu vào tại panel |
| `TVChartPanel.tsx` | Làm mất marker và cảnh báo nguồn khác | Chỉ thay nhánh Pring được bật cờ |
| `insightShape.js` | Thay đổi hợp đồng dữ liệu | Bổ sung trường tùy chọn riêng v2 |
| `usePringInsight.ts` | Phát sinh gọi mạng hoặc thay đổi PI-1 | Giữ SWR, endpoint và hàm marker cũ |

## 6.6. Các test hiện có cần giữ và đối chiếu

| Test hiện có | Phạm vi cần bảo vệ |
|---|---|
| `src/lib/ta-command-center/chart/pringScene.test.ts` | P5 |
| `src/lib/ta-command-center/chart/pringInsightScene.test.ts` | Cắt biên, ghim ngày, mức, kịch bản |
| `src/lib/ta-command-center/chart/patternFullScene.test.ts` | Các lớp mô phỏng, không kéo biên khi chưa phá vỡ |
| `src/components/MainTabs/TaVnIndex/smartnote/PringInsightBlock.test.tsx` | PI-1 và marker |
| `src/components/MainTabs/TaVnIndex/smartnote/PringInsightV2.test.tsx` | Giao diện v2, chọn hình, khung tuần, cờ |
| `backend/test/pringInsightV2.test.js` | Cờ, tính toàn vẹn dữ liệu, hình tại phiên xác nhận, scenario |

Hai assertion cần đặc biệt lưu ý:

- `pringInsightScene.test.ts:44` đang kỳ vọng mức ngang `t2 === null`.
- `pringInsightScene.test.ts:81` đang kỳ vọng `drawn === 2`.

Nếu giữ hàm cũ và bổ sung hàm mới, cần test tích hợp chứng minh `TVChartPanel` đã chuyển sang đường dựng mới. Nếu thay đổi trực tiếp hàm cũ, phải cập nhật các kỳ vọng tương ứng với đặc tả mới.

---

# 7. Bảng so sánh ba giải pháp

Điểm dưới đây là đánh giá thiết kế của các tác tử sau khi đọc mã, chưa phải kết quả đo từ bản dựng.

| Tiêu chí | A — Một mô hình | B — Nhiều hình, nhãn ngoài lề | C — Bối cảnh / Chi tiết |
|---|---|---|---|
| Độ sạch chart | 5/5 | 3/5 | 5/5 |
| Khả năng đọc chữ | 4/5 | 5/5 | 5/5 |
| Độ đầy đủ mô phỏng sau bổ sung DTO | 5/5 | 4/5 | 5/5 |
| So sánh nhiều mô hình đồng thời | 1/5 | 5/5 | 2/5 |
| Xem chuỗi lịch sử sự kiện | 3/5 | 3/5 | 5/5 |
| Nhất quán với Pattern Scanner | 5/5 | 4/5 | 5/5 |
| Phù hợp điện thoại | 5/5 | 3/5 | 5/5 |
| Độ đơn giản thao tác | 5/5 | 3/5 | 4/5 |
| Rủi ro tác động tab khác | Thấp–trung bình | Trung bình–cao | Trung bình |
| Rủi ro hiệu năng | Thấp–trung bình | Trung bình–cao | Trung bình |
| Công ước tính | 2–3 PR | 3–4 PR | 3 PR |

### Đối chiếu trực tiếp với ba phản hồi của người dùng

| Phản hồi | A | B | C |
|---|---|---|---|
| Mô hình gây nhiễu và rối | Giải quyết trực tiếp | Giảm bằng phân tầng | Giải quyết trực tiếp |
| Mô phỏng chưa đầy đủ như Bộ lọc | Dùng chung phần hình học | Hình chính đầy đủ, hình phụ rút gọn | Chế độ Chi tiết đầy đủ |
| Chữ gần mô hình và nến | Tránh va chạm, giảm số chữ | Đưa ra lề riêng | Tránh va chạm, tách mốc khỏi mô phỏng |

---

# 8. Những điểm ba tác tử bất đồng

| Chủ đề | Tác tử A | Tác tử B | Tác tử C |
|---|---|---|---|
| Số mô hình mặc định | Một | Tối đa sáu, chỉ một hình nổi bật | Không có hình ở Bối cảnh, một hình ở Chi tiết |
| Bấm Hiện trên chart | Vẽ hình chính ngay | Mở lớp so sánh | Mở Bối cảnh |
| Chuỗi sự kiện | Chỉ trong Smart Note | Smart Note và lề | Chế độ riêng trên chart |
| Vị trí chữ | Gần neo nhưng tránh nến | Ngoài vùng nến | Gần neo có kiểm tra khoảng cách |
| Mức của hình đang hình thành | Tối đa sáu khoảng nến minh họa | Dừng tại ngày dữ liệu | Dấu ngang tối đa 40 px |
| Smart Note nguồn khác | Chỉ tạm ẩn Scanner | Chỉ tạm ẩn Scanner | Điều phối toàn bộ vùng vẽ tạm |
| Mức độ thay đổi renderer | Nhỏ, có điều kiện | Lớn hơn, cần đồng bộ lề | Trung bình, thêm nhánh riêng |

### Nhận định tổng hợp

**A và C** thống nhất rằng một mô hình chi tiết tại một thời điểm là cách xử lý phù hợp nhất với tình trạng người dùng mô tả.

**B** cho rằng nhu cầu so sánh lịch sử vẫn có giá trị và có thể giữ nhiều hình bằng phân cấp thị giác. Điểm yếu là các biên thật vẫn cắt nhau, nhất là trên khung ngày có lịch sử dài.

**C** bảo toàn tốt nhất giá trị của chuỗi sự kiện Pring. Tuy nhiên, mặc định mở Bối cảnh có thể khiến người dùng vừa bấm Hiện trên chart lại chưa thấy hình mô phỏng mong muốn.

---

# 9. Khuyến nghị cuối cùng — Kết hợp A + C và một phần B

## 9.1. Trải nghiệm nên triển khai

Đề xuất giao diện Smart Note:

```text
┌─────────────────────────────────────────┐
│ PRING INSIGHT                           │
│                                         │
│ [Mô hình ✓] [Chuỗi sự kiện] [Tắt]       │
│                                         │
│ TAM GIÁC ĐỐI XỨNG                       │
│ Đang hình thành · Tiếp diễn             │
│                                         │
│ Phá vỡ                 244.560          │
│ Vô hiệu                216.740          │
│ Mục tiêu 1×                  …          │
│                                         │
│ [✓ Điểm] [✓ Mức giá] [Đầy đủ]           │
│                                         │
│ MÔ HÌNH KHÁC                            │
│ ○ Nêm tăng              27/11           │
│ ○ Nêm giảm              23/10           │
│ ○ Vai-đầu-vai           19/10           │
│ ○ Nêm giảm              Đang hình thành │
└─────────────────────────────────────────┘
```

### Quyết định đề xuất

1. **Hiện trên chart mở ngay mô hình chính** theo A.
2. **Mỗi lần chỉ vẽ một mô hình** theo A.
3. **Chuỗi sự kiện là chế độ riêng** theo C.
4. **Dùng chung phần dựng hình Pattern Scanner** theo A và C.
5. **Tên mô hình dài, vai trò, diễn giải và số liệu đầy đủ nằm trong Smart Note**.
6. **Nhãn ngắn được kiểm tra khoảng cách tới nến và đường mô hình** theo A và C.
7. **Các mức giá không đủ chỗ chuyển về thẻ hoặc lề gọn** theo nguyên tắc của B.
8. **Không tạo lề 168 px và chế độ sáu hình trong phiên bản đầu tiên.**
9. **Loại trùng nguồn P5 và Scanner** khi Insight đang vẽ.
10. **Giữ nguyên cảnh báo cá nhân, hình vẽ thủ công và các lớp phân tích độc lập.**

Để giảm phạm vi tác động, phiên bản đầu chỉ cần điều phối xung đột giữa Insight, P5 và Smart Note nguồn `patterns`. Việc tạm ẩn mọi nguồn Smart Note khác theo đề xuất đầy đủ của C có thể đánh giá sau.

## 9.2. Quy tắc hiển thị thống nhất đề xuất

| Hạng mục | Giá trị đề xuất |
|---|---|
| Mô hình chi tiết | 1 |
| Marker chuỗi trong chế độ mô hình | 0 |
| Mô hình trong chế độ chuỗi | 0 |
| Dải nền | 3–4% |
| Biên chính | 1,5 px |
| Kéo biên chưa phá vỡ | Không |
| Kéo biên đã phá vỡ | Tới breakout thực tế |
| Khoảng cách chữ tới thân/râu nến | ≥ 6 px |
| Khoảng cách chữ tới đường mô hình | ≥ 4 px, trừ đường dẫn chú thích nếu có |
| Khoảng cách giữa các hộp chữ | ≥ 4 px |
| Số nhãn Insight desktop | Tối đa 6 |
| Số nhãn Insight mobile | Tối đa 3 |
| Tiêu đề dài trên chart | Không |
| Điểm mô hình | Vòng nhỏ, tên ngắn khi có chỗ |
| Mức chưa có kết cục | Có điểm dừng hữu hạn |
| Mục tiêu T2/T3 | Hiện khi chọn Đầy đủ và có dữ liệu |
| Kịch bản không hợp lệ | Không dựng mức |
| Cờ v2 tắt | Giữ nguyên PI-1 |

## 9.3. Chia thành ba PR nhỏ

### PR 1 — Giảm nhiễu ngay tại nguồn

**Phạm vi**

- `TVChartPanel.tsx`.
- `PringInsightBlock.tsx`.
- `pringInsightScene.ts` mới hoặc hàm chọn riêng trong module hiện tại.
- Test chọn hình, chế độ, cờ và nguồn vẽ.

**Kết quả nghiệm thu**

- Một mô hình duy nhất.
- Chọn hình khác thay hình cũ.
- Không có chữ marker chuỗi khi xem mô hình.
- Có chế độ Chuỗi sự kiện riêng.
- Không chồng thêm P5 và Pattern Scanner.
- Tắt Insight khôi phục đúng lớp trước.

Đây là PR có giá trị giảm nhiễu lớn nhất và ít phụ thuộc nhất.

### PR 2 — Đồng nhất mô phỏng với Bộ lọc

**Phạm vi**

- `patternFullScene.ts`.
- `pringInsightScene.ts`.
- `pringScene.ts` cho kiểu dữ liệu hoặc helper cần thiết.
- `insightShape.js`.
- `insightGeometry.js` nếu cần truyền tùy chọn DTO.
- Test hình học, dữ liệu và khung tuần.

**Kết quả nghiệm thu**

- Cùng mô hình và cùng thời điểm có các lớp hình học tương ứng với Bộ lọc.
- Có dải nền, biên, điểm, phá vỡ và xác nhận.
- Có đường cong, đỉnh và T1/T2/T3 khi dữ liệu cho phép.
- Ngày tuần đúng thứ Hai.
- Không kéo biên tùy tiện.
- Không ghép dữ liệu tương lai vào hình lịch sử.
- Không đổi kết quả engine.

### PR 3 — Hoàn thiện chữ và kiểm ảnh hồi quy

**Phạm vi**

- `scene.ts`.
- `OverlayPrimitive.ts`.
- Module bố trí nhãn riêng.
- Test renderer, ảnh và E2E.

**Kết quả nghiệm thu**

- Không còn chữ Insight vẽ trực tiếp trên thân nến.
- Khoảng cách chữ được kiểm bằng tọa độ.
- Không tăng ngân sách nhãn toàn cục.
- Không thay đổi hiển thị Elliott, Wyckoff, SMC, Price Action khi không bật Insight.
- Kiểm được desktop, mobile, zoom, pan và giá live.

---

# 10. Checklist nghiệm thu trên trường hợp VIC

| STT | Thao tác | Kết quả mong muốn |
|---|---|---|
| 1 | Mở VIC khung D, chưa bật Insight | Chart giữ trạng thái ban đầu |
| 2 | Bấm Hiện trên chart | Chỉ xuất hiện một mô hình chính |
| 3 | Chọn Vai-đầu-vai xác nhận 19/10 | Chỉ còn mô phỏng Vai-đầu-vai |
| 4 | Chọn Nêm giảm xác nhận 23/10 | Hình trước biến mất hoàn toàn |
| 5 | Chọn Nêm tăng xác nhận 27/11 | Không còn đường của hai hình trước |
| 6 | Chọn Tam giác đối xứng đang hình thành | Biên nét đứt, không kéo thêm quá đầu mút theo quy tắc |
| 7 | Kiểm tra mức 244.560 và 216.740 nếu có trong fixture | Chữ không đè nến, mức hữu hạn |
| 8 | Bật Mô phỏng đầy đủ | Hiện đầy đủ các thành phần có dữ liệu |
| 9 | Chuyển sang Chuỗi sự kiện | Không còn hình mô phỏng và mức ngang |
| 10 | Bật P5 trước khi vẽ Insight | Không cộng thêm hình Pring |
| 11 | Vẽ Scanner rồi bật Insight | Không có hai phiên bản mô hình cùng lúc |
| 12 | Tắt Insight | Khôi phục lớp trước đó |
| 13 | Chuyển D sang W | Không sử dụng hình D cho W, ngày neo đúng |
| 14 | Chuyển sang khung phút | Không vẽ Insight v2 |
| 15 | Zoom và kéo chart | Điểm bám đúng nến, chữ được bố trí lại |
| 16 | Mở trên điện thoại | Không tràn ngang, không còn cụm chữ chồng nến |
| 17 | Tắt cờ v2 | Giao diện và marker PI-1 giữ nguyên |
| 18 | Bật Elliott, SMC, Wyckoff, cảnh báo | Không mất lớp hoặc cảnh báo độc lập |

Nên dùng fixture phản hồi VIC đúng thời điểm người dùng chụp nếu lấy được dữ liệu đã lưu. Nếu chưa có, sử dụng fixture tổng hợp tái tạo năm mô hình và ghi rõ nguồn dữ liệu trong kết quả E2E.

---

## 11. Kết luận

**Chọn A làm nền tảng dựng hình, C làm cơ chế điều khiển và B làm nguyên tắc bố trí chữ.**

Thay đổi quan trọng nhất là chuyển việc lựa chọn mô hình lên trước bước dựng bất kỳ đường, điểm hay nhãn nào. Tiếp theo là tách chuỗi sự kiện khỏi chế độ mô phỏng và dùng chung phần hình học với Pattern Scanner.

Không nên chỉ giảm độ đậm đường, giảm font hoặc tăng ngân sách nhãn. Những thay đổi đó vẫn để nguyên nguyên nhân cộng dồn mô hình và sự khác biệt giữa hai bộ dựng hình.

**Giới hạn của review:** Các dẫn chứng mã đã được đối chiếu tại checkout hiện tại. Chưa có ảnh gốc hoặc payload VIC để xác định chính xác từng đường thuộc nguồn nào. Chưa chạy test, E2E hoặc đo hiệu năng. Các ngưỡng bố trí pixel, điểm đánh giá và số PR là đề xuất kỹ thuật cần nghiệm thu trên bản dựng. Không có tệp nào được thay đổi.
