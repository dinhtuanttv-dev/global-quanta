// Công tắc tính năng của Gateway (đọc một lần lúc khởi động từ biến môi trường của Railway).
// Gộp mã vào nhánh chính không đổi hệ đang chạy:
//   FEATURE_CONG0      Cổng 0 v0.4 ĐÃ chạy trên main từ #537/#538 (12/12/2026) -> mặc định BẬT, là công tắc tắt khẩn cấp.
//                      Chỉ "0/false/off/no" mới tắt: job scanCong0 không đăng ký, route /api/market/cong0-* trả 404, giao diện ẩn Phần 1 và cột "Pha v0.4".
//   FEATURE_CYCLE3D=1  bật lớp pha thống nhất cycle3d v1.3 (job gộp scanPhaseStack, route /api/market/cycle3d-*). Mặc định TẮT.
//                      Bật cycle3d thì job gộp tính luôn Cổng 0 trong cùng vòng quét (Cổng 0 chỉ tính một lần mỗi mã).
//   FEATURE_JOURNAL=1  bật tab Nhật ký giao dịch (J1–J9, 13/12/2026): route /api/elite/journal/* và tab con "Nhật ký" thay "Rủi ro danh mục".
//                      Mặc định TẮT: route trả 404, giao diện giữ tab "Rủi ro danh mục" như main. Cần thêm JOURNAL_KEK (xem docs/journal/README.md).
//   FEATURE_CYCLE3D_PHA=1  (cần FEATURE_CYCLE3D bật) chi tiết một mã gửi thêm LỚP CẤU TRÚC (lõi v1.2: 11 pha con, vùng củng cố, kịch bản,
//                      trục Y cấu trúc / Z động lượng, RS so VN-Index) và nạp 5 năm nến cho chi tiết. Mặc định TẮT: chi tiết y như main.
//   FEATURE_IHS=1      bật bộ lọc Vai đầu vai ngược (IH3, 16/12/2026, docs/ihs): job scanStrategies quét thêm "ihs" (KV strategies:ihs),
//                      route /api/market/strategies/ihs. Mặc định TẮT: route 404, danh sách bộ lọc + mọi kết quả khác y như main.
//   FEATURE_GENIE_CHAT_V2=1  AI Thần đèn hội thoại (A1, 16/12/2026, docs/than-den/07): /api/genie/ask gửi thêm thẻ dữ liệu `cards`, sân khấu
//                      có lịch sử hội thoại. Mặc định TẮT: /ask và sân khấu y như main.
//   FEATURE_GENIE_VOICE=1    nút micro hỏi bằng giọng nói (A4). Chỉ có tác dụng khi FEATURE_GENIE_CHAT_V2 bật. Mặc định TẮT.
//   FEATURE_GENIE_TTS=1      giọng đọc Thần đèn bằng Google Cloud TTS Chirp 3: HD (T-198): POST /api/genie/tts (cần GOOGLE_TTS_API_KEY,
//                      trần ký tự/tháng GENIE_TTS_MONTH_CHARS mặc định 900.000 < 1 triệu miễn phí). Mặc định TẮT: route 404, giọng trình duyệt như main.
//   FEATURE_STOCK_GROUPS=1   Nhóm cổ phiếu NG-v1 (17/12/2026, docs/nhom-co-phieu): job buildStockGroups 16:05, route /api/market/groups,
//                      tab con "Nhóm cổ phiếu" trong tab Ngành, sổ ghi tiến NG-r1. Mặc định TẮT: không job, route 404, giao diện y như main.
//   FEATURE_IMPACT_V2=1      Vĩ mô › Tác động ngành & cổ phiếu v2 (17/12/2026, docs/vi-mo-tac-dong): không gian làm việc gộp
//                      (ô tìm chung, thanh trạng thái, bằng chứng theo lớp). Chỉ giao diện. Mặc định TẮT: tab con y như main.
//   FEATURE_WATCHLIST_PULSE=1 Số nền cho ngôi sao phát sáng của Danh mục (C3, 17/12/2026): job buildWatchlistCurves 16:25 dựng F(m) theo sàn,
//                      route /api/market/watchlist/baseline (KL TB20, ATR14%, F(m)). Mặc định TẮT: không job, route 404, Gateway y như main.
//   FEATURE_STREAM_SESSION=1 (T-042 L2, 18/12/2026): SSE một phiên lâu dài (POST đổi mã, không mở lại kết nối), mã bị bỏ giữ upstream 60 s,
//                      gom khớp lại shard 250 ms, snapshot không bị bỏ khi đang poll, watchdog shard SSI 25 s. Tắt: y như main.
//   FEATURE_PRING_INSIGHT=1 Pring Insight PI-1 (T-049, 18/12/2026, docs/pring/t049): route /api/market/pring/insight/:symbol (chuỗi bối cảnh
//                      bẫy giảm / giằng co / bẫy tăng, dự báo mô hình kế tiếp PCF-1, đồng thuận bộ lọc, OB gần giá) + khối trong Smart Note.
//                      Mặc định TẮT: route 404, Smart Note và chart y như main.
//   FEATURE_PRING_LEDGER2=1 Sổ Pring PRL-v1 (T-047 L1/L2, docs/pring/t051): job 15:45 ghi KV pring:ev:<ngày> (một lần, chuỗi băm), job 16:50
//                      ghi pring:out:<ngày> khi đủ T+20; sao lưu tiền tố pring:ev:/pring:out:, sức khoẻ sổ. Tắt: không job, không KV.
//   FEATURE_PRING_REGISTRY=1 Registry challenger Pring (T-047 L4): route admin /api/market/pring/registry (e-process, e-LOND). Tắt: 404.
//   FEATURE_TA_FLOW_CENTER=1 Trung tâm Dòng tiền (T-053, docs/dong-tien): ngăn Dòng tiền tab Kỹ thuật đa tầng — chỉ frontend đọc cờ. Tắt: OrderFlowPanel như main.
//   FEATURE_TA_FLOW_STATE=1 Trạng thái dòng tiền FS-v1 (T-058, docs/dong-tien/03_DAC_TA_V2.md): /research/:symbol trả thêm flowSeries (≤ 20 dòng đã đọc sẵn).
//                      Tắt: route y như main.
//   FEATURE_INSIGHT_MAP=1 Bản đồ mức giá (T-066, docs/pring/insight-ban-do-gia-gpt.md): route Pring Insight trả thêm `map` (MapItemV1, dùng
//                      pringInsightV2). Tắt: không có trường `map`, phản hồi y như trước.
//   FEATURE_PRING_INSIGHT_V2=1 Pring Insight v2 (T-060, docs/reviews/T-059-pring-insight.md): route insight trả thêm `geometry` (hình mô hình
//                      đã xác nhận gần nhất + đang hình thành, vai trò tiếp diễn/đảo chiều, kịch bản giá) cho ngày và tuần; frontend vẽ lên chart.
//                      Cần FEATURE_PRING_INSIGHT. Tắt: route y như main.
//   FEATURE_FLOW_LEDGER=1 Sổ phiên đối soát (T-065, docs/dong-tien/04_SO_PHIEN.md): đồng hồ phiên theo sàn và ngày cho 4 engine dòng tiền,
//                      defs_version + bvc_delta trong market_flow_daily, method trong flowSeries, job tách pha + đối soát vào market_session_ledger.
//                      Cần migration 20261219000000 trước khi bật. Tắt: mọi phản hồi và mọi bảng y như main.
//   FEATURE_FLOW_PRESSURE=1 Áp lực dòng tiền + chu kỳ trong phiên (T-065 ĐĐ PR 1–5, 8): khung theo sàn, job lưu khung, route
//                      /api/market/flow-pressure/:symbol, làn Áp lực + hình chu kỳ + đồng hồ sổ lệnh ở bảng Dòng tiền. Cần FEATURE_FLOW_LEDGER.
//                      Mặc định TẮT: không job, route 404, giao diện y như main.
//   FEATURE_BOOK_RECORDER=1 Sổ lệnh tóm tắt theo phút (T-065 ĐĐ PR 6): StreamHub gom dư mua / dư bán 3 bước giá, mất cân bằng, số lần giá
//                      tốt nhất bị ăn hết, hàng chờ trần / sàn cho mã đang có tick (≤ BOOK_RECORDER_MAX_SYMBOLS = 50), ghi market_book_minutes
//                      mỗi 5 phút, dọn sau RESEARCH_TICK_KEEP_DAYS; route /api/market/book-minutes/:symbol. Tắt: không gom, không ghi, route 404.
//   FEATURE_FLOW_BAND=1 Dải sai số 80% cho tỷ lệ chủ động BVC (T-065 ĐĐ PR 9): ghi độ phủ tick của phiên (cột tick_coverage), job 21:50
//                      hiệu chuẩn sai số BVC − Lee–Ready trên phiên phủ tick ≥ 90%, kiểm walk-forward; làn Áp lực vẽ dải hoặc ghi "chưa hiệu
//                      chuẩn". Cần FEATURE_FLOW_LEDGER + FEATURE_FLOW_PRESSURE và migration 20261219000400. Tắt: y như main.
//   FEATURE_TIME_CENTER=1 Trung tâm Thời gian (T-075): tab dock "Thời gian" thay "Backtest" ở Phân tích kỹ thuật; tính ở trình duyệt, không route mới. Tắt: giữ Backtest y như main.
//   FEATURE_TIME_CENTER_V2=1 Bản nâng cấp Trung tâm Thời gian (T-090): lịch sử dài, câu trả lời, KTC mùa vụ, lịch + ICS, so VN-Index, 3D mới. Chỉ có tác dụng khi FEATURE_TIME_CENTER=1. Tắt: y như bản T-075.
//   FEATURE_STREAM_BATCH=1 (T-042 L4): luồng phiên có batch=1 -> gom quote 100 ms thành `quotes` [..], chỉ trường đổi, backpressure. Tắt: như main.
//   FEATURE_DIV_NORMALIZE=1 Chuẩn hoá cổ tức tab Cơ bản (T-084, bản rà soát 17/12/2026): lợi suất / chi trả của Bộ lọc theo cổ tức của niên độ
//                      gần nhất (không cộng hai đợt của hai niên độ khi GDKHQ trôi), lịch sử cổ tức/CP quy về số CP hiện tại sau chia cổ phiếu /
//                      thưởng, khử bản ghi trùng (cùng GDKHQ + số tiền) ở Bộ lọc và Săn cổ tức. Mặc định TẮT: mọi số y như main.
//   FEATURE_DIV_YIELD_V3=1 Cổ tức DS-v3 (T-276): lợi suất, chi trả, cờ bẫy theo tiền 12 tháng quy về số CP hiện tại (cùng ngày cũng tính);
//                      niên độ N−1 chỉ nhận từ 01/10 năm N; khử trùng theo GDKHQ + tiền + niên độ + kỳ. Thay FEATURE_DIV_NORMALIZE ở Bộ lọc
//                      (không đổi Săn cổ tức TO-r1). Mặc định TẮT: mọi số y như main.
//   FEATURE_DIV_QUALITY_V2=1 Độ bền cổ tức DQ-v2 (T-280): "≥ 5 niên độ liên tục" và "không cắt cổ tức" theo tiền trả cổ đông công ty mẹ (sự kiện),
//                      không theo mã 33600 hợp nhất; dự báo Lintner cộng hệ số chặn. Không đổi FM-v1, TO-r1. Mặc định TẮT: mọi số y như main.
//   FEATURE_FUND_FIX=1 Chỉ số cơ bản của Bộ lọc tab Cơ bản (T-085, bản rà soát 17/12/2026): ROE và P/B trên VCSH của cổ đông công ty mẹ
//                      (trừ lợi ích cổ đông không kiểm soát), gửi trạng thái tăng trưởng (lãi -> lỗ thay vì "chưa có", bật cờ rủi ro).
//                      Mặc định TẮT: Bộ lọc y như main. KQKD chỉ thêm trường (roeParent, equityParent, fOf), không đổi công thức có sẵn.
//   Bộ não Obsidian (T-076..T-081, 20/12/2026, docs/than-den/05_BO_NAO_DU_AN.md). Mỗi công tắc mặc định TẮT; tắt = y như main.
//   FEATURE_BRAIN_STATE_V2=1 Tệp trạng thái _state/*.json được tới 8 MB (ghi chú .md vẫn 256 KB) để tác nhân Ghi chép / Đồng bộ
//                      không gãy khi lịch sử mã lớn dần; /api/brain/status thêm kích thước tệp trạng thái.
//   FEATURE_BRAIN_ALERTS=1  GET /api/brain/health (200 / 503) + mục health trong status: đồng bộ tắt / lỗi ≥ 3 lần / chưa đẩy > 24 giờ,
//                      kho không volume, lượt ghi chép lỗi, tệp trạng thái ≥ 75% trần. Workflow uptime đọc route này mỗi giờ.
//   FEATURE_BRAIN_PRIVATE=1 /api/brain/note và /list cần đăng nhập; 70-Hoi-dap không bao giờ đọc được qua API.
//   FEATURE_BRAIN_ROOM=1    Ghi chép ghi 50-Phong-hop (bản phân tích vòng nền của Phòng họp AI) và 40-So/ARL-v1 (sổ phán quyết).
//   FEATURE_BRAIN_INDEX=1   Thủ thư cập nhật chỉ mục theo từng ghi chú đổi, dựng sẵn sau lượt Ghi chép; đếm câu tìm trả thiếu.
//   FEATURE_BRAIN_TOOL=1    Công cụ chỉ đọc brain_search cho các agent Phòng họp AI (loại 70-Hoi-dap).
//   FEATURE_BRAIN_SCHEMA=1  Giao diện: bản xuất Obsidian dùng tên nút ngành và khoá frontmatter chung với kho Gateway, thư mục mặc định
//                      ngoài Global Quanta/ (thư mục đồng bộ một chiều, R23).
//   FEATURE_MTF3_SPACE_3D=1 Bảng mô phỏng cấu trúc MTF ba chế độ (T-092). Chỉ giao diện, mặc định tắt.
//   FEATURE_MTF_BASE_MAP=1 T-238 (docs/mtf-nen-gia): lớp "Nền giá" riêng trên chart (menu Lớp, tab dock), bật cùng Cấu trúc MTF được — MÔ TẢ, chưa kiểm định; tính trên trình duyệt, 0 route mới. Tắt: y như main.
//   FEATURE_MTF3_PANEL_V2=1 Bảng Cấu trúc MTF v2 (T-093): khung chuẩn hoá theo Trung tâm Thời gian, câu trả lời, đối chiếu sách Minervini, bối cảnh thị trường VN. Độc lập với mtf3Space3d. Tắt: bảng cũ y như main.
//   FEATURE_ELLIOTT_PANEL_V2=1 Bảng Elliott Pro hai chế độ (T-095): "Elliott Pro v3 beta" (gốc) / "Elliott Pro v4", khung giao diện chuẩn hoá theo bảng Thời gian. Độc lập với các cờ khác. Tắt: bảng Elliott Pro cũ y như main.
//   FEATURE_WYCKOFF_PANEL_V2=1 Bảng "Wyckoff" (T-098): gộp Wyckoff Cycle v2 + Wyckoff Pro trong khung chuẩn hoá theo bảng Thời gian, gỡ khối SMC · VSA khỏi tab, bỏ khối Wyckoff Pro khỏi Smart Note. Chỉ giao diện, mặc định tắt.
//   FEATURE_BRAIN_DOCS=1    Tải tài liệu lên bộ não (T-099): PDF có chữ, CSV, Excel .xlsx (T-100) → thẻ 60-Tai-lieu; bản gốc trên volume
//                      (BRAIN_FILES_DIR hoặc RAILWAY_VOLUME_MOUNT_PATH/brain-files). Chỉ tài khoản trong BRAIN_DOCS_OWNERS được tải lên / xoá.
//   FEATURE_TA_TOOLBAR_V2=1 Chart Pro C5a (T-146): thanh trên gọn — 3 chỉ số gộp 1 nút, bỏ nút Cấu trúc MTF (vào menu Lớp & pane), dải KPI phiên gộp 1 nút. Chỉ frontend.
//   FEATURE_TA_PANE_TOOLS=1 Chart Pro C3 (T-145): nút ↑ ↓ ⤢ — trên tiêu đề pane (đổi thứ tự, phóng to, thu gọn). Chỉ frontend đọc cờ; bố cục lưu paneOrder / paneCollapsed.
//   FEATURE_TA_INDICATOR_STYLE=1 Chart Pro C1 (T-143, docs/ta-chart-pro): tab Kiểu dáng trong hộp Chỉ báo (màu, độ dày, nét, hiện / ẩn từng đường).
//                      Chỉ frontend đọc cờ; tắt = chart y như main. Bố cục lưu thêm plotStyles (luôn nhận, vô hại khi cờ tắt).
//   FEATURE_FLOW_CENTER_V3=1 Trung tâm Dòng tiền v3 (T-102): khung A-G theo bảng Thời gian, 6 câu trả lời, bề mặt 3D biến động thực hiện / khối lượng theo giá. Chỉ hiệu lực khi FEATURE_TA_FLOW_CENTER=1. Chỉ giao diện, mặc định tắt.
//   FEATURE_BRAIN_ASSIST=1  Bậc D của AI Thần đèn (T-103) cho tài khoản trong BRAIN_DOCS_OWNERS: vòng công cụ Gemini trước, Claude khi lỗi
//                      (BRAIN_ASSIST_PROVIDERS=gemini,claude), đọc mọi công cụ tab + brain_search / note_read; ngân sách BRAIN_ASSIST_DAILY (60).
//                      BRAIN_GEMINI_PAID=1 mới cho Gemini đọc nguồn riêng (60-Tai-lieu, 80-Thu-hoach, 85-Kien-thuc). Tắt: /api/genie/ask y như main.
//   FEATURE_BRAIN_SCHOLAR=1 Người học (T-105): sau mỗi lần tải tài liệu, rút thẻ kiến thức có trang vào 85-Kien-thuc/_cho-duyet/ (chờ chủ duyệt),
//                      sinh câu hỏi kiểm tra; /api/brain/knowledge (chỉ BRAIN_DOCS_OWNERS). Ngân sách BRAIN_SCHOLAR_DAILY (2 tài liệu / ngày).
//   FEATURE_BRAIN_ASSIST_TABS=1 (T-107, cần FEATURE_BRAIN_ASSIST): bậc D có thêm market_overview / ta_summary / fund_ticker / fund_season
//                      (đọc tab Tổng quan, Kỹ thuật, Cơ bản). Tắt: bậc D y như trước.
//   FEATURE_BRAIN_ASSIST_JOURNAL=1 (T-108, cần FEATURE_BRAIN_ASSIST + FEATURE_JOURNAL): bậc D đọc Nhật ký của chính người hỏi qua
//                      journal_positions / journal_stats / journal_trades, CHỈ khi câu hỏi kèm mã mở khoá Nhật ký và model được đọc nội dung riêng.
//   FEATURE_BRAIN_HARVEST=1 (T-109, cần FEATURE_BRAIN_ASSIST): nút "Lưu vào Thu hoạch" dưới câu trả lời bậc D → 80-Thu-hoach/ (POST /api/brain/harvest/save,
//                      chỉ chủ dự án, chỉ người đã hỏi; câu có nguồn Nhật ký không lưu).
//   FEATURE_BRAIN_FEEDBACK=1 (T-110, cần FEATURE_BRAIN_ASSIST): nút Đúng / Sai dưới câu bậc D → _state/assist-feedback.json (không đồng bộ),
//                      GET /api/brain/feedback/export xuất dòng cho bộ đánh giá. Chỉ chủ dự án.
//   FEATURE_BRAIN_SEMANTIC=1 (T-113, cần FEATURE_BRAIN_ASSIST): brain_search của bậc D gộp thêm tìm theo nghĩa (vector) cho tài liệu,
//                      thẻ kiến thức, Thu hoạch. Nhà cung cấp BRAIN_EMBED_PROVIDER=local|gemini (gemini cần BRAIN_GEMINI_PAID=1); trống = tắt.
//   FEATURE_QUANT_RISK=1 Mô hình rủi ro RISK-r1 (Kế hoạch 0 đồng G3, docs/quant-models): sau Top 20 (16:10) dự báo biến động 20 phiên và xác suất
//                      sụt ≥ 10% cho universe trên chuỗi giá đã nạp, huấn luyện lại tối đa mỗi 7 ngày, sổ tiến trên volume (KV local:quant:risk:*);
//                      route /api/market/quant/risk/:ticker, /api/market/quant/model-card; công cụ risk_forecast / model_card cho bậc D (cần
//                      FEATURE_BRAIN_ASSIST). Nhãn "Mô tả, chưa kiểm định" tới khi OOS + sổ tiến đạt. Tắt: không tính, route 404, không công cụ.
//   FEATURE_QUANT_ANOMALY=1 Phát hiện bất thường ANOM-r1 (Kế hoạch 0 đồng G2/G3): sau Top 20 chấm z-score bền 4 thước đo cho universe, sổ tiến
//                      KV local:quant:anom:*; route /api/market/quant/anomaly; công cụ anomaly_today cho bậc D. Tắt: không tính, route 404.
//   FEATURE_QUANT_RANK=1 Xếp hạng mã RANK-r1 (Kế hoạch 0 đồng G4): sổ tiến danh mục 20 mã mỗi 20 phiên với hệ số đóng băng từ rankModel.js
//                      (huấn luyện trên PC), KV local:quant:rank:*; route /api/market/quant/rank. Không vào Điểm Elite. Tắt: không tính, route 404.
//   FEATURE_BRAIN_COUNCIL=1 Hội đồng phương pháp (T-202, docs/than-den/11_HOI_DONG_PHUONG_PHAP.md): mỗi phương pháp trong sách đã tải (Price Action,
//                      Wyckoff, Elliott, Weinstein, chu kỳ, Ichimoku) nhận định một mã bằng mã, kèm câu trích nguyên văn từ trang sách gốc (60-Tai-lieu)
//                      và kết quả kiểm định; đếm theo khung, mâu thuẫn, không điểm tổng. Route /api/brain/council, công cụ method_council cho bậc D,
//                      luật hộp thư "Hội đồng đổi nhận định" 16:20 ngày giao dịch. Không gọi AI. Tắt: route 404, không công cụ, không chạy.
//   FEATURE_BRAIN_COUNCIL_AI=1 (T-203, cần FEATURE_BRAIN_COUNCIL): đoạn "Có lợi / Có hại" cho bảng Hội đồng — một lượt Gemini / bảng, không vòng công cụ;
//                      ý không trỏ được nguồn, số lệch (kể cả số nhỏ, sai dấu) hay tự viết câu trích bị bỏ; luôn có ý "Có hại" từ kiểm định.
//                      Chỉ chạy khi BRAIN_GEMINI_PAID=1; trần BRAIN_COUNCIL_AI_DAILY (mặc định 8, tối đa 10) lượt / ngày. Tắt: bảng chỉ có phần do mã viết.
//   FEATURE_TA_SETUP_LIBRARY=1 Thư viện setup đợt 1 (T-206, docs/than-den/13_THU_VIEN_SETUP.md): Nhật ký tín hiệu (tab Phân tích kỹ thuật) thêm mục
//                      "Thư viện setup" — 28 setup theo sách (9 Price Action pa-book-2, 14 VSA Uneeb, 3 nến Nhật Tudela, 2 hộp Darvas; T-207), mỗi dòng có trích sách và nhãn
//                      kiểm định của đúng chiều; mặc định chỉ hiện setup đã kiểm. Tính ở trình duyệt, không route mới, không AI. Tắt: Nhật ký y như main.
//   FEATURE_GENIE_FLIGHT=1 Đường bay Thần đèn (T-222, docs/than-den/14_DUONG_BAY.md): bấm đèn nổi thì Thần đèn bay ra, bảng kết từ hạt sáng; bấm lại
//                      (hoặc X, Esc, phím G) thì bảng tan thành hạt và cùng Thần đèn bay về đèn. Chỉ là giao diện, không route mới. Tắt: đèn và bảng y như main.
//   FEATURE_GENIE_FIGURE=1 Thần đèn nhân vật (T-229, docs/than-den/15_THAN_DEN_NHAN_VAT.md): trong bảng, đám mây hạt thân được thay bằng Thần đèn
//                      của đường bay (có tay, mặt, dáng theo trạng thái). Chỉ là giao diện, không route mới, độc lập genieFlight. Tắt: bảng y như main.
//   FEATURE_ELLIOTT_MAP=1 Elliott Pro v5 "Bản đồ cấu trúc sóng" (T-221, T-225, T-226, docs/elliott-pro-v5): route /elliott/map/* (bands, engine, summary,
//                      library theo tài khoản) + job elliottV5Ledger 16:25 (thư viện cách đếm engine, sổ kịch bản ew-scn-v5, sổ dải ew-proj-1; MÔ TẢ).
//                      Tắt: route trả 404, không job, không bảng mới, giao diện y như main.
// Đổi giá trị rồi khởi động lại. Dữ liệu cũ trên đĩa / KV không bị xoá.
//   FEATURE_PSV2=1 Pattern Scanner v2 tinh chỉnh T-230 (docs/pring/t230): sửa lỗi nhận dạng Pring sau backtest 2014–2021 (phá vỡ sau đỉnh
//                      tam giác/nêm, đáy/đỉnh tròn ổn định, trạng thái cuối, hướng mô hình hai chiều, thủng biên đối diện, chữ nhật, đôi/ba,
//                      bỏ cờ đuôi nheo khung ngày) + cảnh báo nêm kênh / ngược xu hướng chính. PSV2_FIXES=danh sách con (mặc định đủ bộ).
//                      Động cơ ghi phiên bản "pring/P5" khi bật. Mặc định TẮT: mọi kết quả nhận dạng y như main ("pring/P4").
//   FEATURE_PSV2_EW=1 T-231 (docs/pring/t231): mô hình Pattern Scanner trên chart / Smart Note thay nhãn Đỉnh/Đáy bằng đếm sóng Elliott
//   FEATURE_SN_V3=1 T-233 (docs/smartnote-t233): Smart Note chỉ chuyên sâu mô hình — gom mô hình chồng nhau (R2), xếp hạng Độ chuẩn hình (R3). Tắt: y như main.
//   FEATURE_SN_PIN=1 SN-PIN: ghim 1 mô hình Smart Note / mã lên chart, lưu theo tài khoản (/note-pins). Tắt: y như main.
//   FEATURE_TA_BRIEF_AUTOLOAD=1 T-235 PR 3: Bản tin nạp lười /structure3, /scanner/:sym/volume?detail=summary, /research/:sym (debounce 500 ms, tái dùng khoá SWR). Cần FEATURE_TA_BRIEF.
//   FEATURE_TA_BRIEF=1 T-235 (docs/ta-brief-t235): bảng Tổng quan tab Kỹ thuật thành Bản tin tổng hợp (chỉ giao diện, 0 request mới). Từ PR 5 giao diện luôn dùng Bản tin; cờ này chỉ còn là điều kiện của FEATURE_TA_BRIEF_AUTOLOAD.
//                      (tam giác A-E, nêm 1-5, chữ nhật thử) khi khớp luật — MÔ TẢ, chỉ hiển thị; không đổi nhận dạng, sổ hay PATTERN_ENGINE.
//                      Mặc định TẮT: giao diện y như main.
//   FEATURE_TA_4H=1 T-255 (docs/ta-chart-moi): khung 4 giờ trên chart Kỹ thuật (2 nến / phiên: sáng 09:00, chiều 13:00) + route /ta-hours (nến giờ
//                      lịch sử dài, SSI, lưu trên Volume, tải nền từng mã khi có người mở). TA_HOURS_YEARS=1..3 (mặc định 2). Tắt: route 404, không khung 4 giờ.
//   FEATURE_TA_SEASON=1 T-253: chỉ báo Mùa vụ (5 năm / 10 năm) dưới chart Kỹ thuật, tính ở trình duyệt từ /elliott/history. MÔ TẢ. Tắt: y như main.
//   FEATURE_TIME_SEASON_CHECK=1 T-257: sổ kiểm mùa trong bảng Thời gian, khối E, cần FEATURE_TIME_CENTER_V2 (chấm lại vùng mùa vụ trên năm không dùng để chọn). Chỉ giao diện. MÔ TẢ. Tắt: y như main.
//   FEATURE_MTF_BASE_STEPS=1 T-258 (docs/mtf-nen-gia/thang-4-buoc.md): thang mua 4 bước + "Của bạn" trong bảng Nền giá, cần FEATURE_MTF_BASE_MAP. Job 15:47 thêm
//                      trường b4 vào bản tóm tắt cấu trúc và ghi sổ sự kiện steps-ledger (Railway Volume). MÔ TẢ. Tắt: y như main.
//   FEATURE_TA_MULTI_TF=1 T-254: xem nhiều khung thời gian cùng lúc trên chart Kỹ thuật. Chỉ giao diện. Tắt: y như main.
//   FEATURE_TA_DRAW_V2=1 T-249: bộ thao tác vẽ mới + nét trắng sáng ở tâm trên chart Phân tích kỹ thuật (chỉ giao diện đọc cờ). Mặc định TẮT: công cụ vẽ y như main.
//                      Cần Gateway có T-248 (giữ kiểu dáng của hình) — cùng bản Gateway này.
//   FEATURE_MTF_BASE_BOARD=1 T-262: bố cục mới của bảng Nền giá (Sai khi đứng đầu, bản đồ bước, chia tiền), chỉ giao diện, cần FEATURE_MTF_BASE_STEPS. Mặc định TẮT.
//   FEATURE_MTF_BASE_LIFE=1 T-269: hạn sống của nền, vị trí trong nền, sổ đời nền, chỉ giao diện, cần FEATURE_MTF_BASE_BOARD. Mặc định TẮT.
//   FEATURE_MTF_BASE_EXIT=1 T-270: cuộc đua hai mốc sau phá vỡ, đồng hồ thoát lệnh T+2, chỉ giao diện, cần FEATURE_MTF_BASE_LIFE. Mặc định TẮT.
//   FEATURE_TIME_CORE_FIX=1 T-291: 6 lỗi lõi lịch trong bảng Thời gian (chuyển sàn, tạm ngừng, phiên bán được, KQKD quá hạn, lịch lễ dự kiến, ngày lệch nguồn). Mặc định TẮT.
//   FEATURE_TA_TIME_EVENTS=1 T-292 (docs/ta-thoi-diem-su-kien): chỉ báo Thời điểm và sự kiện dưới chart Kỹ thuật, chỉ giao diện. MÔ TẢ. Mặc định TẮT. Một trong hai cờ bật thì /corp-events/ticker/:t kèm kết quả đối chiếu nguồn (check).
//   FEATURE_TA_TIME_CONTEXT=1 T-293: thêm dải bối cảnh ngành (SZ-v1) và thẻ các đợt cổ tức trước vào chỉ báo trên, cần FEATURE_TA_TIME_EVENTS. Route /api/market/ticker-sector/:ticker. Không đổi trạng thái nào. Mặc định TẮT.
//   FEATURE_TA_TIME_ZONE=1 T-294: vùng giá THĂM DÒ theo bộ PZ (PZ-r2 KHÔNG ĐẠT), cần FEATURE_TA_TIME_EVENTS. Route /api/elite/price-zone/:ticker. Không đổi danh mục, lệnh mua hay bảng quyết định. Mặc định TẮT.
//   FEATURE_KQ_SEASON_TURN=1 T-272: bảng KQKD chỉ chuyển quý khi ít nhất 50% số mã đã nộp; mã đủ 4 quý dùng tăng trưởng LNST thật cả năm cho phiếu
//                              kq_nowcast của Elite HL (ngưỡng ±25% giữ nguyên) và tiến độ kế hoạch so với 100%. Mặc định TẮT.
//   FEATURE_SECTOR_ZONES=1 T-263 (docs/nganh-vung-gia): đường giá ngành có tô VÙNG MUA / VÙNG TRÁNH trong bảng chi tiết ngành (tab Ngành) + route
//                      /sectors/:code/zones; job 15:50 ghi thêm KV sectors:zones. MÔ TẢ. Tắt: route 404, không tính, không ghi, giao diện không hiện.
//   FEATURE_TA_TIME_SEASON=1 T-297 (docs/ta-thoi-diem-su-kien/02_MUA_VU.md): dải Ngành / Mùa vụ, thẻ từng năm và vạch nghỉ Tết của chỉ báo Thời điểm và sự kiện.
//   FEATURE_DILUTION_V2=1      T-302 (docs/ta-thoi-diem-su-kien/03_DUONG_MUA_PHA_LOANG.md mục 3): nối đợt phát hành với ngày cổ phiếu mới giao dịch theo bản 2, trả đủ các đợt cùng ngày. Đổi cả nhãn pha loãng ở tab Quyết định, Hồ sơ 360° và sổ PX-L; chart vẽ thanh trên làn "Quyền và tiền".
//   FEATURE_TA_TIME_ONCHART=1  T-306/T-307 (docs/ta-thoi-diem-su-kien/04_BO_BANG.md): bỏ bảng dưới chart của Thời điểm và sự kiện, thay bằng một câu và một thẻ trên chart. Chỉ giao diện. Mặc định TẮT: y như main.
//   FEATURE_ELLIOTT_V52=1 Elliott v5.2 (EW-52, cần elliottMap): Bản đồ và Nghiên cứu dùng bộ đếm ngữ pháp cứng v52 + quy tắc "hai phép đo = kế hoạch". Chỉ giao diện; sổ v5 trên Gateway vẫn dùng bộ cũ. MÔ TẢ, chưa kiểm định.
//   FEATURE_ELLIOTT_V53=1 Elliott v5.3 (EW-53, cần elliottV52): sóng Y không quá 161,8% W; bảng đối chiếu Fibonacci – kênh chỉ để đọc, không đổi hạng; kênh dựng trên log. Chỉ giao diện. Tắt = y như v5.2.
//   FEATURE_ELLIOTT_LEVELS=1 Elliott (EW-54, cần elliottV52): bảng mốc vô hiệu theo từng bậc sóng đang chạy. Chỉ giao diện, không đổi cách đếm hay thứ hạng. Tắt = chỉ có mốc của gốc.
//   FEATURE_ELLIOTT_OFFICIAL=1 Elliott (EW-55, cần elliottV53 và elliottPanelV2): v5.3 thành bản chính thức. Một bộ luật thống nhất; bảng, lớp biểu đồ, cảnh báo, Bản tin đọc cùng một cách đếm. Tắt = như trước.
//   FEATURE_ELLIOTT_STUDY=1 Elliott v5.1 (EW-51, cần elliottMap): thẻ Nghiên cứu v5.1, route /elliott/study/*, kho snapshot + sổ giả thuyết, job elliottStudy 16:45. MÔ TẢ, chưa kiểm định.
//   FEATURE_TA_TIME_SOURCES=1 T-314 (docs/ta-thoi-diem-su-kien/05_TOI_UU.md đợt C): Thời điểm và sự kiện — quyền mới chỉ CafeF có (ghi rõ một nguồn, không tính hạn mua), năm lượt hỏi nhẹ tin công bố mới từ VNDirect trong ngày, nhãn cảnh báo / kiểm soát / chưa đủ 6 tháng. Cần FEATURE_TA_TIME_REFINE. Lịch sự kiện, Cổ tức, Elite không dùng phần này. Mặc định TẮT: y như main.
//   FEATURE_TA_TIME_REFINE=1 T-312 (docs/ta-thoi-diem-su-kien/05_TOI_UU.md đợt A + B): Thời điểm và sự kiện — không báo bán khi giá có thể đã đổi gốc, câu ngắn điện thoại, % cổ tức, hạn mua cuối, lịch quyền tự hỏi lại. Cần FEATURE_TA_TIME_ONCHART. Chỉ giao diện. Mặc định TẮT: y như main.
//   FEATURE_HL_LEGAL_V2=1 T-313: Elite HL thôi chặn mua (U3) mã đã chuyển lên sàn cao hơn và diện cảnh báo / kiểm soát / tạm ngừng / không ký quỹ đã hết hạn. Đổi danh mục, chỉ Gateway. Mặc định TẮT: y như main.
//   FEATURE_ELLIOTT_READ=1 EW-65: dòng so phiên trước đúng khi đang ghim và nêu mốc khi cả cách đếm cũ bị phá; hai đường kênh cho nêm, tam giác (nút Kênh).
//                      Cần FEATURE_ELLIOTT_CLEAR. Chỉ giao diện. Tắt: y như main.
//   FEATURE_MTF_EW_ALIVE=1 EW-62: thẻ Elliott của bảng Đa khung (MTF v3) không dùng kịch bản mà giá đã phá mốc vô hiệu; mục tiêu 2 của kế hoạch luôn xa hơn mục tiêu 1. Không đổi bộ đếm v3, không đổi kiểm định H6. Mặc định TẮT: y như main.
//   FEATURE_TA_TIME_PLAN=1     T-303 (cùng tài liệu, mục 4): Timeline điểm mua trên làn "Nếu mua phiên này". Chỉ đọc dữ liệu tab Timeline, không đổi luật.
//                      Chỉ giao diện, dùng /elliott/history sẵn có; cần FEATURE_TA_TIME_EVENTS. MÔ TẢ, không đổi trạng thái. Tắt: y như main.
//   FEATURE_TA_VOLUME_SMART=1 T-330 (docs/volume-ideas/THIET-KE-CODE.md): chỉ báo "Khối lượng thông minh" trong khung KL; route /api/market/volume-context. MÔ TẢ, chưa kiểm định. Mặc định TẮT: y như main.
//   FEATURE_PATTERN_TOUCH=1 T-333 (docs/pattern-labels): điểm mô hình tam giác / nêm / mở rộng / chữ nhật có thêm `touch` (chạm biên hay không); web chỉ đánh số điểm chạm. Chỉ hiển thị. Mặc định TẮT: y như main.
//   FEATURE_CUP_DRAW_V2=1 T-342: chart vẽ cốc tay cầm chữ U trơn + tay cầm tham khảo (chỉ hiển thị, chỉ chart; web đọc cờ). Mặc định TẮT: y như main.
//   FEATURE_FILTERS_D1=1 T-346 (docs/filters-upgrade/05): sửa dữ liệu bộ lọc — CAN SLIM có ROE + nhãn quý, phá vỡ quá vùng mua được ghi EXTENDED, cờ tuần chưa trọn theo lịch nghỉ. Có hiệu lực từ lần quét kế tiếp. Mặc định TẮT: y như main.
export const FEATURE_ENV = Object.freeze({ cong0: "FEATURE_CONG0", cycle3d: "FEATURE_CYCLE3D", journal: "FEATURE_JOURNAL", cycle3dPha: "FEATURE_CYCLE3D_PHA", ihs: "FEATURE_IHS", genieChatV2: "FEATURE_GENIE_CHAT_V2", genieVoice: "FEATURE_GENIE_VOICE", genieAurora: "FEATURE_GENIE_AURORA", genieFlight: "FEATURE_GENIE_FLIGHT", genieFigure: "FEATURE_GENIE_FIGURE", genieTts: "FEATURE_GENIE_TTS", qmsRoutes: "FEATURE_QMS_ROUTES", qmsCrons: "FEATURE_QMS_CRONS", stockGroups: "FEATURE_STOCK_GROUPS", sectorRadar: "FEATURE_SECTOR_RADAR", sectorZones: "FEATURE_SECTOR_ZONES", impactV2: "FEATURE_IMPACT_V2", watchlistPulse: "FEATURE_WATCHLIST_PULSE", streamSession: "FEATURE_STREAM_SESSION", streamBatch: "FEATURE_STREAM_BATCH", universeTiers: "FEATURE_UNIVERSE_TIERS", pringInsight: "FEATURE_PRING_INSIGHT", pringLedger2: "FEATURE_PRING_LEDGER2", pringRegistry: "FEATURE_PRING_REGISTRY", taFlowCenter: "FEATURE_TA_FLOW_CENTER", taFlowState: "FEATURE_TA_FLOW_STATE", pringInsightV2: "FEATURE_PRING_INSIGHT_V2", insightMap: "FEATURE_INSIGHT_MAP", flowLedger: "FEATURE_FLOW_LEDGER", flowPressure: "FEATURE_FLOW_PRESSURE", bookRecorder: "FEATURE_BOOK_RECORDER", flowBand: "FEATURE_FLOW_BAND", timeCenter: "FEATURE_TIME_CENTER", timeCenterV2: "FEATURE_TIME_CENTER_V2", mtf3Space3d: "FEATURE_MTF3_SPACE_3D", mtf3PanelV2: "FEATURE_MTF3_PANEL_V2", mtfBaseMap: "FEATURE_MTF_BASE_MAP", mtfBaseSteps: "FEATURE_MTF_BASE_STEPS", mtfBaseBoard: "FEATURE_MTF_BASE_BOARD", mtfBaseLife: "FEATURE_MTF_BASE_LIFE", mtfBaseExit: "FEATURE_MTF_BASE_EXIT", kqSeasonTurn: "FEATURE_KQ_SEASON_TURN", ta4h: "FEATURE_TA_4H", taSeason: "FEATURE_TA_SEASON", taMultiTf: "FEATURE_TA_MULTI_TF", timeSeasonCheck: "FEATURE_TIME_SEASON_CHECK", timeCoreFix: "FEATURE_TIME_CORE_FIX", taTimeEvents: "FEATURE_TA_TIME_EVENTS", taTimeContext: "FEATURE_TA_TIME_CONTEXT", taTimeZone: "FEATURE_TA_TIME_ZONE", taTimeSeason: "FEATURE_TA_TIME_SEASON", dilutionV2: "FEATURE_DILUTION_V2", taTimePlan: "FEATURE_TA_TIME_PLAN", taTimeOnchart: "FEATURE_TA_TIME_ONCHART", elliottStudy: "FEATURE_ELLIOTT_STUDY", elliottV52: "FEATURE_ELLIOTT_V52", elliottV53: "FEATURE_ELLIOTT_V53", elliottLevels: "FEATURE_ELLIOTT_LEVELS", elliottOfficial: "FEATURE_ELLIOTT_OFFICIAL", elliottStyle: "FEATURE_ELLIOTT_STYLE", elliottMine2: "FEATURE_ELLIOTT_MINE2", elliottNest: "FEATURE_ELLIOTT_NEST", elliottClear: "FEATURE_ELLIOTT_CLEAR", elliottRead: "FEATURE_ELLIOTT_READ", elliottLineBtn: "FEATURE_ELLIOTT_LINE_BTN", taTimeSources: "FEATURE_TA_TIME_SOURCES", taTimeRefine: "FEATURE_TA_TIME_REFINE", hlLegalV2: "FEATURE_HL_LEGAL_V2", mtfEwAlive: "FEATURE_MTF_EW_ALIVE", elliottPanelV2: "FEATURE_ELLIOTT_PANEL_V2", wyckoffPanelV2: "FEATURE_WYCKOFF_PANEL_V2", flowCenterV3: "FEATURE_FLOW_CENTER_V3", brainStateV2: "FEATURE_BRAIN_STATE_V2", brainAlerts: "FEATURE_BRAIN_ALERTS", brainPrivate: "FEATURE_BRAIN_PRIVATE", brainRoom: "FEATURE_BRAIN_ROOM", brainIndex: "FEATURE_BRAIN_INDEX", brainTool: "FEATURE_BRAIN_TOOL", brainSchema: "FEATURE_BRAIN_SCHEMA", brainDocs: "FEATURE_BRAIN_DOCS", brainAssist: "FEATURE_BRAIN_ASSIST", brainScholar: "FEATURE_BRAIN_SCHOLAR", brainAssistTabs: "FEATURE_BRAIN_ASSIST_TABS", brainAssistJournal: "FEATURE_BRAIN_ASSIST_JOURNAL", brainHarvest: "FEATURE_BRAIN_HARVEST", brainFeedback: "FEATURE_BRAIN_FEEDBACK", brainSemantic: "FEATURE_BRAIN_SEMANTIC", divNormalize: "FEATURE_DIV_NORMALIZE", divYieldV3: "FEATURE_DIV_YIELD_V3", divQualityV2: "FEATURE_DIV_QUALITY_V2", fundFix: "FEATURE_FUND_FIX", brainAssistRoutes: "FEATURE_BRAIN_ASSIST_ROUTES", brainAssistSelect: "FEATURE_BRAIN_ASSIST_SELECT", brainAssistMemory: "FEATURE_BRAIN_ASSIST_MEMORY", brainAssistFirst: "FEATURE_BRAIN_ASSIST_FIRST", brainAssistEvidenceV2: "FEATURE_BRAIN_ASSIST_EVIDENCE_V2", brainAssistUi: "FEATURE_BRAIN_ASSIST_UI", brainBriefs: "FEATURE_BRAIN_BRIEFS", brainWatch: "FEATURE_BRAIN_WATCH", brainNotify: "FEATURE_BRAIN_NOTIFY", brainWatchExplain: "FEATURE_BRAIN_WATCH_EXPLAIN", brainBriefLedger: "FEATURE_BRAIN_BRIEF_LEDGER", brainSuggest: "FEATURE_BRAIN_SUGGEST", brainLibrary: "FEATURE_BRAIN_LIBRARY", brainConcepts: "FEATURE_BRAIN_CONCEPTS", brainCases: "FEATURE_BRAIN_CASES", brainRulebook: "FEATURE_BRAIN_RULEBOOK", brainSelfImprove: "FEATURE_BRAIN_SELF_IMPROVE", brainStudy: "FEATURE_BRAIN_STUDY", quantRisk: "FEATURE_QUANT_RISK", taIndicatorStyle: "FEATURE_TA_INDICATOR_STYLE", taPaneTools: "FEATURE_TA_PANE_TOOLS", taToolbarV2: "FEATURE_TA_TOOLBAR_V2", taMultiStudy: "FEATURE_TA_MULTI_STUDY", taChartExtras: "FEATURE_TA_CHART_EXTRAS", taStudiesV2: "FEATURE_TA_STUDIES_V2", quantAnomaly: "FEATURE_QUANT_ANOMALY", quantRank: "FEATURE_QUANT_RANK", hlV12: "FEATURE_HL_V12", quantAnom2: "FEATURE_QUANT_ANOM2", quantRisk2: "FEATURE_QUANT_RISK2", brainCouncil: "FEATURE_BRAIN_COUNCIL", brainCouncilAi: "FEATURE_BRAIN_COUNCIL_AI", taSetupLibrary: "FEATURE_TA_SETUP_LIBRARY" , elliottMap: "FEATURE_ELLIOTT_MAP", psv2: "FEATURE_PSV2", psv2Ew: "FEATURE_PSV2_EW", snV3: "FEATURE_SN_V3", snPin: "FEATURE_SN_PIN", taBrief: "FEATURE_TA_BRIEF", taBriefAutoload: "FEATURE_TA_BRIEF_AUTOLOAD", taBriefLevels: "FEATURE_TA_BRIEF_LEVELS", snFix: "FEATURE_SN_FIX", snV4: "FEATURE_SN_V4", taDrawV2: "FEATURE_TA_DRAW_V2", taVolumeSmart: "FEATURE_TA_VOLUME_SMART", patternTouch: "FEATURE_PATTERN_TOUCH", cupDrawV2: "FEATURE_CUP_DRAW_V2", filtersD1: "FEATURE_FILTERS_D1" });
/** Giá trị khi biến không đặt (hoặc giá trị lạ): giữ đúng hành vi của main. */
export const FEATURE_DEFAULTS = Object.freeze({ cong0: true, cycle3d: false, journal: false, cycle3dPha: false, ihs: false, genieChatV2: false, genieVoice: false, genieAurora: false, genieFlight: false, genieFigure: false, genieTts: false, qmsRoutes: false, qmsCrons: false, stockGroups: false, sectorRadar: false, sectorZones: false, impactV2: false, watchlistPulse: false, streamSession: false, streamBatch: false, universeTiers: false, pringInsight: false, pringLedger2: false, pringRegistry: false, taFlowCenter: false, taFlowState: false, pringInsightV2: false, insightMap: false, flowLedger: false, flowPressure: false, bookRecorder: false, flowBand: false, timeCenter: false, timeCenterV2: false, mtf3Space3d: false, mtf3PanelV2: false, mtfBaseMap: false, mtfBaseSteps: false, mtfBaseBoard: false, mtfBaseLife: false, mtfBaseExit: false, kqSeasonTurn: false, ta4h: false, taSeason: false, taMultiTf: false, timeSeasonCheck: false, timeCoreFix: false, taTimeEvents: false, taTimeContext: false, taTimeZone: false, taTimeSeason: false, dilutionV2: false, taTimePlan: false, taTimeOnchart: false, elliottStudy: false, elliottV52: false, elliottV53: false, elliottLevels: false, elliottOfficial: false, elliottStyle: false, elliottMine2: false, elliottNest: false, elliottClear: false, elliottRead: false, elliottLineBtn: false, taTimeSources: false, taTimeRefine: false, hlLegalV2: false, mtfEwAlive: false, elliottPanelV2: false, wyckoffPanelV2: false, flowCenterV3: false, brainStateV2: false, brainAlerts: false, brainPrivate: false, brainRoom: false, brainIndex: false, brainTool: false, brainSchema: false, brainDocs: false, brainAssist: false, brainScholar: false, brainAssistTabs: false, brainAssistJournal: false, brainHarvest: false, brainFeedback: false, brainSemantic: false, divNormalize: false, divYieldV3: false, divQualityV2: false, fundFix: false, brainAssistRoutes: false, brainAssistSelect: false, brainAssistMemory: false, brainAssistFirst: false, brainAssistEvidenceV2: false, brainAssistUi: false, brainBriefs: false, brainWatch: false, brainNotify: false, brainWatchExplain: false, brainBriefLedger: false, brainSuggest: false, brainLibrary: false, brainConcepts: false, brainCases: false, brainRulebook: false, brainSelfImprove: false, brainStudy: false, quantRisk: false, taIndicatorStyle: false, taPaneTools: false, taToolbarV2: false, taMultiStudy: false, taChartExtras: false, taStudiesV2: false, quantAnomaly: false, quantRank: false, hlV12: false, quantAnom2: false, quantRisk2: false, brainCouncil: false, brainCouncilAi: false, taSetupLibrary: false , elliottMap: false, psv2: false, psv2Ew: false, snV3: false, snPin: false, taBrief: false, taBriefAutoload: false, taBriefLevels: false, snFix: false, snV4: false, taDrawV2: false, taVolumeSmart: false, patternTouch: false, cupDrawV2: false, filtersD1: false });

