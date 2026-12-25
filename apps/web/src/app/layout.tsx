import type { Metadata, Viewport } from "next";
import { Antonio, DM_Sans, IBM_Plex_Sans_Thai, Noto_Sans_Thai, Nunito } from "next/font/google";
import type { ReactNode } from "react";
import { COLOR_MODE_SCRIPT } from "@/lib/color-mode-script";
import { AppProviders } from "@/lib/providers";
import "./globals.css";

const antonio = Antonio({ subsets: ["latin"], weight: ["700"], variable: "--font-antonio" });
const dmSans = DM_Sans({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-dm-sans" });
const ibmPlexThai = IBM_Plex_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["500", "700"],
  variable: "--font-ibm-thai"
});

// Admin pages only, so guests' phones never download them
const nunito = Nunito({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-nunito", preload: false });
const notoThai = Noto_Sans_Thai({
  subsets: ["thai"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-thai",
  preload: false
});

export const metadata: Metadata = { title: "TAN PARTY" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="th"
      // The script below sets data-mode before React starts
      suppressHydrationWarning
      className={`${antonio.variable} ${dmSans.variable} ${ibmPlexThai.variable} ${nunito.variable} ${notoThai.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: COLOR_MODE_SCRIPT }} />
      </head>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
