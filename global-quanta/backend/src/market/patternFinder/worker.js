import { scanCatalog } from "./catalog.js";
import { parentPort } from "node:worker_threads";
import { unpack } from "./transfer.js";
import { indexMarket, search } from "./search.js";
let index;
parentPort.on("message", ({ data, day, q }) => {
  try {
    if (data) {
      index = indexMarket(unpack(data), day);
      parentPort.postMessage({ ready: true });
    } else parentPort.postMessage({ result: q.catalog ? scanCatalog(index, q) : search(index, q) });
  } catch (err) {
    parentPort.postMessage({ error: err.message, status: err.statusCode });
  }
});
