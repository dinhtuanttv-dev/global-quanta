import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cong0JsonSchema, Cong0RecordSchema } from "../output";
import { analyzeCong0 } from "../index";
import { synthBars } from "../synthetic";

describe("JSON Schema đầu ra (mục 13)", () => {
  it("tệp schema đã lưu trùng với bản sinh từ zod", () => {
    const file = path.resolve(__dirname, "../schema/cong0-output.schema.json");
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual(JSON.parse(JSON.stringify(cong0JsonSchema())));
  });
  it("bản ghi thật đi qua lược đồ; trường bắt buộc mục 13 có mặt", () => {
    const rec = analyzeCong0(synthBars({ seed: 8, repeat: 2 }), { ma: "SYN" }).latest()!;
    expect(Cong0RecordSchema.safeParse(rec).success).toBe(true);
    expect(Object.keys(rec.khung.thang).sort()).toEqual(["do_doc", "huong", "tam", "tren_ma"]);
    expect(rec.nhan_bang_chung).toBe("MO_TA");
    for (const k of ["ma", "ngay", "as_of", "phien_ban", "chi_bao", "tin_hieu", "pha", "weinstein", "muc_phu_hop", "co", "khung", "nhan_bang_chung", "tuyen_bo"]) expect(rec).toHaveProperty(k);
  });
});
