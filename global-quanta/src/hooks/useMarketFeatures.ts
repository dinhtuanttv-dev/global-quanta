// Công tắc tính năng do Gateway báo (/api/market/features). Một nguồn duy nhất: biến môi trường trên Railway.
// Lỗi mạng, Gateway cũ chưa có route, hoặc đang tải -> MẶC ĐỊNH CỦA MAIN: Cổng 0 hiện (đã chạy từ #537), Cycle3D ẩn.
import useSWR from "swr";
import { marketUrl } from "../services/marketDataClient";

// journal (J1, 13/12/2026): tab Nhật ký — chỉ hiện khi Gateway báo journal === true; mặc định tắt (giữ tab Rủi ro danh mục như main).
// ihs (IH5, 16/12/2026): tab con "Vai đầu vai ngược" trong CAN SLIM — chỉ hiện khi Gateway báo ihs === true; mặc định tắt (giống main).
// stockGroups (NG-v1, 17/12/2026, docs/nhom-co-phieu): tab con "Nhóm cổ phiếu" trong tab Ngành — chỉ khi Gateway báo === true.
// sectorZones (T-263, docs/nganh-vung-gia): đường giá ngành tô vùng mua / vùng tránh trong chi tiết ngành — chỉ khi Gateway báo === true.
// impactV2 (A2, 17/12/2026, docs/vi-mo-tac-dong): không gian làm việc mới của Vĩ mô › Tác động — chỉ khi Gateway báo === true.
// watchlistPulse (C5, 17/12/2026, kế hoạch "ngôi sao phát sáng"): luồng dòng lệnh + lực/độ bền cho danh mục — chỉ khi Gateway báo === true.
// streamSession (T-042 L3, 18/12/2026): một EventSource dùng chung cho mọi bảng giá, đổi mã bằng POST (không mở lại luồng) — chỉ khi === true.
// pringInsight (T-049, 18/12/2026, docs/pring/t049): khối Pring Insight trong Smart Note + mốc chuỗi trên chart — chỉ khi Gateway báo === true.
// taFlowCenter (T-053, 19/12/2026, docs/dong-tien): Trung tâm Dòng tiền trong ngăn Dòng tiền tab Kỹ thuật — chỉ khi Gateway báo === true.
// flowPressure (T-065, 19/12/2026, docs/dong-tien/04_SO_PHIEN.md): mục Áp lực trong Trung tâm Dòng tiền — cần cả taFlowCenter, chỉ khi Gateway báo === true.
// bookRecorder (T-065 ĐĐ PR 6/8): lịch sử sổ lệnh theo phút cho đồng hồ áp lực sổ lệnh — chỉ khi Gateway báo === true.
// brainDocs (T-101): nút "Tài liệu dự án" trên thanh Obsidian — tải PDF / Excel / CSV lên bộ não Gateway (FEATURE_BRAIN_DOCS).
// brainAssist (T-103/T-106): AI Thần đèn hiện nguồn hai loại (ghi chú / sách có trang mở bằng Obsidian, dữ liệu tab) cho câu trả lời bậc D.
// brainAssistJournal (T-108): khi Nhật ký đang mở khoá, câu hỏi AI Thần đèn gửi kèm mã mở khoá để bậc D đọc Nhật ký của chính người hỏi.
// brainHarvest (T-109): nút "Lưu vào Thu hoạch" dưới câu trả lời bậc D (chủ dự án).
// brainAssistMemory (T-120) / brainAssistUi (T-122): câu hỏi gửi kèm mã cuộc hỏi (AI nhớ hội thoại) + nút "Cuộc hỏi mới";
// câu trả lời bậc D nhiều ý hiện thành danh sách, mã cổ phiếu bấm được.
// brainInbox (T-126): Gateway bật bản tin theo lịch hoặc luật theo dõi → nút Hộp thư trong AI Thần đèn (chủ dự án).
// brainSuggest (T-129): đề xuất chờ duyệt + công tắc từng loại tin trong Hộp thư (cần brainAssist).
// brainStudy (T-135): nút Học — trắc nghiệm và thẻ ôn theo lịch từ thẻ kiến thức đã duyệt.
// brainSelfImprove (T-134): nút Tự cải thiện — câu chấm Sai hỏi lại hằng tuần, bản sửa thẻ chờ duyệt (cần brainAssist + brainFeedback).
// brainRulebook (T-133): nút Sổ tay trong AI Thần đèn — quy tắc cá nhân chờ bạn duyệt.
// brainLibrary (T-130): nạp thư viện sách; trong Tài liệu dự án có nút "Đọc chữ từ ảnh" cho bản scan (cần brainDocs).
// brainFeedback (T-110): nút Đúng / Sai dưới câu trả lời bậc D (chủ dự án), làm bộ đánh giá lớn dần.
// brainScholar (T-105/T-106): nút "Kiến thức chờ duyệt" trong AI Thần đèn (Duyệt / Sửa / Bỏ thẻ Người học rút từ sách; chỉ chủ dự án).
// brainSchema (T-080): bản xuất Obsidian dùng tên nút ngành + khoá frontmatter chung với kho bộ não Gateway, thư mục mặc định ngoài Global Quanta/.
// flowBand (T-065 ĐĐ PR 9): dải sai số 80% trên làn Áp lực — cần flowPressure, chỉ khi Gateway báo === true.
// timeCenter (T-075, 20/12/2026, docs/thoi-gian): tab dock "Thời gian" thay "Backtest" trong Phân tích kỹ thuật — chỉ khi Gateway báo === true.
// genieChatV2 / genieVoice (A1, 16/12/2026, docs/than-den/07): AI Thần đèn hội thoại + micro — chỉ khi Gateway báo === true; micro cần cả hai.
// genieFlight (T-222): bấm đèn nổi thì Thần đèn bay ra kết thành bảng, bấm lại thì cả hai bay về đèn — chỉ khi Gateway báo === true.
// genieFigure (T-229): Thần đèn trong bảng là nhân vật của đường bay (tay, mặt, dáng theo trạng thái) thay cho đám mây hạt — chỉ khi Gateway báo === true.
// mtf3Space3d (T-092): tab mô phỏng 3D cấu trúc, độc lập với timeCenter và timeCenterV2.
// taToolbarV2 (T-146, Chart Pro C5a): thanh trên gọn — chỉ khi Gateway báo === true.
// taMultiStudy (T-147, Chart Pro C4): nhiều bản một chỉ báo (tối đa 6) — chỉ khi Gateway báo === true.
// taSetupLibrary (T-206): mục "Thư viện setup" trong Nhật ký tín hiệu — chỉ khi Gateway báo === true.
// taStudiesV2 (T-150, Chart Pro C6): 10 chỉ báo mới trong "Bản thêm" — cần taMultiStudy, chỉ khi Gateway báo === true.
// taChartExtras (T-149, Chart Pro C5b): dải bảng phải thu gọn, nhãn Cao / Thấp, đếm ngược đóng nến — chỉ khi Gateway báo === true.
// taPaneTools (T-145, Chart Pro C3): nút ↑ ↓ ⤢ — trên tiêu đề pane — chỉ khi Gateway báo === true.
// taIndicatorStyle (T-143, Chart Pro C1): tab Kiểu dáng trong hộp Chỉ báo — chỉ khi Gateway báo === true.
// flowCenterV3 (T-102): Trung tâm Dòng tiền v3 (khung A-G + bề mặt 3D); chỉ hiệu lực khi taFlowCenter bật.
// wyckoffPanelV2 (T-098): bảng Wyckoff hợp nhất (v2 + Pro) khung chuẩn hoá, độc lập với các cờ khác.
// elliottOfficial (EW-55): v5.3 là bản chính thức; mọi thẻ, lớp chart, cảnh báo, Bản tin đọc cùng một cách đếm (cần elliottPanelV2 + elliottV53). Tắt = như trước.
// elliottStyle (EW-56): ký hiệu, màu, kênh và cột nhãn sát nến theo một quy chuẩn (cần elliottOfficial). Tắt = như trước.
// elliottMine2 (EW-57): "Cách đếm của tôi" có W-X-Y, tam giác, chọn bậc, kéo điểm trên biểu đồ (cần elliottStyle). Tắt = như trước.
// elliottClear (EW-59): biểu đồ Elliott vẽ một đường duy nhất, nhãn theo đỉnh của đường (cần elliottStyle). Tắt = như trước.
// elliottRead (EW-65): câu so phiên trước đúng khi đang ghim và nêu mốc bị phá; đường nêm / tam giác trong nút Kênh (cần elliottClear). Tắt = như trước.
// elliottLineBtn (EW-66): nút ẩn/hiện đường nối sóng ngay trên thanh Cách đếm của biểu đồ (cần elliottClear). Tắt = như trước.
// elliottNest (EW-58): "Cách đếm của tôi" nhiều bậc lồng nhau và nút ẩn/hiện sóng tăng, sóng giảm, sóng con (cần elliottMine2). Tắt = như trước.
// elliottLevels (EW-54): mốc vô hiệu theo từng bậc trong Bản đồ + Nghiên cứu (cần elliottV52). Tắt = chỉ có mốc của gốc.
// elliottV53 (EW-53): trần sóng Y + bảng đối chiếu Fibonacci – kênh, kênh dựng trên log (cần elliottV52). Tắt = y như v5.2.
// elliottV52 (EW-52): bộ đếm ngữ pháp cứng v52 cho Bản đồ + Nghiên cứu (cần elliottMap). Tắt = bộ v5.0 như trước.
// elliottStudy (EW-51): thẻ "Nghiên cứu v5.1" trong Bản đồ cấu trúc sóng (cần elliottMap).
// elliottMap (T-225): thẻ "Bản đồ cấu trúc sóng" Elliott Pro v5 trong bảng hai chế độ (chỉ chế độ v4, cần elliottPanelV2).
// elliottPanelV2 (T-095): bảng Elliott Pro hai chế độ v3 beta / v4 (khung chuẩn hoá), độc lập với các cờ khác.
// mtfBaseMap (T-238): lớp "Nền giá" riêng trên chart (mọi nền đã qua, pivot, phá vỡ), bật cùng Cấu trúc MTF được — tính trên trình duyệt, chỉ khi Gateway báo === true.
// mtfBaseSteps (T-258): thang mua 4 bước và "Của bạn" trong bảng Nền giá, cần mtfBaseMap; danh sách mã cần Gateway quét 15:47 — chỉ khi Gateway báo === true.
// mtfBaseBoard (T-262): bố cục mới của bảng Nền giá (bản đồ bước, Sai khi, chia tiền), cần mtfBaseSteps — chỉ khi Gateway báo === true.
// mtfBaseLife (T-269): hạn sống của nền, vị trí trong nền, sổ đời nền trong bố cục mới, cần mtfBaseBoard — chỉ khi Gateway báo === true.
// mtfBaseExit (T-270): cuộc đua hai mốc sau phá vỡ, đồng hồ thoát lệnh T+2, cần mtfBaseLife — chỉ khi Gateway báo === true.
// mtf3PanelV2 (T-093): bảng Cấu trúc MTF v2 (khung chuẩn hoá + đối chiếu sách + bối cảnh VN), độc lập với mtf3Space3d.
// timeSeasonCheck (T-257): sổ kiểm mùa trong khối E của bảng Thời gian, cần timeCenterV2, độc lập với taSeason — chỉ khi Gateway báo === true.
// timeCoreFix (T-291): sửa 6 lỗi lõi lịch của bảng Thời gian (ngày tạm ngừng, chuyển sàn, KQKD quá hạn, lễ theo quy tắc, mốc lệch nguồn); taTimeEvents (T-292): chỉ báo "Thời điểm và sự kiện" — chỉ khi Gateway báo === true.
// taTimeContext (T-293): dải bối cảnh ngành + thẻ các đợt cổ tức trước; taTimeZone (T-294): vùng giá THĂM DÒ theo bộ PZ. taTimeSeason (T-297): dải Mùa vụ, thẻ từng năm, vạch nghỉ Tết. dilutionV2 (T-302): ngày cổ phiếu mới giao dịch nối lại, cần cả Gateway; taTimePlan (T-303): Timeline điểm mua trên làn "Nếu mua phiên này"; taTimeOnchart (T-306/T-307): bỏ bảng dưới chart, câu và thẻ nằm trên chart. Các cờ taTime… chỉ có nghĩa khi taTimeEvents bật. taTimeRefine (T-312): kiểm gốc giá của mức sai, câu ngắn, % cổ tức, hạn mua cuối. taTimeSources (T-314): nguồn quyền bổ sung và nhãn cảnh báo.
// ta4h (T-255): khung 4 giờ; taSeason (T-253): chỉ báo Mùa vụ dưới chart; taMultiTf (T-254): xem nhiều khung cùng lúc — cả ba chỉ khi Gateway báo === true.
export interface MarketFeatures { cong0: boolean; cycle3d: boolean; journal: boolean; ihs: boolean; genieChatV2: boolean; genieVoice: boolean; genieAurora: boolean; genieFlight: boolean; genieFigure: boolean; genieTts: boolean; stockGroups: boolean; sectorRadar: boolean; sectorZones: boolean; impactV2: boolean; watchlistPulse: boolean; streamSession: boolean; streamBatch: boolean; universeTiers: boolean; pringInsight: boolean; taFlowCenter: boolean; taFlowState: boolean; pringInsightV2: boolean; flowPressure: boolean; bookRecorder: boolean; flowBand: boolean; timeCenter: boolean; timeCenterV2: boolean; brainSchema: boolean; mtf3Space3d: boolean; mtf3PanelV2: boolean; mtfBaseMap: boolean; mtfBaseSteps: boolean; mtfBaseBoard: boolean; mtfBaseLife: boolean; mtfBaseExit: boolean; ta4h: boolean; taSeason: boolean; taMultiTf: boolean; timeSeasonCheck: boolean; timeCoreFix: boolean; taTimeEvents: boolean; taTimeContext: boolean; taTimeZone: boolean; taTimeSeason: boolean; dilutionV2: boolean; taTimePlan: boolean; taTimeOnchart: boolean; taTimeRefine: boolean; taTimeSources: boolean; elliottPanelV2: boolean; elliottMap: boolean; elliottStudy: boolean; elliottV52: boolean; elliottV53: boolean; elliottLevels: boolean; elliottOfficial: boolean; elliottStyle: boolean; elliottMine2: boolean; elliottNest: boolean; elliottClear: boolean; elliottRead: boolean; elliottLineBtn: boolean; wyckoffPanelV2: boolean; flowCenterV3: boolean; taIndicatorStyle: boolean; taPaneTools: boolean; taToolbarV2: boolean; taMultiStudy: boolean; taChartExtras: boolean; taStudiesV2: boolean; brainDocs: boolean; brainAssist: boolean; brainScholar: boolean; brainAssistJournal: boolean; brainHarvest: boolean; brainFeedback: boolean; brainAssistMemory: boolean; brainAssistUi: boolean; brainInbox: boolean; brainSuggest: boolean; brainLibrary: boolean; brainRulebook: boolean; brainSelfImprove: boolean; brainStudy: boolean; taSetupLibrary: boolean; psv2Ew: boolean; snV3: boolean; snV4: boolean; snPin: boolean; taBrief: boolean;
  /** T-249: bộ thao tác vẽ mới + nét trắng (cần Gateway có T-248). */
  taDrawV2: boolean;
  patternFinder?: boolean; finderImage?:boolean; finderHistory?:boolean; finderAdvanced?:boolean; finderWatch?:boolean; finderNext?:boolean;
  /** T-235 PR 3: Bản tin nạp lười dữ liệu Gateway — chỉ khi taBrief cũng bật. */
  taBriefAutoload: boolean }
