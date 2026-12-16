// A4 (docs/than-den/07 C8, R49): phần thuần của micro.
import { describe, expect, it } from "vitest";
import { VOICE_CONSENT_KEY, giveConsent, hasConsent, heardTickers, normalizeTranscript, recognizerCtor, transcriptOf } from "./voice";

describe("core/voice", () => {
  it("tìm hàm dựng nhận dạng (chuẩn hoặc webkit); không có -> null (ẩn nút)", () => {
    class A {} class B {}
    expect(recognizerCtor({ SpeechRecognition: A, webkitSpeechRecognition: B })).toBe(A);
    expect(recognizerCtor({ webkitSpeechRecognition: B })).toBe(B);
    expect(recognizerCtor({})).toBeNull();
    expect(recognizerCtor(undefined)).toBeNull();
  });

  it("gộp mã đọc rời đúng 3 chữ cái thành chữ hoa", () => {
    expect(normalizeTranscript("f p t thế nào")).toBe("FPT thế nào");
    expect(normalizeTranscript("ép pê tê thế nào?")).toBe("FPT thế nào?");
    expect(normalizeTranscript("mã vê en em hôm nay")).toBe("mã VNM hôm nay");
    expect(normalizeTranscript("hát pê giê có trong danh mục không")).toBe("HPG có trong danh mục không");
    expect(normalizeTranscript("vê pê e lờ")).toBe("VPL");
    expect(normalizeTranscript("V P L.")).toBe("VPL.");
  });

  it("không đoán khi không đúng 3 chữ cái; câu thường giữ nguyên", () => {
    expect(normalizeTranscript("thị trường hôm nay")).toBe("thị trường hôm nay");
    expect(normalizeTranscript("em hỏi a")).toBe("em hỏi a");
    expect(normalizeTranscript("a b c d")).toBe("a b c d");
    expect(normalizeTranscript("FPT thế nào")).toBe("FPT thế nào");
    expect(normalizeTranscript("  điều   ước  ")).toBe("điều ước");
  });

  it("mã nghe được: chỉ cụm 3 chữ hoa đứng riêng, không trùng, tối đa 4", () => {
    expect(heardTickers("FPT và HPG, FPT nữa")).toEqual(["FPT", "HPG"]);
    expect(heardTickers("VNINDEX hôm nay")).toEqual([]);
    expect(heardTickers("thị trường hôm nay")).toEqual([]);
    expect(heardTickers("AAA BBB CCC DDD EEE")).toHaveLength(4);
  });

  it("ghép kết quả nhận dạng: chốt chỉ khi mọi phần đã chốt", () => {
    const r = (t: string, isFinal: boolean) => Object.assign([{ transcript: t }], { isFinal });
    expect(transcriptOf([r("FPT ", true), r("thế nào", false)])).toEqual({ text: "FPT thế nào", final: false });
    expect(transcriptOf([r(" FPT thế nào ", true)])).toEqual({ text: "FPT thế nào", final: true });
  });

  it("lời đồng ý lưu ở localStorage; kho lỗi -> coi như chưa đồng ý", () => {
    const m = new Map<string, string>();
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(hasConsent(s)).toBe(false);
    giveConsent(s);
    expect(m.get(VOICE_CONSENT_KEY)).toBe("1");
    expect(hasConsent(s)).toBe(true);
    expect(hasConsent({ getItem: () => { throw new Error("chặn"); } })).toBe(false);
    expect(hasConsent(null)).toBe(false);
  });
});
