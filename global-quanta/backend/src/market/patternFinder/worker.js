import { scanCatalog } from "./catalog.js";
import { detectOn, rehearseBatch } from "./rehearsal.js";
import { parentPort } from "node:worker_threads";
import { unpack } from "./transfer.js";
import { indexMarket, search } from "./search.js";
import { readSnapshot, writeSnapshot } from "./snapshot.js";
let index;
/** Ghi sau khi đã trả lời lượt quét đang chờ, để người dùng không phải đợi thêm phần nén và ghi đĩa. */
const SAVE_DELAY_MS = 1500;
parentPort.on("message", ({ data, day, q, save, open }) => {
  try {
    if (open) {
      let found = null;
      try {
        found = readSnapshot(open);
      } catch (e) {
        parentPort.postMessage({ note: "đọc kho bộ quét: " + e.message });
      }
      if (found) index = indexMarket(unpack(found.data), found.data.day);
      parentPort.postMessage({ ready: true, result: found?.meta ?? null });
    } else if (data) {
      index = indexMarket(unpack(data), day);
      parentPort.postMessage({ ready: true });
      if (save)
        setTimeout(() => {
          try {
            parentPort.postMessage({ savedMb: writeSnapshot(save.dir, save.meta, data) });
          } catch (e) {
            parentPort.postMessage({ note: "ghi kho bộ quét: " + e.message });
          }
        }, SAVE_DELAY_MS);
    } else if (q.tomorrow) parentPort.postMessage({ result: rehearseBatch(index, q.tomorrow.ctx, q.tomorrow.symbols) });
    else if (q.grade) parentPort.postMessage({ result: detectOn(index, q.grade) });
    else parentPort.postMessage({ result: q.catalog ? scanCatalog(index, q) : search(index, q) });
  } catch (err) {
    parentPort.postMessage({ error: err.message, status: err.statusCode });
  }
});
