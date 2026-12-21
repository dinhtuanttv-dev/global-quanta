# AI Thần đèn hội thoại (phương án A, Chat v2)

**Ngày:** 16/12/2026.

**Căn cứ:**
- Báo cáo GPT T-035 (hai phương án A và B), Claude đã kiểm lại từng `File:dòng`.
- Người dùng duyệt phương án A ngày 16/12/2026.

**Mục tiêu:** sân khấu thành nơi hỏi, đọc, kiểm nguồn và hỏi tiếp tại chỗ, không bị đưa sang tab khác. Nhân vật AI Thần đèn và cảnh điện ảnh giữ nguyên.

## 1. Hiện trạng (mã trên main, 16/12)

| Điểm | File:dòng | Hệ quả |
|---|---|---|
| Sau khi trả lời, sân khấu tự dẫn sang tab khác rồi đóng | `src/components/genie/stage/GenieStage.tsx:205`, `guide()` gọi `DISMISS` | Không đọc lại hay hỏi tiếp được |
| Chỉ có một dòng phụ đề, không có lịch sử | `GenieStage.tsx:249-251` | Câu trả lời cũ mất khi hỏi câu mới |
| `extractTicker` chỉ trả **một** mã | `backend/src/market/genie/askRouter.js:37-48` | Câu so sánh hai mã bị hiểu là câu hỏi một mã |
| `/ask` trả một JSON trọn vẹn, chưa có thẻ dữ liệu | `src/components/genie/api.ts:34-38` | Số liệu chỉ nằm trong câu văn |
| Câu trả lời bậc C có vòng sáng riêng | `src/components/genie/stage/scene.ts:236,385-395` | Dễ bị đọc như "đáng tin hơn" |
| Khay điều ước quy mọi loại khác `evidence` / `descriptive` thành "THĂM DÒ" | `src/components/genie/stage/WishTray.tsx:34` | Hiện chưa lộ, vì Gateway chỉ gửi ba loại (`wishRules.js:20`). Sẽ sai ngay khi có loại `heuristic` / `failed` |
| Nhãn bằng chứng mặc định chỉ hiện biểu tượng | `src/components/shared/glass/EvidenceBadge.tsx:1-3` | Quyết định ngày 08/12, giữ cho các tab khác |

## 2. Quyết định (Claude chọn mặc định, theo phương án A đã duyệt)

| # | Quyết định |
|---|---|
| C1 | Hai công tắc Gateway: `FEATURE_GENIE_CHAT_V2` (hội thoại + thẻ) và `FEATURE_GENIE_VOICE` (micro, chỉ có tác dụng khi Chat v2 bật). Mặc định **tắt**. Khi tắt, `/api/genie/ask` trả đúng như main (không có trường `cards`) và sân khấu y như main. |
| C2 | **Không thêm thư viện.** Dùng React, CSS, SVG, `lucide-react` và `zod` có sẵn. three.js giữ cho cảnh hiện có. |
| C3 | Thẻ chỉ dựng ở Gateway, từ **dữ liệu có cấu trúc** (tài liệu Elite HL, topbar). Không bóc số từ câu văn, kể cả câu văn bậc C. |
| C4 | Mỗi dòng trên thẻ mang nhãn bằng chứng **bằng chữ**, không thu thành biểu tượng: DỮ KIỆN, MÔ TẢ, THĂM DÒ, QUY TẮC KINH NGHIỆM, KHÔNG ĐẠT. Một bảng nhãn dùng chung (`core/cards.ts`). |
| C5 | Tách ba thứ: **cách trả lời** (bậc A / B / B0 / C), **bậc bằng chứng** (từng dòng) và **độ mới dữ liệu** (phiên, số phiên chậm). Khi Chat v2 bật, bỏ vòng sáng riêng của bậc C; bậc chỉ ghi bằng chữ. |
| C6 | Không tự chuyển tab. Thay bằng nút "Mở phân tích" (dùng lại `guide()` khi người dùng bấm). |
| C7 | Lịch sử hội thoại chỉ giữ trong bộ nhớ khi sân khấu mở, tối đa 20 lượt. Đóng sân khấu thì xoá. Không lưu lên máy hay Gateway. Gateway vẫn chỉ ghi hỏi đáp ẩn danh như trước (`brain/qaNotes.js`). |
| C8 | Micro (A4): Web Speech API `vi-VN`, chỉ bật khi người dùng bấm. Có bản nháp để sửa, **không tự gửi**. Trước lần đầu bật, ghi rõ trình duyệt có thể gửi âm thanh tới dịch vụ nhận dạng của hãng (Chrome gửi tới Google). Web không lưu âm thanh. Trình duyệt không hỗ trợ hoặc người dùng từ chối quyền thì ẩn nút micro. |
| C9 | So sánh (A5): ghim tối đa 2 thẻ mã trong hội thoại, so cùng trường. Khác phiên dữ liệu thì ghi rõ và không so. Không có điểm tổng hợp "mã nào tốt hơn". |
| C10 | Cảnh báo (A5): đặt ngưỡng giá ngay trên thẻ. Dùng kho cảnh báo theo tài khoản trên Gateway (giống PA4), nên vẫn kiểm khi đã đóng web. Chưa đăng nhập thì nút tắt kèm lý do. Có bước xem trước và xác nhận. |
| C11 | Gợi ý hỏi tiếp: 2–3 câu dựng bằng quy tắc ở trình duyệt, theo ý định câu hỏi và mã vừa hỏi. Không tự gửi, nên không tốn lượt (giới hạn 30 lượt/giờ vẫn giữ). |
| C12 | Đóng sân khấu thì huỷ lượt hỏi đang chạy (`AbortController`) và các bộ hẹn giờ. Câu trả lời về muộn không được hiện vào lượt khác. |

