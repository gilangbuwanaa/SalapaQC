export type StockMovement =
  | { kind: "in"; quantity: number; voided?: boolean }
  | { kind: "out"; quantity: number; voided?: boolean }
  | { kind: "adjustment"; quantity: number; voided?: boolean };

export function calculateStock(movements: readonly StockMovement[]): number {
  return movements.reduce((stock, movement) => {
    if (movement.voided) return stock;
    if (!Number.isInteger(movement.quantity)) {
      throw new Error("Jumlah pergerakan stok harus berupa bilangan bulat.");
    }
    if (movement.kind !== "adjustment" && movement.quantity <= 0) {
      throw new Error("Barang masuk dan keluar harus lebih besar dari nol.");
    }
    if (movement.kind === "adjustment" && movement.quantity === 0) {
      throw new Error("Penyesuaian stok tidak boleh nol.");
    }
    if (movement.kind === "in") return stock + movement.quantity;
    if (movement.kind === "out") return stock - movement.quantity;
    return stock + movement.quantity;
  }, 0);
}
