"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  Briefcase,
  Building2,
  Clock,
  ListChecks,
  Pencil,
  ShieldAlert,
  Sparkles,
  SquarePen,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type { Job, JobMatch, User } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { usePersona } from "@/components/PersonaContext";

const COMPANY_COLORS = [
  "bg-[#0a66c2]",
  "bg-[#01754f]",
  "bg-[#1e293b]",
  "bg-[#b45309]",
  "bg-[#0f766e]",
];

export default function JobsPage() {
  const { personaId, personaLabel } = usePersona();
  const [user, setUser] = useState<User | null>(null);
  const [matches, setMatches] = useState<JobMatch[]>([]);
  const [jobsById, setJobsById] = useState<Record<string, Job>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hideLowTrust, setHideLowTrust] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    Promise.all([
      api.getUser(personaId),
      api.getJobMatchesForUser(personaId),
      api.getJobs(),
    ])
      .then(([u, m, jobs]) => {
        if (!mounted) return;
        const map: Record<string, Job> = {};
        for (const j of jobs) map[j.id] = j;
        setUser(u);
        setJobsById(map);
        setMatches(m);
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
  }, [personaId]);

  const filtered = matches
    .filter((m) => !dismissedIds[m.job_id])
    .filter((m) => (hideLowTrust ? m.trust_score >= 0.5 : true));

  const topPicks = filtered.slice(0, 3);
  const moreMatches = filtered.slice(3);
  const companies = Array.from(
    new Map(Object.values(jobsById).map((j) => [j.company, j])).values()
  ).slice(0, 3);

  function renderJobRow(match: JobMatch, idx: number) {
    const job = jobsById[match.job_id];
    const badgeColor = match.trust_warning
      ? "bg-[#ffe4e6] text-[#be123c]"
      : match.match_percentage >= 70
        ? "bg-[#dcfce7] text-[#057642]"
        : "bg-[#edf3f8] text-[#0a66c2]";
    const emblemBg = COMPANY_COLORS[idx % COMPANY_COLORS.length];

    return (
      <div
        key={match.job_id}
        className="px-4 py-3.5 flex items-start justify-between gap-3 hover:bg-[#f8f7f4]/70 transition-colors"
      >
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <span
            className={`h-12 w-12 rounded-[4px] ${emblemBg} text-white font-bold text-sm flex items-center justify-center shrink-0`}
          >
            {match.company.slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/copilot?jobId=${match.job_id}`}
                className="text-[15px] font-semibold text-[#0a66c2] hover:underline"
              >
                {match.job_title}
              </Link>
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${badgeColor}`}>
                {match.match_percentage}% match
              </span>
            </div>
            <p className="text-[13px] text-black/80">
              {match.company}
              {job ? ` · ${job.location}${job.is_remote ? " (Remote)" : ""}` : ""}
            </p>
            {match.trust_warning ? (
              <p className="text-[11px] text-[#be123c] flex items-center gap-1 font-medium">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                {match.trust_warning}
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-0.5">
                {match.matched_required_skills.slice(0, 3).map((s) => (
                  <span
                    key={s}
                    className="px-2 py-0.5 rounded bg-[#dcfce7] text-[#057642] font-medium"
                  >
                    ✓ {s}
                  </span>
                ))}
                {match.missing_required_skills.slice(0, 2).map((s) => (
                  <span
                    key={s}
                    className="px-2 py-0.5 rounded bg-[#fef3c7] text-[#b45309] font-medium"
                  >
                    Gap: {s}
                  </span>
                ))}
                <Link
                  href={`/copilot?jobId=${match.job_id}`}
                  className="ml-1 inline-flex items-center gap-1 text-[#0a66c2] font-semibold hover:underline"
                >
                  <Sparkles className="h-3 w-3" /> Open in Copilot
                </Link>
              </div>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDismissedIds((prev) => ({ ...prev, [match.job_id]: true }))}
          aria-label="Dismiss job"
          className="text-black/45 hover:text-black p-1 shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[225px_minmax(0,1fr)] gap-6 items-start">
      {/* Left rail (exact Screenshot #3) */}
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

        <div className="card py-2 px-3.5 space-y-2.5 text-[13px] font-semibold text-black/75">
          <button
            type="button"
            onClick={() => setHideLowTrust((v) => !v)}
            className="w-full flex items-center justify-between py-1 hover:text-black text-left"
          >
            <span className="flex items-center gap-2.5">
              <ListChecks className="h-4 w-4 text-black/60" />
              {hideLowTrust ? "Showing trusted" : "Hide scam JDs"}
            </span>
          </button>
          <Link href="/copilot" className="flex items-center gap-2.5 py-1 hover:text-black">
            <Bookmark className="h-4 w-4 text-black/60" /> Career Copilot
          </Link>
          <Link href="/ai-console" className="flex items-center gap-2.5 py-1 hover:text-black">
            <Briefcase className="h-4 w-4 text-[#e7a33e]" /> Match insights
          </Link>
          <div className="pt-2 border-t border-[#dfdedb]">
            <Link
              href="/network"
              className="flex items-center gap-2 text-[#0a66c2] hover:underline py-1"
            >
              <SquarePen className="h-4 w-4" /> AI Recruiter Search
            </Link>
          </div>
        </div>

        <footer className="px-3 py-2 text-center text-[11px] text-black/55">
          <span className="text-[#0a66c2] font-bold">LinkAI</span> © 2026
        </footer>
      </aside>

      {/* Main Jobs Column */}
      <section className="space-y-4 min-w-0">
        {error && (
          <div className="rounded-lg border border-[#fecdd3] bg-[#fff1f2] text-[#be123c] px-4 py-2.5 text-xs">
            {error}
          </div>
        )}

        {/* Section 1: Jobs based on your preferences */}
        <div className="card overflow-hidden">
          <div className="px-4 py-3.5 flex items-start justify-between gap-2 border-b border-[#dfdedb]">
            <div>
              <h1 className="text-[18px] font-semibold text-black/90">
                Jobs based on your preferences
              </h1>
              <p className="text-[13px] text-black/60">
                Ranked for <strong>{personaLabel}</strong> via skills, embeddings & experience fit
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHideLowTrust((v) => !v)}
              className="p-1.5 rounded-full hover:bg-[#f4f2ee] text-black/60"
              aria-label="Toggle trust filter"
            >
              <Pencil className="h-4 w-4" />
            </button>
          </div>

          {loading ? (
            <p className="p-5 text-sm text-black/60">Computing match scores...</p>
          ) : (
            <div className="divide-y divide-[#dfdedb]">
              {topPicks.map((m, idx) => renderJobRow(m, idx))}
            </div>
          )}

          <div className="border-t border-[#dfdedb] py-2.5 text-center">
            <Link
              href="/copilot"
              className="inline-flex items-center gap-1 text-[14px] font-semibold text-black/75 hover:text-black"
            >
              Launch Career Copilot <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Section 2: Jobs that match your profile */}
        <div className="card overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[#dfdedb]">
            <h2 className="text-[18px] font-semibold text-black/90">
              Jobs that match your profile
            </h2>
            <p className="text-[13px] text-black/60">
              Includes trust-score screening to flag suspicious listings
            </p>
          </div>
          <div className="divide-y divide-[#dfdedb]">
            {moreMatches.map((m, idx) => renderJobRow(m, idx + 3))}
          </div>
        </div>

        {/* Section 3: Recent job searches */}
        <div className="card px-4 py-3.5 space-y-2.5">
          <h2 className="text-[16px] font-semibold text-black/90">Recent job searches</h2>
          <Link
            href="/search?q=Python+FastAPI+RAG+internship"
            className="flex items-start gap-2.5 hover:bg-[#f4f2ee] -mx-2 px-2 py-1.5 rounded-md"
          >
            <Clock className="h-4 w-4 text-black/60 mt-0.5" />
            <div>
              <p className="text-[13px] font-semibold text-black/90">
                AI Engineering Intern · Python, FastAPI, RAG
              </p>
              <p className="text-[12px] text-black/55">Bengaluru & Remote</p>
            </div>
          </Link>
        </div>

        {/* Section 4: Explore companies */}
        <div className="card p-4 space-y-3">
          <div>
            <h2 className="text-[16px] font-semibold text-black/90">
              Explore companies that hire for your skills
            </h2>
            <p className="text-[12px] text-black/55">Matched from LinkAI job index</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {companies.map((c, idx) => (
              <div
                key={c.company}
                className="rounded-lg border border-[#dfdedb] overflow-hidden bg-white"
              >
                <div className={`h-14 ${COMPANY_COLORS[idx % COMPANY_COLORS.length]}`} />
                <div className="p-3 -mt-6 space-y-1.5">
                  <span className="h-10 w-10 rounded-[4px] bg-white border border-[#dfdedb] flex items-center justify-center">
                    <Building2 className="h-5 w-5 text-[#0a66c2]" />
                  </span>
                  <p className="text-[14px] font-semibold text-black/90">{c.company}</p>
                  <p className="text-[12px] text-black/55">{c.location}</p>
                  <p className="text-[11px] text-black/60 line-clamp-2">{c.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
