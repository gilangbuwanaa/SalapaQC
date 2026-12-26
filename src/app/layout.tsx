import type { Metadata } from "next";
import { JetBrains_Mono, Poppins } from "next/font/google";
import "./globals.css";

const poppins = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-sans" });
const jetBrainsMono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "SalapaQC | Stok ATK & Label Pallet",
  description: "Aplikasi stok ATK dan label pallet Departemen QC.",
  icons: { icon: "/brand/logo-sqc.png", apple: "/brand/logo-sqc.png" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body className={`${poppins.variable} ${jetBrainsMono.variable}`}>{children}</body>
    </html>
  );
}
