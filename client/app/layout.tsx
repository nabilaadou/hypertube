import type { Metadata, Viewport } from "next";
import { DM_Sans } from "next/font/google";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { SmoothScroll } from "./components/smooth-scroll";
import "./globals.css";

const bodyFont = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans" });
const quoteFont = localFont({
  src: "./fonts/Firjar-Arabic.woff2",
  weight: "100 800",
  variable: "--font-firjar-arabic",
  adjustFontFallback: false,
  declarations: [{ prop: "font-stretch", value: "75% 125%" }],
});

export const metadata: Metadata = {
  title: "Hypertube",
};

export const viewport: Viewport = { viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <head><link rel="stylesheet" href="https://use.typekit.net/xge5mkk.css" /></head>
      <body className={`${bodyFont.variable} ${quoteFont.variable}`}>
        <SmoothScroll>{children}</SmoothScroll>
      </body>
    </html>
  );
}
