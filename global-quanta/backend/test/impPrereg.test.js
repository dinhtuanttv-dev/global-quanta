// IMP-r1 (docs/vi-mo-tac-dong/03): khoá bản đăng ký trước — sửa tệp prereg là test đỏ. Muốn đổi luật thì đăng ký IMP-r2 mới.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const LOCKED = "42df32704e76d56641d089b2070425e4672927f4184d7530873db5f9352d90cb";
const file = new URL("../src/market/research/impact/IMP-r1-prereg.md", import.meta.url);

test("IMP-r1-prereg.md khớp mã băm đã khoá (so trên LF)", () => {
  const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  assert.equal(createHash("sha256").update(text).digest("hex"), LOCKED);
});

test("IMP-r1 nằm ngoài họ Holm IMPACT và chưa có báo cáo", () => {
  const fam = readFileSync(new URL("../src/market/research/impact/IMPACT-FAMILY.md", import.meta.url), "utf8");
  assert.equal(fam.includes("IMP-r1"), false);
  assert.throws(() => readFileSync(new URL("../src/market/research/impact/IMP-r1-report.json", import.meta.url)));
});
