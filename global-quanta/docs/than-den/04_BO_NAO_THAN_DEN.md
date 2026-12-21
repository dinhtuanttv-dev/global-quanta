# 04 — Bộ não AI Thần đèn: hỏi đáp tập trung, Kho tri thức và Obsidian

Ngày: 11/12/2026. Trạng thái: **đã duyệt các quyết định D1–D4**. Đây là phương án thực hiện cho PR B0–B5.

## 1. Mục tiêu

1. **AI Thần đèn là cửa hỏi đáp duy nhất** của dự án. Gỡ hai mục hỏi đáp cũ:
   - tab con **Hỏi đáp xúc tác** (tab PHÂN TÍCH VĨ MÔ);
   - khung **Hỏi đáp Elite 10** (tab QUYẾT ĐỊNH › Phòng họp AI).
2. **Kho tri thức dạng Obsidian là bộ não** của dự án. AI Thần đèn chỉ trả lời từ kho này và câu nào cũng trích ghi chú nguồn.
3. Bạn đọc, tìm và xem đồ thị liên kết của bộ não **trong Obsidian trên máy**, đồng bộ tự động.

## 2. Hiện trạng (đối chiếu mã `main` 9ee78e7a)

| Thành phần | Hiện trạng | Hệ quả cho phương án |
|---|---|---|
| Obsidian (Phòng họp AI, `src/lib/obsidian/*`, O1–O3 #376–#378) | Chỉ **xuất từ trình duyệt** qua `obsidian://new`, tải tệp hoặc chép clipboard. Gateway không lưu bản nào. Ghi chú chỉ sinh khi người dùng bấm nút | Gateway không đọc được vault trên máy. Bộ não phải là **kho trên Gateway**; Obsidian là bản sao |
| Bộ dựng ghi chú (`note.ts`, `entities.ts`, `canvas.ts`, `yaml.ts`) | Chỉ chạy trong trình duyệt (TypeScript) | Phải chuyển sang mã dùng chung để Gateway tự ghi |
| Hỏi đáp xúc tác + Hỏi đáp Elite 10 | Cùng `CatalystChatPanel` → `POST /api/catalysts/chat` (bắt buộc đăng nhập, 40 lượt/ngày/tài khoản, KV `local:chat:xuctac:`) | Engine được **giữ lại** làm động cơ cho bậc C; chỉ gỡ khung hiển thị |
| Công cụ của engine | `elite_decision`, `elite_evidence`, `elite_ticker`, `claims`, `catalyst_overview`, `catalyst_sector`, `catalyst_ticker`, `macro_catalyst_calendar`, công cụ truyền dẫn thế giới (`world-sectors`) | Danh sách khả năng phải đạt trước khi gỡ (mục 8) |
| Phòng họp AI: tranh luận / bản tin | Dùng `LaneView` + `laneReducer` của `CatalystChatPanel` | Không xoá component; chỉ gỡ chỗ đặt `<CatalystChatPanel title="Hỏi đáp Elite 10">` |
| AI Thần đèn `/api/genie/ask` | Định tuyến ý định, không LLM, 30 lượt/giờ/IP, câu hỏi ≤ 300 ký tự. Hợp đồng `{ intent, text, focus, sources[], genieState }` | Giữ **nguyên hợp đồng**: giao diện không đổi |
| Động cơ AI | Gemini `GEMINI_CHAT_MODEL` (mặc định gemini-3.6-flash) miễn phí. Tới 26/11, OpenAI và Anthropic hết tín dụng | Gemini miễn phí là động cơ chính (D2). Hạn mức là nút thắt |

## 3. Quyết định đã duyệt (11/12/2026)

| # | Quyết định |
|---|---|
| **D1** | Đồng bộ sang Obsidian trên máy bằng **repo GitHub riêng tư** + plugin **Obsidian Git** |
| **D2** | Bậc C dùng **Gemini miễn phí** (sau này nâng gói trả phí). Tổ chức thành **nhiều tác nhân, mỗi tác nhân một việc** |
| **D3** | Gỡ hai mục hỏi đáp cũ **ngay khi AI Thần đèn đạt đủ khả năng** (mục 8). Chỉ tích hợp vào chức năng hỏi đáp, **không thay đổi bất kỳ giao diện nào của AI Thần đèn đang chạy** |
| **D4** | Hỏi đáp của người dùng **đưa vào kho chung** (có lọc, quy tắc R31–R33) |

## 4. Kiến trúc

```
 Dữ liệu sẵn có trên Gateway                    Kho tri thức (Railway /data/brain, Markdown chuẩn Obsidian)
 (Elite HL, PZ, sổ, RRG, vĩ mô, Event Radar, ──► Tác nhân GHI CHÉP (mỗi phiên, không LLM) ──► 00-Phien/ 10-Ma/ 20-Nganh/ ...
  Phòng họp AI, docs/)                                                                           │
                                                                                                 ├─► Tác nhân ĐỒNG BỘ ──► repo GitHub riêng ──► Obsidian Git (máy bạn)
                                                                                                 │
 Câu hỏi (ô hỏi AI Thần đèn, giữ nguyên) ──► ĐIỀU PHỐI ──► bậc A: định tuyến hiện có (số liệu tức thì)
                                                    ├─► bậc B: THỦ THƯ tìm ghi chú → trả lời trích đoạn (không LLM)
                                                    └─► bậc C: THỦ THƯ → PHÂN TÍCH (Gemini) → KIỂM CHỨNG → BIÊN TẬP
                                                                 ──► { intent, text, focus, sources[], genieState } (hợp đồng cũ)
                                                                 ──► GHI CHÉP lưu lượt hỏi đáp (đã lọc) vào kho chung
```

### 4.1 Các tác nhân (D2)

Mỗi tác nhân là một mô-đun riêng có test riêng và một việc duy nhất. **Chỉ một tác nhân gọi Gemini** để tiết kiệm hạn mức miễn phí.

| Tác nhân | Việc duy nhất | LLM? | Đầu vào → đầu ra |
|---|---|---|---|
| **Điều phối** (`orchestrator`) | Chọn bậc A/B/C, giữ ngân sách gọi, hết giờ thì lùi bậc | Không | câu hỏi → kế hoạch |
| **Định tuyến** (`askRouter`, đã có) | Bậc A: số liệu từ tài liệu Gateway | Không | câu hỏi → câu trả lời số liệu |
| **Thủ thư** (`librarian`) | Tìm 5–8 ghi chú liên quan (BM25 + lọc mã/ngành/ngày/loại), trả đoạn trích | Không | câu hỏi → đoạn trích + đường dẫn ghi chú |
| **Phân tích** (`analyst`) | Bậc C: viết câu trả lời **chỉ từ đoạn trích được cấp**, trả JSON có `claims[]`, mỗi claim trỏ tới ghi chú | **Gemini** (1 lượt/câu) | đoạn trích → bản nháp + claims |
| **Kiểm chứng** (`verifier`) | So mọi con số trong bản nháp với đoạn trích (`numberAudit` sẵn có). Bỏ claim không có nguồn | Không | bản nháp → bản đã kiểm + cờ lệch |
| **Biên tập** (`editor`) | Cắt ≤ 480 ký tự, chặn từ cấm (R17), gắn nhãn bậc bằng chứng, dựng `sources[]` | Không | bản đã kiểm → câu trả lời |
| **Ghi chép** (`scribe`) | Mỗi phiên dựng ghi chú từ dữ liệu Gateway; lưu lượt hỏi đáp đã lọc | Không | tài liệu Gateway → tệp `.md` |
| **Đồng bộ** (`syncer`) | Gom thay đổi và đẩy lên repo GitHub riêng theo lô | Không | thư mục kho → commit |
| **Giám sát** (`auditor`) | Sổ chất lượng hỏi đáp QA-r1 (mục 7), sức khoẻ hạn mức Gemini | Không | nhật ký → chỉ số |

Khi nâng Gemini lên gói trả phí, chỉ cấu hình của tác nhân **Phân tích** thay đổi. Có thể thêm tác nhân **Phản biện** (lượt Gemini thứ hai) mà không đụng các tác nhân khác.

### 4.2 Cấu trúc kho (thư mục `Global Quanta/` trong repo)

| Thư mục | Ghi chú | Tần suất | Nguồn |
|---|---|---|---|
| `00-Phien/` | `2026-12-11.md`: tóm tắt phiên (VN-Index, độ rộng, thanh khoản, 3 nhãn chế độ thị trường) | Mỗi phiên | topbar, Elite |
| `10-Ma/` | `VPL.md`: hạng HL, vùng mua, mức dừng, pháp lý, rủi ro; mục lịch sử theo phiên (chỉ thêm) | Mỗi phiên, mã thuộc HL / Elite / ứng viên | Elite HL, PZ |
| `20-Nganh/` | `ICB 8600.md`: RRG, dòng tiền, mã dẫn dắt | Mỗi phiên | lọc ngành, RRG |
| `30-Vi-mo/` | Lịch sự kiện, xúc tác, truyền dẫn thế giới | 4 lần/ngày theo Event Radar | catalysts, world |
| `40-So/` | `WISH-r1.md`, `HL.md`, `Cash Gate.md`, …: kết quả + prereg + nhãn ĐẠT/KHÔNG ĐẠT/THĂM DÒ | Khi sổ chấm | các ledger |
| `50-Phong-hop/` | Tranh luận, bản tin, nhật ký quyết định của Phòng họp AI. Đã làm (T-077, sau `FEATURE_BRAIN_ROOM`): bản phân tích vòng nền của mã lõi + `40-So/ARL-v1.md`; tranh luận tự chạy của từng tài khoản không ghi | Khi có lượt | ai-room |
| `60-Quy-tac/` | Bản sao `docs/` (quy tắc, prereg, đặc tả) | Mỗi lần deploy | repo |
| `70-Hoi-dap/` | Lượt hỏi đáp đã lọc (D4) | Theo lô mỗi giờ | AI Thần đèn |
| `99-Kit/` | Bảng điều khiển, mẫu ghi chú (vault kit O3 sẵn có) | Một lần | `vaultKit.ts` |

Ghi chú nào cũng có frontmatter: `type`, `asOf` (ngày dữ liệu), `evidence` (`ĐẠT` / `KHÔNG ĐẠT` / `THĂM DÒ` / `MÔ TẢ` / `HỒI CỨU`), `source` (endpoint), `generator` (phiên bản). Liên kết `[[VPL]]`, `[[ICB 8600]]` dựng từ dữ liệu có cấu trúc, không suy diễn.

## 5. Ràng buộc "không đổi giao diện AI Thần đèn" (D3)

- Không thêm hay đổi phần tử nào trong `src/components/genie/**`: không khung hội thoại, không chip mới, không nút mới.
- Câu trả lời đi qua **đúng hợp đồng cũ** `AskAnswer`, hiển thị ở phụ đề và dòng "Nguồn: …" đang có. Ghi chú nguồn nằm trong `sources[]`, ví dụ `{ labelVi: "Ghi chú VPL", asOf: "2026-12-11" }`.
- Khi Gemini đang trả lời, AI Thần đèn dùng trạng thái `thinking` sẵn có (quả cầu tím).
- Câu trả lời ≤ 480 ký tự để vừa phụ đề. Muốn xem chi tiết thì `focus` dẫn tới tab liên quan (cơ chế dẫn đường sẵn có) và ghi chú đầy đủ nằm trong Obsidian.
- Chỉ được đổi ở tầng dữ liệu: `api.ts` gửi kèm token đăng nhập khi có (cần cho bậc C), không đổi hiển thị. Gate trong PR: diff `src/components/genie/**` chỉ được chạm `api.ts`, và mọi test giao diện cũ phải đạt nguyên trạng.

## 6. Quy tắc dữ liệu R23–R36

| # | Quan sát | Quy tắc |
|---|---|---|
| **R23** | Obsidian hiện chỉ là nút xuất từ trình duyệt | **Nguồn sự thật là kho trên Gateway**. Repo GitHub và vault trên máy là bản sao chỉ đọc với Gateway. Gateway không bao giờ đọc ngược từ repo |
| **R24** | Tài liệu Elite HL đã khoá theo phiên (R20) | Ghi chú phiên/mã/ngành sinh từ tài liệu đã khoá. Mục lịch sử **chỉ thêm**, không sửa phiên cũ. Phiên bị dựng muộn (R20) ghi `evidence: HỒI CỨU` |
| **R25** | Câu trả lời LLM có thể bịa | Bậc C chỉ được dùng đoạn trích Thủ thư cấp. Claim không trỏ được tới ghi chú thì bị Kiểm chứng **bỏ**. Không còn claim nào thì trả "Tôi chưa có dữ liệu cho câu này" |
| **R26** | `numberAudit` đã kiểm số trong chat cũ | Mọi con số trong câu trả lời phải khớp đoạn trích (cho phép làm tròn). Lệch thì bỏ câu đó và tăng bộ đếm `numberMismatch` |
| **R27** | Nhiều engine KHÔNG ĐẠT vẫn hiển thị (bậc C, MÔ TẢ) | Đoạn trích mang nhãn `evidence`. Ghi chú `KHÔNG ĐẠT` / `MÔ TẢ` / `HỒI CỨU` **không được dùng làm luận cứ cho hướng mua/bán**. Biên tập buộc câu trả lời nêu nhãn |
| **R28** | Ba nhãn chế độ thị trường mâu thuẫn (R11) | Câu về thị trường phải nêu đủ các nhãn lệch nhau, không gộp |
| **R29** | Hạn mức Gemini miễn phí có hạn; vòng nền Phòng họp AI từng gây 429 hàng loạt | Ngân sách riêng cho AI Thần đèn: tối đa 1 lượt Gemini/câu, trần ngày theo tài khoản (gộp hạn mức 40/ngày cũ) và trần toàn hệ thống. Hết ngân sách hoặc 429 thì **lùi về bậc B**, nói rõ "đang trả lời không dùng AI" |
| **R30** | Câu hỏi bậc C tốn quota và phải gắn với tài khoản | Bậc A/B mở như hiện tại (30/giờ/IP). Bậc C **bắt buộc đăng nhập**. Chưa đăng nhập thì trả lời bằng bậc B kèm câu "đăng nhập để hỏi sâu hơn" |
| **R31** | D4: hỏi đáp vào kho chung | Lượt lưu vào `70-Hoi-dap/` **không có danh tính** (không email, không userId, không IP). Câu hỏi được lọc: số điện thoại, email, số tài khoản, chuỗi giống khoá bị thay bằng `[đã ẩn]` |
| **R32** | Văn bản người dùng nhập có thể chứa chỉ dẫn độc hại (prompt injection) hoặc thông tin sai | Ghi chú `70-Hoi-dap/` có `evidence: HỎI ĐÁP` và **không bao giờ** được Thủ thư cấp làm đoạn trích cho bậc C. Chỉ dùng để thống kê câu hỏi hay gặp |
| **R33** | Chỉ lưu câu trả lời đã kiểm | Chỉ lưu lượt có `sources[]` không rỗng và qua Kiểm chứng. Lượt bị chặn (từ cấm, lệch số) chỉ vào sổ QA-r1, không vào kho |
| **R34** | Repo GitHub cần token ghi | Token fine-grained **chỉ một repo, quyền Contents: write**, đặt trong biến Railway `BRAIN_GIT_TOKEN`. Không in, không ghi log, không commit. Đồng bộ lỗi thì kho vẫn chạy, thử lại theo backoff |
| **R35** | Tránh rác commit | Đồng bộ theo lô: sau khi dựng phiên (~17:30 giờ VN), sau mỗi lần quét xúc tác, và mỗi giờ cho hỏi đáp. Một commit mỗi lô |
| **R36** | Gỡ mục cũ không được làm mất khả năng | Chỉ gỡ khi bảng khả năng (mục 8) đạt 100% bằng test tự động trên dữ liệu prod |

### 6.1 Quy tắc bậc B (thêm ở B3, 11/12/2026, rút ra khi chạy thử trên kho dựng từ prod)

| # | Quan sát khi chạy thử | Quy tắc |
|---|---|---|
| **R37** | "lãi suất" trích nhầm tin PNJ chỉ vì trùng một từ | Đoạn trích phải chứa **≥ 2/3 từ khoá** của câu hỏi (trừ ghi chú của chính mã được hỏi). Cặp từ liền nhau ("lãi suất") được tính thêm điểm. Không đoạn nào đạt thì giữ câu bậc A, không trích bừa |
| **R38** | "phiên 05/12" (thứ Bảy) trả về ghi chú không liên quan | Câu hỏi nêu ngày thì chỉ trích ghi chú đúng ngày đó; hỏi phiên mà không nêu mã thì chỉ dùng ghi chú phiên. Ngày không có phiên thì nói thẳng "không có ghi chú phiên dd/mm" (bậc B0) |
| **R39** | "ngành nào đang dẫn" trích số liệu MSH ngày 25/11 như hiện tại | Câu hỏi về hiện tại bỏ ghi chú phiên / mã / ngành cũ hơn 7 ngày so với phiên mới nhất (trừ ghi chú của mã được hỏi). Ghi chú mã cũ thì nói "lần cuối có mặt là phiên dd/mm", không nói như hiện tại |
| **R40** | "mã nào có tin bất lợi", "hồi cứu điều ước" bị bậc A trả lời bằng danh sách điều ước | Câu có từ tin / xúc tác / sự kiện / hồi cứu / lịch sử / vì sao / lý do / có lợi / bất lợi / "phiên dd/mm" thì Điều phối thử bậc B trước; bậc B không có đoạn đạt thì giữ bậc A |
| **R41** | "giá vàng" bị bậc A trả lời bằng số VN-Index | Hàng hoá và tiền số chưa có trong kho: trả lời "kho chưa có ghi chú" và dẫn tới tab Thế giới (bậc B0), không đoán |
| **R42** | Câu tổng hợp "ngành nào dẫn" không nằm trong một đoạn nào | Liệt kê các ngành theo góc RRG phổ biến nhất từ ghi chú ngành của phiên mới nhất, nêu rõ phạm vi (chỉ các ngành có mã Elite HL hoặc ứng viên) và nhãn bậc C, MÔ TẢ |

Mọi câu bậc B mở đầu bằng "Theo ghi chú ‹tên› › ‹mục› (‹nhãn bằng chứng›, dữ liệu dd/mm)". Câu trả lời có thêm trường `tier` (`A` / `B` / `B0`); các trường cũ của hợp đồng giữ nguyên, giao diện AI Thần đèn không đổi.

## 7. Sổ chất lượng hỏi đáp QA-r1 (đo, không phải tín hiệu thị trường)

Tác nhân Giám sát ghi từng lượt: bậc dùng, số đoạn trích, số claim bị bỏ, lệch số, lùi bậc, thời gian trả lời, lỗi Gemini.

| Chỉ số | Ngưỡng duy trì bậc C |
|---|---|
| Tỷ lệ câu trả lời bậc C có ≥ 1 nguồn | ≥ 95% |
| Tỷ lệ câu có số liệu lệch nguồn (sau Kiểm chứng) | 0% |
| Tỷ lệ lùi bậc do 429 / hết ngân sách | Theo dõi, báo khi > 20% |
| Thời gian bậc C (trung vị) | ≤ 12 giây |

Bậc C không đạt hai ngưỡng đầu trong 3 ngày liên tiếp thì Điều phối tự tắt bậc C (chỉ còn A/B) và báo trong `/api/genie/health`.

## 8. Bảng khả năng phải đạt trước khi gỡ hai mục cũ (D3, R36)

| Khả năng của mục cũ | Công cụ / nguồn hiện tại | AI Thần đèn đáp ứng bằng |
|---|---|---|
| Danh mục chính thức, lý do chọn, tiền mặt, độ tin cậy | `elite_decision` | Bậc A (đã có) + ghi chú `00-Phien` |
| Tín hiệu có trọng số, vì sao tín hiệu khác không có | `elite_evidence` | Ghi chú `40-So/` + bậc C |
| Phân tích một mã (hạng, tín hiệu A/B, ngành thế giới, rủi ro) | `elite_ticker`, `claims` | Bậc A (mã HL) + ghi chú `10-Ma/` + bậc C |
| Sổ theo dõi tiến và giới hạn cách chấm | ledger | Ghi chú `40-So/` + bậc A (sổ WISH) |
| Tổng quan xúc tác, theo ngành, theo mã | `catalyst_overview/sector/ticker` | Ghi chú `30-Vi-mo/` + bậc B/C |
| Lịch sự kiện vĩ mô, chế độ vĩ mô / thế giới | `macro_catalyst_calendar`, world tools | Ghi chú `30-Vi-mo/` + bậc B/C |
| So sánh hai động cơ (Claude vs Gemini) | chế độ `compare` | **Không chuyển** (trái D2 một động cơ). Ghi rõ trong PR gỡ |
| Gợi ý câu hỏi | `ELITE_SUGGESTIONS` | Nút gợi ý sẵn có của AI Thần đèn (không đổi giao diện; chỉ có thể đổi nội dung câu nếu cần) |

Mỗi dòng có một test tích hợp: câu hỏi mẫu chạy trên fixture prod, câu trả lời phải có nguồn đúng loại ghi chú.

## 9. Lộ trình PR

| PR | Nội dung | Deploy |
|---|---|---|
| **B0** | Tài liệu này + R23–R36 + QA-r1 | — |
| **B1** | Tác nhân Ghi chép: chuyển bộ dựng ghi chú thành mã dùng chung, kho `/data/brain`, ghi chú phiên/mã/ngành/sổ/vĩ mô; `GET /api/brain/status` | `railway up` |
| **B2** | Tác nhân Đồng bộ: đẩy lên repo GitHub riêng (cần bạn tạo repo + token, mục 10) | `railway up` |
| **B3** | Thủ thư + Điều phối + bậc B trong `/api/genie/ask` (hợp đồng cũ, thêm `tier`) + R37–R42 | `railway up` |
| **B4** | Phân tích (Gemini) + Kiểm chứng + Biên tập + bậc C + ngân sách + QA-r1 + lưu hỏi đáp vào kho; `api.ts` gửi token (làm chung PR với B2, mục 10.1) | `railway up` + Vercel |
| **B5** | Bảng khả năng 100% → gỡ tab con Hỏi đáp xúc tác và khung Hỏi đáp Elite 10; đổi liên kết sâu cũ thành dẫn tới AI Thần đèn | Vercel |

Engine `/api/catalysts/chat`, `CatalystChatPanel` (`LaneView`, `laneReducer`) và phần tranh luận / bản tin / thanh Obsidian của Phòng họp AI **được giữ**.

## 10. Việc bạn cần làm (trước B2)

1. ~~Tạo repo GitHub riêng tư~~ — **đã tạo 11/12/2026**: `dinhtuanttv-dev/global-quanta-brain` (private, nhánh `main`, có README hướng dẫn).
2. Tạo **fine-grained token** (GitHub chỉ cho tạo trên web, không tạo được bằng lệnh):
   GitHub → *Settings* → *Developer settings* → *Personal access tokens* → *Fine-grained tokens* → *Generate new token*:
   - *Repository access*: **Only select repositories** → `global-quanta-brain`.
   - *Permissions* → *Repository permissions* → **Contents: Read and write** (để nguyên các quyền khác).
   - *Expiration*: 1 năm.
3. Railway → project → service **gateway** → *Variables* → thêm `BRAIN_GIT_TOKEN` = token vừa tạo (tự dán; Claude không đọc giá trị). Railway tự khởi động lại; lượt đồng bộ đầu chạy ~9 phút sau khởi động, sau đó sau mỗi lượt ghi chép có thay đổi và mỗi giờ.
4. Trên máy: `git clone https://github.com/dinhtuanttv-dev/global-quanta-brain`, mở thư mục `Global Quanta` bằng Obsidian (*Open folder as vault*), cài plugin **Obsidian Git**, đặt *Auto pull interval* 10–30 phút, **tắt auto push** (repo là bản sao chỉ đọc, R23).
5. Kiểm tra: `GET /api/brain/status` → mục `sync` có `enabled: true`, `lastCommit`, `lastError: null`.

Biến tuỳ chọn: `BRAIN_SYNC=off` (tắt đồng bộ), `BRAIN_GIT_REPO`, `BRAIN_GIT_BRANCH`; bậc C: `BRAIN_TIER_C=off`, `BRAIN_GEMINI_MODELS` (mặc định `gemini-flash-latest,gemini-flash-lite-latest`), `BRAIN_C_USER_DAILY` (15), `BRAIN_C_DAILY` (150).

### 10.1 Đã làm ở B2 + B4 (11/12/2026)

| Tác nhân | Tệp | Ghi chú |
|---|---|---|
| Đồng bộ | `brain/syncer.js` | GitHub Git Data API (không cần git trong container); chỉ gửi tệp đổi (so SHA blob); một commit mỗi lô; lỗi → lùi 5 phút ×2 tới 2 giờ; token không bao giờ vào log / trạng thái / API |
| Phân tích | `brain/analyst.js` | Tác nhân duy nhất gọi Gemini; 1 lượt/câu, 9 giây/model, không thử lại 429 (lùi bậc ngay); JSON `claims[{text, src}]` |
| Kiểm chứng | `brain/verifier.js` | Mỗi claim phải trỏ đúng một đoạn; số phải có trong chính đoạn đó (`auditNumbers`); từ cấm → bỏ; chốt kiểm lần cuối trên câu đã biên tập |
| Biên tập | `brain/editor.js` | ≤ 480 ký tự, cắt theo câu; đuôi "(AI tóm tắt từ N ghi chú; nhãn …)" + câu dẫn đường của bậc A |
| Điều phối | `brain/orchestrator.js`, `brain/deep.js`, `brain/budget.js` | Bậc C chỉ thử ở nhánh BRAIN / dẫn đường khi đã đăng nhập; mọi lỗi → lùi B; khách nhận B + "Đăng nhập để hỏi sâu hơn." |
| Giám sát | `brain/auditor.js` | QA-r1 theo ngày (giờ VN), lưu `_state/qa-r1.json`; `GET /api/genie/health` |
| Ghi chép hỏi đáp | `brain/qaNotes.js` | `70-Hoi-dap/Hỏi đáp YYYY-MM-DD.md` mỗi giờ; ẩn email / điện thoại / số tài khoản / chuỗi giống khoá; chỉ bậc B/C có nguồn |

### 10.2 Tiếp nối 20/12/2026 (T-076..T-081)

Rà soát 19–20/12 thấy `/api/brain/status` production báo `sync.enabled: false` (chưa đặt `BRAIN_GIT_TOKEN`), nên repo bộ não chỉ có README. Bảy công tắc `FEATURE_BRAIN_*` (mặc định tắt), lệnh bật và hướng dẫn cho agent trên máy đọc kho qua MCPVault chỉ đọc: xem [05_BO_NAO_DU_AN.md](05_BO_NAO_DU_AN.md).

B5 (gỡ khung "Hỏi đáp Elite 10" và tab con Hỏi đáp xúc tác) **chưa làm** tính tới 20/12/2026: khung vẫn ở `EliteAiRoom.tsx` (dòng `CatalystChatPanel title="Hỏi đáp Elite 10"`). Điều kiện của B5 là bảng khả năng AI Thần đèn đạt 100%; gỡ chức năng cần chủ dự án quyết riêng.

Đề xuất README mới cho repo `global-quanta-brain` (thêm `50-Phong-hop`, cảnh báo chỉ đọc, MCPVault): [05a_README_REPO_BO_NAO.md](05a_README_REPO_BO_NAO.md). Chỉ chép sang repo bộ não khi chủ dự án đồng ý (tác nhân Đồng bộ không ghi README).

## 11. Rủi ro

- **Hạn mức Gemini miễn phí**: dùng chung với vòng nền Phòng họp AI. R29 giữ AI Thần đèn luôn trả lời được bằng bậc A/B khi hết hạn mức.
- **Repo GitHub là bản sao toàn bộ bộ não**: dù riêng tư, đừng chia sẻ quyền truy cập. Hỏi đáp chung đã ẩn danh (R31).
- **Dung lượng**: ước tính ~300 mã × 1 ghi chú + 1 ghi chú/phiên, vài MB/năm. Volume Railway đủ. Sẽ đo thật ở B1.
- **Gỡ tab con Hỏi đáp xúc tác** làm mất chế độ so sánh hai động cơ. Đây là thay đổi có chủ đích theo D2.
