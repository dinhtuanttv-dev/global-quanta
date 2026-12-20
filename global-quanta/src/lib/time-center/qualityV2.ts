
import {
  distribution,
  field,
  na,
  type Distribution,
  type Field,
  type Quality,
} from "./types";
import type { QualityDetail } from "./v2Types";

export function worst(...values: readonly Quality[]): Quality {
  if (values.includes("na")) return "na";
  return values.includes("partial") ? "partial" : "ok";
}

export function sampleQuality(
  n: number,
  minimum = 10,
  full = 20,
): Quality {
  if (!Number.isFinite(n) || n < minimum) return "na";
  return n < full ? "partial" : "ok";
}

export function qualityDetail(
  dataQuality: Quality,
  sample: Quality = "ok",
): QualityDetail {
  return {
    dataQuality,
    sampleQuality: sample,
    validationStatus: "mo-ta",
  };
}

export function detailed<T>(
  source: Field<T>,
  dataQuality: Quality,
  sample: Quality = "ok",
): Field<T> {
  const quality = source.value === null
    ? "na"
    : worst(source.quality, dataQuality, sample);

  return {
    ...source,
    quality,
    detail: qualityDetail(dataQuality, sample),
  };
}

export function metric<T>(
  value: T | null,
  reason: string,
  dataQuality: Quality = "ok",
  sample: Quality = "ok",
): Field<T> {
  if (value === null || dataQuality === "na" || sample === "na") {
    return detailed(na<T>(reason), dataQuality, sample);
  }

  return detailed(field(value, reason), dataQuality, sample);
}

export function distributionV2(
  values: readonly number[],
  current?: number,
  dataQuality: Quality = "ok",
  warning?: string,
): Distribution {
  const d = distribution(values, current, warning);
  const n = d.n.value ?? 0;
  const small = sampleQuality(n);
  const full = sampleQuality(n, 20, 20);

  return {
    n: detailed(d.n, dataQuality, "ok"),
    median: detailed(d.median, dataQuality, small),
    min: detailed(d.min, dataQuality, small),
    max: detailed(d.max, dataQuality, small),
    p25: detailed(d.p25, dataQuality, full),
    p75: detailed(d.p75, dataQuality, full),
    percentile: detailed(d.percentile, dataQuality, full),
  };
}
