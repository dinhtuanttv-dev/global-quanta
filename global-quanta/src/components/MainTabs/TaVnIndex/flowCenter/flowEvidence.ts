// Bảng bằng chứng tĩnh của Trung tâm Dòng tiền (T-053) — lấy từ T-052 mục B.1, đã đối chiếu nguồn (T-055).
// Không phải khuyến nghị mua/bán. Cập nhật khi có prereg mới (MF-r1…).
export type Verdict = "ĐẠT có điều kiện" | "KHÔNG ĐẠT" | "Sổ E2 bậc A" | "Mô tả";
export interface EvidenceRow { id: string; indicator: string; verdict: Verdict; result: string; source: string }

export const FLOW_EVIDENCE: readonly EvidenceRow[] = Object.freeze([
  { id: "stealth20", indicator: "Stealth 20 (hướng mua)", verdict: "Mô tả", result: "MF-r1 KHÔNG ĐẠT (19/12/2026): vào lệnh mở cửa T+1, sau phí 0,6%, so mã đủ điều kiện cùng ngày — T+10 −0,35%, KTC [−0,87; +0,18], n 2.192. Sổ research (gộp mua + bán, trước phí): T+3 54,4% vs nền 50,2%", source: "docs/dong-tien/mf-r1/KET_QUA.md; backend/src/market/research/feedback.js" },
  { id: "stealth5", indicator: "Stealth 5", verdict: "Sổ E2 bậc A", result: "T+3 51,8% vs 47,8%; T+10 54,9% vs 48,4% (gộp mua + bán, trước phí; chưa kiểm vào lệnh T+1); EV-4 ngày 27/11/2026: suy giảm", source: "backend/src/market/elite/signalRegistry.js; docs/ho-so-360-v3/03_TIN_HIEU_E2_TRONG_HO_SO.md" },
  { id: "sepa-s2", indicator: "SEPA S2 (SẴN SÀNG MUA + BREAKOUT, KL ≥ 1,4× TB50)", verdict: "ĐẠT có điều kiện", result: "OOS n=37, vượt trội T+20 +3,66%, KTC [+0,69; +7,33]; trong mẫu −0,48%; mẫu ngoài nhỏ — chỉ đúng setup SEPA", source: "backend/src/market/strategies/sepa/validation.js" },
  { id: "cvd-c6", indicator: "CVD phân kỳ tăng (BVC ngày, C6)", verdict: "KHÔNG ĐẠT", result: "OOS n=251, −0,47%/10 phiên, placebo p 0,37", source: "src/lib/ta-command-center/validation/chartSignalsReport.json" },
  { id: "pa-vol", indicator: "PA × Khối lượng (PA-VOL-r1)", verdict: "KHÔNG ĐẠT", result: "OOS n=5.473, 10 phiên sau phí; thêm KL xác nhận làm giảm 0,36 điểm % so với PA không KL", source: "docs/price-action-volume/02_RESULT.md" },
  { id: "pa-smc", indicator: "PA × SMC × KL (PA-SMC-r1)", verdict: "KHÔNG ĐẠT", result: "OOS n=1.549, 10 phiên sau phí −0,82%", source: "docs/price-action-volume/03_PA-SMC-r1_RESULT.md" },
  { id: "obp", indicator: "Order Block giữ vùng (OBP-r1)", verdict: "KHÔNG ĐẠT", result: "giữ vùng ≈ 50%, không hơn nền — chỉ là vùng tham chiếu", source: "src/components/MainTabs/TaVnIndex/SmcObOverlay.tsx" },
  { id: "wy", indicator: "Wyckoff Pro (WY-r1)", verdict: "KHÔNG ĐẠT", result: "H1 mua ngày, 20 phiên: −0,46% sau phí, p 0,57", source: "docs/wyckoff-pro/18_WY_R1_KET_QUA.md" },
  { id: "br1", indicator: "Độ rộng tăng 10 phiên (BR-1)", verdict: "KHÔNG ĐẠT", result: "chặng S2 +0,44 điểm %/tháng, p 0,22", source: "docs/pring/t050/ket-qua.md" },
  { id: "rrg", indicator: "RRG ngành (L3)", verdict: "KHÔNG ĐẠT", result: "OOS vượt trội VN-Index T+20 −2,02%, n=57", source: "backend/src/market/sectors/validation.js" },
  { id: "ife", indicator: "Ý đồ HMM (IFE_INTENT, trạng thái tích luỹ / phân phối)", verdict: "Mô tả", result: "sổ research: n 12.585, T+10 đúng 50,2% vs nền 49,5% — không lợi thế", source: "/api/market/research/overview (19/12/2026); backend/src/market/research/feedback.js" },
  { id: "fs1", indicator: "Trạng thái dòng tiền FS-v1 (Kéo / Đè / Hấp thụ / Chặn / Gom / Xả)", verdict: "Mô tả", result: "backtest mô tả 10/2025–12/2026 (n 43.013 mã-phiên): không trạng thái nào có vượt trội T+5 / T+10 khác 0; T+1 đảo nhẹ (sau Kéo −0,10%, sau Đè +0,12%) — mô tả quá khứ, không dự báo", source: "docs/dong-tien/fs-v1/KET_QUA.md; flowCenter/flowState.ts" },
  { id: "desc", indicator: "Delta/CVD, VPIN, lệnh lớn p99, hấp thụ, OBV/MFI/CMF, Volume Profile, AVWAP, khối ngoại ròng", verdict: "Mô tả", result: "chưa có kiểm định lợi thế độc lập", source: "docs/dong-tien/T-052-gpt-3-giai-phap.md §B.1.2" },
]);
