import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./globals.css";

export const metadata: Metadata = {
  title: "Payment Ready — Payment application checks for UK subcontractors",
  description:
    "Check valuations, catch missing evidence and prepare your application for payment before it goes to the main contractor.",
  icons: { icon: "/mark.svg" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-GB">
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
