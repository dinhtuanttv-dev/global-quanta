
import { quantile } from "./types";
import type { Interval } from "./v2Types";

/**
 * Các tham số được cố định trước khi xem kết quả.
 * Không chỉnh seed, cỡ khối, ngưỡng q hoặc số lượt theo dữ liệu 2025+.
 * UI sử dụng toàn bộ tiền tố hợp lệ đến thời điểm quan sát.
 */
export const SEASON_V2 = {
  monthSeed: 0x74630121,
  weekdaySeed: 0x74630122,
  permutations: 2000,
  maxBootstrap: 999,
  bootstrapWork: 1_200_000,
  minimumBootstrap: 199,
  maximumRows: 6000,
  minimumDescription: 10,
  minimumInference: 20,
  qLimit: 0.1,
} as const;

export interface SeasonObservation {
  readonly g: number;
  readonly block: number;
  readonly x: number;
}

export interface ResampledBucket {
  readonly medianCI95: Interval | null;
  readonly effect: number | null;
  readonly effectCI95: Interval | null;
  readonly p: number | null;
  readonly q: number | null;
  readonly clusters: number;
  readonly bootstrapN: number;
  readonly permutations: number;
}

/** Port hàm Wilson thuần từ monthly.js:46–55. */
export function wilson90(k: number, n: number): Interval | null {
  if (
    !Number.isInteger(n) ||
    !Number.isInteger(k) ||
    n <= 0 ||
    k < 0 ||
    k > n
  ) return null;

  const z = 1.6448536269514722;
  const z2 = z * z;
  const p = k / n;
  const den = 1 + z2 / n;
  const mid = (p + z2 / (2 * n)) / den;
  const half = z * Math.sqrt(
    p * (1 - p) / n + z2 / (4 * n * n),
  ) / den;

  return [
    Math.max(0, mid - half),
    Math.min(1, mid + half),
  ];
}

/**
 * BH với số giả thuyết cố định của họ.
 * Ô chưa đủ mẫu giữ null và tương đương p=1 khi tính hệ số m.
 * Không thu nhỏ họ sau khi xem dữ liệu.
 */
export function benjaminiHochberg(
  values: readonly (number | null)[],
  familySize = values.length,
): (number | null)[] {
  if (!Number.isInteger(familySize) || familySize < values.length) {
    throw new RangeError("Kích thước họ kiểm định không hợp lệ");
  }

  const entries: { p: number; i: number }[] = [];

  values.forEach((p, i) => {
    if (p === null) return;

    if (!Number.isFinite(p) || p < 0 || p > 1) {
      throw new RangeError("Giá trị p nằm ngoài khoảng từ 0 tới 1");
    }

    entries.push({ p, i });
  });

  entries.sort((a, b) => a.p - b.p || a.i - b.i);

  const output = new Array<number | null>(values.length).fill(null);
  let running = 1;

  for (let i = entries.length - 1; i >= 0; i--) {
    running = Math.min(
      running,
      entries[i].p * familySize / (i + 1),
    );

    // Về toán q ≥ p luôn đúng; kẹp lại để sai số số thực (p·m/m) không làm q nhỏ hơn p.
    output[entries[i].i] = Math.max(running, entries[i].p);
  }

  return output;
}

