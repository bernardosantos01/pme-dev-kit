import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { config } from "@/core/config";
import "./globals.css";

export const metadata: Metadata = {
  title: config().tema.nomeAplicacao,
  description: `Plataforma interna de ${config().nome}`,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-PT" style={{ "--primaria": config().tema.corPrimaria } as CSSProperties}>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
