import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HighlightHub",
  description: "Galaxon control room",
  icons: {
    icon: "/icon-hh.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
