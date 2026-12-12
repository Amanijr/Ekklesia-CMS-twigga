export type SnapshotPoint = { date: string; value: number };

export const GROWTH_REPORTING_WINDOWS = [7, 30, 60, 90] as const;

export type GrowthReportingWindow = (typeof GROWTH_REPORTING_WINDOWS)[number];

export function parseGrowthReportingWindow(raw: number): GrowthReportingWindow {
  if ((GROWTH_REPORTING_WINDOWS as readonly number[]).includes(raw)) {
    return raw as GrowthReportingWindow;
  }
  return 30;
}

export function sortSnapshotPoints(points: SnapshotPoint[]): SnapshotPoint[] {
  return [...points].sort((a, b) => a.date.localeCompare(b.date));
}

/** Latest UTC snapshot date present in any series — actual dates only. */
export function latestSnapshotDate(
  series: Record<string, SnapshotPoint[] | undefined>,
): string | null {
  let latest: string | null = null;
  for (const rows of Object.values(series)) {
    for (const row of rows ?? []) {
      if (!latest || row.date > latest) latest = row.date;
    }
  }
  return latest;
}

export function snapshotWindowDelta(points: SnapshotPoint[]): {
  firstDate: string;
  lastDate: string;
  firstValue: number;
  lastValue: number;
  change: number;
} | null {
  const sorted = sortSnapshotPoints(points);
  if (sorted.length < 2) return null;
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  return {
    firstDate: first.date,
    lastDate: last.date,
    firstValue: first.value,
    lastValue: last.value,
    change: last.value - first.value,
  };
}

/**
 * Map actual snapshot points onto an SVG. X is observation index (not calendar
 * fill). Missing days are omitted — never interpolated or zero-filled.
 */
export function sparklineGeometry(
  points: SnapshotPoint[],
  opts: { width: number; height: number; padding?: number },
): {
  polyline: string | null;
  dots: Array<{ x: number; y: number; date: string; value: number }>;
} {
  const sorted = sortSnapshotPoints(points);
  const pad = opts.padding ?? 6;
  const innerW = Math.max(opts.width - pad * 2, 1);
  const innerH = Math.max(opts.height - pad * 2, 1);

  if (sorted.length === 0) {
    return { polyline: null, dots: [] };
  }

  const values = sorted.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;

  const xAt = (i: number) => {
    if (sorted.length === 1) return pad + innerW / 2;
    return pad + (i / (sorted.length - 1)) * innerW;
  };
  const yAt = (value: number) => {
    if (range === 0) return pad + innerH / 2;
    return pad + (1 - (value - min) / range) * innerH;
  };

  const dots = sorted.map((p, i) => ({
    x: xAt(i),
    y: yAt(p.value),
    date: p.date,
    value: p.value,
  }));

  if (dots.length === 1) {
    return { polyline: null, dots };
  }

  const polyline = dots
    .map((d, i) => `${i === 0 ? 'M' : 'L'}${d.x.toFixed(2)} ${d.y.toFixed(2)}`)
    .join(' ');
  return { polyline, dots };
}