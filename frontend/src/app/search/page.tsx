"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Search,
  ShieldAlert,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Zap,
} from "lucide-react";
import { api } from "@/lib/api";
import type { RAGResponse, SearchResponse } from "@/lib/types";

type SearchMode = "hybrid" | "bm25" | "vector";

const SAMPLE_QUERIES = [
  "BM25 RRF hybrid retrieval",
  "stopping fake ai claims in agents",
  "Python FastAPI RAG internship",
  "reducing llm api bills with caching",
];

function SearchWorkspace() {
  const searchParams = useSearchParams();
  const initialQ = searchParams.get("q") || "Who works with FastAPI and hybrid RAG retrieval?";
  const [query, setQuery] = useState(initialQ);
  const [mode, setMode] = useState<SearchMode>("hybrid");
  const [entityType, setEntityType] = useState<string>("");
  const [searchRes, setSearchRes] = useState<SearchResponse | null>(null);
  const [ragRes, setRagRes] = useState<RAGResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expandedScores, setExpandedScores] = useState<Record<string, boolean>>({});
  const [feedbackSent, setFeedbackSent] = useState<string>("");

  const runBoth = useCallback(
    async (overrideQuery?: string) => {
      const q = (overrideQuery ?? query).trim();
      if (!q) return;
      if (overrideQuery) setQuery(overrideQuery);
      setLoading(true);
      setError("");
      setFeedbackSent("");
      try {
        const [s, r] = await Promise.all([
          api.search({ q, mode, entity_types: entityType || undefined }),
          api.askNetwork(q, 5),
        ]);
        setSearchRes(s);
        setRagRes(r);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [query, mode, entityType]
  );

  useEffect(() => {
    const paramQ = searchParams.get("q");
    if (paramQ && paramQ.trim()) {
      void runBoth(paramQ.trim());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  async function sendFeedback(rating: 1 | -1) {
    if (!ragRes?.trace_id) return;
    try {
      await api.submitFeedback(ragRes.trace_id, rating, "From Search & RAG UI");
      setFeedbackSent(rating === 1 ? "Helpful logged" : "Issue logged");
    } catch {
      // ignore transient error
    }
  }

  return (
    <div className="space-y-5">
      <div className="card p-5 space-y-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Hybrid Search & Ask My Network (RAG)
          </h1>
          <p className="text-xs text-[#5f6368] mt-1">
            Compare BM25, dense vector cosine search, and Reciprocal Rank Fusion (k=60) side by
            side with citation-verified answers.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[#5f6368] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") runBoth();
              }}
              placeholder="Ask anything about profiles, posts, or jobs..."
              className="w-full rounded-full border border-[#d6d3cd] pl-9 pr-4 py-2 text-sm focus:outline-none focus:border-[#0a66c2]"
            />
          </div>
          <button
            onClick={() => runBoth()}
            disabled={loading || !query.trim()}
            className="btn-primary px-5 py-2 text-sm shrink-0"
          >
            {loading ? "Searching..." : "Search + Ask RAG"}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-[#5f6368] font-medium mr-1">Mode:</span>
            {(["hybrid", "bm25", "vector"] as SearchMode[]).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-3 py-1 rounded-full font-medium capitalize border transition-colors ${
                  mode === m
                    ? "bg-[#0a66c2] text-white border-[#0a66c2]"
                    : "bg-white text-[#191919] border-[#d6d3cd] hover:border-[#0a66c2]"
                }`}
              >
                {m === "hybrid" ? "Hybrid (RRF)" : m.toUpperCase()}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {[
              { label: "All", value: "" },
              { label: "People", value: "user" },
              { label: "Posts", value: "post" },
              { label: "Jobs", value: "job" },
            ].map((opt) => (
              <button
                key={opt.label}
                onClick={() => setEntityType(opt.value)}
                className={`px-2.5 py-1 rounded-md font-medium ${
                  entityType === opt.value
                    ? "bg-[#eef5fc] text-[#0a66c2]"
                    : "text-[#5f6368] hover:bg-[#f4f2ee]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1">
          {SAMPLE_QUERIES.map((sq) => (
            <button
              key={sq}
              onClick={() => runBoth(sq)}
              className="text-[11px] bg-[#f4f2ee] hover:bg-[#e7e5e0] rounded-full px-3 py-1 text-[#191919]"
            >
              {sq}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[#fecdd3] bg-[#fff1f2] text-[#be123c] px-4 py-3 text-xs">
          {error}
        </div>
      )}

      {ragRes && (
        <section className="card p-5 space-y-3 border-l-4 border-l-[#0a66c2]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Sparkles className="h-4 w-4 text-[#0a66c2]" />
              <span>Grounded RAG Answer</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {ragRes.cache_hit && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#b45309] font-medium">
                  <Zap className="h-3 w-3" /> Semantic Cache Hit
                </span>
              )}
              {ragRes.verification_passed ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#057642] font-medium">
                  <CheckCircle2 className="h-3 w-3" /> Faithfulness{" "}
                  {Math.round(ragRes.faithfulness_score * 100)}%
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ffe4e6] text-[#be123c] font-medium">
                  <ShieldAlert className="h-3 w-3" /> Guardrail / Verification Flag
                </span>
              )}
              <span className="px-2 py-0.5 rounded-full bg-[#f4f2ee] text-[#5f6368]">
                {ragRes.total_latency_ms} ms
              </span>
            </div>
          </div>

          <p className="text-sm leading-relaxed whitespace-pre-wrap text-[#191919]">
            {ragRes.answer}
          </p>

          {ragRes.citations.length > 0 && (
            <div className="pt-2 border-t border-[#e2e0da] flex flex-wrap gap-2">
              {ragRes.citations.map((cit) => (
                <Link
                  key={cit.citation_id}
                  href={
                    cit.entity_type === "user"
                      ? `/profile/${cit.doc_id}`
                      : cit.entity_type === "job"
                        ? `/jobs`
                        : `/`
                  }
                  className="text-[11px] bg-[#f8fafc] border border-[#cbd5e1] rounded-md px-2.5 py-1 hover:border-[#0a66c2]"
                >
                  <strong className="text-[#0a66c2]">[{cit.citation_id}]</strong> {cit.title}
                </Link>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] text-[#5f6368]">
            <span>
              Trace: <code className="text-[#191919]">{ragRes.trace_id}</code> · Model:{" "}
              {ragRes.model_name}
            </span>
            <div className="flex items-center gap-1.5">
              {feedbackSent ? (
                <span className="text-[#057642] font-medium">{feedbackSent}</span>
              ) : (
                <>
                  <button
                    onClick={() => sendFeedback(1)}
                    className="p-1 rounded hover:bg-[#f4f2ee]"
                    aria-label="Thumbs up"
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => sendFeedback(-1)}
                    className="p-1 rounded hover:bg-[#f4f2ee]"
                    aria-label="Thumbs down"
                  >
                    <ThumbsDown className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </section>
      )}

      {searchRes && (
        <section className="space-y-3">
          <div className="flex items-center justify-between text-xs text-[#5f6368] px-1">
            <span>
              Showing <strong className="text-[#191919]">{searchRes.total_results}</strong> results
              via <strong className="uppercase">{searchRes.mode}</strong> (RRF k={searchRes.rrf_k})
            </span>
            <span>{searchRes.latency_ms} ms</span>
          </div>

          {searchRes.results.map((item, idx) => {
            const expanded = !!expandedScores[item.doc_id];
            return (
              <div key={`${item.entity_type}-${item.doc_id}`} className="card p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#eef5fc] text-[#0a66c2] uppercase">
                        #{idx + 1} · {item.entity_type}
                      </span>
                      <Link
                        href={
                          item.entity_type === "user"
                            ? `/profile/${item.doc_id}`
                            : item.entity_type === "job"
                              ? "/jobs"
                              : "/"
                        }
                        className="font-semibold text-sm hover:underline truncate"
                      >
                        {item.title}
                      </Link>
                    </div>
                    <p className="text-xs text-[#5f6368] mt-0.5">{item.subtitle}</p>
                  </div>
                  <button
                    onClick={() =>
                      setExpandedScores((prev) => ({ ...prev, [item.doc_id]: !prev[item.doc_id] }))
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0a66c2] shrink-0"
                  >
                    <span>Score {item.scores.rerank_score.toFixed(3)}</span>
                    {expanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                <p className="text-xs text-[#191919] leading-relaxed">{item.snippet}</p>

                {expanded && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#e2e0da] text-[11px]">
                    <div className="rounded bg-[#f4f2ee] px-2.5 py-1.5">
                      <p className="text-[#5f6368]">BM25</p>
                      <p className="font-semibold">
                        {item.scores.bm25_score} (rank {item.scores.bm25_rank ?? "—"})
                      </p>
                    </div>
                    <div className="rounded bg-[#f4f2ee] px-2.5 py-1.5">
                      <p className="text-[#5f6368]">Vector Cosine</p>
                      <p className="font-semibold">
                        {item.scores.vector_score} (rank {item.scores.vector_rank ?? "—"})
                      </p>
                    </div>
                    <div className="rounded bg-[#f4f2ee] px-2.5 py-1.5">
                      <p className="text-[#5f6368]">RRF Score</p>
                      <p className="font-semibold">{item.scores.rrf_score}</p>
                    </div>
                    <div className="rounded bg-[#f4f2ee] px-2.5 py-1.5">
                      <p className="text-[#5f6368]">Term Coverage</p>
                      <p className="font-semibold">
                        {Math.round(item.scores.term_coverage * 100)}%
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="card p-6 text-sm text-black/60">Loading search...</div>}>
      <SearchWorkspace />
    </Suspense>
  );
}
