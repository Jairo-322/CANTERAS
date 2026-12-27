/* eslint-disable @next/next/no-page-custom-font, @next/next/google-font-display */
import type { Metadata } from "next";
import ThemeToaster from "@/components/ui/ThemeToaster";
import "./globals.css";

export const metadata: Metadata = {
  title: "Dashboard General — CANTERAS",
  description: "Panel de gestión de la escuela de fútbol CANTERAS.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="dark h-full">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=Red+Hat+Display:wght@600;700&family=Red+Hat+Mono:wght@500;600&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full bg-light-surface text-light-on-surface font-body antialiased dark:bg-dark-surface dark:text-dark-on-surface">
        {children}
        <ThemeToaster />
      </body>
    </html>
  );
}
