// T-084: hộp thoại Tài liệu dự án với API giả — chủ dự án tải lên (kiểm đuôi / kích thước trước khi gửi), xoá hai bước; khách chỉ xem;
// Gateway chưa bật cờ báo rõ. Thanh Obsidian chỉ có nút khi docs=true.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../../test/rtl-lite";

const A = vi.hoisted(() => ({
  canUpload: true, meError: null as null | { status: number; message: string },
  docs: [] as Record<string, unknown>[], uploads: [] as { name: string; title?: string; ticker?: string }[], deleted: [] as string[],
}));
const doc = (id: string, extra: Record<string, unknown> = {}) => ({ id, title: `Tài liệu ${id}`, fileName: `${id}.pdf`, kind: "pdf", ticker: null, bytes: 2048, uploadedAt: "2026-12-20T03:00:00Z",
  pages: 3, rows: null, needsOcr: false, warnings: [], notes: [`Global Quanta/60-Tai-lieu/2026/Tài liệu ${id} (${id.slice(0, 6)}).md`], storage: "volume", ...extra });

vi.mock("../../../../lib/obsidian/brainDocsApi", async () => {
  const real = await vi.importActual<typeof import("../../../../lib/obsidian/brainDocsApi")>("../../../../lib/obsidian/brainDocsApi");
  return {
    ...real,
    getBrainDocsMe: async () => {
      if (A.meError) throw Object.assign(new Error(A.meError.message), { status: A.meError.status });
      return { userId: "u1", canUpload: A.canUpload, kinds: ["pdf", "csv", "xlsx"], limits: { maxBytes: 1000, maxPdfPages: 200, maxCsvRows: 200000 } };
    },
    listBrainDocs: async () => {
      if (A.meError) throw Object.assign(new Error(A.meError.message), { status: A.meError.status });
      return { docs: A.docs, usage: { docs: A.docs.length, bytes: 2048 * A.docs.length, maxDocs: 500, maxTotalBytes: 2 * 1024 ** 3, warn: false, storage: "volume" } };
    },
    uploadBrainDoc: async (f: File, o: { title?: string; ticker?: string }) => {
      A.uploads.push({ name: f.name, ...o });
      const d = doc("abcdef0123456789", { title: o.title || f.name });
      A.docs = [d, ...A.docs];
      return { doc: d, duplicate: false };
    },
    deleteBrainDoc: async (id: string) => { A.deleted.push(id); A.docs = A.docs.filter((d) => d.id !== id); return { ok: true }; },
    downloadBrainDoc: async () => new Blob(["x"]),
  };
});

import ProjectDocs from "./ProjectDocs";
import ObsidianBar from "./ObsidianBar";
import type { ObsidianDesk } from "./useObsidianDesk";

const flush = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });
function pick(files: File[]) {
  const input = screen.getByTestId("project-docs-input") as HTMLInputElement;
  Object.defineProperty(input, "files", { value: files, configurable: true });
  return act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); for (let i = 0; i < 10; i++) await Promise.resolve(); });
}

describe("ProjectDocs", () => {
  beforeEach(() => { A.canUpload = true; A.meError = null; A.docs = [doc("1111111111111111")]; A.uploads = []; A.deleted = []; });
  afterEach(() => cleanup());

  it("chủ dự án: thấy ô tải lên, tải tệp hợp lệ, chặn đuôi lạ và tệp quá lớn trước khi gửi", async () => {
    render(<ProjectDocs onClose={() => {}} />);
    await flush();
    expect(screen.getAllByTestId("project-docs-item")).toHaveLength(1);
    expect((screen.getByTestId("project-docs-input") as HTMLInputElement).accept).toBe(".pdf,.csv,.tsv,.txt,.xlsx");
    fireEvent.change(screen.getByTestId("project-docs-title"), { target: { value: "BCTC Q3" } });
    fireEvent.change(screen.getByTestId("project-docs-ticker"), { target: { value: "vpl" } });
    await pick([new File(["%PDF-1.4"], "bctc.pdf")]);
    await flush();
    expect(A.uploads).toEqual([{ name: "bctc.pdf", title: "BCTC Q3", ticker: "VPL" }]);
    expect(screen.getByTestId("project-docs-progress").textContent).toMatch(/bctc\.pdf: đã thành thẻ/);
    expect(screen.getAllByTestId("project-docs-item")).toHaveLength(2);
    await pick([new File(["x"], "virus.exe"), new File(["x".repeat(2000)], "lon.csv")]);
    await flush();
    expect(A.uploads).toHaveLength(1);
    const text = screen.getByTestId("project-docs-progress").textContent ?? "";
    expect(text).toMatch(/virus\.exe: không nhận loại tệp này/); expect(text).toMatch(/lon\.csv: lớn hơn/);
  });

  it("xoá cần bấm hai lần; Giữ lại huỷ", async () => {
    render(<ProjectDocs onClose={() => {}} />);
    await flush();
    fireEvent.click(screen.getByTestId("project-docs-delete"));
    expect(A.deleted).toEqual([]);
    fireEvent.click(screen.getByText("Giữ lại"));
    expect(screen.queryByTestId("project-docs-confirm-delete")).toBeNull();
    fireEvent.click(screen.getByTestId("project-docs-delete"));
    fireEvent.click(screen.getByTestId("project-docs-confirm-delete"));
    await flush();
    expect(A.deleted).toEqual(["1111111111111111"]);
    expect(screen.getByTestId("project-docs-empty")).toBeTruthy();
  });

  it("khách: chỉ xem danh sách, không có ô tải lên hay nút xoá; Gateway chưa bật cờ thì báo rõ", async () => {
    A.canUpload = false;
    render(<ProjectDocs onClose={() => {}} />);
    await flush();
    expect(screen.getByTestId("project-docs-readonly")).toBeTruthy();
    expect(screen.getByTestId("project-docs-userid").textContent).toBe("u1");
    expect(screen.queryByTestId("project-docs-input")).toBeNull();
    expect(screen.queryByTestId("project-docs-delete")).toBeNull();
    cleanup();
    A.meError = { status: 404, message: "Không tìm thấy" };
    render(<ProjectDocs onClose={() => {}} />);
    await flush();
    expect(screen.getByTestId("project-docs-error").textContent).toMatch(/FEATURE_BRAIN_DOCS/);
  });

  it("thanh Obsidian: docs=false không có nút (y như main); docs=true mở hộp thoại", async () => {
    const desk = { prefs: { vault: "", folder: "Ca-nhan/Phong-hop" }, status: null, brain: false, run: vi.fn() } as unknown as ObsidianDesk;
    render(<ObsidianBar desk={desk} unsaved={[]} />);
    expect(screen.queryByTestId("obsidian-docs-open")).toBeNull();
    cleanup();
    render(<ObsidianBar desk={desk} unsaved={[]} docs />);
    fireEvent.click(screen.getByTestId("obsidian-docs-open"));
    await flush();
    expect(screen.getByTestId("project-docs")).toBeTruthy();
  });
});
