export function getJakartaToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function isNotFutureDate(date: string, today = getJakartaToday()): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today;
}
