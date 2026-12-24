import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Hebrew, Rubik } from "next/font/google";
import "./globals.css";
import { PwaRegister } from "@/components/pwa-register";

// Plex for reading, Rubik for numbers and headings (round, sturdy digits that read fast in the sun).
const plex = IBM_Plex_Sans_Hebrew({
  subsets: ["hebrew", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex",
});
const rubik = Rubik({ subsets: ["hebrew", "latin"], weight: ["500", "600", "700"], variable: "--font-rubik" });

export const metadata: Metadata = {
  title: { default: "Earnet", template: "%s · Earnet" },
  description: "מעקב משמרות, משלוחים, טיפים והכנסות לשליחים",
  appleWebApp: { capable: true, title: "Earnet", statusBarStyle: "default" },
  icons: {
    icon: "/icons/favicon.png",
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#eef1f4",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl" className={`${plex.variable} ${rubik.variable}`}>
      <body className="min-h-dvh font-sans antialiased">
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
