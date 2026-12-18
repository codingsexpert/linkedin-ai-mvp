"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Briefcase,
  ChevronDown,
  Home,
  LayoutGrid,
  MessageSquareText,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { PERSONA_OPTIONS, usePersona } from "@/components/PersonaContext";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { personaId, personaLabel, personaRole, switchPersona } = usePersona();
  const [searchText, setSearchText] = useState("");
  const [meOpen, setMeOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMeOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) {
      router.push("/search");
      return;
    }
    router.push(`/search?q=${encodeURIComponent(q)}`);
  }

  const primaryNav = [
    { href: "/", label: "Home", icon: Home, match: (p: string) => p === "/" },
    {
      href: "/network",
      label: "Network",
      icon: Users,
      match: (p: string) => p.startsWith("/network"),
    },
    { href: "/jobs", label: "Jobs", icon: Briefcase, match: (p: string) => p.startsWith("/jobs") },
    {
      href: "/copilot",
      label: "Copilot",
      icon: MessageSquareText,
      match: (p: string) => p.startsWith("/copilot"),
    },
    {
      href: "/search",
      label: "AI Search",
      icon: Sparkles,
      match: (p: string) => p.startsWith("/search"),
      badge: "RAG",
    },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-[#dfdedb]">
      <div className="mx-auto max-w-[1128px] px-4 h-[52px] flex items-center justify-between gap-3">
        {/* Left: LinkedIn-style brand mark + pill search bar */}
        <div className="flex items-center gap-2 flex-1 max-w-[340px]">
          <Link href="/" className="shrink-0" aria-label="LinkAI Home">
            <span className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[4px] bg-[#0a66c2] text-white font-bold text-[19px] leading-none tracking-tighter">
              in
            </span>
          </Link>
          <form onSubmit={handleSearch} className="relative flex-1 hidden sm:block">
            <Search
              className="h-4 w-4 text-black/60 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={2.2}
            />
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search people, posts, jobs or RAG"
              className="w-full h-[34px] rounded-full border border-black/20 bg-white focus:bg-[#edf3f8] pl-9 pr-4 text-[13px] text-black/90 placeholder:text-black/55 focus:outline-none focus:border-[#0a66c2] transition-colors"
            />
          </form>
        </div>

        {/* Center/Right: Classic stacked icon-above-label nav */}
        <nav className="flex items-center h-full">
          {primaryNav.map(({ href, label, icon: Icon, match, badge }) => {
            const active = match(pathname);
            return (
              <Link
                key={href}
                href={href}
                className={`relative flex flex-col items-center justify-center h-full px-3 md:px-4 min-w-[60px] md:min-w-[78px] text-[12px] transition-colors ${
                  active
                    ? "text-black/90 font-medium border-b-2 border-black/90"
                    : "text-black/60 hover:text-black/90 border-b-2 border-transparent"
                }`}
              >
                <span className="relative">
                  <Icon className="h-[21px] w-[21px]" strokeWidth={active ? 2.25 : 1.75} />
                  {badge && (
                    <span className="absolute -top-1.5 -right-4 rounded-full bg-[#cb112d] text-white text-[9px] font-bold px-1 leading-[14px]">
                      {badge}
                    </span>
                  )}
                </span>
                <span className="hidden sm:block mt-0.5 leading-tight whitespace-nowrap">
                  {label}
                </span>
              </Link>
            );
          })}

          {/* Me Dropdown (Profile + Persona Switcher) */}
          <div ref={menuRef} className="relative h-full">
            <button
              type="button"
              onClick={() => setMeOpen((prev) => !prev)}
              className={`flex flex-col items-center justify-center h-full px-3 md:px-4 min-w-[56px] md:min-w-[68px] text-[12px] border-b-2 transition-colors ${
                pathname.startsWith("/profile")
                  ? "text-black/90 border-black/90"
                  : "text-black/60 hover:text-black/90 border-transparent"
              }`}
            >
              <Avatar name={personaLabel} size="sm" />
              <span className="hidden sm:flex items-center gap-0.5 leading-tight text-[11px] -mt-0.5">
                Me <ChevronDown className="h-3 w-3" />
              </span>
            </button>

            {meOpen && (
              <div className="absolute right-0 top-[54px] w-[264px] card shadow-lg p-3 space-y-3 z-50">
                <div className="flex items-center gap-2.5 pb-2 border-b border-[#dfdedb]">
                  <Avatar name={personaLabel} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-black/90 truncate">{personaLabel}</p>
                    <p className="text-xs text-black/60">{personaRole} · Signed Bearer Token</p>
                  </div>
                </div>
                <Link
                  href={`/profile/${personaId}`}
                  onClick={() => setMeOpen(false)}
                  className="btn-secondary block text-center py-1 text-xs"
                >
                  View Profile & AI Twin
                </Link>
                <div className="space-y-1.5 pt-1 border-t border-[#dfdedb]">
                  <p className="text-[11px] font-semibold text-black/60 uppercase tracking-wide">
                    Switch Demo Persona
                  </p>
                  {PERSONA_OPTIONS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        switchPersona(p.id);
                        setMeOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs flex items-center justify-between ${
                        personaId === p.id
                          ? "bg-[#edf3f8] text-[#0a66c2] font-semibold"
                          : "hover:bg-[#f4f2ee] text-black/80"
                      }`}
                    >
                      <span>{p.label}</span>
                      <span className="text-[10px] opacity-75">{p.roleLabel}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="hidden md:block h-8 w-px bg-[#dfdedb] mx-1" />

          {/* Right: AI Console (replacing For Business slot) */}
          <Link
            href="/ai-console"
            className={`hidden md:flex flex-col items-center justify-center h-full px-3 min-w-[78px] text-[12px] border-b-2 transition-colors ${
              pathname.startsWith("/ai-console")
                ? "text-black/90 font-medium border-black/90"
                : "text-black/60 hover:text-black/90 border-transparent"
            }`}
          >
            <Activity className="h-[21px] w-[21px]" strokeWidth={1.85} />
            <span className="mt-0.5 leading-tight whitespace-nowrap">AI Console</span>
          </Link>

          <Link
            href="/network"
            className="hidden lg:flex flex-col items-center justify-center h-full px-3 min-w-[78px] text-[12px] text-black/60 hover:text-black/90 border-b-2 border-transparent"
          >
            <LayoutGrid className="h-[21px] w-[21px]" strokeWidth={1.75} />
            <span className="mt-0.5 leading-tight whitespace-nowrap">Recruiter</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