export const FEATURES_DEFAULT: MarketFeatures = Object.freeze({ cong0: true, cycle3d: false, journal: false, ihs: false, genieChatV2: false, genieVoice: false, genieAurora: false, genieFlight: false, genieFigure: false, genieTts: false, stockGroups: false, sectorRadar: false, sectorZones: false, impactV2: false, watchlistPulse: false, streamSession: false, streamBatch: false, universeTiers: false, pringInsight: false, taFlowCenter: false, taFlowState: false, pringInsightV2: false, flowPressure: false, bookRecorder: false, flowBand: false, timeCenter: false, timeCenterV2: false, brainSchema: false, mtf3Space3d: false, mtf3PanelV2: false, mtfBaseMap: false, mtfBaseSteps: false, mtfBaseBoard: false, mtfBaseLife: false, mtfBaseExit: false, ta4h: false, taSeason: false, taMultiTf: false, timeSeasonCheck: false, timeCoreFix: false, taTimeEvents: false, taTimeContext: false, taTimeZone: false, taTimeSeason: false, dilutionV2: false, taTimePlan: false, taTimeOnchart: false, taTimeRefine: false, taTimeSources: false, elliottPanelV2: false, elliottMap: false, elliottStudy: false, elliottV52: false, elliottV53: false, elliottLevels: false, elliottOfficial: false, elliottStyle: false, elliottMine2: false, elliottNest: false, elliottClear: false, elliottRead: false, elliottLineBtn: false, wyckoffPanelV2: false, flowCenterV3: false, taIndicatorStyle: false, taPaneTools: false, taToolbarV2: false, taMultiStudy: false, taChartExtras: false, taStudiesV2: false, brainDocs: false, brainAssist: false, brainScholar: false, brainAssistJournal: false, brainHarvest: false, brainFeedback: false, brainAssistMemory: false, brainAssistUi: false, brainInbox: false, brainSuggest: false, brainLibrary: false, brainRulebook: false, brainSelfImprove: false, brainStudy: false, taSetupLibrary: false, psv2Ew: false, snV3: false, snV4: false, snPin: false, taBrief: false, taBriefAutoload: false, taDrawV2: false });

