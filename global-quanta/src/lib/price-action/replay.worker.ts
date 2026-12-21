import { frame } from "./replay";
import type { MarketPriceActionInput } from "./market";
let input: MarketPriceActionInput;
const cache = new Map<number, ReturnType<typeof frame>>();
self.onmessage = ({ data }: { data: { input?: MarketPriceActionInput; index: number } }) => {
  if (data.input) {
    input = data.input;
    cache.clear();
    return;
  }
  const index = data.index;
  try {
    const setups = cache.get(index) ?? frame(input, index);
    if (cache.size >= 16) cache.delete(cache.keys().next().value!);
    cache.set(index, setups);
    self.postMessage({ index, setups });
  } catch {
    self.postMessage({ index, error: true });
  }
};
