# Giao diện tab Vĩ mô — nghiệm thu (T-039 PR-07)

**17/12/2026.** So bản trước T-039 (main `8f1a5c14`) với bản sau PR-01..06 (main `a81a10bd`) cộng các sửa nhỏ của PR-07. Cả hai bản build cục bộ (`vite preview`), gọi Gateway production thật, cùng máy và cùng giờ đo.

## 1. Đếm trong mã nguồn

Dùng cùng cách đếm như lúc rà soát ban đầu: biểu thức chính quy trên mọi `.tsx` (trừ test) trong `ChatXucTac/`, `macroHub/`, `eventResearch/`. Đây là các luật của `vimoUiStandard.test.ts`.

| Luật | Trước | Sau |
|---|---:|---:|
| Số tệp quét | 38 | 41 |
| Chữ < 11px (`text-[≤10px]`, `fontSize ≤ 10`) | 175 | 0 |
| Nền `--q-accent` (nút trắng) | 4 | 0 |
| In hoa (`uppercase`, `textTransform`) | 13 | 1 — ô nhập mã ImpactBoard, được phép |
| Cyan / sky (`cyan-*`, `sky-*`, `#22d3ee`, `--vn-floor`) | 6 | 0 |

PR-07 sửa thêm 3 chỗ và khoá bằng test:
- gạch chân link nguồn màu sky ở `MacroEventsPanel`;
- 2 nhãn `.ta-label` ở `CatalystSections`. Lớp này in hoa trong `q-glass.css` nên được tính là nhãn in hoa.

## 2. Đo trên trang

Đo trên trang 1920×1080 và 390×844, chỉ trong `macro-tab-root`.

| Tab con | Chữ < 11px | In hoa | Cyan | Nút trắng | Tràn ngang |
|---|---:|---:|---:|---:|---|
| Trước · Phân tích vĩ mô | 0 | 3 | 14 | 0 | không |
| Trước · Event Radar | 0 | 1 | 0 | 0 | không |
| Trước · Tác động | 0 | 1 | 0 | 1 | không |
| Trước · Hỏi đáp | 0 | 0 | 0 | 1 | không |
| Sau · cả 5 tab con, hai kích thước | 0 | 0 | 0 | 0 | không |

- Cột "Chữ < 11px" bằng 0 ở cả bản trước, vì cỡ chữ tính toán được CSS chung nâng lên. Vì vậy số đếm trong mã nguồn (mục 1) mới là thước đo đúng.
- Lượng chữ trên Tổng quan giảm từ 939 xuống 220 phần tử. Phần định lượng đã chuyển sang tab Mô hình, và tin vĩ mô đóng sẵn.

## 3. Yêu cầu tới Gateway khi mở tab

Đếm mọi yêu cầu tới Gateway trong 12 giây sau khi tải trang, bỏ OPTIONS. Đo ở 1440×900. Cột "vĩ mô" chỉ tính `/api/macro|catalyst|event|world|broker…`.

| Tab con | Trước: tổng / vĩ mô | Sau: tổng / vĩ mô |
|---|---:|---:|
| Tổng quan | 38 / 20 | **26 / 8** |
| Sự kiện và tin (Radar) | 30 / 12 | 29 / 11 |
| Mô hình và giả thuyết | — | 36 / 18 |
| Tác động | 29 / 10 | 28 / 8 |
| Hỏi đáp | 29 / 11 | 26 / 8 |

- Không tab con nào tăng số yêu cầu.
- Tổng quan không còn gọi `/api/market/event-radar` khi mở trang, vì tin vĩ mô chỉ tải khi bấm mở. Tổng quan cũng không còn gọi 9 route của phần định lượng: `score`, `regime`, `scenario`, `impact`, `alerts`, `calendar`, `health`, `source`, `regime-impact`. Các route này chỉ chạy khi mở tab Mô hình.
- `MacroStatus` dùng chung khoá SWR với Nhịp vĩ mô, nên không phát thêm yêu cầu.
- Độ trễ ESA giữ đúng 700ms. `EsaDebounce.test.tsx` kiểm: chưa gọi ở 699ms, gõ liên tục thì chỉ mã cuối được gọi, mã sai thì không gọi. Đặt thử 300ms thì test lỗi.

## 4. Hồi quy

- `npx tsc --noEmit -p .`: 0 lỗi.
- `npm run lint:ui`: không vượt trần.
- `npx vitest run`: 2802 đạt. Riêng `src/styles/uiLint.test.ts` lỗi sẵn trên Windows, lỗi này có cả ở main.
- `npm run build`: đạt.
- E2E trên bản build mới, cả hai kích thước, đều đạt:
  - p01b — Radar không cyan, CTCK không xanh dương;
  - p03 — 6 nút ⓘ, Escape đóng;
  - p04 — một lịch;
  - p05 — 5 tab và URL cũ;
  - p06 — ba tầng ở 1920 và 390.
- Không đổi API, dữ liệu hay công thức.

## 5. Chưa làm

Các phần sau có trong đề xuất nhưng nằm ngoài 7 PR, để dành cho việc sau:
- Tổng quan: bấm vào thẻ chỉ số để mở đồ thị ngay tại chỗ; mục gập Diễn biến / Nguồn / Phương pháp; khối lỗi có nút "Thử lại"; trạng thái trống; nút ⓘ chung cho cả trang.
- Sự kiện và tin: bố cục dòng thời gian theo phương án C.
- Mô hình và giả thuyết: bàn phân tích từng chỉ số theo phương án B; chuyển H1/H2 và ESA từ Event Radar sang.
- Thanh tab con trên điện thoại đang cuộn ngang, tab thứ 3 bị che một phần.
