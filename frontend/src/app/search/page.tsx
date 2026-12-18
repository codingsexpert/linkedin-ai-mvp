"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  Layers,
  MessageSquare,
  Package,
  Search,
  ShieldAlert,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Users,
  Wrench,
  Zap,
} from "lucide-react";
import { api } from "@/lib/api";
import type { RAGResponse, SearchResponse, SearchResultItem, VerticalEntityType } from "@/lib/types";
import { Avatar } from "@/components/Avatar";

type SearchMode = "hybrid" | "bm25" | "vector";

const VERTICAL_TABS: { key: "" | VerticalEntityType; label: string }[] = [
  { key: "", label: "All" },
  { key: "post", label: "Posts" },
  { key: "job", label: "Jobs" },
  { key: "group", label: "Groups" },
  { key: "course", label: "Courses" },
  { key: "company", label: "Companies" },
  { key: "user", label: "People" },
  { key: "product", label: "Products" },
  { key: "school", label: "Schools" },
  { key: "event", label: "Events" },
  { key: "service", label: "Services" },
];

function getEntityIcon(type: VerticalEntityType) {
  switch (type) {
    case "post":
      return MessageSquare;
    case "job":
      return Briefcase;
    case "company":
      return Building2;
    case "group":
      return Users;
    case "course":
      return BookOpen;
    case "product":
      return Package;
    case "school":
      return GraduationCap;
    case "event":
      return CalendarDays;
    case "service":
      return Wrench;
    default:
      return Layers;
  }
}

function getEntityHref(item: SearchResultItem): string {
  if (item.entity_type === "user") return `/profile/${item.doc_id}`;
  if (item.entity_type === "job") return `/copilot?jobId=${item.doc_id}`;
  if (item.entity_type === "post") return "/";
  return `/search?q=${encodeURIComponent(item.title)}&entity_types=${item.entity_type}`;
}

