import { z } from "zod";
import { getJakartaToday, isNotFutureDate } from "../stock-in/validation";

const dateSchema = z.iso.date();
const itemIdSchema = z.uuid();

export type ReportFilters = { from: string; to: string; itemId: string | null; error: string | null };

export function currentJakartaMonth(now = new Date()) {
  const today = getJakartaToday(now);
  return { from: `${today.slice(0, 7)}-01`, to: today };
}

export function parseReportFilters(
  params: { dari?: string; sampai?: string; barang?: string },
  today = getJakartaToday(),
): ReportFilters {
  const defaults = currentJakartaMonth(new Date(`${today}T12:00:00+07:00`));
  const fromInput = params.dari || defaults.from;
  const toInput = params.sampai || defaults.to;
  const fromValid = dateSchema.safeParse(fromInput).success && isNotFutureDate(fromInput, today);
  const toValid = dateSchema.safeParse(toInput).success && isNotFutureDate(toInput, today);
  const itemParsed = params.barang ? itemIdSchema.safeParse(params.barang) : null;
  const error = !fromValid || !toValid
    ? "Tanggal harus valid dan tidak boleh di masa depan."
    : fromInput > toInput
      ? "Tanggal awal harus lebih awal atau sama dengan tanggal akhir."
      : params.barang && !itemParsed?.success
        ? "Filter barang tidak valid."
        : null;
  return {
    from: error ? defaults.from : fromInput,
    to: error ? defaults.to : toInput,
    itemId: itemParsed?.success ? itemParsed.data : null,
    error,
  };
}