function random(seed: number): () => number {
  let state = (seed >>> 0) || 0x6d2b79f5;

  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function interval95(values: number[]): Interval | null {
  if (!values.length) return null;

  values.sort((a, b) => a - b);

  return [
    quantile(values, 0.025),
    quantile(values, 0.975),
  ];
}

function emptyBucket(clusters = 0): ResampledBucket {
  return {
    medianCI95: null,
    effect: null,
    effectCI95: null,
    p: null,
    q: null,
    clusters,
    bootstrapN: 0,
    permutations: 0,
  };
}

/**
 * Một họ gồm 12 tháng hoặc 5 thứ.
 *
 * Tháng dùng cụm năm dương lịch.
 * Thứ dùng cụm tuần ISO.
 *
 * Biến đích là trung vị nhóm trừ trung vị toàn mẫu cùng họ.
 * Mỗi lượt bootstrap lấy lại nguyên cụm với hoàn lại.
 * Hai trung vị được tính trên cùng một mẫu bootstrap.
 *
 * Phép kiểm hai phía dịch vòng nhãn trong từng cụm độc lập.
 * Chỉ dịch trên các ô có dữ liệu, giữ nguyên vị trí ô thiếu.
 *
 * Sắp xếp lợi suất một lần, dùng trọng số nguyên để tìm trung vị.
 * Không tạo và sắp xếp lại chuỗi giá trong từng lượt.
 */
export function resampleFamily(
  rows: readonly SeasonObservation[],
  k: 5 | 12,
  seed: number,
): ResampledBucket[] {
  const N = rows.length;
  const empty = () => Array.from({ length: k }, () => emptyBucket());

  if (N === 0 || N > SEASON_V2.maximumRows) return empty();

  const clusterIds = new Map<number, number>();
  const normalized: SeasonObservation[] = [];
  const clusterSets = Array.from({ length: k }, () => new Set<number>());

  for (const row of rows) {
    if (
      !Number.isFinite(row.x) ||
      !Number.isInteger(row.g) ||
      row.g < 0 ||
      row.g >= k ||
      !Number.isInteger(row.block)
    ) {
      throw new RangeError("Quan sát mùa vụ không hợp lệ");
    }

    if (!clusterIds.has(row.block)) {
      clusterIds.set(row.block, clusterIds.size);
    }

    const block = clusterIds.get(row.block)!;
    clusterSets[row.g].add(block);
    normalized.push({ ...row, block });
  }

  normalized.sort((a, b) => a.block - b.block || a.g - b.g);

  const blocks = clusterIds.size;

  if (blocks < SEASON_V2.minimumDescription) {
    return clusterSets.map(s => emptyBucket(s.size));
  }

  const order = normalized.slice().sort((a, b) => a.x - b.x);
  const first = new Int32Array(blocks + 1);
  const group = new Uint8Array(N);
  const ids = new Int32Array(N);
  const data = new Float64Array(N);
  const counts = new Int32Array(k);

  const index = new Map(
    normalized.map((r, i) => [r, i] as const),
  );

  for (let i = 0; i < N; i++) {
    const r = normalized[i];

    first[r.block + 1]++;
    group[i] = r.g;
    counts[r.g]++;
    ids[i] = index.get(order[i])!;
    data[i] = order[i].x;
  }

  for (let i = 1; i <= blocks; i++) {
    first[i] += first[i - 1];
  }

  const pool = (data[(N - 1) >> 1] + data[N >> 1]) / 2;

  const work = new Int32Array(k);
  const med = new Float64Array(k);
  const delta = new Float64Array(k);
  const hits = new Int32Array(k);
  const labels = group.slice();
  const weight = new Int32Array(blocks);

  const intervals = Array.from({ length: k }, () => ({
    median: [] as number[],
    effect: [] as number[],
  }));

  const eligible = Array.from({ length: k }, (_, g) =>
    counts[g] >= SEASON_V2.minimumInference &&
    clusterSets[g].size >= SEASON_V2.minimumInference &&
    counts[g] < N,
  );

  const permutations = eligible.some(Boolean)
    ? SEASON_V2.permutations
    : 0;

  const permutationRandom = random(seed);
  const bootstrapRandom = random(seed ^ 0x9e3779b9);

  for (let b = 0; b <= permutations; b++) {
    if (b > 0) {
      for (let j = 0; j < blocks; j++) {
        const start = first[j];
        const end = first[j + 1];
        const length = end - start;

        let p = start + Math.floor(permutationRandom() * length);

        for (let i = start; i < end; i++) {
          labels[i] = group[p++];
          if (p === end) p = start;
        }
      }
    }

    work.set(counts);

    // t giảm hai đơn vị cho mỗi quan sát.
    // t=1 là trung vị lẻ, t=2 và t=0 là hai phần tử giữa.
    for (let i = 0; i < N; i++) {
      const g = labels[ids[i]];
      const t = work[g];

      work[g] = t - 2;

      if (t === 1 || t === 2) {
        med[g] = data[i];
      } else if (t === 0) {
        med[g] = (med[g] + data[i]) / 2;
      }
    }

    for (let g = 0; g < k; g++) {
      const d = med[g] - pool;

      if (b === 0) {
        delta[g] = d;
      } else if (Math.abs(d) >= Math.abs(delta[g]) - 1e-15) {
        hits[g]++;
      }
    }
  }

  const B = Math.min(
    SEASON_V2.maxBootstrap,
    Math.floor(SEASON_V2.bootstrapWork / N),
  );

  if (B < SEASON_V2.minimumBootstrap) {
    return clusterSets.map(s => emptyBucket(s.size));
  }

  for (let b = 0; b < B; b++) {
    weight.fill(0);
    work.fill(0);

    let total = 0;

    for (let j = 0; j < blocks; j++) {
      const c = Math.floor(bootstrapRandom() * blocks);
      weight[c]++;
      total += first[c + 1] - first[c];

      for (let i = first[c]; i < first[c + 1]; i++) {
        work[group[i]]++;
      }
    }

    let reference = 0;
    med.fill(NaN);

    for (let i = 0; i < N; i++) {
      const w = 2 * weight[order[i].block];
      if (w === 0) continue;

      const g = order[i].g;
      const t = work[g];

      if (t === 0) {
        med[g] = (med[g] + data[i]) / 2;
      } else if (t > 0 && t <= w) {
        med[g] = data[i];
      }

      work[g] -= w;

      if (total === 0) {
        reference = (reference + data[i]) / 2;
      } else if (total > 0 && total <= w) {
        reference = data[i];
      }

      total -= w;
    }

    for (let g = 0; g < k; g++) {
      if (!Number.isFinite(med[g])) continue;

      intervals[g].median.push(med[g]);
      intervals[g].effect.push(med[g] - reference);
    }
  }

  const ps = eligible.map((valid, g) =>
    valid ? (1 + hits[g]) / (1 + permutations) : null,
  );

  const qs = benjaminiHochberg(ps, k);

  return intervals.map((values, g) => {
    const enough = counts[g] >= SEASON_V2.minimumDescription &&
      clusterSets[g].size >= SEASON_V2.minimumDescription &&
      values.median.length >= Math.ceil(B * 0.9);

    return {
      medianCI95: enough ? interval95(values.median) : null,
      effect: enough && counts[g] < N ? delta[g] : null,
      effectCI95: enough && counts[g] < N
        ? interval95(values.effect)
        : null,
      p: enough ? ps[g] : null,
      q: enough ? qs[g] : null,
      clusters: clusterSets[g].size,
      bootstrapN: enough ? values.median.length : 0,
      permutations: enough && eligible[g] ? permutations : 0,
    };
  });
}
