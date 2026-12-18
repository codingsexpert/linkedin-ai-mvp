"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Route, Search, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { usePersona } from "@/components/PersonaContext";
import type { RecruiterSearchResponse, User, WarmIntroPath } from "@/lib/types";
import { Avatar } from "@/components/Avatar";

export default function NetworkPage() {
  const { personaId, personaLabel } = usePersona();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // NL recruiter search
  const [nlQuery, setNlQuery] = useState(
    "Find fresher AI engineers in Bengaluru who know Python, FastAPI, and RAG and are open to internships"
  );
  const [recruiterRes, setRecruiterRes] = useState<RecruiterSearchResponse | null>(null);
  const [searching, setSearching] = useState(false);

  // Warm intro pathfinder
  const [targetId, setTargetId] = useState("u_maya");
  const [pathRes, setPathRes] = useState<WarmIntroPath | null>(null);
  const [findingPath, setFindingPath] = useState(false);

  useEffect(() => {
    let mounted = true;
    api
      .getUsers()
      .then((list) => {
        if (mounted) setUsers(list);
      })
      .catch((err: Error) => {
        if (mounted) setError(err.message);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  async function runRecruiterSearch() {
    if (!nlQuery.trim()) return;
    setSearching(true);
    setError("");
    try {
      const res = await api.recruiterSearch(nlQuery.trim(), 6);
      setRecruiterRes(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSearching(false);
    }
  }

  async function runPathfinder() {
    setFindingPath(true);
    setError("");
    try {
      const res = await api.getWarmIntroPath(personaId, targetId);
      setPathRes(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setFindingPath(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* NL Recruiter Search */}
        <section className="card p-5 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Sparkles className="h-4 w-4 text-[#0a66c2]" />
            <span>Natural-Language Recruiter Filter</span>
          </div>
          <p className="text-xs text-[#5f6368]">
            Converts plain English into validated JSON filters + hybrid candidate ranking.
          </p>
          <textarea
            value={nlQuery}
            onChange={(e) => setNlQuery(e.target.value)}
            rows={2}
            className="w-full rounded-lg border border-[#d6d3cd] px-3 py-2 text-xs focus:outline-none focus:border-[#0a66c2]"
          />
          <button
            onClick={runRecruiterSearch}
            disabled={searching}
            className="btn-primary px-4 py-1.5 text-xs inline-flex items-center gap-1.5"
          >
            <Search className="h-3.5 w-3.5" />
            {searching ? "Filtering..." : "Parse & Rank Candidates"}
          </button>

          {recruiterRes && (
            <div className="space-y-2.5 pt-2 border-t border-[#e2e0da]">
              <pre className="text-[11px] bg-[#f4f2ee] rounded-md p-2.5 overflow-x-auto text-[#191919]">
                {JSON.stringify(recruiterRes.parsed_filters, null, 2)}
              </pre>
              {recruiterRes.candidates.length === 0 ? (
                <p className="text-xs text-[#5f6368]">No candidates matched all strict filters.</p>
              ) : (
                recruiterRes.candidates.map((c) => (
                  <div
                    key={c.user_id}
                    className="flex items-center justify-between gap-2 text-xs border border-[#e2e0da] rounded-lg px-3 py-2"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/profile/${c.user_id}`}
                        className="font-semibold hover:underline"
                      >
                        {c.name}
                      </Link>
                      <p className="text-[11px] text-[#5f6368] truncate">{c.headline}</p>
                    </div>
                    <span className="text-[11px] font-semibold text-[#057642] shrink-0">
                      {c.rerank_score.toFixed(2)}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </section>

        {/* Warm Intro Pathfinder */}
        <section className="card p-5 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Route className="h-4 w-4 text-[#0a66c2]" />
            <span>Warm Intro Pathfinder (BFS Graph)</span>
          </div>
          <p className="text-xs text-[#5f6368]">
            Find the shortest accepted connection path from <strong>{personaLabel}</strong> to any
            member in the network.
          </p>
          <div className="flex gap-2">
            <select
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="flex-1 rounded-full border border-[#d6d3cd] bg-white px-3 py-1.5 text-xs"
            >
              {users
                .filter((u) => u.id !== personaId)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} — {u.company}
                  </option>
                ))}
            </select>
            <button
              onClick={runPathfinder}
              disabled={findingPath}
              className="btn-secondary px-4 py-1.5 text-xs shrink-0"
            >
              {findingPath ? "Finding..." : "Find Path"}
            </button>
          </div>

          {pathRes && (
            <div className="pt-2 border-t border-[#e2e0da] space-y-2">
              {pathRes.connected ? (
                <>
                  <p className="text-xs font-medium text-[#057642]">
                    Connected in {pathRes.hops} {pathRes.hops === 1 ? "hop" : "hops"}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {pathRes.path.map((node, idx) => (
                      <div key={node.id} className="flex items-center gap-2">
                        <Link
                          href={`/profile/${node.id}`}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#eef5fc] border border-[#bfdbfe] px-2.5 py-1 text-xs font-medium text-[#191919]"
                        >
                          <Avatar name={node.name} size="sm" />
                          <span>{node.name}</span>
                        </Link>
                        {idx < pathRes.path.length - 1 && (
                          <ArrowRight className="h-3.5 w-3.5 text-[#5f6368]" />
                        )}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-[#be123c]">No connection path found.</p>
              )}
            </div>
          )}
        </section>
      </div>

      {error && (
        <div className="rounded-lg border border-[#fecdd3] bg-[#fff1f2] text-[#be123c] px-4 py-3 text-xs">
          {error}
        </div>
      )}

      {/* Directory */}
      <section className="space-y-3">
        <h2 className="font-semibold text-sm px-1">Network Directory ({users.length})</h2>
        {loading ? (
          <div className="card p-6 text-sm text-[#5f6368]">Loading network...</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {users.map((u) => (
              <article key={u.id} className="card p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={u.name} />
                    <div className="min-w-0">
                      <Link
                        href={`/profile/${u.id}`}
                        className="font-semibold text-sm hover:underline flex items-center gap-1"
                      >
                        <span className="truncate">{u.name}</span>
                        {u.verified_builder && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#057642] shrink-0" />
                        )}
                      </Link>
                      <p className="text-[11px] text-[#5f6368] truncate">{u.location}</p>
                    </div>
                  </div>
                  <p className="text-xs text-[#191919] leading-relaxed">{u.headline}</p>
                  <div className="flex flex-wrap gap-1">
                    {u.skills.slice(0, 4).map((s) => (
                      <span
                        key={s}
                        className="text-[10px] px-2 py-0.5 rounded-full bg-[#f4f2ee] text-[#191919]"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
                <Link
                  href={`/profile/${u.id}`}
                  className="btn-secondary text-center py-1 text-xs block"
                >
                  View Profile & AI Twin
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
