# 11. Hội đồng phương pháp (T-199 → T-205)

Mỗi phương pháp trong sách đã tải là một thành viên. Thành viên tự nhận định một mã bằng mã, theo luật của chính nó, kèm mức giá làm nhận định sai, một câu trích nguyên văn từ trang sách gốc và kết quả kiểm định đã chạy. Kết luận không phải điểm tổng: bảng chỉ đếm theo khung, chỉ ra mâu thuẫn trong cùng khung và ghi điều kiện đổi ý. Thiết kế đầy đủ: Doc "Thiết kế tác tử Săn setup nến Nhật cho AI Thần đèn", phần "Mở rộng: Hội đồng phương pháp".

Nhãn của mọi bảng cho tới khi COUNCIL-r1 đạt: **Mô tả. Chưa phương pháp nào đạt kiểm định. Không phải khuyến nghị mua bán.**

## Thành phần

| PR | Tệp | Cờ | Gọi AI |
| --- | --- | --- | --- |
| M1 (T-199) | `backend/src/market/brain/council/methods.js` | — (hàm thuần) | Không |
| M2 (T-200) | `backend/src/market/brain/council/passages.js` | — | Không |
| M0 (T-201) | `backend/src/market/brain/council/inventory.js`, `backend/scripts/council-inventory.mjs` | — (chỉ đọc) | Không |
| M3 (T-202) | `council/council.js`, `routes/brainCouncil.js`, nối trong `server.js`, `src/lib/price-action/gateway.ts`, `scripts/bundle-price-action.mjs` | `FEATURE_BRAIN_COUNCIL` | Không |
| M4 (T-203) | `council/dialectic.js` | `FEATURE_BRAIN_COUNCIL_AI` + `BRAIN_GEMINI_PAID=1` | Có, 1 lượt / bảng, trần ngày |
| M5 (T-204) | `council/ledger.js`, `docs/than-den/12_PREREG_COUNCIL-r1.md` (nháp) | cùng `FEATURE_BRAIN_COUNCIL` | Không |
| M6 (T-205) | `council/ichimoku.js` | cùng `FEATURE_BRAIN_COUNCIL` | Không |

M0 làm sau M1–M2 vì dùng sổ phương pháp và bộ đọc trang.

## Thành viên và kiểm định

| Phương pháp | Loại | Nguồn nhận định | Kiểm định |
| --- | --- | --- | --- |
| Price Action | A | engine `pa-book-2` (vendor/priceAction.mjs) | PA-VOL-r1: không đạt |
| Wyckoff | A | Cycle3D | WY-r1: không đạt |
| Elliott | B | Cycle3D | EW-r1: trượt cổng G3 |
| Weinstein | A | Cycle3D | chưa kiểm (MTF-v3 không đạt) |
| Chu kỳ thời gian | A | Cycle3D | chưa kiểm |
| Ichimoku | A | `ichimoku-std-1` (M6) | chưa kiểm, chưa đối chiếu trang sách |
| Kỷ luật và tâm lý | C | câu hỏi, chỉ hiện khi có đoạn sách đỡ | không áp dụng |

## Chống bịa trích dẫn

1. Câu trích lấy từ chữ gốc của trang trong thẻ `60-Tai-lieu` (mục `## Trang N`), không qua AI, không dùng thẻ nháp.
2. Câu trích phải là đoạn liền của đúng trang (chỉ bỏ khác biệt khoảng trắng); số trang do mã lấy từ tiêu đề mục.
3. Mỗi phương pháp chỉ trích sách có tên khớp danh sách `books` của nó.
4. Phần AI (M4) không viết câu trích; nó chỉ trỏ tới số nguồn, và mỗi câu có số phải khớp nguồn (`verifier.js`).

## Vận hành

- Bật thử: `FEATURE_BRAIN_COUNCIL=1` (cần `FEATURE_CYCLE3D` để có Wyckoff / Elliott / Weinstein / chu kỳ). Phần AI để tắt.
- Thành viên Price Action cần tệp sinh tự động: `cd global-quanta && npm run bundle:price-action`, commit `backend/src/market/vendor/priceAction.mjs`. Thiếu tệp thì thành viên này vắng mặt, phần còn lại vẫn chạy.
- Kiểm kê kho sách một lần, chỉ đọc: `node backend/scripts/council-inventory.mjs --dir /data/brain` trong Railway.
- Route: `GET /api/brain/council?ticker=HPG` (chủ dự án), `GET /api/brain/council/status`, `POST /api/brain/council/run`.
- Công cụ bậc D: `method_council`. Luật hộp thư: "Hội đồng đổi nhận định", 16:20 ngày giao dịch, mã ★ + Elite HL (tối đa 20), báo khi ≥ 2 phương pháp đổi trạng thái hoặc có mâu thuẫn mới, tối đa 10 sự kiện / ngày.
- Tắt cờ: route 404, không công cụ, không chạy, hành vi y như main.
- Thư viện setup (T-206, `docs/than-den/13_THU_VIEN_SETUP.md`): mỗi setup mang `methodId` của sổ này; test giữ nhãn kiểm định của setup khớp phương pháp.