const ON = /^(1|true|on|yes)$/i;
const OFF = /^(0|false|off|no)$/i;
const read = (v, dflt) => { const s = String(v ?? "").trim(); return ON.test(s) ? true : OFF.test(s) ? false : dflt; };

/** @returns {{ cong0: boolean, cycle3d: boolean, journal: boolean, cycle3dPha: boolean, ihs: boolean, genieChatV2: boolean, genieVoice: boolean, genieAurora: boolean, genieFlight: boolean, genieFigure: boolean, genieTts: boolean, qmsRoutes: boolean, qmsCrons: boolean, stockGroups: boolean, sectorRadar: boolean, sectorZones: boolean, impactV2: boolean, watchlistPulse: boolean, streamSession: boolean, streamBatch: boolean, universeTiers: boolean, pringInsight: boolean, pringLedger2: boolean, pringRegistry: boolean, taFlowCenter: boolean, taFlowState: boolean, pringInsightV2: boolean, insightMap: boolean, flowLedger: boolean, flowPressure: boolean, bookRecorder: boolean, flowBand: boolean, timeCenter: boolean, timeCenterV2: boolean, mtf3Space3d: boolean, mtf3PanelV2: boolean, mtfBaseMap: boolean, mtfBaseSteps: boolean, mtfBaseBoard: boolean, mtfBaseLife: boolean, mtfBaseExit: boolean, kqSeasonTurn: boolean, ta4h: boolean, taSeason: boolean, taMultiTf: boolean, timeSeasonCheck: boolean, timeCoreFix: boolean, taTimeEvents: boolean, taTimeContext: boolean, taTimeZone: boolean, taTimeSeason: boolean, elliottPanelV2: boolean, wyckoffPanelV2: boolean, flowCenterV3: boolean, brainStateV2: boolean, brainAlerts: boolean, brainPrivate: boolean, brainRoom: boolean, brainIndex: boolean, brainTool: boolean, brainSchema: boolean, brainDocs: boolean, brainAssist: boolean, brainScholar: boolean, brainAssistTabs: boolean, brainAssistJournal: boolean, brainHarvest: boolean, brainFeedback: boolean, brainSemantic: boolean, divNormalize: boolean, divYieldV3: boolean, divQualityV2: boolean, fundFix: boolean, brainAssistRoutes: boolean, brainAssistSelect: boolean, brainAssistMemory: boolean, brainAssistFirst: boolean, brainAssistEvidenceV2: boolean, brainAssistUi: boolean, brainBriefs: boolean, brainWatch: boolean, brainNotify: boolean, brainWatchExplain: boolean, brainBriefLedger: boolean, brainSuggest: boolean, brainLibrary: boolean, brainConcepts: boolean, brainCases: boolean, brainRulebook: boolean, brainSelfImprove: boolean, brainStudy: boolean, quantRisk: boolean, taIndicatorStyle: boolean, taPaneTools: boolean, taToolbarV2: boolean, taMultiStudy: boolean, taChartExtras: boolean, taStudiesV2: boolean, quantAnomaly: boolean, quantRank: boolean, hlV12: boolean, quantAnom2: boolean, quantRisk2: boolean, brainCouncil: boolean, brainCouncilAi: boolean, taSetupLibrary: boolean , elliottMap: boolean, psv2: boolean, psv2Ew: boolean, snV3: boolean, snPin: boolean, taBrief: boolean, taBriefAutoload: boolean, taBriefLevels: boolean, snFix: boolean, snV4: boolean, dilutionV2: boolean, taTimePlan: boolean, taTimeOnchart: boolean, elliottStudy: boolean, elliottV52: boolean, elliottV53: boolean, elliottLevels: boolean, taTimeSources: boolean, taTimeRefine: boolean, hlLegalV2: boolean, mtfEwAlive: boolean, taVolumeSmart: boolean, patternTouch: boolean, cupDrawV2: boolean, filtersD1: boolean }} */
export function readFeatureFlags(env = process.env) {
  const flags = Object.fromEntries(Object.entries(FEATURE_ENV).map(([key, name]) => [key, read(env[name], FEATURE_DEFAULTS[key])]));
  if(read(env.FEATURE_AI_PATTERN_FINDER,false)) {
    flags.patternFinder=true;
    flags.finderImage=read(env.FEATURE_PATTERN_IMAGE_IMPORT,true);
    flags.finderAdvanced=read(env.FEATURE_PATTERN_ADVANCED_MATCH,true);
    flags.finderHistory=read(env.FEATURE_PATTERN_HISTORY,true);
    flags.finderWatch=read(env.FEATURE_PATTERN_WATCH,true);
    // PF-02 "Diễn tập phiên mai": phải bật riêng, mặc định tắt.
    if(read(env.FEATURE_PATTERN_NEXT,false)) flags.finderNext=true;
  }
  return flags;
}

