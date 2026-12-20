
import {
  buildTimeCenter,
  type TimeCenterInput,
  type TimeCenterModel,
} from "../../../../lib/time-center";

interface TimeWorkerPort {
  onmessage: ((event: MessageEvent<TimeCenterInput>) => void) | null;
  postMessage(value: TimeCenterModel | null): void;
}

// tsconfig hiện dùng DOM, không khai báo WebWorker toàn cục.
// Giới hạn kiểu trong phạm vi riêng của module worker.
const port = self as unknown as TimeWorkerPort;

port.onmessage = ({ data }) => {
  try {
    port.postMessage(buildTimeCenter(data));
  } catch {
    port.postMessage(null);
  }
};

export {};
