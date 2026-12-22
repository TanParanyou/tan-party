import type { Metadata, Viewport } from "next";
import { Antonio, DM_Sans, IBM_Plex_Sans_Thai } from "next/font/google";
import type { ReactNode } from "react";
import { AppProviders } from "@/lib/providers";
import "./globals.css";

const antonio = Antonio({ subsets: ["latin"], weight: ["700"], variable: "--font-antonio" });
const dmSans = DM_Sans({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-dm-sans" });
const ibmPlexThai = IBM_Plex_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["500", "700"],
  variable: "--font-ibm-thai"
});

export const metadata: Metadata = { title: "TAN PARTY" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="th" className={`${antonio.variable} ${dmSans.variable} ${ibmPlexThai.variable}`}>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
