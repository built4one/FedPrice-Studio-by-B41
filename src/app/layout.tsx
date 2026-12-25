import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "FedPrice: find and price federal bids", template: "%s | FedPrice" },
  description: "Find federal work you can bid on, then turn the solicitation into a priced, checked, ready-to-send bid. Built for contractors without a full-time pricer, and for pricing teams that have outgrown Excel.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
