import Link from "next/link";
import { PublicWithdrawalForm } from "@/features/withdrawals/components/public-withdrawal-form";

export const metadata = { title: "Form Pengambilan | SalapaQC" };

export default function WithdrawalPage() {
  return (
    <main className="withdrawal-page-shell">
      <div className="withdrawal-page">
        <Link className="brand-mark" href="/">Salapa<span>QC</span></Link>
        <header className="withdrawal-header">
          <p className="eyebrow">DEPARTEMEN QUALITY CONTROL</p>
          <h1>Form pengambilan</h1>
          <p className="muted">Isi data diri dan barang yang dibutuhkan. Stok diperbarui setelah pengambilan berhasil.</p>
        </header>
        <PublicWithdrawalForm />
      </div>
    </main>
  );
}
