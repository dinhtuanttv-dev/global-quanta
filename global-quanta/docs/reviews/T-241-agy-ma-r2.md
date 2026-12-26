<!-- T-241 · Antigravity (agy) · 2026-12-26 · ý kiến cố vấn, chưa phải sự thật -->

### 1. Chẩn đoán vì sao ghép cặp trượt & lỗi mã/thiết kế

Nguyên nhân cốt lõi trượt ghép cặp là **vi phạm vùng hỗ trợ chung (positivity)** cộng **chồng lấp cơ học**: điều kiện đối chứng đòi nằm ngoài `±1·ATR` của *mọi* đường trong vùng khiến tập `free` mất hầu hết mã gần cụm ngắn `8–21`, chỉ giữ mã đang lệch xu hướng mạnh (`r5` lệch 1,02 SD, loại 75%). Ở các vùng dài hơn (`34–220`), mã vừa rơi từ trên `MA+1·ATR` chạm `MA+0,25·ATR` tất yếu có `r5`/`r60` âm hơn và độ sâu lớn hơn mã lơ lửng xa đường nên vẫn trượt `SMD ≤ 0,1`.

| Vấn đề | Mức độ | File:dòng | Đề xuất |
|---|---|---|---|
| Thiếu positivity khi loại mọi mã trong `±1·ATR` của cả 10 đường `8–21` | Cao | `global-quanta/backend/src/market/structure/maR1.js:88` | Bỏ điều kiện cứng `free`; chuyển sang hồi quy trong ngày + kiểm độ chồng lấp propensity score (Mục 2). |
| Điều kiện hoá sau chạm (*over-conditioning*) khi ghép `clv`, `r1[t]` | Cao | `global-quanta/backend/src/market/structure/maR1.js:103-113` | `clv`/`r1[t]` chứa phản ứng rút chân phiên `t`; bỏ khỏi kiểm soát chính, chỉ dùng biến đến `t−1` + nhịp giảm trước chạm. |
| Bootstrap phép phụ khối lượng dùng `share` toàn mẫu cố định | Cao | `global-quanta/backend/scripts/ma-r1-validate.mjs:154-161` | Khi tỷ lệ `dry/big` đổi theo tuần, `mean(signed)` trong mẫu lặp ≠ `md−mb`. Lấy lại tổng/đếm từng nhóm theo tuần rồi tính hiệu mỗi lần lặp. |
| `shiftOf` dịch chung một `δ` cho mọi đường và nhảy bậc theo quý | Trung bình | `global-quanta/backend/src/market/structure/maR1.js:67-72,79` | Nhảy bậc đầu quý sinh sự kiện nạp/chạm giả (tỷ lệ thực chưa chắc). Đổi sang dịch cố định cả kỳ hoặc dịch trượt mượt. |
| Lệch mức ý nghĩa giữa `ci` (95%, một phía 2,5%) và `holm` (α = 0,05) | Trung bình | `global-quanta/backend/src/market/structure/maR1.js:198-199`; `global-quanta/backend/scripts/ma-r1-validate.mjs:142` | Đồng bộ KTC một phía theo Holm hoặc dùng bootstrap tâm hoá với `p = (count+1)/(boot+1)`. |
| Khoảng cách Euclid đều trọng số trên các biến tương quan cao (`r1`, `depth`, `clv`) + caliper cứng | Trung bình | `global-quanta/backend/src/market/structure/maR1.js:128-130` | Thay bằng hồi quy có kiểm soát phi tuyến (spline/bins) hoặc Mahalanobis/entropy balancing. |
| Kẹt sàn vượt `devEnd` trả `null` làm rớt nhẹ sự kiện xấu cuối DEV | Thấp | `global-quanta/backend/src/market/structure/maR1.js:147,151` | Đóng vị thế tại giá đóng cửa cuối hoặc trừ biên `hold + maxDelay` khỏi ngày sự kiện cuối. |
| `extras` trộn `atr[t]` (`hit`) với `atr[t−1]` (`reclaim`); gắn cứng `t+4` | Thấp | `global-quanta/backend/src/market/structure/maR1.js:164-165` | Đồng nhất mốc ATR; tham số hoá mốc thanh toán `T+3`/`T+2` (29/08/2022) trước khi chạy OOS. |
| Script thiếu SPA/Romano–Wolf 26 đường như prereg mô tả; mốc 2015 chỉ nửa năm | Thấp | `global-quanta/backend/src/market/structure/MA-r1-prereg.md:56,70`; `global-quanta/backend/scripts/ma-r1-validate.mjs:118-136` | Ghi rõ đây là bước bổ sung khi có vùng ĐẠT; chuẩn hoá cách đếm năm 2015 (chưa chắc văn bản sở cho mốc 12/09/2016, 29/08/2022). |

