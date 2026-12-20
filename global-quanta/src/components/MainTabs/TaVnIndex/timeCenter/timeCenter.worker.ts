
import {
  buildTimeCenterInWorker,
  type TimeCenterInput,
  type TimeCenterModel,
} from "../../../../lib/time-center";

interface TimeWorkerPort {
  onmessage: ((event: MessageEvent<TimeCenterInput>) => void) | null;
  postMessage(value: TimeCenterModel | null): void;
}

const port = self as unknown as TimeWorkerPort;

port.onmessage = ({ data }) => {
  try {
    port.postMessage(buildTimeCenterInWorker(data));
  } catch {
    port.postMessage(null);
  }
};

export {};