## 3. Hợp đồng thẻ `genie-card-1`

Trường tuỳ chọn `cards` của `AskAnswer`, chỉ có khi `FEATURE_GENIE_CHAT_V2` bật. Có tối đa 4 thẻ. Trình duyệt kiểm bằng zod (`src/components/genie/core/cards.ts`); thẻ sai dạng thì bỏ qua, không làm hỏng câu trả lời.

```ts
type EvidenceKind = "evidence" | "exploratory" | "descriptive" | "heuristic" | "failed";
interface CardRow { id: string; labelVi: string; valueVi: string; evidence: EvidenceKind; noteVi?: string | null }
interface CardSource { id: string; labelVi: string; asOf: string | null }
interface TickerCard {
  kind: "ticker"; version: "genie-card-1";
  ticker: string;               // 3 ký tự HOA, mã có trong dữ liệu Elite
  asOf: string | null;          // YYYY-MM-DD: phiên đóng cửa của tài liệu Elite HL
  sessionsBehind: number | null;// số phiên tài liệu chậm so với phiên mới nhất (0 = đúng phiên)
  placeVi: string;              // "Danh mục Elite HL" / "Hàng chờ" / ...
  close: number | null;         // giá đóng cửa phiên asOf (đồng); null = không có
  rows: CardRow[];              // 1–8 dòng
  risk: { kind: "legal" | "warning" | "stop"; textVi: string } | null;
  sources: CardSource[];        // ≥ 1
  focus: { tab?: string; ticker?: string } | null; // đích của nút "Mở phân tích"
}
interface MarketCard {
  kind: "market"; version: "genie-card-1";
  asOf: string | null;          // thời điểm topbar (ISO)
  rows: CardRow[]; sources: CardSource[];
  focus: { tab?: string } | null;
}
```

Quy ước:
- Số đã định dạng sẵn ở Gateway (`valueVi`, kiểu Việt Nam). Trình duyệt không tính lại.
- Giá trị thiếu ghi `—` và `noteVi` nêu lý do. Không bỏ dòng âm thầm.
- Không có trường độ tin cậy, xác suất hay điểm tổng hợp (R5).

## 4. Quy tắc mới R43–R50

