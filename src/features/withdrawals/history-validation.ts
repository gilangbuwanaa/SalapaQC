export function sanitizeHistorySearch(value: string | undefined): string {
  return (value ?? "").normalize("NFKC").replace(/[^\p{L}\p{N} -]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}