// Vận hành cycle3d (giai đoạn E, tài liệu tích hợp 11.4). Không bắt buộc; sai giá trị thì bỏ qua và ghi log, không làm sập Gateway.
//   FEATURE_CYCLE3D_SCHOOLS=weinstein,cong0,timeCycle   chỉ chạy các trường phái này (bỏ trống = cả năm). Tên sai bị bỏ.
//   CYCLE3D_WARN_MS=60000        cảnh báo khi một vòng quét lâu hơn ngưỡng (ms)
//   CYCLE3D_WARN_HEAP_MB=350     cảnh báo khi đỉnh heap trong vòng quét vượt ngưỡng (MB)
//   FEATURE_CYCLE3D_PHA_SYMBOLS=FPT,HPG,VNM   bật dần lớp cấu trúc: chỉ các mã này có lớp cấu trúc và nạp 5 năm (bỏ trống = mọi mã).
//                                Chỉ có tác dụng khi FEATURE_CYCLE3D_PHA bật. Mã sai dạng bị bỏ và ghi log.
export const CYCLE3D_SCHOOL_NAMES = Object.freeze(["weinstein", "cong0", "wyckoff", "timeCycle", "elliott"]);

/** @returns {{ schools: string[] | undefined, ignored: string[], warnMs: number, warnHeapMb: number, phaSymbols: Set<string> | undefined, phaIgnored: string[] }} */
export function readCycle3dOps(env = process.env) {
  const raw = String(env.FEATURE_CYCLE3D_SCHOOLS ?? "").trim();
  const names = raw ? raw.split(/[\s,;]+/).filter(Boolean) : [];
  const schools = names.filter((n) => CYCLE3D_SCHOOL_NAMES.includes(n));
  const ignored = names.filter((n) => !CYCLE3D_SCHOOL_NAMES.includes(n));
  const pos = (v, d) => { const x = Number(v); return Number.isFinite(x) && x > 0 ? x : d; };
  const phaRaw = String(env.FEATURE_CYCLE3D_PHA_SYMBOLS ?? "").trim();
  const phaNames = phaRaw ? phaRaw.split(/[\s,;]+/).filter(Boolean).map((x) => x.toUpperCase()) : [];
  const phaOk = phaNames.filter((x) => /^[A-Z0-9]{2,10}$/.test(x));
  return {
    schools: schools.length ? [...new Set(schools)] : undefined,
    ignored,
    warnMs: pos(env.CYCLE3D_WARN_MS, 60_000),
    warnHeapMb: pos(env.CYCLE3D_WARN_HEAP_MB, 350),
    // Danh sách rỗng hoặc toàn mã sai = không giới hạn (mọi mã), để một lỗi gõ không lặng lẽ tắt cả lớp cấu trúc; mã sai được ghi log.
    phaSymbols: phaOk.length ? new Set(phaOk) : undefined,
    phaIgnored: phaNames.filter((x) => !/^[A-Z0-9]{2,10}$/.test(x)),
  };
}

