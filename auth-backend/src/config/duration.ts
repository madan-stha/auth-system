export const DURATION_PATTERN = /^[1-9]\d*[smhd]$/;

const SECONDS = { s: 1, m: 60, h: 3600, d: 86400 };

/** Seconds in a duration such as "30s", "15m", "12h" or "7d". */
export function durationToSeconds(duration: string): number {
  if (!DURATION_PATTERN.test(duration)) {
    throw new Error(`Invalid duration "${duration}", expected e.g. "15m"`);
  }
  return parseInt(duration, 10) * SECONDS[duration.slice(-1)];
}