---

### 2. So sánh giải pháp, lựa chọn đăng ký trước & phản biện MA-r2

- **PA A — MA-r2 gốc (OLS trong từng ngày + đường dịch phải):** Không phải vứt 75% mẫu, nhưng còn 3 nhược điểm: (i) OLS tuyến tính dễ ngoại suy nơi `r5` lệch mạnh; (ii) giữ `clv`/`r1[t]` sẽ triệt phản ứng trong phiên chạm; (iii) dịch phải ngắn giữ được biên phân phối nhưng có thể còn tương quan tự hồi quy với giá.
- **PA B — Entropy Balancing trên lưới mức giá giả:** Cân bằng mô-men chính xác 0, nhưng nhạy trọng số cực đoan khi thiếu positivity ở `8–21`.
- **PA C (Đề xuất CHỌN) — MA-r2 nâng cấp (Fama–MacBeth theo ngày có spline + đối chứng đường giả cố định toàn kỳ):**
  - **Công thức:** Mỗi ngày `t` đủ điều kiện (`≥ 3` sự kiện chạm), ước lượng:
    $$y_{i,t}=\alpha_t+\beta_z T^{\text{real}}_{i,t}+\gamma_z T^{\text{fake}}_{i,t}+f(X_{i,t})+\varepsilon_{i,t}$$
    với $y_{i,t}=(C_{t+10}/O_{t+1}-1)/ATR\%_t$ (và bản `%` thô); $T^{\text{real}}$ theo quy tắc `armed→touch` (khử trùng 10 phiên); $T^{\text{fake}}$ dùng đường giả nhân hệ số cố định `exp(±u)` (cố định cả giai đoạn theo mã/đường, không nhảy quý); $f(X)$ dùng bins/spline 3 bậc cho `r5_pre`, `r20_pre`, `r60_pre`, `ATR%`, `logValue` (bỏ `clv[t]`).
  - **Đơn vị & sai số chuẩn:** Trung bình chuỗi $\hat\beta_{z,t}$ có trọng số $n_t$; sai số chuẩn **Newey–West** (độ trễ `L = 10` phiên cho chồng lấn) kiểm chéo bằng stationary bootstrap tuần (khối 4 tuần, seed 7).
  - **Đa phép thử:** Holm trên 4 vùng ($\alpha=0,05$, một phía); chọn 1 đường trong vùng đạt bằng Romano–Wolf trên hiệu $(\hat\beta_\ell-\bar\beta_{\text{vùng}})$.
  - **Tiêu chí ĐẠT (6):** (1) $\hat\beta_z>0$, KTC 95% một phía $>0$, $p_{\text{Holm}}\le0,05$; (2) hiệu ứng `% ≥ +0,5%`; (3) $\hat\beta_z-\hat\gamma_z>0$ và KTC của $\hat\gamma_z$ chứa 0; (4) lợi suất sự kiện − TB tập đủ điều kiện − phí 0,6% $>0$ (KTC $>0$); (5) cùng dấu 2015–2017 và 2018–2020, dương ≥ 4/6 năm (nên trọng số theo số mẫu năm 2015); (6) $n\ge800$, ≥ 150 ngày, ≥ 50 mã.
  - **Cổng kiểm hợp lệ KHÔNG nhìn kết quả:** (a) Chỉ nhìn `X, T`: $\text{VIF}(T^{\text{real}})\le2,5$, ≥ 85% sự kiện có propensity score trong `[0,05; 0,95]`, `|SMD| ≤ 0,1` sau residualize; (b) `T^{fake}` có phân phối `X` gần `T^{real}` (`|SMD| ≤ 0,15`) và trùng ngày chạm ≤ 15%; (c) Chạy mù **chỉ trên `T^{fake}`** (ẩn `T^{real}`): nếu $|t(\hat\gamma)|>2$ ⇒ dừng, `f(X)` chưa khử hết mean-reversion.

