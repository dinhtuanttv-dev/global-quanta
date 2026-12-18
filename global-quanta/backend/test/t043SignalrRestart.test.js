// T-043: stop() + start() liền nhau (watchdog L2) không được sinh socket mồ côi khi sự kiện close của socket cũ đến muộn.
import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { SignalRConnection } from "../src/market/stream/signalrConnection.js";

const sockets = [];
class FakeWS extends EventEmitter {
  static OPEN = 1;
  constructor() { super(); this.readyState = 0; this.sent = []; this.closed = false; sockets.push(this); setImmediate(() => { this.readyState = 1; this.emit("open"); }); }
  send(x) { this.sent.push(x); }
  close() { this.closed = true; this.readyState = 3; setTimeout(() => this.emit("close"), 30); } // close đến muộn
  terminate() { this.close(); }
}
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
const live = () => sockets.filter((s) => !s.closed);

test("restart: close muộn của socket cũ không đặt thêm vòng kết nối, không tick trùng", async () => {
  sockets.length = 0;
  const msgs = [];
  const states = [];
  const conn = new SignalRConnection({
    channel: "X:FPT", onMessage: (m) => msgs.push(m), onStatus: (s) => states.push(s), getToken: async () => "t",
    WebSocketImpl: FakeWS, hubRequest: async (url) => (String(url).includes("negotiate") ? { ConnectionToken: "c" } : { Response: "started" }),
  });
  conn.start();
  await tick(20);
  assert.equal(live().length, 1);
  const old = sockets[0];
  conn.stop(); conn.start(); // watchdog L2
  await tick(20);
  old.emit("message", JSON.stringify({ M: [{ H: "FcMarketDataV2Hub", M: "Broadcast", A: [JSON.stringify({ DataType: "X", Content: "{}" })] }] }));
  await tick(1_800); // đủ để vòng thử lại 1–2 s (nếu bị đặt nhầm) chạy
  assert.equal(live().length, 1, `chỉ còn một socket mở (có ${live().length})`);
  assert.equal(sockets.length, 2, `chỉ tạo 2 socket (có ${sockets.length})`);
  assert.equal(msgs.length, 0, "socket cũ đang đóng không phát tick");
  assert.equal(conn.state, "connected");
  conn.stop();
  await tick(50);
});
