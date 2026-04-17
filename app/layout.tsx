import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "alex-07 · GHL Command Center",
  description: "Gestione operativa CRM GoHighLevel",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="it">
      <body>{children}</body>
    </html>
  );
}
