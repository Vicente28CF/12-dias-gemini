import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "La Correspondencia de Santa",
  description:
    "Envía tu carta al Polo Norte y recibe una postal navideña de Santa Claus.",
  icons: {
    icon: "/papa-noel.ico",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full bg-[#1a0405] text-[#fffaf2] font-sans selection:bg-[#f5cb7a]/25 selection:text-white">
        {children}
      </body>
    </html>
  );
}