| # | Quy tắc |
|---|---|
| R43 | Thẻ chỉ dựng từ dữ liệu có cấu trúc. Câu văn và thẻ của cùng một lượt phải lấy từ cùng tài liệu (cùng `asOf`). |
| R44 | Mỗi dòng thẻ có đúng một nhãn bằng chứng, hiện bằng chữ. "KHÔNG ĐẠT" không bao giờ bị ẩn hay đổi màu xanh. |
| R45 | Màu tăng / giảm chỉ dùng cho biến động giá đã xảy ra, luôn kèm dấu và giá trị. Thẻ không đổi màu nền theo tín hiệu. |
| R46 | Không hiệu ứng ăn mừng (pháo sáng, âm thanh thắng, hào quang quanh mã), không đồng hồ phần trăm tin cậy, không tiến độ giả. |
| R47 | Trạng thái chờ chỉ nêu việc thật đang làm. Khi `/ask` chưa báo tiến trình, chỉ hiện "Đang trả lời…". |
| R48 | Độ mới luôn hiện trên thẻ: "Đóng cửa phiên dd/mm". Chậm từ 1 phiên trở lên thì ghi "chậm N phiên" bằng màu hổ phách. |
| R49 | Giọng nói: chỉ ghi âm khi người dùng bấm, không tự gửi. Phải xác nhận mã nghe được trước khi gửi. Không lưu âm thanh. |
| R50 | So sánh chỉ khi hai thẻ cùng `asOf`. Không xếp hạng hai mã. |

## 5. Lộ trình (mỗi bước một PR, sau công tắc)