/**
 * Bù job pha sau Siêu Quét (sessionCatchUp.followUps): job nào đang đăng ký thì bù job đó.
 *   Cycle3D bật  -> scanPhaseStack; asOf = bản CŨ NHẤT trong các bản nó ghi (cycle3d, và Cổng 0 khi FEATURE_CONG0 bật).
 *   Chỉ Cổng 0   -> scanCong0 (đúng như main, #538).
 *   Tắt cả hai   -> tên job không có trong bảng job nên sessionCatchUp tự bỏ qua.
 */
export function phaseFollowUp({ features, cong0, cycle3d }) {
  if (features.cycle3d) {
    return { name: "scanPhaseStack", asOf: async () => {
      const a = (await cycle3d.summary())?.asOf ?? null;
      if (!features.cong0) return a;
      const b = (await cong0.summary())?.asOf ?? null;
      return a && b ? (a < b ? a : b) : null;
    } };
  }
  return { name: "scanCong0", asOf: async () => (await cong0.summary())?.asOf ?? null };
}

/**
 * Job + lịch của lớp pha theo công tắc (runtime.js dùng đúng hàm này).
 *   Cycle3D bật -> scanPhaseStack THAY scanCong0 (Cổng 0 tính một lần trong vòng gộp).
 *   Chỉ Cổng 0  -> scanCong0 15:50 (y như main).
 *   Tắt cả hai  -> không job, không lịch.
 */
