import { describe, expect, it } from "vitest";
import { currentJakartaMonth, parseReportFilters } from "./reporting";

describe("admin report filters", () => {
  it("defaults to the current month in Asia/Jakarta", () => {
    expect(currentJakartaMonth(new Date("2026-12-31T18:00:00.000Z"))).toEqual({ from: "2027-01-01", to: "2027-01-01" });
  });

  it("accepts a filtered period and rejects a future or reversed range", () => {
    expect(parseReportFilters({ dari: "2026-12-01", sampai: "2026-12-20" }, "2026-12-26").error).toBeNull();
    expect(parseReportFilters({ dari: "2026-12-27", sampai: "2026-12-27" }, "2026-12-26").error).toContain("masa depan");
    expect(parseReportFilters({ dari: "2026-12-20", sampai: "2026-12-01" }, "2026-12-26").error).toContain("Tanggal awal");
  });
});
