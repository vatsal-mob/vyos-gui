export function pollInterval(base: number, failures: number) {
  return Math.min(base * 2 ** Math.min(failures, 4), Math.max(base, 60_000));
}
