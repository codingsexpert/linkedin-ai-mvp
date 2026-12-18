"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Briefcase,
  Home,
  Search,
  Sparkles,
  UserCircle2,
  Users,
} from "lucide-react";

import { PERSONA_OPTIONS, usePersona } from "@/components/PersonaContext";

export function Navbar() {
  const pathname = usePathname();
  const { personaId, switchPersona } = usePersona();

  const navItems = [
    { href: "/", label: "Feed", icon: Home },
    { href: "/search", label: "Search & RAG", icon: Search },
    { href: "/network", label: "Network", icon: Users },
    { href: "/jobs", label: "Jobs", icon: Briefcase },
    { href: "/copilot", label: "Copilot", icon: Sparkles },
    { href: `/profile/${personaId}`, label: "Profile", icon: UserCircle2 },
    { href: "/ai-console", label: "AI Console", icon: Activity },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-[#e2e0da]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2 shrink-0">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[#0a66c2] text-white font-bold text-sm tracking-tight">
            in
          </span>
          <span className="font-semibold text-[15px] tracking-tight text-[#191919]">
            Link<span className="text-[#0a66c2]">AI</span>
          </span>
        </Link>

        <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/"
                ? pathname === "/"
                : href.startsWith("/profile")
                  ? pathname.startsWith("/profile")
                  : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex flex-col sm:flex-row items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs sm:text-[13px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "text-[#0a66c2] bg-[#eef5fc]"
                    : "text-[#5f6368] hover:text-[#191919] hover:bg-[#f4f2ee]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={active ? 2.25 : 1.75} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <select
          value={personaId}
          onChange={(e) => switchPersona(e.target.value)}
          aria-label="Active demo persona"
          className="hidden md:block text-xs rounded-full border border-[#d6d3cd] bg-[#f8fafc] px-2.5 py-1 font-medium text-[#191919] shrink-0"
        >
          {PERSONA_OPTIONS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label.split(" ")[0]} ({p.roleLabel})
            </option>
          ))}
        </select>
      </div>
    </header>
  );
}
