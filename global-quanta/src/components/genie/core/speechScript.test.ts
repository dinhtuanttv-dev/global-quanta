import { describe, expect, it } from "vitest";
import { SPEECH_TAIL, speechChunks, speechScript, spellLetters, toSpokenText } from "./speechScript";

describe("toSpokenText (T-198)", () => {
  it("phần trăm có dấu đọc thành tăng/giảm — lỗi thật 23/12: '(-2,4%)' bị đọc thành 'tăng'", () => {
    expect(toSpokenText("MSN (-2,4%)")).toBe("em ét en, giảm 2,4 phần trăm");
    expect(toSpokenText("VNM +1,2%")).toBe("vê en em tăng 1,2 phần trăm");
    expect(toSpokenText("cách giá 4%")).toBe("cách giá 4 phần trăm");
    expect(toSpokenText("lãi −3,5%")).toBe("lãi giảm 3,5 phần trăm");
  });
  it("ngoặc đóng ngay trước dấu chấm không để lại ', .'", () => {
    expect(toSpokenText("FPT đang trong danh mục (-2,4%).")).toBe("ép pê tê đang trong danh mục, giảm 2,4 phần trăm.");
  });
  it("số âm không có phần trăm → 'âm'", () => {
    expect(toSpokenText("Khối ngoại: -350 tỷ")).toBe("Khối ngoại: âm 350 tỷ");
  });
  it("mã cổ phiếu và viết tắt đánh vần kiểu Việt; USD/VND đọc theo nghĩa", () => {
    expect(spellLetters("FPT")).toBe("ép pê tê");
    expect(toSpokenText("FPT và HPG trong Elite HL")).toBe("ép pê tê và hát pê giê trong Elite hát e lờ");
    expect(toSpokenText("Phiên ATC")).toBe("Phiên a tê xê");
    expect(toSpokenText("giá 25.000 VND")).toBe("giá 25.000 đồng");
  });
  it("chỉ số, T+, ngày, ký hiệu", () => {
    expect(toSpokenText("VN-Index tăng")).toBe("vi en in đéc tăng");
    expect(toSpokenText("về T+3")).toBe("về tê cộng 3");
    expect(toSpokenText("phiên 15/12/2026")).toBe("phiên ngày 15 tháng 12 năm 2026");
    expect(toSpokenText("Giá → vùng mua · hạng 3")).toBe("Giá sang vùng mua, hạng 3");
    expect(toSpokenText("**Kết luận**: giữ")).toBe("Kết luận: giữ");
  });
  it("giữ nguyên số thập phân và dấu chấm hàng nghìn", () => {
    expect(toSpokenText("mức dừng 118.000, tiền mặt 4,8%")).toBe("mức dừng 118.000, tiền mặt 4,8 phần trăm");
  });
  it("chữ thường trong câu không bị đánh vần", () => {
    expect(toSpokenText("Thị trường hôm nay ổn")).toBe("Thị trường hôm nay ổn");
  });
});

describe("speechScript", () => {
  it("câu trả lời nhiều dòng: chỉ đọc dòng kết luận + câu báo chi tiết trên màn hình", () => {
    const s = speechScript("FPT đang trong danh mục, hạng 3.\n- Mức dừng 118.000\n- RSI 61");
    expect(s).toBe(`ép pê tê đang trong danh mục, hạng 3. ${SPEECH_TAIL}`);
  });
  it("một dòng ngắn: đọc trọn, không thêm câu đuôi", () => {
    expect(speechScript("Chào bạn, đèn đã sáng.")).toBe("Chào bạn, đèn đã sáng.");
  });
  it("đoạn dài nhiều câu: cắt còn 2 câu", () => {
    const long = Array.from({ length: 6 }, (_, i) => `Câu số ${i + 1} khá dài để vượt ngưỡng đọc tóm tắt của Thần đèn`).join(". ") + ".";
    const s = speechScript(long);
    expect(s.startsWith("Câu số 1")).toBe(true);
    expect(s).toContain("Câu số 2");
    expect(s).not.toContain("Câu số 3");
    expect(s.endsWith(SPEECH_TAIL)).toBe(true);
  });
  it("full: đọc mọi dòng", () => {
    expect(speechScript("A1 kết luận.\n- ý một\n- ý hai", "full")).toBe("A1 kết luận. ý một. ý hai");
  });
});

describe("speechChunks", () => {
  it("đoạn đầu đứng riêng để phát sớm, các câu sau gộp ≤ 200 ký tự", () => {
    const c = speechChunks("Câu một. Câu hai. Câu ba. Câu bốn.");
    expect(c).toEqual(["Câu một.", "Câu hai. Câu ba. Câu bốn."]);
  });
  it("câu quá dài cắt theo dấu phẩy, không đoạn nào quá 400", () => {
    const longSentence = Array.from({ length: 30 }, (_, i) => `vế số ${i}`).join(", ") + ".";
    const c = speechChunks(longSentence);
    expect(c.length).toBeGreaterThan(1);
    for (const x of c) expect(x.length).toBeLessThanOrEqual(400);
    expect(c.join(" ").replace(/\s+/g, " ")).toBe(longSentence);
  });
  it("chuỗi rỗng → không đoạn nào", () => {
    expect(speechChunks("")).toEqual([]);
  });
});
