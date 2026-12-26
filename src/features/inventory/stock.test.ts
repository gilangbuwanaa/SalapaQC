import { describe, expect, it } from "vitest";
import { calculateStock } from "./stock";

describe("calculateStock", () => {
  it("menghitung masuk, keluar, dan penyesuaian", () => {
    expect(calculateStock([
      { kind: "in", quantity: 100 },
      { kind: "out", quantity: 30 },
      { kind: "adjustment", quantity: -2 },
    ])).toBe(68);
  });

  it("mengabaikan transaksi yang dibatalkan", () => {
    expect(calculateStock([
      { kind: "in", quantity: 5 },
      { kind: "out", quantity: 4, voided: true },
    ])).toBe(5);
  });

  it("menolak jumlah bukan bilangan bulat dan penyesuaian nol", () => {
    expect(() => calculateStock([{ kind: "in", quantity: 1.5 }])).toThrow();
    expect(() => calculateStock([{ kind: "adjustment", quantity: 0 }])).toThrow();
  });
});
