import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SalapaQC | Stok ATK & Label Pallet",
  description: "Aplikasi stok ATK dan label pallet Departemen QC.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
