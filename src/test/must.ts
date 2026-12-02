/** Test helper: the value, or a thrown error naming what was missing (no `!` assertions). */
export function must<T>(value: T | null | undefined, what = "value"): T {
  if (value === null || value === undefined) throw new Error(`Expected ${what} to exist`);
  return value;
}
