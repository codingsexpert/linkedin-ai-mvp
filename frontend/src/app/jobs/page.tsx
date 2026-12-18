"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Briefcase, MapPin, ShieldAlert, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { usePersona } from "@/components/PersonaContext";
import type { Job, JobMatch } from "@/lib/types";

export default function JobsPage() {
  const { personaId, personaLabel } = usePersona();
  const [matches, setMatches] = useState<JobMatch[]>([]);
  const [jobsById, setJobsById] = useState<Record<string, Job>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hideLowTrust, setHideLowTrust] = useState(false);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    Promise.all([api.getJobMatchesForUser(personaId), api.getJobs()])
      .then(([m, jobs]) => {
        if (!mounted) return;
        const map: Record<string, Job> = {};
        for (const j of jobs) map[j.id] = j;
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

  const visible = hideLowTrust ? matches.filter((m) => m.trust_score >= 0.5) : matches;

  return (
    <div className="space-y-5">
      <div className="card p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Jobs & AI Match Scores</h1>
          <p className="text-xs text-[#5f6368] mt-1">
            Ranked for <strong>{personaLabel}</strong> using required/preferred skill coverage,
            embedding similarity, experience fit, and scam/trust screening.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={hideLowTrust}
            onChange={(e) => setHideLowTrust(e.target.checked)}
            className="rounded border-[#d6d3cd]"
          />
          Hide low-trust listings
        </label>
      </div>

      {error && (
        <div className="rounded-lg border border-[#fecdd3] bg-[#fff1f2] text-[#be123c] px-4 py-3 text-xs">
          {error}
        </div>
      )}

      {loading ? (
        <div className="card p-6 text-sm text-[#5f6368]">Computing match scores...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visible.map((match) => {
            const job = jobsById[match.job_id];
            const scoreColor =
              match.trust_warning
                ? "text-[#be123c] bg-[#ffe4e6]"
                : match.match_percentage >= 70
                  ? "text-[#057642] bg-[#dcfce7]"
                  : "text-[#0a66c2] bg-[#eef5fc]";

            return (
              <article key={match.job_id} className="card p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-semibold text-sm text-[#191919]">{match.job_title}</h2>
                      <p className="text-xs text-[#5f6368] mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <Briefcase className="h-3.5 w-3.5" />
                        <span>{match.company}</span>
                        {job && (
                          <>
                            <span>·</span>
                            <MapPin className="h-3.5 w-3.5" />
                            <span>
                              {job.location}
                              {job.is_remote ? " (Remote)" : ""}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-full shrink-0 ${scoreColor}`}
                    >
                      {match.match_percentage}% match
                    </span>
                  </div>

                  {job && (
                    <p className="text-xs text-[#191919] leading-relaxed">{job.description}</p>
                  )}

                  {match.trust_warning && (
                    <div className="flex items-start gap-2 rounded-md bg-[#fff1f2] border border-[#fecdd3] px-3 py-2 text-[11px] text-[#be123c]">
                      <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{match.trust_warning}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {match.matched_required_skills.map((s) => (
                      <span
                        key={s}
                        className="text-[11px] px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#057642] font-medium"
                      >
                        ✓ {s}
                      </span>
                    ))}
                    {match.missing_required_skills.map((s) => (
                      <span
                        key={s}
                        className="text-[11px] px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#b45309] font-medium"
                      >
                        Gap: {s}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#e2e0da] flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#5f6368]">
                    Semantic: {match.semantic_similarity.toFixed(2)} · Trust:{" "}
                    {Math.round(match.trust_score * 100)}%
                  </span>
                  <Link
                    href={`/copilot?jobId=${match.job_id}`}
                    className="btn-secondary px-3 py-1 text-xs inline-flex items-center gap-1"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Open in Copilot
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
