import type { Metadata, Viewport } from "next";
import { Antonio, Noto_Sans_Thai, Nunito } from "next/font/google";
import type { ReactNode } from "react";
import { COLOR_MODE_SCRIPT } from "@/lib/color-mode-script";
import { AppProviders } from "@/lib/providers";
import "./globals.css";

const antonio = Antonio({ subsets: ["latin"], weight: ["700"], variable: "--font-antonio" });
const nunito = Nunito({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-nunito" });
const notoThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-thai"
});

export const metadata: Metadata = { title: "TAN PARTY" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="th"
      // The script below sets data-mode before React starts
      suppressHydrationWarning
      className={`${antonio.variable} ${nunito.variable} ${notoThai.variable}`}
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