/** Chuẩn hoá phản hồi /api/market/features (thuần, có test): thiếu / sai kiểu -> mặc định của main. */
export function parseMarketFeatures(value: unknown): MarketFeatures {
  // brainBriefs / brainWatch: chỉ để suy ra brainInbox (T-126), không có trong MarketFeatures.
  const body: Partial<MarketFeatures> & { brainBriefs?: boolean; brainWatch?: boolean } = value !== null && typeof value === "object" ? value as Partial<MarketFeatures> : {};
  return { ...(body.patternFinder === true ? {patternFinder:true, finderImage:body.finderImage===true,finderHistory:body.finderHistory===true,finderAdvanced:body.finderAdvanced===true,finderWatch:body.finderWatch===true, ...(body.finderNext === true ? { finderNext: true } : {})}:{}), cong0: body.cong0 !== false, cycle3d: body.cycle3d === true, journal: body.journal === true, ihs: body.ihs === true,
    genieChatV2: body.genieChatV2 === true, genieVoice: body.genieChatV2 === true && body.genieVoice === true, genieAurora: body.genieAurora === true, genieFlight: body.genieFlight === true, genieFigure: body.genieFigure === true, genieTts: body.genieTts === true, stockGroups: body.stockGroups === true, sectorRadar: body.sectorRadar === true, sectorZones: body.sectorZones === true, impactV2: body.impactV2 === true, watchlistPulse: body.watchlistPulse === true, streamSession: body.streamSession === true, streamBatch: body.streamBatch === true, universeTiers: body.universeTiers === true, pringInsight: body.pringInsight === true, taFlowCenter: body.taFlowCenter === true, taFlowState: body.taFlowCenter === true && body.taFlowState === true, pringInsightV2: body.pringInsight === true && body.pringInsightV2 === true, flowPressure: body.taFlowCenter === true && body.flowPressure === true, bookRecorder: body.bookRecorder === true, flowBand: body.taFlowCenter === true && body.flowPressure === true && body.flowBand === true, timeCenter: body.timeCenter === true, timeCenterV2: body.timeCenter === true && body.timeCenterV2 === true, brainSchema: body.brainSchema === true, mtf3Space3d: body.mtf3Space3d === true, mtf3PanelV2: body.mtf3PanelV2 === true, mtfBaseMap: body.mtfBaseMap === true, mtfBaseSteps: body.mtfBaseMap === true && body.mtfBaseSteps === true, mtfBaseBoard: body.mtfBaseMap === true && body.mtfBaseSteps === true && body.mtfBaseBoard === true, mtfBaseLife: body.mtfBaseMap === true && body.mtfBaseSteps === true && body.mtfBaseBoard === true && body.mtfBaseLife === true, mtfBaseExit: body.mtfBaseMap === true && body.mtfBaseSteps === true && body.mtfBaseBoard === true && body.mtfBaseLife === true && body.mtfBaseExit === true, ta4h: body.ta4h === true, taSeason: body.taSeason === true, taMultiTf: body.taMultiTf === true, timeSeasonCheck: body.timeSeasonCheck === true, timeCoreFix: body.timeCoreFix === true, taTimeEvents: body.taTimeEvents === true, taTimeContext: body.taTimeEvents === true && body.taTimeContext === true, taTimeZone: body.taTimeEvents === true && body.taTimeZone === true, taTimeSeason: body.taTimeEvents === true && body.taTimeSeason === true, dilutionV2: body.dilutionV2 === true, taTimePlan: body.taTimeEvents === true && body.taTimePlan === true, taTimeOnchart: body.taTimeEvents === true && body.taTimeOnchart === true, taTimeRefine: body.taTimeEvents === true && body.taTimeOnchart === true && body.taTimeRefine === true, taTimeSources: body.taTimeEvents === true && body.taTimeOnchart === true && body.taTimeRefine === true && body.taTimeSources === true, elliottPanelV2: body.elliottPanelV2 === true, elliottMap: body.elliottMap === true, elliottStudy: body.elliottMap === true && body.elliottStudy === true, elliottV52: body.elliottMap === true && body.elliottV52 === true, elliottV53: body.elliottMap === true && body.elliottV52 === true && body.elliottV53 === true, elliottLevels: body.elliottMap === true && body.elliottV52 === true && body.elliottLevels === true, elliottOfficial: body.elliottPanelV2 === true && body.elliottMap === true && body.elliottV52 === true && body.elliottV53 === true && body.elliottOfficial === true, elliottStyle: body.elliottPanelV2 === true && body.elliottMap === true && body.elliottV52 === true && body.elliottV53 === true && body.elliottOfficial === true && body.elliottStyle === true, elliottMine2: body.elliottPanelV2 === true && body.elliottMap === true && body.elliottV52 === true && body.elliottV53 === true && body.elliottOfficial === true && body.elliottStyle === true && body.elliottMine2 === true, elliottClear: body.elliottPanelV2 === true && body.elliottMap === true && body.elliottV52 === true && body.elliottV53 === true && body.elliottOfficial === true && body.elliottStyle === true && body.elliottClear === true, elliottRead: body.elliottPanelV2 === true && body.elliottMap === true && body.elliottV52 === true && body.elliottV53 === true && body.elliottOfficial === true && body.elliottStyle === true && body.elliottClear === true && body.elliottRead === true, elliottLineBtn: body.elliottPanelV2 === true && body.elliottMap === true && body.elliottV52 === true && body.elliottV53 === true && body.elliottOfficial === true && body.elliottStyle === true && body.elliottClear === true && body.elliottLineBtn === true, elliottNest: body.elliottPanelV2 === true && body.elliottMap === true && body.elliottV52 === true && body.elliottV53 === true && body.elliottOfficial === true && body.elliottStyle === true && body.elliottMine2 === true && body.elliottNest === true, wyckoffPanelV2: body.wyckoffPanelV2 === true, flowCenterV3: body.taFlowCenter === true && body.flowCenterV3 === true, taIndicatorStyle: body.taIndicatorStyle === true, taPaneTools: body.taPaneTools === true, taToolbarV2: body.taToolbarV2 === true, taMultiStudy: body.taMultiStudy === true, taChartExtras: body.taChartExtras === true, taStudiesV2: body.taMultiStudy === true && body.taStudiesV2 === true, brainDocs: body.brainDocs === true, brainAssist: body.brainAssist === true, brainScholar: body.brainScholar === true, brainAssistJournal: body.brainAssist === true && body.journal === true && body.brainAssistJournal === true, brainHarvest: body.brainAssist === true && body.brainHarvest === true, brainFeedback: body.brainAssist === true && body.brainFeedback === true, brainAssistMemory: body.brainAssist === true && body.brainAssistMemory === true, brainAssistUi: body.brainAssist === true && body.brainAssistUi === true, brainInbox: body.brainAssist === true && (body.brainBriefs === true || body.brainWatch === true), brainSuggest: body.brainAssist === true && body.brainSuggest === true, brainLibrary: body.brainDocs === true && body.brainLibrary === true, brainRulebook: body.brainRulebook === true, brainSelfImprove: body.brainAssist === true && body.brainFeedback === true && body.brainSelfImprove === true, brainStudy: body.brainStudy === true, taSetupLibrary: body.taSetupLibrary === true, psv2Ew: body.psv2Ew === true, snV3: body.snV3 === true, snV4: body.snV4 === true, snPin: body.snPin === true, taBrief: body.taBrief === true, taBriefAutoload: body.taBrief === true && body.taBriefAutoload === true, taDrawV2: body.taDrawV2 === true };
}