| Bước | Nội dung | Tệp chính |
|---|---|---|
| **A1** (#566, LIVE 16/12) | Tài liệu này, hai công tắc, hợp đồng thẻ + bảng nhãn + kiểm zod. Chưa đổi hành vi. | `backend/src/market/featureFlags.js`, `src/hooks/useMarketFeatures.ts`, `src/components/genie/core/cards.ts`, `core/types.ts` |
| **A2** (#567, LIVE 16/12) | Gateway dựng thẻ mã và thẻ thị trường khi công tắc bật (chi tiết §7). | `backend/src/market/genie/cards.js` (mới), `genieService.js`, `server.js` |
| **A3** (#568, LIVE 16/12, `FEATURE_GENIE_CHAT_V2=1`) | Bố cục hội thoại + thẻ + nút "Mở phân tích"; bỏ vòng sáng bậc C khi bật; sửa bảng nhãn khay điều ước (chi tiết §8). | `stage/GenieStage.tsx`, `stage/ChatThread.tsx`, `stage/AnswerCard.tsx` (mới), `genie.css` |
| **A4** (#569, LIVE 17/12, `FEATURE_GENIE_VOICE=1`) | Micro tiếng Việt (C8, R49), sau `FEATURE_GENIE_VOICE` (chi tiết §9). | `core/voice.ts`, `stage/VoiceButton.tsx` (mới) |
| **A5** | Ghim so sánh 2 thẻ, cảnh báo giá trên thẻ, gợi ý hỏi tiếp (chi tiết §10). | `stage/CompareCards.tsx`, `stage/CardAlert.tsx`, `core/compare.ts`, `core/priceAlert.ts`, `core/followUps.ts` (mới), `api.ts` |
| A6 | Hiệu năng điện thoại, huỷ lượt cũ, kiểm thử hồi quy, E2E. | `stage/scene.ts`, `api.ts`, `scripts/e2e/genie-chat.e2e.mjs` |

**Ngân sách (ước tính, sẽ đo ở từng PR):**
- Gói tải đầu tăng dưới 1 KB gzip.
- Chunk sân khấu tăng dưới 20 KB gzip.
- Không thêm vòng vẽ `requestAnimationFrame` nào.

## 6. Nghiệm thu

- Công tắc tắt (mặc định), Gateway cũ hoặc lỗi tải công tắc thì sân khấu, hỏi đáp, giọng đọc, điều ước, dẫn đường y như main. Kiểm bằng test và E2E.
- Mỗi PR: tsc 0 lỗi; `lint:ui` không nâng trần (gradient vẫn ở mức 55); vitest; backend test.
- Bật công tắc trên Railway cần câu cho phép riêng của chủ dự án.

## 7. A2: thẻ trên Gateway

- `cardsFor` chỉ dựng thẻ cho hai ý định.
  - `TICKER` (mã có trong dữ liệu Elite): thẻ mã.
  - `MARKET`: thẻ thị trường.
  - Câu khác có `cards: []`.
- Thẻ dựng sau bước điều phối, từ cùng tài liệu Elite HL và topbar mà câu trả lời đã dùng (R43). Văn bản câu trả lời không đổi.
- **Thẻ mã đang giữ:**
  - các dòng:
    - Elite HL (hạng, lớp), THĂM DÒ;
    - vị trí giá PZ-v2 kèm vùng mua, MÔ TẢ;
    - RRG ngành, MÔ TẢ;
    - mức dừng kèm khoảng cách, QUY TẮC KINH NGHIỆM;
    - lãi/lỗ từ phiên vào, DỮ KIỆN (khi có).
  - Rủi ro chính lấy từ `riskOf`, cùng thứ tự với khay điều ước: pháp lý vàng, rồi cảnh báo, rồi mức dừng. Mức đỏ ghi pháp lý.
- **Thẻ mã chưa giữ:** nơi đứng (hàng chờ, theo dõi, ứng viên…), hạng HL, lý do chưa vào danh mục, PZ nếu có.
- **Thẻ thị trường:**
  - các dòng:
    - VN-Index, DỮ KIỆN;
    - độ rộng trong phiên, DỮ KIỆN;
    - thanh khoản so với 20 phiên, MÔ TẢ;
    - chế độ Elite HL, MÔ TẢ;
    - cấu trúc kỳ hạn VIX, MÔ TẢ.
  - Khi hai thước đo chế độ không cùng hướng, ghi chú "không gộp" (R11).
- **Công tắc:**
  - `features()` lấy từ `getMarketRuntime().features`.
  - Tắt, không truyền, lỗi hoặc giá trị lạ: `/ask` trả đúng như main, không có trường `cards`.
  - Sổ hỏi đáp ghi trước khi gắn thẻ, nên nội dung ghi sổ không đổi.
- **Test:**
  - `backend/test/genieCards.test.js`: 7 test trên fixture prod ngày 10/12.
  - `src/components/genie/core/cardsContract.test.ts`: mọi thẻ Gateway dựng từ fixture phải lọt bộ kiểm zod. Đã thử cài một loại nhãn sai: test báo lỗi.

## 8. A3: giao diện hội thoại

- `GenieStage` đọc `genieChatV2` từ `useMarketFeatures`. Khi tắt, mọi nhánh giữ đúng mã cũ: phụ đề, khay điều ước, tự dẫn đường, vòng sáng bậc C.
- Khi bật:
  - Mỗi câu hỏi thêm một lượt vào `core/thread.ts`, tối đa 20 lượt, xoá khi đóng sân khấu. Lượt gồm:
    - câu hỏi, câu trả lời;
    - "Cách trả lời: …" bằng chữ (C5);
    - nguồn;
    - thẻ (`AnswerCard`);
    - nút "Mở phân tích …" / "Xem khay điều ước" / "Mở Đèn nhớ".
  - Không tự chuyển tab hay bảng phụ. Chỉ dẫn đường khi người dùng bấm nút (C6).
  - Không có vòng sáng riêng cho bậc C (`data-tier` trống, `setTier(null)`).
  - Lượt đang chờ chỉ ghi "Đang trả lời…" (R47). Câu trả lời về muộn gắn đúng lượt theo id.
  - Đã có lượt hỏi thì cảnh thu còn 170 px (điện thoại 120 px) và hội thoại chiếm phần còn lại. Nút "Hội thoại" trên đầu sân khấu đưa về danh sách lượt hỏi.
- **Thẻ:**
  - giá đóng cửa chữ lớn;
  - "Giá đóng cửa phiên dd/mm", chậm phiên thì ghi "chậm N phiên" màu hổ phách (R48);
  - mỗi dòng một nhãn bằng chữ; "KHÔNG ĐẠT" viền hổ phách, không bao giờ xanh (R44);
  - nền thẻ không đổi màu theo tín hiệu (R45).
- **Khay điều ước:** nhãn nguồn dùng bảng chung `evidenceVi`. Với ba loại Gateway đang gửi, chữ không đổi.
- **Sửa lỗi có từ #522** (không phụ thuộc công tắc):
  - Khi khói ở trạng thái `offline` (Gateway báo dữ liệu cũ, ví dụ ban đêm), nút X, phím Esc và nút dẫn đường không đóng được sân khấu.
  - Nguyên nhân:
    - `DISMISS` bị bỏ qua ở `offline`;
    - sân khấu chỉ đóng khi đã "chào", mà ở `offline` thì không bao giờ chào.
  - Đã sửa trong `stateMachine.ts` và `GenieStage.tsx`. Test lỗi trên mã cũ. E2E chạy trên dinhtuan-ck (mã main) tái hiện được lỗi lúc khói prod đang `offline`.
- **Kiểm tra:**
  - `ChatThread.test.tsx`: 6 test.
  - Thêm 1 test khay điều ước, lỗi trên mã cũ.
  - Thêm 1 test máy trạng thái, lỗi trên mã cũ.
  - E2E `scripts/e2e/genie-chat.e2e.mjs`, máy tính + điện thoại, hai chế độ, đều ĐẠT. `/ask` và `/features` trả cục bộ bằng chính mã Gateway trên fixture prod 10/12, để không phụ thuộc mạng hay giới hạn 30 lượt/giờ.

## 9. A4: micro tiếng Việt

- **Công tắc:** nút micro chỉ có khi Gateway báo cả `genieChatV2` và `genieVoice` là `true`. Thiếu một trong hai, hoặc Gateway cũ, thì sân khấu y như A3.
- **Nhận dạng:** Web Speech API của trình duyệt (`SpeechRecognition` hoặc `webkitSpeechRecognition`), `vi-VN`, một câu mỗi lần bấm (`continuous: false`), có chữ tạm khi đang nghe. Không thêm thư viện, không gửi âm thanh qua Gateway.
- **Lời báo trước lần đầu (C8):** lần bấm đầu tiên chưa ghi, chỉ hiện lời báo: âm thanh có thể được gửi tới dịch vụ nhận dạng của hãng trình duyệt (Chrome gửi tới Google), web không ghi, không lưu âm thanh. Bấm "Đồng ý, bật micro" mới ghi; lời đồng ý lưu ở `localStorage` (`gq:genie:voice-consent`).
- **Bản nháp, không tự gửi (R49):**
  - chữ nghe được vào ô hỏi; người dùng sửa rồi tự bấm Hỏi;
  - mã đọc rời đúng 3 chữ cái được gộp ("ép pê tê" / "f p t" → "FPT"); chuỗi dài hay ngắn hơn để nguyên, không đoán;
  - dưới ô hỏi hiện "Nghe được mã: FPT — kiểm lại, sửa nếu sai, rồi bấm Hỏi".
- **Ẩn nút:** trình duyệt không hỗ trợ (Firefox), hoặc người dùng / trình duyệt chặn quyền micro (`not-allowed`, `service-not-allowed`). Lỗi tạm ("không nghe thấy", mất mạng) chỉ báo bằng chữ, nút vẫn còn.
- **An toàn:** bấm micro thì dừng giọng đọc của AI Thần đèn (micro không nghe lại chính nó). Đóng sân khấu giữa chừng thì huỷ phiên nghe.
- **Kiểm tra:**
  - `core/voice.test.ts` 6 test, `stage/VoiceButton.test.tsx` 6 test (bộ nhận dạng giả).
  - E2E `GENIE_VOICE=1`: bộ nhận dạng giả trong trình duyệt (đè cả hai tên, vì Chromium mới có sẵn `SpeechRecognition`). Kiểm: chưa ghi khi chưa bấm; lời báo lần đầu; bản nháp "FPT thế nào"; hiện mã; không tự gửi. `GENIE_V2=0` + `GENIE_VOICE=1`: không có nút micro.
  - E2E `E2E_REAL=1`: chạy trên bản prod với Gateway thật (tốn 4 lượt `/ask`).
- **Bật trên prod:** cần câu cho phép riêng để đặt `FEATURE_GENIE_VOICE=1`. Gateway không cần mã mới; sau khi đặt biến phải `railway redeploy` (không đổi mã thì `railway up` bị bỏ qua).

## 10. A5: so sánh, cảnh báo trên thẻ, gợi ý hỏi tiếp

Cả ba chỉ có trong hội thoại Chat v2 (sau `FEATURE_GENIE_CHAT_V2`). Không đổi mã Gateway.

- **So sánh (C9, R50):**
  - Thẻ mã có nút "Ghim để so". Ghim theo mã, tối đa 2; bấm lại là bỏ ghim. Đủ 2 mã thì nút của mã thứ ba tắt kèm lý do.
  - Ghim 1 mã: dòng nhắc ghim thêm. Ghim 2 mã cùng `asOf`: bảng so cùng trường ở đầu hội thoại (giá đóng cửa, vị trí, từng dòng thẻ theo `id`, rủi ro chính). Trường chỉ một thẻ có thì ô kia ghi "— không có trên thẻ này".
  - Khác `asOf`: không có bảng, ghi rõ hai phiên và gợi ý hỏi lại.
  - Không điểm tổng hợp, không xếp hạng, không tô màu "tốt hơn"; nhãn bằng chứng giữ bằng chữ ở từng ô.
  - Ghim chỉ ở bộ nhớ khi sân khấu mở (C7), đóng là mất.
- **Cảnh báo giá trên thẻ (C10):**
  - Nút "Cảnh báo giá" trên thẻ mã. Chưa đăng nhập hoặc thẻ không có giá đóng cửa: nút tắt, ghi lý do.
  - Gõ mức (kiểu Việt Nam: 100.000) → "Xem trước" → "Xác nhận". Chỉ bước Xác nhận mới ghi.
  - Điều kiện `{ type: "level", side, price, close: true }`: máy chủ kiểm theo **giá đóng cửa** sau phiên, khớp với giá trên thẻ (giống PA4). Mức trên giá đóng cửa thì "đóng cửa ≥", dưới thì "đóng cửa ≤". Báo một lần.
  - Chặn: mức trùng giá đóng cửa, cách quá ±50% (gõ nhầm chữ số), số lẻ / chữ.
  - Lưu vào **cùng kho** với 🔔 Cảnh báo tab Kỹ thuật (`/api/market/elliott/alerts`). PUT thay cả danh sách nên đọc danh sách mới nhất ngay trước khi ghi; trùng thì không ghi; đủ số tối đa thì báo. Sau khi ghi, cập nhật bộ nhớ đệm của nút 🔔.
- **Gợi ý hỏi tiếp (C11):**
  - 2–3 câu dưới lượt cuối, dựng theo ý định câu vừa hỏi, mã vừa hỏi và khay điều ước. Mỗi câu khớp một ý định Gateway hiểu.
  - Không gợi lại câu đã hỏi, không gợi lại chính mã vừa hỏi.
  - Bấm chỉ điền vào ô hỏi, không tự gửi (không tốn lượt `/ask`).
- **Sửa lỗi kèm (không phụ thuộc công tắc):** nút "Mở phân tích" / X / Esc đôi khi không đóng sân khấu. Nguyên nhân: hẹn giờ "đọc xong" (`SET idle`, người dùng) rơi vào 1,5 s khép lại thì kéo sân khấu dậy. Sửa: khi `returning` / `dormant`, máy trạng thái bỏ qua mọi `SET`; chỉ `SUMMON` đánh thức. Test lỗi trên mã cũ.
- **Kiểm tra:**
  - `core/a5.test.ts` 8 test, `stage/A5.test.tsx` 7 test, `api.alert.test.ts` 2 test, thêm 1 test máy trạng thái (lỗi trên mã cũ).
  - Đã kiểm `sanitizeAlerts` của Gateway giữ nguyên cảnh báo do thẻ gửi (nhãn, `close: true`, id).
  - E2E `GENIE_V2=1`: gợi ý chỉ điền ô hỏi; ghim VPL + VPI ra bảng so; cảnh báo xem trước chưa ghi, xác nhận ghi đúng 1 cảnh báo `close: true`. Kho cảnh báo trong E2E là kho giả trong bộ nhớ, kể cả `E2E_REAL=1`.
