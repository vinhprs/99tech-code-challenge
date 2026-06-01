let seq = 0;

/** Stable UUIDv7-shaped ids for tests (avoids loading uuid's ESM build in Jest). */
export function v7(): string {
  seq += 1;
  return `00000000-0000-7000-8000-${String(seq).padStart(12, "0")}`;
}
