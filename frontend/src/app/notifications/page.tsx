"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, ChevronRight, MoreHorizontal, ShieldAlert, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import type { JobMatch, Post, TraceRecord, User } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { usePersona } from "@/components/PersonaContext";

type NotifFilter = "All" | "Jobs" | "My posts" | "Guardrails";

interface NotificationItem {
  id: string;
  category: Exclude<NotifFilter, "All">;
  unread: boolean;
  title: string;
  preview?: string;
  time: string;
  meta: string;
  href: string;
  kind: "metric" | "post" | "guardrail" | "job";
}

export default function NotificationsPage() {
  const { personaId, personaLabel } = usePersona();
  const [user, setUser] = useState<User | null>(null);
  const [filter, setFilter] = useState<NotifFilter>("All");
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.getUser(personaId),
      api.getTraces().catch(() => [] as TraceRecord[]),
      api.getPosts().catch(() => [] as Post[]),
      api.getJobMatchesForUser(personaId).catch(() => [] as JobMatch[]),
    ])
      .then(([u, traces, posts, matches]) => {
        if (!mounted) return;
        setUser(u);

        const built: NotificationItem[] = [];
        const topMatch = matches.find((m) => m.trust_score >= 0.8);
        if (topMatch) {
          built.push({
            id: "n-job-1",
            category: "Jobs",
            unread: true,
            title: `Strong ${topMatch.match_percentage}% match: ${topMatch.job_title} at ${topMatch.company}`,
            preview: topMatch.explanation,
            time: "18m",
            meta: "Hybrid Skill + Semantic Match",
            href: `/copilot?jobId=${topMatch.job_id}`,
            kind: "job",
          });
        }
        const scam = matches.find((m) => m.trust_warning);
        if (scam) {
          built.push({
            id: "n-guard-scam",
            category: "Guardrails",
            unread: true,
            title: `Low-trust job listing flagged: ${scam.job_title}`,
            preview: scam.trust_warning ?? undefined,
            time: "42m",
            meta: "Scam / Trust Detector",
            href: "/jobs",
            kind: "guardrail",
          });
        }
        for (const t of traces.slice(0, 4)) {
          built.push({
            id: `n-trace-${t.id}`,
            category: t.guardrail_flagged ? "Guardrails" : "My posts",
            unread: t.guardrail_flagged,
            title: t.guardrail_flagged
              ? `Guardrail inspected request on ${t.endpoint}`
              : `AI trace completed on ${t.endpoint} via ${t.model_name}`,
            preview: `Latency: ${t.total_latency_ms}ms · Tokens: ${t.prompt_tokens}/${t.completion_tokens}${t.request_id ? ` · ${t.request_id}` : ""}`,
            time: "1h",
            meta: t.cache_hit ? "Semantic Cache Hit" : `Tier: ${t.model_tier}`,
            href: "/ai-console",
            kind: t.guardrail_flagged ? "guardrail" : "metric",
          });
        }
        for (const p of posts.slice(0, 4)) {
          built.push({
            id: `n-post-${p.id}`,
            category: "My posts",
            unread: false,
            title: `${p.author?.name ?? "Member"} shared an AI Engineering update`,
            preview: p.content.slice(0, 140),
            time: "2h",
            meta: `${p.likes_count} reactions · ${p.comments_count} comments`,
            href: "/",
            kind: "post",
          });
        }
        setItems(built);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [personaId]);

  const visible = filter === "All" ? items : items.filter((i) => i.category === filter);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[225px_minmax(0,1fr)_240px] gap-6 items-start">
      {/* Left rail (Screenshot #5) */}
      <aside className="space-y-2.5">
        <div className="card overflow-hidden">
          <div className="h-[58px] bg-gradient-to-r from-[#2c3e50] via-[#1f4e79] to-[#0a66c2]" />
          <div className="px-3.5 pb-4 -mt-9">
            <div className="ring-2 ring-white rounded-full inline-block">
              <Avatar name={user?.name ?? personaLabel} size="lg" />
            </div>
            <Link
              href={`/profile/${personaId}`}
              className="mt-2 block text-[17px] font-semibold text-black/90 hover:underline"
            >
              {user?.name ?? personaLabel}
            </Link>
            <p className="text-[12px] text-black/65 mt-0.5 leading-snug">{user?.headline}</p>
            <p className="text-[11px] text-black/50 mt-1">{user?.location}</p>
          </div>
        </div>
        <Link
          href="/ai-console"
          className="card px-3.5 py-3 flex items-center justify-between text-[13px] font-semibold text-black/85 hover:bg-[#f8f7f4]"
        >
          <span>Manage notifications</span>
          <ChevronRight className="h-4 w-4 text-black/55" />
        </Link>
      </aside>

      {/* Center feed */}
      <section className="space-y-2.5">
        <div className="card px-3.5 py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {(["All", "Jobs", "My posts", "Guardrails"] as NotifFilter[]).map((pill) => {
            const active = filter === pill;
            return (
              <button
                key={pill}
                type="button"
                onClick={() => setFilter(pill)}
                className={`px-3.5 py-1 rounded-full text-[13px] font-semibold border whitespace-nowrap ${
                  active
                    ? "bg-[#01754f] text-white border-[#01754f]"
                    : "bg-white text-black/70 border-black/25 hover:bg-[#f4f2ee]"
                }`}
              >
                {pill}
              </button>
            );
          })}
        </div>

        <div className="card overflow-hidden divide-y divide-[#dfdedb]">
          {loading ? (
            <p className="p-5 text-sm text-black/60">Loading notifications...</p>
          ) : visible.length === 0 ? (
            <p className="p-5 text-sm text-black/60">No notifications in this category yet.</p>
          ) : (
            visible.map((n) => (
              <Link
                key={n.id}
                href={n.href}
                className={`flex items-start gap-3 px-4 py-3.5 hover:bg-[#f4f2ee]/70 transition-colors ${
                  n.unread ? "bg-[#edf3f8]" : "bg-white"
                }`}
              >
                <div className="flex items-center gap-2 shrink-0 mt-1">
                  <span
                    className={`h-2 w-2 rounded-full ${n.unread ? "bg-[#0a66c2]" : "bg-transparent"}`}
                  />
                  {n.kind === "guardrail" ? (
                    <span className="h-11 w-11 rounded bg-[#ffe4e6] text-[#be123c] flex items-center justify-center">
                      <ShieldAlert className="h-5 w-5" />
                    </span>
                  ) : n.kind === "job" ? (
                    <span className="h-11 w-11 rounded bg-[#edf3f8] text-[#0a66c2] flex items-center justify-center">
                      <Sparkles className="h-5 w-5" />
                    </span>
                  ) : (
                    <span className="h-11 w-11 rounded bg-[#f4f2ee] text-[#0a66c2] flex items-center justify-center">
                      <BarChart3 className="h-5 w-5" />
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-[13px] text-black/90 leading-snug">{n.title}</p>
                  {n.preview && (
                    <div className="rounded-md border border-[#dfdedb] bg-white px-3 py-2 text-[12px] text-black/65 line-clamp-2">
                      {n.preview}
                    </div>
                  )}
                  <p className="text-[11px] text-black/55">{n.meta}</p>
                </div>

                <div className="flex flex-col items-end gap-1 text-[11px] text-black/50 shrink-0">
                  <span>{n.time}</span>
                  <MoreHorizontal className="h-4 w-4" />
                </div>
              </Link>
            ))
          )}
        </div>
      </section>

      {/* Right footer */}
      <aside className="hidden lg:block px-2 py-2 text-center text-[11px] text-black/55 space-y-2">
        <div className="flex flex-wrap justify-center gap-x-3 gap-y-1">
          <Link href="/ai-console" className="hover:underline">
            Telemetry
          </Link>
          <Link href="/copilot" className="hover:underline">
            Copilot
          </Link>
          <a
            href="https://github.com/codingsexpert/linkedin-ai-mvp"
            target="_blank"
            rel="noreferrer"
            className="hover:underline"
          >
            GitHub
          </a>
        </div>
        <p className="font-medium text-black/75">
          <span className="text-[#0a66c2] font-bold">LinkAI</span> © 2026
        </p>
      </aside>
    </div>
  );
}