---

### 3. Bốn vùng đường & cách chọn độ dài không chọn may

**Giữ nguyên 4 vùng** để không tăng bậc tự do sau khi đã thấy kiểm ghép cặp trượt: `8–21` (4.718), `34–65` (3.153), `89–150` (2.283), `180–220` (1.510) đều vượt `n ≥ 800`. Không bỏ `180–220` vì `200` là mốc tâm lý quan trọng, nhưng ghi nhận MDE ước tính ~0,9–1,2% (công suất thấp). Tách EMA/SMA chỉ làm lát mô tả.

**Chọn 1 độ dài không chọn may:** Chỉ xét khi vùng của nó đã ĐẠT; so hiệu độ dài $\ell$ trừ trung bình vùng (hoặc `200` vs `{180,220}`) bằng **Romano–Wolf** chung bootstrap tuần, kèm đồng dấu 2015–2017 & 2018–2020. Không độ dài nào vượt hàng xóm ⇒ giữ kết luận mức **vùng** (hiển thị mốc quy ước `20/50/100/200` nhưng không tuyên bố "tốt hơn").

---

### 4. Tối đa 5 ý nâng hiệu suất & độ chính xác

1. **Thoát lệnh bám MA (trailing exit):** *Cơ chế:* giữ đuôi lãi xu hướng VN vốn thiên về đà (khớp bằng chứng cũ: cờ Quá đà `+0,79%`, giai đoạn B `−0,96%`, xem `MTF-v2-prereg.md`). *Bác bỏ:* trên cùng điểm vào, không hơn dừng `2·ATR`/thời gian sau phí. *Overfit:* Trung bình.
2. **Lọc độ dốc `slope > 0`:** *Cơ chế:* tách nhịp chỉnh trong xu hướng tăng khỏi bắt dao rơi. *Bác bỏ:* nhóm dốc lên − dốc xuống ≤ 0 (đã kiểm soát `r60`). *Overfit:* Thấp–Trung bình.
3. **Đếm lần chạm tích luỹ (`touchNo`):** *Cơ chế:* chạm đầu sau nền giữ cầu tốt hơn chạm lặp 3+. *Bác bỏ:* độ dốc lợi suất theo `touchNo` ≥ 0. *Overfit:* Thấp.
4. **Cạn khối lượng + đóng cửa giữ trên MA:** *Cơ chế:* giảm bẫy thủng ngay khi T+ chưa về. *Bác bỏ:* lợi suất ròng (tính cả cơ hội tiền mặt) không hơn nhóm không lọc. *Overfit:* Trung bình.
5. **Điều kiện ổn định `VNINDEX`:** *Cơ chế:* tránh tương quan sập đồng loạt ở mở cửa `t+1`. *Bác bỏ:* danh mục lịch không hơn baseline cùng mức phơi nhiễm tiền mặt. *Overfit:* Cao (ít đợt gấu độc lập 2015–2020).

---

### 5. Điều KHÔNG thể hứa

Không thể hứa sẽ tìm được đường EMA/SMA tốt nhất, lợi suất dương hay xác suất cao trước khi chạy dữ liệu. Giai đoạn 2013–2020 đã là trong mẫu của MTF v3 và 2021–2026 đã bị nhìn trước đó (`MTF-v3-prereg.md`), nên mọi kết quả lịch sử chỉ là ứng viên; **sổ ghi tiến** mới là bằng chứng sạch. Các quy chế `12/09/2016`, `29/08/2022` chưa đối chiếu văn bản gốc và khớp mở cửa `t+1` chưa phản ánh đủ trượt giá thanh khoản thực.
