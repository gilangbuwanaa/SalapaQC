import { describe, expect, it } from "vitest";
import { sanitizeHistorySearch } from "./history-validation";

describe("withdrawal history search", () => {
  it("sanitizes name and NIK filter input", () => {
    expect(sanitizeHistorySearch("Siti, 123% OR (x)! ")).toBe("Siti 123 OR x");
    expect(sanitizeHistorySearch("  ")).toBe("");
  });
});
