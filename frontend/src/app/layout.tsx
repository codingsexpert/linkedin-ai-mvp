import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Navbar } from "@/components/Navbar";
import { PersonaProvider } from "@/components/PersonaContext";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "LinkAI — AI-Powered Professional Network MVP",
  description:
    "LinkedIn Clone MVP powered by hybrid BM25 + vector retrieval, grounded RAG citations, multi-agent career copilot, guardrails, and live AI telemetry.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans antialiased min-h-screen">
        <PersonaProvider>
          <Navbar />
          <main className="mx-auto max-w-6xl px-4 sm:px-6 py-6">{children}</main>
        </PersonaProvider>
      </body>
    </html>
  );
}
