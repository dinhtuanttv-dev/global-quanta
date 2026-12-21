// T-130: nút "Đọc chữ từ ảnh" trong Tài liệu dự án — chỉ khi brainLibrary bật, chỉ cho PDF cần OCR, chỉ chủ dự án; lỗi Gateway hiện đúng lời.
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../../test/rtl-lite";
import { FEATURES_DEFAULT, parseMarketFeatures } from "../../../../hooks/useMarketFeatures";

const A = vi.hoisted(() => ({ lib: true, ocr: [] as string[], fail: null as string | null }));
const doc = (id: string, extra: Record<string, unknown> = {}) => ({ id, title: `Sách ${id}`, fileName: `${id}.pdf`, kind: "pdf", ticker: null, bytes: 2048, uploadedAt: "2026-12-20T03:00:00Z",
  pages: 3, rows: null, needsOcr: false, warnings: [], notes: [], storage: "volume", ...extra });
vi.mock("../../../../hooks/useMarketFeatures", async () => {
  const real = await vi.importActual<typeof import("../../../../hooks/useMarketFeatures")>("../../../../hooks/useMarketFeatures");
  return { ...real, useMarketFeatures: () => ({ ...real.FEATURES_DEFAULT, brainDocs: true, brainLibrary: A.lib }) };
});
vi.mock("../../../../lib/obsidian/brainDocsApi", async () => {
  const real = await vi.importActual<typeof import("../../../../lib/obsidian/brainDocsApi")>("../../../../lib/obsidian/brainDocsApi");
  return {
    ...real,
    getBrainDocsMe: async () => ({ userId: "u1", canUpload: true, kinds: ["pdf"], limits: { maxBytes: 1000, maxPdfPages: 200, maxCsvRows: 1 } }),
    listBrainDocs: async () => ({ docs: [doc("1111111111111111", { needsOcr: true }), doc("2222222222222222", { source: "library", volume: { k: 1, n: 2 } })], usage: { docs: 2, bytes: 1, maxDocs: 500, maxTotalBytes: 1e9, warn: false, storage: "volume" } }),
    startBrainDocOcr: async (id: string) => { if (A.fail) throw new Error(A.fail); A.ocr.push(id); return { status: { status: "running", done: 0, total: 3, error: null } }; },
  };
});
import ProjectDocs from "./ProjectDocs";

const flush = () => act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
afterEach(() => { cleanup(); A.lib = true; A.ocr = []; A.fail = null; });

describe("ProjectDocs — đọc chữ từ ảnh", () => {
  it("chỉ PDF cần OCR có nút; bấm → gọi Gateway và báo đang đọc; sách nạp từ thư viện ghi rõ tập", async () => {
    render(<ProjectDocs onClose={() => {}} />);
    await flush();
    expect(screen.getAllByTestId("project-docs-ocr")).toHaveLength(1);
    expect(document.body.textContent).toContain("nạp từ thư viện (tập 1/2)");
    fireEvent.click(screen.getByTestId("project-docs-ocr"));
    await flush();
    expect(A.ocr).toEqual(["1111111111111111"]);
    expect(screen.getByTestId("project-docs-ocr-msg").textContent).toMatch(/đang đọc chữ từ ảnh/);
  });
  it("lỗi Gateway hiện đúng lời; brainLibrary tắt thì không có nút", async () => {
    A.fail = "Đọc chữ từ ảnh chưa bật (cần khoá Gemini trả phí).";
    render(<ProjectDocs onClose={() => {}} />);
    await flush();
    fireEvent.click(screen.getByTestId("project-docs-ocr"));
    await flush();
    expect(screen.getByTestId("project-docs-ocr-msg").textContent).toBe(A.fail);
    cleanup(); A.lib = false;
    render(<ProjectDocs onClose={() => {}} />);
    await flush();
    expect(screen.queryByTestId("project-docs-ocr")).toBeNull();
  });
  it("công tắc brainLibrary cần brainDocs", () => {
    expect(FEATURES_DEFAULT.brainLibrary).toBe(false);
    expect(parseMarketFeatures({ brainLibrary: true }).brainLibrary).toBe(false);
    expect(parseMarketFeatures({ brainDocs: true, brainLibrary: true }).brainLibrary).toBe(true);
  });
});
