import { z } from "zod";

export const stockInRowSchema = z.object({
  item_id: z.uuid(),
  jumlah: z.number().int().positive(),
  keterangan: z.string().trim().max(500),
});

export const stockInRowsSchema = z.array(stockInRowSchema).min(1).max(1000);

function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year.toString().padStart(4, "0")}-${month.toString().padStart(2, "0")}-${day.toString().padStart(2, "0")}`;
}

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

export function parseSpreadsheetDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(value);
    const get = (type: string) => parts.find((part) => part.type === type)?.value;
    const year = Number(get("year"));
    const month = Number(get("month"));
    const day = Number(get("day"));
    return isoDate(year, month, day);
  }

  if (typeof value === "number" && Number.isFinite(value) && value >= 1) {
    const milliseconds = Date.UTC(1899, 11, 30) + Math.round(value) * 86_400_000;
    const date = new Date(milliseconds);
    return isoDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  }

  if (typeof value === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    if (!match) return null;
    return isoDate(Number(match[1]), Number(match[2]), Number(match[3]));
  }
  return null;
}

export function isNotFutureDate(date: string, today = getJakartaToday()): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today;
}
