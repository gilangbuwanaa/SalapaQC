import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SalapaQC",
    short_name: "SalapaQC",
    description: "Aplikasi stok ATK dan label pallet Departemen QC.",
    start_url: "/",
    display: "standalone",
    background_color: "#E5E7EB",
    theme_color: "#34C759",
    icons: [{ src: "/brand/logo-sqc.png", sizes: "any", type: "image/png" }],
  };
}