function SearchWorkspace() {
  const searchParams = useSearchParams();
  const initialQ = searchParams.get("q") || "artificial intelligence";
  const initialType = (searchParams.get("entity_types") || "") as "" | VerticalEntityType;

  const [query, setQuery] = useState(initialQ);
  const [mode, setMode] = useState<SearchMode>("hybrid");
  const [entityType, setEntityType] = useState<"" | VerticalEntityType>(initialType);
  const [searchRes, setSearchRes] = useState<SearchResponse | null>(null);
  const [ragRes, setRagRes] = useState<RAGResponse | null>(null);
  const [showRag, setShowRag] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expandedScores, setExpandedScores] = useState<Record<string, boolean>>({});
  const [feedbackSent, setFeedbackSent] = useState("");

  const executeSearch = useCallback(
    async (
      targetQuery: string,
      targetType: "" | VerticalEntityType,
      targetMode: SearchMode
    ) => {
      const q = targetQuery.trim();
      if (!q) return;
      setLoading(true);
      setError("");
      setFeedbackSent("");
      try {
        const [s, r] = await Promise.all([
          api.search({
            q,
            mode: targetMode,
            entity_types: targetType || undefined,
          }),
          api.askNetwork(q, 5).catch(() => null),
        ]);
        setSearchRes(s);
        if (r) setRagRes(r);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const paramQ = searchParams.get("q") || "artificial intelligence";
    const paramType = (searchParams.get("entity_types") || "") as "" | VerticalEntityType;
    setQuery(paramQ);
    setEntityType(paramType);
    void executeSearch(paramQ, paramType, mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  function handleTabChange(nextType: "" | VerticalEntityType) {
    setEntityType(nextType);
    void executeSearch(query, nextType, mode);
  }

  function handleModeChange(nextMode: SearchMode) {
    setMode(nextMode);
    void executeSearch(query, entityType, nextMode);
  }

  async function sendFeedback(rating: 1 | -1) {
    if (!ragRes?.trace_id) return;
    try {
      await api.submitFeedback(ragRes.trace_id, rating, "From vertical search page");
      setFeedbackSent(rating === 1 ? "Helpful logged" : "Issue logged");
    } catch {
      // ignore
    }
  }

  const facetCounts = searchRes?.facet_counts ?? {};
  const availableFacets = VERTICAL_TABS.filter(
    (t) => t.key !== "" && (facetCounts[t.key] ?? 0) > 0
  );

  return (
    <div className="space-y-4">
      {/* Top Horizontal LinkedIn Filter Pill Bar (exact Screenshot order!) */}
      <div className="card px-4 py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
        {VERTICAL_TABS.map((tab) => {
          const active = entityType === tab.key;
          const count = tab.key === "" ? undefined : facetCounts[tab.key];
          return (
            <button
              key={tab.label}
              type="button"
              onClick={() => handleTabChange(tab.key)}
              className={`px-3.5 py-1 rounded-full text-[13px] font-semibold border whitespace-nowrap transition-colors ${
                active
                  ? "bg-[#01754f] text-white border-[#01754f]"
                  : "bg-white text-black/70 border-black/25 hover:bg-[#f4f2ee]"
              }`}
            >
              {tab.label}
              {count ? ` (${count})` : ""}
            </button>
          );
        })}
      </div>

      {/* Exact 3-column LinkedIn Search Results Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[210px_minmax(0,1fr)_280px] gap-6 items-start">
        {/* Left: On this page */}
        <aside className="card p-3.5 space-y-2 hidden lg:block sticky top-[70px]">
          <h2 className="text-[15px] font-semibold text-black/90">On this page</h2>
          <ul className="space-y-1 text-[13px]">
            <li>
              <button
                type="button"
                onClick={() => handleTabChange("")}
                className={`w-full text-left px-2 py-1.5 rounded ${
                  entityType === ""
                    ? "font-semibold text-[#0a66c2] bg-[#edf3f8]"
                    : "text-black/70 hover:bg-[#f4f2ee]"
                }`}
              >
                All results
              </button>
            </li>
            {availableFacets.map((tab) => (
              <li key={tab.key}>
                <button
                  type="button"
                  onClick={() => handleTabChange(tab.key)}
                  className={`w-full text-left px-2 py-1.5 rounded flex items-center justify-between ${
                    entityType === tab.key
                      ? "font-semibold text-[#0a66c2] bg-[#edf3f8]"
                      : "text-black/70 hover:bg-[#f4f2ee]"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="text-[11px] text-black/50">{facetCounts[tab.key]}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        {/* Center Column */}
        <section className="space-y-3 min-w-0">
          {/* Compact Search + Retrieval Mode Header */}
          <div className="card p-3.5 space-y-2.5">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-black/55 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void executeSearch(query, entityType, mode);
                  }}
                  placeholder="Search topics, posts, jobs, companies, schools, events..."
                  className="w-full h-9 rounded-full border border-black/25 pl-9 pr-4 text-[13px] focus:outline-none focus:border-[#0a66c2]"
                />
              </div>
              <button
                type="button"
                onClick={() => void executeSearch(query, entityType, mode)}
                disabled={loading || !query.trim()}
                className="btn-primary px-4 h-9 text-[13px] shrink-0"
              >
                {loading ? "Searching..." : "Search"}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5">
                <span className="text-black/55 font-medium">Ranking:</span>
                {(["hybrid", "bm25", "vector"] as SearchMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleModeChange(m)}
                    className={`px-2.5 py-0.5 rounded-full font-semibold border ${
                      mode === m
                        ? "bg-[#0a66c2] text-white border-[#0a66c2]"
                        : "bg-white text-black/70 border-black/20 hover:border-[#0a66c2]"
                    }`}
                  >
                    {m === "hybrid" ? "Hybrid (RRF)" : m.toUpperCase()}
                  </button>
                ))}
              </div>
              {searchRes && (
                <span className="text-black/55">
                  Intent:{" "}
                  <strong className="text-black/85 capitalize">
                    {searchRes.detected_intent || "all"}
                  </strong>{" "}
                  · {searchRes.total_results} matches · {searchRes.latency_ms}ms
                </span>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-[#fecdd3] bg-[#fff1f2] text-[#be123c] px-4 py-2.5 text-xs">
              {error}
            </div>
          )}

          {/* Grounded RAG Answer Card (collapsible) */}
          {ragRes && !ragRes.refused && (
            <div className="card p-4 space-y-2 border-l-4 border-l-[#0a66c2]">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowRag((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#0a66c2]"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Ask My Network — Grounded Summary</span>
                  {showRag ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
                <div className="flex items-center gap-1.5 text-[11px]">
                  {ragRes.cache_hit && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#b45309] font-medium">
                      <Zap className="h-3 w-3" /> Cached
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#057642] font-medium">
                    <CheckCircle2 className="h-3 w-3" />{" "}
                    {Math.round(ragRes.faithfulness_score * 100)}% grounded
                  </span>
                </div>
              </div>

              {showRag && (
                <>
                  <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-black/85">
                    {ragRes.answer}
                  </p>
                  <div className="flex items-center justify-between pt-1 text-[11px] text-black/55">
                    <span>{ragRes.model_name}</span>
                    {feedbackSent ? (
                      <span className="text-[#057642] font-medium">{feedbackSent}</span>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void sendFeedback(1)}
                          className="p-1 hover:bg-[#f4f2ee] rounded"
                          aria-label="Helpful"
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void sendFeedback(-1)}
                          className="p-1 hover:bg-[#f4f2ee] rounded"
                          aria-label="Not helpful"
                        >
                          <ThumbsDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Results List */}
          {loading ? (
            <div className="card p-6 text-sm text-black/55">Searching across verticals...</div>
          ) : searchRes && searchRes.results.length === 0 ? (
            <div className="card p-8 text-center space-y-2">
              <ShieldAlert className="h-8 w-8 text-black/35 mx-auto" />
              <p className="text-[15px] font-semibold text-black/85">
                No relevant matches for &ldquo;{searchRes.query}&rdquo;
              </p>
              <p className="text-[12px] text-black/55">
                Strict relevance filtering prevented unrelated profiles from showing up. Try
                switching tabs or searching terms like &ldquo;artificial intelligence&rdquo;,
                &ldquo;RAG&rdquo;, &ldquo;FastAPI&rdquo;, &ldquo;VectorFlow&rdquo;, or
                &ldquo;NIT Jaipur&rdquo;.
              </p>
            </div>
          ) : (
            searchRes?.results.map((item, idx) => {
              const Icon = getEntityIcon(item.entity_type);
              const expanded = !!expandedScores[item.doc_id];
              const label = item.entity_type === "user" ? "Person" : item.entity_type;

              return (
                <article key={`${item.entity_type}-${item.doc_id}`} className="card p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {item.entity_type === "user" ? (
                        <Avatar name={item.title} size="md" />
                      ) : (
                        <span className="h-11 w-11 rounded-[6px] bg-[#edf3f8] text-[#0a66c2] flex items-center justify-center shrink-0">
                          <Icon className="h-5 w-5" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            href={getEntityHref(item)}
                            className="text-[15px] font-semibold text-black/90 hover:text-[#0a66c2] hover:underline"
                          >
                            {item.title}
                          </Link>
                          <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-[#f4f2ee] text-black/60">
                            {label}
                          </span>
                        </div>
                        <p className="text-[12px] text-black/60 mt-0.5">{item.subtitle}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedScores((prev) => ({
                          ...prev,
                          [item.doc_id]: !prev[item.doc_id],
                        }))
                      }
                      className="text-[11px] font-semibold text-[#0a66c2] inline-flex items-center gap-0.5 shrink-0"
                    >
                      #{idx + 1} · {item.scores.rerank_score.toFixed(2)}
                      {expanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  <p className="text-[13px] text-black/85 leading-relaxed">{item.snippet}</p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex flex-wrap gap-1">
                      {item.skills.slice(0, 4).map((s) => (
                        <span
                          key={s}
                          className="text-[11px] px-2 py-0.5 rounded-full bg-[#f4f2ee] text-black/75"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                    <Link
                      href={getEntityHref(item)}
                      className="text-[12px] font-semibold text-[#0a66c2] hover:underline shrink-0"
                    >
                      {item.entity_type === "job"
                        ? "Open in Copilot →"
                        : item.entity_type === "user"
                          ? "View Profile →"
                          : "Explore →"}
                    </Link>
                  </div>

                  {expanded && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#dfdedb] text-[11px]">
                      <div className="rounded bg-[#f4f2ee] px-2.5 py-1.5">
                        <p className="text-black/55">BM25</p>
                        <p className="font-semibold">
                          {item.scores.bm25_score} (rank {item.scores.bm25_rank ?? "—"})
                        </p>
                      </div>
                      <div className="rounded bg-[#f4f2ee] px-2.5 py-1.5">
                        <p className="text-black/55">Vector Cosine</p>
                        <p className="font-semibold">
                          {item.scores.vector_score} (rank {item.scores.vector_rank ?? "—"})
                        </p>
                      </div>
                      <div className="rounded bg-[#f4f2ee] px-2.5 py-1.5">
                        <p className="text-black/55">RRF Score</p>
                        <p className="font-semibold">{item.scores.rrf_score}</p>
                      </div>
                      <div className="rounded bg-[#f4f2ee] px-2.5 py-1.5">
                        <p className="text-black/55">Term Coverage</p>
                        <p className="font-semibold">
                          {Math.round(item.scores.term_coverage * 100)}%
                        </p>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>

        {/* Right Rail (LinkedIn-style spotlight + footer) */}
        <aside className="space-y-3 hidden lg:block">
          <div className="card overflow-hidden">
            <div className="h-12 bg-gradient-to-r from-[#2c3e50] to-[#0a66c2]" />
            <div className="p-4 -mt-5 space-y-2">
              <span className="h-10 w-10 rounded-[4px] bg-white border border-[#dfdedb] flex items-center justify-center shadow-sm">
                <Sparkles className="h-5 w-5 text-[#0a66c2]" />
              </span>
              <p className="text-[14px] font-semibold text-black/90">Strict Relevance Engine</p>
              <p className="text-[12px] text-black/60 leading-snug">
                Searches across Posts, Jobs, People, Companies, Groups, Courses, Products, Schools,
                Events & Services — zero random unrelated results.
              </p>
              <Link
                href="/copilot"
                className="btn-secondary block text-center py-1 text-[12px] mt-1"
              >
                Open Career Copilot
              </Link>
            </div>
          </div>
          <footer className="px-3 text-center text-[11px] text-black/55 space-y-1">
            <p className="font-medium text-black/75">
              <span className="text-[#0a66c2] font-bold">LinkAI</span> © 2026
            </p>
          </footer>
        </aside>
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="card p-6 text-sm text-black/55">Loading search...</div>}>
      <SearchWorkspace />
    </Suspense>
  );
}
