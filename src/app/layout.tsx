import type { Metadata, Viewport } from "next";
import "@fontsource-variable/cormorant-garamond/wght.css";
import "@fontsource-variable/cormorant-garamond/wght-italic.css";
import "@fontsource-variable/manrope/wght.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Elyne's tracker", template: "%s | Elyne's tracker" },
  description: "A lilac task tracker for every semester.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#f6f4f9",
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="haze" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="grain" aria-hidden="true" />
        {children}
      </body>
    </html>
  );
}
