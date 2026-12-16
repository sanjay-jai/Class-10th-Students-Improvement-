export function normalizeCompare(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}
