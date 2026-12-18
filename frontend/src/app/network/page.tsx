"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Newspaper,
  Route,
  Search,
  Sparkles,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type { RecruiterSearchResponse, User, WarmIntroPath } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { usePersona } from "@/components/PersonaContext";

const INITIAL_INVITES = [
  {
    id: "inv-1",
    name: "VectorFlow AI Lab",
    text: "is inviting you to follow their Applied AI Engineering page",
    sub: "Recently engaged with a RAG evaluation post",
  },
  {
    id: "inv-2",
    name: "The Eval Edge",
    text: "invited you to subscribe to their monthly LLM Systems newsletter",
    sub: "Newsletter · Monthly · Recall@5 & Guardrails",
  },
];

export default function NetworkPage() {
  const { personaId, personaLabel } = usePersona();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"grow" | "catch-up">("grow");
  const [invites, setInvites] = useState(INITIAL_INVITES);
  const [connectedIds, setConnectedIds] = useState<Record<string, boolean>>({});
  const [dismissedIds, setDismissedIds] = useState<Record<string, boolean>>({});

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

  const pymlUsers = users.filter((u) => u.id !== personaId && !dismissedIds[u.id]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-6 items-start">
      {/* Left rail: Manage my network (exact Screenshot #2) */}
      <aside className="space-y-3">
        <div className="card overflow-hidden">
          <div className="px-4 py-3 border-b border-[#dfdedb]">
            <h1 className="text-[16px] font-semibold text-black/90">Manage my network</h1>
          </div>
          <ul className="py-1.5 text-[14px] text-black/70">
            {[
              { label: "Connections", count: users.length * 178, Icon: Users },
              { label: "Following & followers", count: 42, Icon: UserPlus },
              { label: "Groups", count: 3, Icon: Users },
              { label: "Events", count: 2, Icon: CalendarDays },
              { label: "Pages", count: 18, Icon: Building2 },
              { label: "Newsletters", count: 3, Icon: Newspaper },
            ].map(({ label, count, Icon }) => (
              <li
                key={label}
                className="px-4 py-2.5 flex items-center justify-between hover:bg-[#f4f2ee] cursor-pointer"
              >
                <span className="flex items-center gap-3 font-medium">
                  <Icon className="h-5 w-5 text-black/55" />
                  {label}
                </span>
                <span className="text-[13px] text-black/55">{count.toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </div>

        <footer className="px-4 py-2 text-center text-[11px] text-black/55 space-y-1.5">
          <div className="flex flex-wrap justify-center gap-x-3 gap-y-1">
            <Link href="/ai-console" className="hover:underline">
              Telemetry
            </Link>
            <Link href="/search" className="hover:underline">
              RAG Engine
            </Link>
            <Link href="/copilot" className="hover:underline">
              Copilot
            </Link>
          </div>
          <p className="font-medium text-black/75">
            <span className="text-[#0a66c2] font-bold">LinkAI</span> © 2026
          </p>
        </footer>
      </aside>

      {/* Main Column */}
      <section className="space-y-3 min-w-0">
        {/* Grow | Catch up tab card */}
        <div className="card flex items-center px-3 h-[48px] gap-2">
          {[
            { key: "grow" as const, label: "Grow" },
            { key: "catch-up" as const, label: "Catch up" },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`h-full px-4 text-[14px] font-semibold border-b-2 transition-colors ${
                tab === t.key
                  ? "text-[#01754f] border-[#01754f]"
                  : "text-black/60 border-transparent hover:text-black"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Invitations Card */}
        {invites.length > 0 && (
          <div className="card overflow-hidden">
            <div className="px-4 py-3 border-b border-[#dfdedb] flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-black/90">
                Invitations ({invites.length})
              </h2>
              <button
                type="button"
                onClick={() => setInvites([])}
                className="text-[13px] font-semibold text-black/60 hover:text-black"
              >
                Clear all
              </button>
            </div>
            <div className="divide-y divide-[#dfdedb]">
              {invites.map((inv) => (
                <div
                  key={inv.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 flex-wrap"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={inv.name} size="md" />
                    <div className="min-w-0 text-[13px]">
                      <p className="text-black/85">
                        <strong className="text-black/95">{inv.name}</strong> {inv.text}
                      </p>
                      <p className="text-[12px] text-black/55">{inv.sub}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setInvites((prev) => prev.filter((x) => x.id !== inv.id))}
                      className="px-3 py-1 text-[13px] font-semibold text-black/60 hover:bg-[#f4f2ee] rounded-full"
                    >
                      Ignore
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvites((prev) => prev.filter((x) => x.id !== inv.id))}
                      className="btn-secondary px-4 py-1 text-[13px]"
                    >
                      Accept
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AI Recruiter Search + Warm Intro Pathfinder Strip */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          <div className="card p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[14px] font-semibold text-black/90">
              <Sparkles className="h-4 w-4 text-[#0a66c2]" />
              <span>AI Recruiter Search (NL → Filters)</span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={nlQuery}
                onChange={(e) => setNlQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void runRecruiterSearch();
                }}
                className="flex-1 rounded-full border border-black/20 px-3 py-1.5 text-[12px] focus:outline-none focus:border-[#0a66c2]"
              />
              <button
                type="button"
                onClick={() => void runRecruiterSearch()}
                disabled={searching}
                className="btn-primary px-3.5 py-1.5 text-[12px] inline-flex items-center gap-1 shrink-0"
              >
                <Search className="h-3.5 w-3.5" />
                {searching ? "..." : "Filter"}
              </button>
            </div>
            {recruiterRes && (
              <div className="space-y-2 pt-1 border-t border-[#dfdedb]">
                <pre className="text-[10px] bg-[#f4f2ee] rounded p-2 overflow-x-auto">
                  {JSON.stringify(recruiterRes.parsed_filters, null, 2)}
                </pre>
                <div className="space-y-1">
                  {recruiterRes.candidates.map((c) => (
                    <Link
                      key={c.user_id}
                      href={`/profile/${c.user_id}`}
                      className="flex items-center justify-between text-[12px] px-2 py-1 rounded hover:bg-[#edf3f8]"
                    >
                      <span className="font-semibold text-black/90">{c.name}</span>
                      <span className="text-[#057642] font-semibold">
                        {c.rerank_score.toFixed(2)}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="card p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[14px] font-semibold text-black/90">
              <Route className="h-4 w-4 text-[#0a66c2]" />
              <span>Warm Intro Pathfinder (BFS)</span>
            </div>
            <div className="flex gap-2">
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="flex-1 rounded-full border border-black/20 bg-white px-3 py-1.5 text-[12px]"
              >
                {users
                  .filter((u) => u.id !== personaId)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {personaLabel.split(" ")[0]} → {u.name}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={() => void runPathfinder()}
                disabled={findingPath}
                className="btn-secondary px-3.5 py-1.5 text-[12px] shrink-0"
              >
                {findingPath ? "..." : "Find Path"}
              </button>
            </div>
            {pathRes && (
              <div className="pt-1 border-t border-[#dfdedb] space-y-1.5">
                {pathRes.connected ? (
                  <>
                    <p className="text-[11px] font-semibold text-[#057642]">
                      Connected in {pathRes.hops} {pathRes.hops === 1 ? "hop" : "hops"}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {pathRes.path.map((node, idx) => (
                        <span key={node.id} className="inline-flex items-center gap-1">
                          <Link
                            href={`/profile/${node.id}`}
                            className="px-2 py-0.5 rounded-full bg-[#edf3f8] text-[#0a66c2] font-semibold hover:underline"
                          >
                            {node.name}
                          </Link>
                          {idx < pathRes.path.length - 1 && (
                            <ArrowRight className="h-3 w-3 text-black/45" />
                          )}
                        </span>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="text-[12px] text-[#be123c]">No path found.</p>
                )}
              </div>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-[#fecdd3] bg-[#fff1f2] text-[#be123c] px-4 py-2.5 text-xs">
            {error}
          </div>
        )}

        {/* People you may know — 4-column LinkedIn card grid (exact Screenshot #2!) */}
        <div className="card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-black/90">
              People you may know in AI Engineering
            </h2>
            <span className="text-[12px] font-semibold text-black/55">
              {pymlUsers.length} profiles
            </span>
          </div>

          {loading ? (
            <p className="text-sm text-black/60">Loading people...</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {pymlUsers.map((u) => {
                const isConnected = !!connectedIds[u.id];
                return (
                  <article
                    key={u.id}
                    className="rounded-lg border border-[#dfdedb] bg-white overflow-hidden flex flex-col justify-between relative"
                  >
                    <button
                      type="button"
                      onClick={() => setDismissedIds((prev) => ({ ...prev, [u.id]: true }))}
                      aria-label={`Dismiss ${u.name}`}
                      className="absolute top-2 right-2 z-10 h-6 w-6 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/75"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>

                    <div>
                      <div className="h-[54px] bg-gradient-to-r from-[#2c3e50] to-[#0a66c2]" />
                      <div className="px-3 pb-3 -mt-9 flex flex-col items-center text-center">
                        <div className="ring-2 ring-white rounded-full">
                          <Avatar name={u.name} size="lg" />
                        </div>
                        <Link
                          href={`/profile/${u.id}`}
                          className="mt-2 text-[14px] font-semibold text-black/90 hover:underline inline-flex items-center gap-1"
                        >
                          <span className="truncate max-w-[140px]">{u.name}</span>
                          {u.verified_builder && (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#057642] shrink-0" />
                          )}
                        </Link>
                        <p className="text-[12px] text-black/60 line-clamp-2 mt-0.5 leading-snug min-h-[34px]">
                          {u.headline}
                        </p>
                        <p className="text-[11px] text-black/50 mt-2 truncate max-w-full">
                          {u.location} · {u.skills.slice(0, 2).join(", ")}
                        </p>
                      </div>
                    </div>

                    <div className="px-3 pb-3">
                      <button
                        type="button"
                        onClick={() =>
                          setConnectedIds((prev) => ({ ...prev, [u.id]: !prev[u.id] }))
                        }
                        className={`w-full py-1 rounded-full text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 border transition-colors ${
                          isConnected
                            ? "border-black/30 text-black/65 bg-[#f4f2ee]"
                            : "border-[#0a66c2] text-[#0a66c2] hover:bg-[#edf3f8]"
                        }`}
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        {isConnected ? "Pending" : "Connect"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