const fetchFeatures = async (url: string): Promise<MarketFeatures> => {
  const res = await fetch(url, { cache: "no-store" });
  // Ném lỗi thay vì trả mặc định: SWR giữ câu trả lời tốt gần nhất, Gateway khởi động lại không làm các bảng biến mất giữa chừng.
  if (!res.ok) throw new Error(`features ${res.status}`);
  return TRY(parseMarketFeatures(await res.json()));
};

/**
 * T-255/253/254: xem thử trước khi bật cờ. CHỈ trên bản xem thử của Vercel và chỉ khi địa chỉ có `?thu=chart`: bật các cờ chart trên máy người mở.
 * Bản chính: `preview` luôn rỗng nên trả về nguyên giá trị Gateway báo.
 */
export function withPreview(f: MarketFeatures, preview: string | undefined, search: string): MarketFeatures {
  return preview === "1" && new URLSearchParams(search).get("thu") === "chart" ? { ...f, ta4h: true, taSeason: true, taMultiTf: true, timeSeasonCheck: true, timeCoreFix: true, taTimeEvents: true, taTimeContext: true, taTimeZone: true, taTimeSeason: true, taTimePlan: true, taTimeOnchart: true, taTimeRefine: true, taTimeSources: true } : f;
}
const TRY = (f: MarketFeatures) => withPreview(f, import.meta.env.VITE_PREVIEW_BUILD as string | undefined, typeof window === "undefined" ? "" : window.location.search);
const DEFAULTS = TRY(FEATURES_DEFAULT);

/**
 * T-259: hỏi lại khi người dùng quay về trang (thưa nhất 5 phút một lần) và thử lại ít lần khi lỗi. Trước đây chỉ hỏi một lần lúc mở trang:
 * trang mở sẵn từ trước khi bật cờ, hoặc mở đúng lúc Gateway khởi động lại, không bao giờ thấy phần mới cho tới khi tải lại.
 */
export function useMarketFeatures(): MarketFeatures {
  const { data } = useSWR<MarketFeatures>(marketUrl("/api/market/features"), fetchFeatures,
    { revalidateOnFocus: true, focusThrottleInterval: 5 * 60_000, dedupingInterval: 5 * 60_000, shouldRetryOnError: true, errorRetryInterval: 10_000, errorRetryCount: 4 });
  return data ?? DEFAULTS;
}
