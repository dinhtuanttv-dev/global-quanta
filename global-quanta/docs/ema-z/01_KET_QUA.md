# EMA-Z (T-244): kết quả trên 2014–2020 — Mô tả, chưa kiểm định

Chạy một lần, 2026-12-26. Tiêu chí: `backend/src/market/structure/EMAZ-prereg.md`. Số đầy đủ: `EMAZ-report.json`.
Đối chứng = cổ phiếu tương tự (đà 120 phiên, biến động, thanh khoản) mua cùng ngày. Lãi tính sau phí 0,3% mỗi chiều.

## Bảng 4 nhóm
| Vùng | Điểm mua | Số lần | Có lãi sau 10 / 20 / 60 phiên (%) | Đối chứng 20 phiên (%) | Lãi TB 20 phiên (%) | Hơn đối chứng (điểm %, KTC 95%) | +10% trước / −7% trước (%) | Phán quyết |
|---|---|---|---|---|---|---|---|---|
| EMA21 | Hồi lên | 1359 | 48,1 / 48,7 / 48,2 | 47,7 | 0,37 | 0,25 [-0,29; 0,80] | 41,4 / 48,0 | KHÔNG ĐẠT |
| EMA21 | Tích lũy | 841 | 49,8 / 46,4 / 47,3 | 47,9 | 0,09 | -0,35 [-1,16; 0,45] | 40,5 / 47,7 | KHÔNG ĐẠT |
| EMA50 | Hồi lên | 1250 | 42,4 / 42,9 / 45,8 | 43,4 | -0,76 | -0,07 [-0,53; 0,37] | 34,6 / 53,2 | KHÔNG ĐẠT |
| EMA50 | Tích lũy | 800 | 43,0 / 40,9 / 44,1 | 43,2 | -1,51 | -0,30 [-0,99; 0,33] | 34,8 / 51,7 | KHÔNG ĐẠT |
| EMA80–100 | Hồi lên | 1087 | 41,8 / 42,7 / 44,0 | 44,1 | -1,13 | -0,49 [-1,15; 0,18] | 33,6 / 52,7 | KHÔNG ĐẠT |
| EMA80–100 | Tích lũy | 736 | 44,8 / 42,3 / 48,0 | 44,2 | -0,67 | 0,08 [-0,60; 0,75] | 34,5 / 49,7 | KHÔNG ĐẠT |
| MA200 | Hồi lên | 650 | 42,3 / 43,4 / 43,1 | 44,1 | -1,04 | -0,51 [-1,17; 0,14] | 30,3 / 52,6 | KHÔNG ĐẠT |
| MA200 | Tích lũy | 419 | 41,5 / 42,5 / 42,7 | 42,4 | -0,90 | 0,07 [-0,66; 0,78] | 30,5 / 49,2 | KHÔNG ĐẠT |

## Đợt thủng sâu quá 5% (mua phiên sau khi gãy)
| Vùng | Số lần | Có lãi 20 phiên (%) | Đối chứng (%) | Lãi TB (%) | Hơn đối chứng (điểm %, KTC 95%) |
|---|---|---|---|---|---|
| EMA21 | 644 | 46,3 | 44,8 | -1,31 | -0,61 [-1,72; 0,39] |
| EMA50 | 607 | 45,1 | 44,9 | -1,64 | -0,72 [-1,86; 0,37] |
| EMA80–100 | 476 | 46,4 | 46,2 | -1,41 | -0,97 [-2,63; 0,57] |
| MA200 | 363 | 49,6 | 51,2 | -1,25 | -2,31 [-4,93; -0,46] |

## Bộ lọc khối lượng, pinbar, bối cảnh (gộp 4 nhóm, 2 điểm mua)
"Nâng" = phần hơn đối chứng tăng thêm khi chỉ giữ sự kiện qua bộ lọc (điểm %). Chọn trên 2014–2017: Cạn khối lượng khi kéo ngược; Nhúng nông (≤1%). Cả hai **không đạt** khi kiểm trên 2018–2020.

| Bộ lọc | Số lần 2014–17 | Giữ (%) | Nâng 2014–17 | Số lần 2018–20 | Nâng 2018–20 (KTC 95%) |
|---|---|---|---|---|---|
| Cạn khối lượng khi kéo ngược | 1061 | 27,7 | 0,39 | 696 | 0,23 [-0,50; 1,00] |
| Bùng khối lượng khi lấy lại | 1050 | 27,4 | -0,71 | 910 | 0,03 [-0,57; 0,66] |
| Cạn khối lượng trong nền | 603 | 15,8 | 0,47 | 417 | 0,54 [-0,05; 1,18] |
| Có pinbar | 400 | 10,5 | -0,10 | 362 | 0,04 [-1,24; 1,19] |
| VN-Index trên SMA50 | 2726 | 71,2 | 0,00 | 2047 | -0,11 [-0,49; 0,25] |
| Cổ phiếu mạnh (top 30%) | 1203 | 31,4 | 0,17 | 1206 | -0,22 [-0,82; 0,44] |
| Đường dốc lên | 3746 | 97,9 | 0,03 | 3062 | 0,00 [-0,06; 0,07] |
| Nhúng nông (≤1%) | 2712 | 70,9 | 0,18 | 2156 | 0,02 [-0,26; 0,26] |
| Cạn rồi bùng | 83 | 2,2 | -1,24 | 41 | 1,55 [-1,79; 5,57] |
| Pinbar và bùng | 118 | 3,1 | -1,09 | 120 | -0,41 [-2,95; 2,03] |

## Phễu (số đợt)
| Vùng | Chạm | Có lúc thủng >5% | Lấy lại | Tích lũy | Hết hạn |
|---|---|---|---|---|---|
| EMA21 | 2011 | 759 | 1573 | 960 | 104 |
| EMA50 | 1796 | 753 | 1425 | 907 | 17 |
| EMA80–100 | 1540 | 588 | 1234 | 822 | 16 |
| MA200 | 938 | 430 | 713 | 452 | 4 |

## Giới hạn
- 2013–2020 đã được dùng nhiều lần; kết quả chỉ là mô tả. 2021–2026 chưa chạy.
- Sự kiện không đủ 3 đối chứng bị bỏ: EMA21 418, EMA50 405, EMA80–100 332, MA200 157 (tính cả điểm mua sau gãy). Phần bị bỏ có thể khác phần giữ lại.
- Đường giả nằm sát đường thật, nên so với nó chỉ phân biệt được chênh lệch lớn.
- Bản viết độc lập của GPT (`verify_gpt.mjs`, đã chỉnh hai quy ước ghép đối chứng theo tiêu chí làm rõ) khớp trên dữ liệu thật: số sự kiện lệch tối đa 1, phần hơn đối chứng lệch ≤ 0,004 điểm %. Bản này không tính đường giả, bộ lọc, khoảng tin cậy.