export function phaseJobs({ features, cong0, cycle3d, cong0Schedule, cycle3dSchedule }) {
  if (features.cycle3d) return { jobs: cycle3d.jobs, schedule: cycle3dSchedule };
  if (features.cong0) return { jobs: cong0.jobs, schedule: cong0Schedule };
  return { jobs: {}, schedule: [] };
}

const GATE_MSG = {
  cong0: "Cổng 0 đang tắt trên Gateway (FEATURE_CONG0=0).",
  elliottMap: "Bản đồ cấu trúc sóng Elliott Pro v5 chưa bật trên Gateway (FEATURE_ELLIOTT_MAP).",
  genieTts: "Giọng đọc Thần đèn chưa bật trên Gateway (FEATURE_GENIE_TTS).",
  snV3: "Smart Note v3 (AI diễn giải mô hình) chưa bật trên Gateway (FEATURE_SN_V3).",
  snPin: "Ghim mô hình Smart Note chưa bật trên Gateway (FEATURE_SN_PIN).",
  taVolumeSmart: "Chỉ báo Khối lượng thông minh chưa bật trên Gateway (FEATURE_TA_VOLUME_SMART).",
  ta4h: "Khung 4 giờ của chart Kỹ thuật chưa bật trên Gateway (FEATURE_TA_4H).",
  taSeason: "Chỉ báo Mùa vụ chưa bật trên Gateway (FEATURE_TA_SEASON).",
  timeCoreFix: "Bản sửa lõi lịch của bảng Thời gian chưa bật trên Gateway (FEATURE_TIME_CORE_FIX).",
  taTimeEvents: "Chỉ báo Thời điểm và sự kiện chưa bật trên Gateway (FEATURE_TA_TIME_EVENTS).",
  taTimeContext: "Dải ngành và thẻ lịch sử của chỉ báo Thời điểm và sự kiện chưa bật trên Gateway (FEATURE_TA_TIME_CONTEXT).",
  taTimeZone: "Vùng giá của chỉ báo Thời điểm và sự kiện chưa bật trên Gateway (FEATURE_TA_TIME_ZONE).",
  taTimeSeason: "Dải Mùa vụ của chỉ báo Thời điểm và sự kiện chưa bật trên Gateway (FEATURE_TA_TIME_SEASON).",
  dilutionV2: "Bộ nối ngày cổ phiếu mới giao dịch bản 2 chưa bật trên Gateway (FEATURE_DILUTION_V2).",
  taTimePlan: "Timeline điểm mua trên chỉ báo Thời điểm và sự kiện chưa bật trên Gateway (FEATURE_TA_TIME_PLAN).",
  taTimeOnchart: "Bản gọn trên chart của chỉ báo Thời điểm và sự kiện chưa bật trên Gateway (FEATURE_TA_TIME_ONCHART).",
  elliottStudy: "Nghiên cứu Elliott v5.1 chưa bật trên Gateway (FEATURE_ELLIOTT_STUDY).",
  taTimeSources: "Nguồn bổ sung của chỉ báo Thời điểm và sự kiện chưa bật trên Gateway (FEATURE_TA_TIME_SOURCES).",
  taTimeRefine: "Bản tối ưu của chỉ báo Thời điểm và sự kiện chưa bật trên Gateway (FEATURE_TA_TIME_REFINE).",
  hlLegalV2: "Bản sửa cầu dao pháp lý của Elite HL chưa bật trên Gateway (FEATURE_HL_LEGAL_V2).",
  mtfEwAlive: "Bản sửa kịch bản Elliott hết hiệu lực ở bảng Đa khung chưa bật trên Gateway (FEATURE_MTF_EW_ALIVE=1).",
  timeSeasonCheck: "Sổ kiểm mùa trong bảng Thời gian chưa bật trên Gateway (FEATURE_TIME_SEASON_CHECK).",
  taMultiTf: "Xem nhiều khung thời gian chưa bật trên Gateway (FEATURE_TA_MULTI_TF).",
  taBrief: "Bản tin tổng hợp tab Kỹ thuật chưa bật trên Gateway (FEATURE_TA_BRIEF).",
  taBriefAutoload: "Bản tin tổng hợp chưa bật nạp lười trên Gateway (FEATURE_TA_BRIEF_AUTOLOAD).",
  taBriefLevels: "Bản tin tổng hợp chưa bật mức giá Pring đầy đủ trên Gateway (FEATURE_TA_BRIEF_LEVELS).",
  qmsRoutes: "Route của Project A chạy trên Gateway chưa bật (FEATURE_QMS_ROUTES).",
  qmsCrons: "Lịch chạy nền thay cron của Project A chưa bật trên Gateway (FEATURE_QMS_CRONS).",
  cycle3d: "Cycle3D chưa bật trên Gateway (FEATURE_CYCLE3D).",
  journal: "Nhật ký chưa bật trên Gateway (FEATURE_JOURNAL).",
  ihs: "Bộ lọc Vai đầu vai ngược chưa bật trên Gateway (FEATURE_IHS).",
  stockGroups: "Nhóm cổ phiếu chưa bật trên Gateway (FEATURE_STOCK_GROUPS).",
  sectorRadar: "Radar dẫn dắt ngành chưa bật trên Gateway (FEATURE_SECTOR_RADAR).",
  sectorZones: "Vùng giá ngành chưa bật trên Gateway (FEATURE_SECTOR_ZONES).",
  impactV2: "Tác động ngành & cổ phiếu v2 chưa bật trên Gateway (FEATURE_IMPACT_V2).",
  watchlistPulse: "Số nền ngôi sao Danh mục chưa bật trên Gateway (FEATURE_WATCHLIST_PULSE).",
  pringInsight: "Pring Insight chưa bật trên Gateway (FEATURE_PRING_INSIGHT).",
  pringLedger2: "Sổ Pring PRL-v1 chưa bật trên Gateway (FEATURE_PRING_LEDGER2).",
  pringRegistry: "Registry Pring chưa bật trên Gateway (FEATURE_PRING_REGISTRY).",
  taFlowCenter: "Trung tâm Dòng tiền chưa bật trên Gateway (FEATURE_TA_FLOW_CENTER).",
  taFlowState: "Trạng thái dòng tiền (FS-v1) chưa bật trên Gateway (FEATURE_TA_FLOW_STATE).",
  pringInsightV2: "Pring Insight v2 chưa bật trên Gateway (FEATURE_PRING_INSIGHT_V2).",
  insightMap: "Bản đồ mức giá chưa bật trên Gateway (FEATURE_INSIGHT_MAP).",
  flowLedger: "Sổ phiên đối soát chưa bật trên Gateway (FEATURE_FLOW_LEDGER).",
  flowPressure: "Áp lực dòng tiền chưa bật trên Gateway (FEATURE_FLOW_PRESSURE).",
  bookRecorder: "Ghi sổ lệnh theo phút chưa bật trên Gateway (FEATURE_BOOK_RECORDER).",
  flowBand: "Dải sai số tỷ lệ chủ động chưa bật trên Gateway (FEATURE_FLOW_BAND).",
  quantRisk: "Mô hình rủi ro RISK-r1 chưa bật trên Gateway (FEATURE_QUANT_RISK).",
  taToolbarV2: "Thanh công cụ gọn (Chart Pro C5a) chưa bật trên Gateway (FEATURE_TA_TOOLBAR_V2).",
  taMultiStudy: "Nhiều bản một chỉ báo (Chart Pro C4) chưa bật trên Gateway (FEATURE_TA_MULTI_STUDY).",
  taChartExtras: "Thu gọn bảng phải, nhãn Cao / Thấp, đếm ngược đóng nến (Chart Pro C5b) chưa bật trên Gateway (FEATURE_TA_CHART_EXTRAS).",
  taStudiesV2: "10 chỉ báo mới (Keltner, Donchian, VWAP, ROC, TRIX, Aroon, A/D, Pivot, LSMA, Fractals — Chart Pro C6) chưa bật trên Gateway (FEATURE_TA_STUDIES_V2).",
  taPaneTools: "Công cụ pane (Chart Pro C3) chưa bật trên Gateway (FEATURE_TA_PANE_TOOLS).",
  taIndicatorStyle: "Kiểu dáng chỉ báo (Chart Pro C1) chưa bật trên Gateway (FEATURE_TA_INDICATOR_STYLE).",
  quantAnomaly: "Phát hiện bất thường ANOM-r1 chưa bật trên Gateway (FEATURE_QUANT_ANOMALY).",
  quantRank: "Xếp hạng mã RANK-r1 chưa bật trên Gateway (FEATURE_QUANT_RANK).",
  quantAnom2: "Cảnh báo bất thường ANOM-r2 chưa bật trên Gateway (FEATURE_QUANT_ANOM2).",
  quantRisk2: "Xếp hạng rủi ro sụt mạnh RISK-r2 chưa bật trên Gateway (FEATURE_QUANT_RISK2).",
};
/** Chặn route theo công tắc: null = cho qua; ngược lại { status, body } để trả 404 kèm disabled. Không có features -> mặc định của main. */
export function featureGate(features, key) {
  const on = (features ?? FEATURE_DEFAULTS)[key] ?? FEATURE_DEFAULTS[key];
  return on ? null : { status: 404, body: { error: GATE_MSG[key], disabled: true } };
}
