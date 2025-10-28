import type { Metadata } from "next";
import {Bricolage_Grotesque, Geist, Geist_Mono, Inter} from "next/font/google";
import "./globals.css";
import Providers from "@/app/Providers";

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage-grotesque",
  subsets: ["latin"],
});

const inter = Inter({
    subsets: ["latin"],
    variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "TROP",
  description: "Znajdź zaginionego pupila",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pl">
      <body
        className={` ${bricolage.variable} ${inter.variable} antialiased`}
      >
      <Providers>
          {children}
      </Providers>

      </body>
    </html>
  );
}
