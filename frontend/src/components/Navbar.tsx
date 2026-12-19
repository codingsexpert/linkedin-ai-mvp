"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  Bell,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  Home,
  LayoutGrid,
  MessageSquareText,
  Route,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type { SearchSuggestionItem } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { PERSONA_OPTIONS, usePersona } from "@/components/PersonaContext";

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <strong className="font-bold text-black">{text.slice(idx, idx + q.length)}</strong>
      {text.slice(idx + q.length)}
    </>
  );
}

interface RecentSearchEntry {
  id: string;
  kind: "query" | "entity";
  label: string;
  subtitle?: string;
  entity_type?: string;
  degree?: string | null;
  verified_builder?: boolean;
  href: string;
  ts: number;
}

function loadRecent(personaId: string): RecentSearchEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(`linkai_recent_searches_v1_${personaId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentSearchEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRecent(personaId: string, items: RecentSearchEntry[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `linkai_recent_searches_v1_${personaId}`,
      JSON.stringify(items.slice(0, 30))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { personaId, personaLabel, personaRole, switchPersona, logout } = usePersona();
  const [searchText, setSearchText] = useState("");
  const [suggestions, setSuggestions] = useState<SearchSuggestionItem[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [showAllRecent, setShowAllRecent] = useState(false);
  const [recentItems, setRecentItems] = useState<RecentSearchEntry[]>([]);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestLatency, setSuggestLatency] = useState<number | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [openMenu, setOpenMenu] = useState<"me" | "biz" | null>(null);
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setRecentItems(loadRecent(personaId));
    setShowAllRecent(false);
  }, [personaId]);

  function recordRecent(entry: Omit<RecentSearchEntry, "ts">) {
    setRecentItems((prev) => {
      const filtered = prev.filter((item) => item.id !== entry.id);
      const next = [{ ...entry, ts: Date.now() }, ...filtered].slice(0, 30);
      saveRecent(personaId, next);
      return next;
    });
  }

  function removeRecent(id: string) {
    setRecentItems((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveRecent(personaId, next);
      return next;
    });
  }

  function clearAllRecent() {
    setRecentItems([]);
    saveRecent(personaId, []);
    setShowAllRecent(false);
  }

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
        setSuggestOpen(false);
        setShowAllRecent(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  // Debounced live typeahead with AbortController (prevents stale out-of-order responses)
  useEffect(() => {
    const q = searchText.trim();
    if (!q) {
      setSuggestions([]);
      setSuggestLatency(null);
      setActiveIndex(-1);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSuggestLoading(true);
      api
        .searchSuggest(q, personaId, controller.signal)
        .then((res) => {
          setSuggestions(res.suggestions);
          setSuggestLatency(res.latency_ms);
          setActiveIndex(-1);
          setSuggestOpen(true);
        })
        .catch((err: Error) => {
          if (err.name !== "AbortError") {
            setSuggestions([]);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setSuggestLoading(false);
        });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchText, personaId]);

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    if (activeIndex >= 0 && suggestions[activeIndex]) {
      const item = suggestions[activeIndex];
      recordRecent({
        id: `${item.entity_type}:${item.doc_id}`,
        kind: "entity",
        label: item.title,
        subtitle: item.subtitle,
        entity_type: item.entity_type,
        degree: item.degree,
        verified_builder: item.verified_builder,
        href: item.href,
      });
      setSuggestOpen(false);
      setShowAllRecent(false);
      router.push(item.href);
      return;
    }
    const q = searchText.trim();
    setSuggestOpen(false);
    setShowAllRecent(false);
    if (!q) {
      router.push("/search");
      return;
    }
    recordRecent({
      id: `query:${q.toLowerCase()}`,
      kind: "query",
      label: q,
      href: `/search?q=${encodeURIComponent(q)}`,
    });
    router.push(`/search?q=${encodeURIComponent(q)}`);
  }

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!suggestOpen || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === "Escape") {
      setSuggestOpen(false);
      setActiveIndex(-1);
    }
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
              onFocus={() => setSuggestOpen(true)}
              onChange={(e) => {
                setSearchText(e.target.value);
                setSuggestOpen(true);
                if (e.target.value.trim()) setShowAllRecent(false);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder={searchPlaceholder}
              autoComplete="off"
              aria-label="Search people, posts, jobs or RAG"
              aria-expanded={suggestOpen}
              aria-autocomplete="list"
              className="w-full h-[34px] rounded-full border border-black/25 bg-white focus:bg-[#edf3f8] pl-9 pr-4 text-[13px] text-black/90 placeholder:text-black/55 focus:outline-none focus:border-[#0a66c2] transition-colors"
            />

            {/* Recent Searches Panel (Exact Screenshot #1 Compact + Screenshot #2 Show All!) */}
            {suggestOpen && searchText.trim().length === 0 && (
              <div className="absolute left-0 top-[42px] w-[420px] max-w-[90vw] bg-white border border-[#dfdedb] rounded-lg shadow-[0_6px_24px_rgba(0,0,0,0.18)] overflow-hidden z-50">
                {recentItems.length === 0 ? (
                  <div className="px-4 py-5 text-center space-y-1">
                    <p className="text-[13px] font-semibold text-black/80">No recent searches</p>
                    <p className="text-[12px] text-black/50">
                      Search people, companies, posts, jobs or topics — your history will show here.
                    </p>
                  </div>
                ) : !showAllRecent ? (
                  <div className="py-3">
                    <div className="px-4 pb-2.5 flex items-center justify-between">
                      <span className="text-[14px] font-semibold text-black/90">Recent</span>
                      <button
                        type="button"
                        onClick={() => setShowAllRecent(true)}
                        className="text-[13px] font-semibold text-black/65 hover:text-[#0a66c2] hover:underline"
                      >
                        Show all
                      </button>
                    </div>

                    {/* Top horizontal row of up to 4 recent people/entities */}
                    {(() => {
                      const recentEntities = recentItems
                        .filter((r) => r.kind === "entity")
                        .slice(0, 4);
                      if (recentEntities.length === 0) return null;
                      return (
                        <div className="px-3 pb-3 grid grid-cols-4 gap-2">
                          {recentEntities.map((item) => (
                            <Link
                              key={item.id}
                              href={item.href}
                              onClick={() => {
                                recordRecent(item);
                                setSuggestOpen(false);
                              }}
                              className="flex flex-col items-center text-center gap-1.5 p-1.5 rounded-lg hover:bg-[#f4f2ee] transition-colors"
                            >
                              {item.entity_type === "user" ? (
                                <Avatar name={item.label} size="md" />
                              ) : (
                                <span className="h-11 w-11 rounded-md bg-[#191919] text-white flex items-center justify-center shrink-0">
                                  <Briefcase className="h-5 w-5" />
                                </span>
                              )}
                              <span className="text-[12px] font-semibold text-black/85 leading-tight line-clamp-2">
                                {item.label}
                              </span>
                            </Link>
                          ))}
                        </div>
                      );
                    })()}

                    {/* Recent text queries (up to 3) */}
                    {(() => {
                      const recentQueries = recentItems
                        .filter((r) => r.kind === "query")
                        .slice(0, 3);
                      if (recentQueries.length === 0) return null;
                      return (
                        <ul className="divide-y divide-[#dfdedb]/40">
                          {recentQueries.map((item) => (
                            <li key={item.id}>
                              <Link
                                href={item.href}
                                onClick={() => {
                                  recordRecent(item);
                                  setSuggestOpen(false);
                                }}
                                className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#f4f2ee] text-[14px] font-semibold text-black/90"
                              >
                                <Clock className="h-4 w-4 text-black/55 shrink-0" />
                                <span className="truncate">{item.label}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      );
                    })()}
                  </div>
                ) : (
                  <div>
                    <div className="px-4 py-3 border-b border-[#dfdedb] flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setShowAllRecent(false)}
                        className="inline-flex items-center gap-2 text-[14px] font-semibold text-black/90 hover:text-[#0a66c2]"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        <span>Recent</span>
                      </button>
                      <button
                        type="button"
                        onClick={clearAllRecent}
                        className="text-[13px] font-semibold text-black/65 hover:text-[#be123c] hover:underline"
                      >
                        Clear all
                      </button>
                    </div>
                    <ul className="max-h-[380px] overflow-y-auto divide-y divide-[#dfdedb]/50 py-1">
                      {recentItems.map((item) => (
                        <li
                          key={item.id}
                          className="group flex items-center gap-2 px-4 py-2.5 hover:bg-[#f4f2ee]"
                        >
                          <Link
                            href={item.href}
                            onClick={() => {
                              recordRecent(item);
                              setSuggestOpen(false);
                              setShowAllRecent(false);
                            }}
                            className="flex items-center gap-3 flex-1 min-w-0"
                          >
                            {item.kind === "query" ? (
                              <>
                                <Clock className="h-4 w-4 text-black/55 shrink-0" />
                                <span className="text-[14px] font-semibold text-black/90 truncate">
                                  {item.label}
                                </span>
                              </>
                            ) : (
                              <>
                                {item.entity_type === "user" ? (
                                  <Avatar name={item.label} size="sm" />
                                ) : (
                                  <span className="h-8 w-8 rounded bg-[#191919] text-white flex items-center justify-center shrink-0">
                                    <Briefcase className="h-4 w-4" />
                                  </span>
                                )}
                                <div className="min-w-0 flex-1 text-[13px] flex items-center gap-1.5 flex-wrap">
                                  <span className="font-semibold text-black/90 truncate">
                                    {item.label}
                                  </span>
                                  {item.verified_builder && (
                                    <CheckCircle2 className="h-3.5 w-3.5 text-black/65 shrink-0" />
                                  )}
                                  {item.degree && (
                                    <span className="text-[12px] text-black/50 shrink-0">
                                      · {item.degree}
                                    </span>
                                  )}
                                  {item.subtitle && (
                                    <span className="text-[12px] text-black/55 truncate min-w-0 flex-1">
                                      · {item.subtitle}
                                    </span>
                                  )}
                                </div>
                              </>
                            )}
                          </Link>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeRecent(item.id);
                            }}
                            aria-label="Remove from recent"
                            className="opacity-0 group-hover:opacity-100 p-1 rounded-full text-black/45 hover:text-black hover:bg-black/5 transition-opacity"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Live LinkedIn-style Typeahead Dropdown */}
            {suggestOpen && searchText.trim().length > 0 && (
              <div
                role="listbox"
                className="absolute left-0 top-[42px] w-[420px] max-w-[90vw] bg-white border border-[#dfdedb] rounded-lg shadow-[0_6px_24px_rgba(0,0,0,0.18)] overflow-hidden z-50"
              >
                {suggestLoading && suggestions.length === 0 ? (
                  <p className="px-4 py-3 text-[13px] text-black/55">Searching profiles...</p>
                ) : suggestions.length === 0 ? (
                  <p className="px-4 py-3 text-[13px] text-black/55">
                    No direct matches for &ldquo;{searchText.trim()}&rdquo; — press Enter for full
                    Hybrid RAG search.
                  </p>
                ) : (
                  <ul className="py-1 divide-y divide-[#dfdedb]/50">
                    {suggestions.map((item, idx) => {
                      const highlighted = idx === activeIndex;
                      return (
                        <li key={`${item.entity_type}-${item.doc_id}`}>
                          <Link
                            href={item.href}
                            role="option"
                            aria-selected={highlighted}
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={() => {
                              recordRecent({
                                id: `${item.entity_type}:${item.doc_id}`,
                                kind: "entity",
                                label: item.title,
                                subtitle: item.subtitle,
                                entity_type: item.entity_type,
                                degree: item.degree,
                                verified_builder: item.verified_builder,
                                href: item.href,
                              });
                              setSuggestOpen(false);
                            }}
                            className={`flex items-center gap-3 px-4 py-2.5 transition-colors ${
                              highlighted ? "bg-[#edf3f8]" : "hover:bg-[#f4f2ee]"
                            }`}
                          >
                            {item.entity_type === "user" ? (
                              <Avatar name={item.title} size="sm" />
                            ) : (
                              <span className="h-8 w-8 rounded bg-[#edf3f8] text-[#0a66c2] flex items-center justify-center shrink-0">
                                <Briefcase className="h-4 w-4" />
                              </span>
                            )}
                            <div className="min-w-0 flex-1 text-[13px] flex items-center gap-1.5 flex-wrap">
                              <span className="text-black/90 font-medium truncate">
                                <HighlightMatch text={item.title} query={searchText} />
                              </span>
                              {item.verified_builder && (
                                <CheckCircle2 className="h-3.5 w-3.5 text-black/65 shrink-0" />
                              )}
                              {item.degree && (
                                <span className="text-[12px] text-black/50 shrink-0">
                                  · {item.degree}
                                </span>
                              )}
                              <span className="text-[12px] text-black/55 truncate min-w-0 flex-1">
                                · {item.subtitle}
                              </span>
                            </div>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="border-t border-[#dfdedb] bg-white px-4 py-2.5 flex items-center justify-between">
                  <Link
                    href={`/search?q=${encodeURIComponent(searchText.trim())}`}
                    onClick={() => {
                      const q = searchText.trim();
                      if (q) {
                        recordRecent({
                          id: `query:${q.toLowerCase()}`,
                          kind: "query",
                          label: q,
                          href: `/search?q=${encodeURIComponent(q)}`,
                        });
                      }
                      setSuggestOpen(false);
                    }}
                    className="flex-1 text-center text-[13px] font-semibold text-[#0a66c2] hover:underline"
                  >
                    See all results
                  </Link>
                  {suggestLatency !== null && (
                    <span className="text-[10px] text-black/40 shrink-0 ml-2">
                      {suggestLatency}ms
                    </span>
                  )}
                </div>
              </div>
            )}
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
                  <div className="pt-2 mt-2 border-t border-[#dfdedb]">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        logout();
                      }}
                      className="w-full text-left text-[#be123c] font-semibold hover:underline"
                    >
                      Sign out / Switch account
                    </button>
                  </div>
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
