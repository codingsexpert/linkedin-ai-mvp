import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { MessagingDock } from "@/components/MessagingDock";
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
      <body className="font-sans antialiased min-h-screen pb-14">
        <PersonaProvider>
          <Navbar />
          <main className="mx-auto max-w-[1128px] px-4 py-6">{children}</main>
          <MessagingDock />
        </PersonaProvider>
      </body>
    </html>
  );
}
