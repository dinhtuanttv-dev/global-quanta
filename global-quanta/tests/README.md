# Test do GPT viết

- **Chủ sở hữu:** GPT, ghi qua [`tools/ask_gpt.mjs`](../../tools/ask_gpt.mjs) (xem [AGENTS.md](../../AGENTS.md)).
- **Mã liên quan:** mã nguồn ở `../src/`; test co-located cạnh mã vẫn thuộc Claude.
- **Cách chạy:** `cd global-quanta && npx vitest run tests/`. Vitest tự nhận `*.test.ts(x)` ở đây.
- **Tên tệp:** `T-xxx-<chu-de>.test.ts`.
- **Kiểm duyệt:** Claude chạy và đọc từng assertion trước khi giữ. Test sai thì sửa hoặc bỏ, và ghi lý do vào [TASKS.md](../docs/TASKS.md).
