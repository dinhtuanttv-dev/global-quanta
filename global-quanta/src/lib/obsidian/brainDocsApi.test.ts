// T-084: lớp gọi /api/brain/docs — gửi tệp thô kèm tên mã hoá, mã viết hoa, token đăng nhập; lỗi Gateway thành MarketApiError.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../services/api", () => ({ getAccessToken: async () => "tok-1" }));
import { acceptFor, deleteBrainDoc, uploadBrainDoc } from "./brainDocsApi";

describe("brainDocsApi", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("tải lên: POST thân thô, X-File-Name mã hoá, tiêu đề + mã trong query, có Bearer", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(JSON.stringify({ doc: { id: "x" }, duplicate: false }), { status: 201 }); });
    const f = new File(["a,b"], "Kết quả Q3.csv");
    await uploadBrainDoc(f, { title: " KQKD ", ticker: "vpl" });
    const { url, init } = calls[0];
    expect(url).toMatch(/\/api\/brain\/docs\?title=KQKD&ticker=VPL$/);
    expect(init.method).toBe("POST"); expect(init.body).toBe(f);
    const h = init.headers as Record<string, string>;
    expect(h["content-type"]).toBe("application/octet-stream");
    expect(h["x-file-name"]).toBe(encodeURIComponent("Kết quả Q3.csv"));
    expect(h.authorization).toBe("Bearer tok-1");
  });
  it("lỗi: giữ thông báo và mã trạng thái của Gateway", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ error: "Chỉ chủ dự án được tải lên hoặc xoá tài liệu." }), { status: 403 }));
    await expect(deleteBrainDoc("abc")).rejects.toMatchObject({ status: 403, message: "Chỉ chủ dự án được tải lên hoặc xoá tài liệu." });
  });
  it("accept theo loại Gateway nhận", () => { expect(acceptFor(["pdf", "xlsx"])).toBe(".pdf,.xlsx"); });
});
