import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Guest appearances",
  description:
    "A podcast feed of new episodes where the people you follow are actually the guest.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
