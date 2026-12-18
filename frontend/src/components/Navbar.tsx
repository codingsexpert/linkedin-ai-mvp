"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Bell,
  Briefcase,
  ChevronDown,
  FileText,
  Home,
  LayoutGrid,
  MessageSquareText,
  Route,
  Search,
  ShieldCheck,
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
  const [openMenu, setOpenMenu] = useState<"me" | "biz" | null>(null);
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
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

  const searchPlaceholder = pathname.startsWith("/jobs")
    ? "Describe the job you want"
    : "Search";

  const primaryNav = [
    { href: "/", label: "Home", icon: Home, match: (p: string) => p === "/", dot: true },
    {
      href: "/network",
      label: "Network",
      icon: Users,
      match: (p: string) => p.startsWith("/network"),
    },
    { href: "/jobs", label: "Jobs", icon: Briefcase, match: (p: string) => p.startsWith("/jobs") },
    {
      href: "/messaging",
      label: "Messaging",
      icon: MessageSquareText,
      match: (p: string) => p.startsWith("/messaging"),
    },
    {
      href: "/notifications",
      label: "Notifications",
      icon: Bell,
      match: (p: string) => p.startsWith("/notifications"),
      badge: "3",
    },
  ];

  return (
    <header ref={navRef} className="sticky top-0 z-40 bg-white border-b border-[#dfdedb]">
      <div className="mx-auto max-w-[1128px] px-4 h-[52px] flex items-center justify-between gap-3">
        {/* Left: LinkedIn blue square + pill search bar */}
        <div className="flex items-center gap-2 flex-1 max-w-[330px]">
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
              placeholder={searchPlaceholder}
              className="w-full h-[34px] rounded-full border border-black/25 bg-white focus:bg-[#edf3f8] pl-9 pr-4 text-[13px] text-black/90 placeholder:text-black/55 focus:outline-none focus:border-[#0a66c2] transition-colors"
            />
          </form>
        </div>

        {/* Center/Right: Exact desktop LinkedIn nav rhythm */}
        <nav className="flex items-center h-full">
          {primaryNav.map(({ href, label, icon: Icon, match, dot, badge }) => {
            const active = match(pathname);
            return (
              <Link
                key={href}
                href={href}
                className={`relative flex flex-col items-center justify-center h-full px-2.5 md:px-4 min-w-[54px] md:min-w-[78px] text-[12px] transition-colors ${
                  active
                    ? "text-black/90 font-medium border-b-2 border-black/90"
                    : "text-black/60 hover:text-black/90 border-b-2 border-transparent"
                }`}
              >
                <span className="relative">
                  <Icon className="h-[21px] w-[21px]" strokeWidth={active ? 2.25 : 1.75} />
                  {dot && !active && (
                    <span className="absolute -top-0.5 -right-1 h-2.5 w-2.5 rounded-full bg-[#cb112d] ring-2 ring-white" />
                  )}
                  {badge && (
                    <span className="absolute -top-1.5 -right-2.5 rounded-full bg-[#cb112d] text-white text-[10px] font-bold px-1 leading-[15px] min-w-[16px] text-center">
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

          {/* Me Dropdown (exact Screenshot #6) */}
          <div className="relative h-full">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === "me" ? null : "me"))}
              className={`flex flex-col items-center justify-center h-full px-2.5 md:px-3 min-w-[54px] md:min-w-[66px] text-[12px] border-b-2 transition-colors ${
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

            {openMenu === "me" && (
              <div className="absolute right-0 top-[56px] w-[272px] bg-white border border-[#dfdedb] rounded-lg shadow-[0_4px_18px_rgba(0,0,0,0.16)] overflow-hidden z-50">
                <div className="p-3 space-y-2.5 border-b border-[#dfdedb]">
                  <div className="flex items-start gap-2.5">
                    <Avatar name={personaLabel} size="md" />
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-black/90 truncate">
                        {personaLabel}
                      </p>
                      <p className="text-[12px] text-black/65 leading-snug">
                        {personaRole} · Signed Bearer Auth
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href={`/profile/${personaId}`}
                      onClick={() => setOpenMenu(null)}
                      className="btn-secondary text-center py-1 text-[12px]"
                    >
                      View profile
                    </Link>
                    <Link
                      href="/copilot"
                      onClick={() => setOpenMenu(null)}
                      className="btn-primary text-center py-1 text-[12px]"
                    >
                      AI Copilot
                    </Link>
                  </div>
                </div>

                <div className="p-3 space-y-2 border-b border-[#dfdedb] text-[13px]">
                  <p className="font-semibold text-black/90">Account & Persona</p>
                  <Link
                    href="/ai-console"
                    onClick={() => setOpenMenu(null)}
                    className="flex items-center gap-2 text-black/75 hover:text-black font-medium"
                  >
                    <span className="h-3.5 w-3.5 rounded-[2px] bg-[#e7a33e] shrink-0" />
                    Open AI Observability Console
                  </Link>
                  <div className="space-y-1 pt-1">
                    {PERSONA_OPTIONS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          switchPersona(p.id);
                          setOpenMenu(null);
                        }}
                        className={`w-full text-left px-2 py-1 rounded text-[12px] flex items-center justify-between ${
                          personaId === p.id
                            ? "bg-[#edf3f8] text-[#0a66c2] font-semibold"
                            : "hover:bg-[#f4f2ee] text-black/75"
                        }`}
                      >
                        <span>{p.label}</span>
                        <span className="text-[10px] opacity-75">{p.roleLabel}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3 space-y-1.5 text-[13px] text-black/70">
                  <p className="font-semibold text-black/90">Manage</p>
                  <Link
                    href="/"
                    onClick={() => setOpenMenu(null)}
                    className="block hover:underline"
                  >
                    Posts & Activity
                  </Link>
                  <Link
                    href="/jobs"
                    onClick={() => setOpenMenu(null)}
                    className="block hover:underline"
                  >
                    Job Match Scores
                  </Link>
                  <Link
                    href="/search"
                    onClick={() => setOpenMenu(null)}
                    className="block hover:underline"
                  >
                    Hybrid Search & RAG
                  </Link>
                </div>
              </div>
            )}
          </div>

          <div className="hidden md:block h-8 w-px bg-[#dfdedb] mx-1" />

          {/* For Business 2-column Mega Menu (exact Screenshot #7) */}
          <div className="relative h-full hidden md:block">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === "biz" ? null : "biz"))}
              className="flex flex-col items-center justify-center h-full px-3 min-w-[82px] text-[12px] text-black/60 hover:text-black/90 border-b-2 border-transparent"
            >
              <LayoutGrid className="h-[21px] w-[21px]" strokeWidth={1.8} />
              <span className="mt-0.5 leading-tight flex items-center gap-0.5 whitespace-nowrap">
                For Business <ChevronDown className="h-3 w-3" />
              </span>
            </button>

            {openMenu === "biz" && (
              <div className="absolute right-0 top-[56px] w-[520px] bg-white border border-[#dfdedb] rounded-lg shadow-[0_6px_24px_rgba(0,0,0,0.16)] grid grid-cols-2 overflow-hidden z-50">
                <div className="p-5 border-r border-[#dfdedb] space-y-4">
                  <h3 className="text-[16px] font-semibold text-black/90">My AI Apps</h3>
                  {[
                    {
                      href: "/search",
                      label: "Hybrid Search & RAG",
                      Icon: Sparkles,
                      color: "text-[#0a66c2]",
                    },
                    {
                      href: "/copilot",
                      label: "Multi-Agent Copilot",
                      Icon: MessageSquareText,
                      color: "text-[#0a66c2]",
                    },
                    {
                      href: `/profile/${personaId}`,
                      label: "Resume Parser & Twin",
                      Icon: FileText,
                      color: "text-[#057642]",
                    },
                    {
                      href: "/ai-console",
                      label: "AI Observability",
                      Icon: Activity,
                      color: "text-[#b45309]",
                    },
                    {
                      href: "/network",
                      label: "Warm Intro Graph",
                      Icon: Route,
                      color: "text-[#0a66c2]",
                    },
                  ].map(({ href, label, Icon, color }) => (
                    <Link
                      key={label}
                      href={href}
                      onClick={() => setOpenMenu(null)}
                      className="flex items-center gap-3 text-[13px] font-semibold text-black/85 hover:text-[#0a66c2]"
                    >
                      <Icon className={`h-5 w-5 ${color}`} />
                      <span>{label}</span>
                    </Link>
                  ))}
                </div>

                <div className="p-5 space-y-3.5">
                  <h3 className="text-[16px] font-semibold text-black/90">
                    Explore AI Engineering
                  </h3>
                  {[
                    {
                      href: "/network",
                      title: "Hire with AI",
                      sub: "NL recruiter filters + semantic candidate ranking",
                    },
                    {
                      href: "/ai-console",
                      title: "Guardrails & Breakers",
                      sub: "Indirect injection defense & provider failover",
                    },
                    {
                      href: "/search",
                      title: "BM25 + Vector RRF",
                      sub: "Inspect per-stage ranking scores live",
                    },
                    {
                      href: "/copilot",
                      title: "Bounded Self-Check Loop",
                      sub: "Watch Claim Verifier catch & retry fake claims",
                    },
                    {
                      href: "/ai-console",
                      title: "Versioned Prompts & Cache",
                      sub: "YAML prompt registry + semantic cosine cache",
                    },
                  ].map((item) => (
                    <Link
                      key={item.title}
                      href={item.href}
                      onClick={() => setOpenMenu(null)}
                      className="block group"
                    >
                      <p className="text-[13px] font-semibold text-black/85 group-hover:text-[#0a66c2]">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-black/55 leading-snug">{item.sub}</p>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <Link
            href="/ai-console"
            className={`hidden lg:flex flex-col items-center justify-center h-full px-3 min-w-[74px] text-[12px] border-b-2 transition-colors ${
              pathname.startsWith("/ai-console")
                ? "text-black/90 font-medium border-black/90"
                : "text-black/60 hover:text-black/90 border-transparent"
            }`}
          >
            <ShieldCheck className="h-[21px] w-[21px]" strokeWidth={1.85} />
            <span className="mt-0.5 leading-tight whitespace-nowrap">AI Console</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
