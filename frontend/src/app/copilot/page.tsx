"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { api, streamCopilot } from "@/lib/api";
import { usePersona } from "@/components/PersonaContext";
import type { AgentTraceEvent, CopilotResponse, Job, User } from "@/lib/types";

function CopilotWorkspace() {
  const { personaId } = usePersona();
  const searchParams = useSearchParams();
  const initialJobId = searchParams.get("jobId") || "j_01";

  const [users, setUsers] = useState<User[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [userId, setUserId] = useState(personaId);

  useEffect(() => {
    setUserId(personaId);
  }, [personaId]);
  const [jobId, setJobId] = useState(initialJobId);
  const [goal, setGoal] = useState(
    "Identify my skill gaps, build a 2-week plan, and draft a grounded referral DM."
  );
  const [simulateRetry, setSimulateRetry] = useState(true);

  const [running, setRunning] = useState(false);
  const [events, setEvents] = useState<AgentTraceEvent[]>([]);
  const [result, setResult] = useState<CopilotResponse | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.getUsers(), api.getJobs()])
      .then(([u, j]) => {
        setUsers(u);
        setJobs(j);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  async function handleRun() {
    setRunning(true);
    setEvents([]);
    setResult(null);
    setError("");
    try {
      await streamCopilot(
        {
          user_id: userId,
          job_id: jobId,
          goal: goal.trim(),
          simulate_ungrounded_first_draft: simulateRetry,
        },
        (ev) => setEvents((prev) => [...prev, ev]),
        (res) => setResult(res)
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="card p-5 space-y-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#0a66c2]" />
            Multi-Agent Career Copilot (Live SSE Trace)
          </h1>
          <p className="text-xs text-[#5f6368] mt-1">
            6-node stateful workflow:{" "}
            <code className="text-[#191919]">
              intake → retriever → gap_analyzer → roadmap_builder → outreach_drafter ↔ claim_verifier
            </code>
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-medium text-[#5f6368]">Candidate</span>
            <select
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              className="w-full rounded-lg border border-[#d6d3cd] bg-white px-3 py-2"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.experience_level})
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-medium text-[#5f6368]">Target Job</span>
            <select
              value={jobId}
              onChange={(e) => setJobId(e.target.value)}
              className="w-full rounded-lg border border-[#d6d3cd] bg-white px-3 py-2"
            >
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} — {j.company}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="font-medium text-[#5f6368]">Goal</span>
          <input
            type="text"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            className="w-full rounded-lg border border-[#d6d3cd] px-3 py-2 focus:outline-none focus:border-[#0a66c2]"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-[#191919] cursor-pointer">
            <input
              type="checkbox"
              checked={simulateRetry}
              onChange={(e) => setSimulateRetry(e.target.checked)}
              className="rounded border-[#d6d3cd]"
            />
            <span>
              Demo self-correction loop (inject ungrounded claim on Attempt #1 so Verifier retries)
            </span>
          </label>
          <button
            onClick={handleRun}
            disabled={running}
            className="btn-primary px-5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Play className="h-3.5 w-3.5" />
            {running ? "Streaming Trace..." : "Run Career Copilot"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[#fecdd3] bg-[#fff1f2] text-[#be123c] px-4 py-3 text-xs">
          {error}
        </div>
      )}

      {(events.length > 0 || result) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 5 cols: Live SSE Trace Stream */}
          <section className="lg:col-span-5 card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm">Live Agent Execution Trace</h2>
              {result && (
                <span className="text-[11px] text-[#5f6368]">{result.total_latency_ms} ms</span>
              )}
            </div>
            <ol className="space-y-2.5">
              {events.map((ev, idx) => {
                const badge =
                  ev.status === "retrying"
                    ? "bg-[#fef3c7] text-[#b45309]"
                    : ev.status === "blocked" || ev.status === "flagged"
                      ? "bg-[#ffe4e6] text-[#be123c]"
                      : "bg-[#dcfce7] text-[#057642]";
                return (
                  <li
                    key={`${ev.node}-${idx}`}
                    className="rounded-lg border border-[#e2e0da] p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#191919]">
                        {ev.node}
                        {ev.attempt > 1 ? ` (attempt #${ev.attempt})` : ""}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase ${badge}`}
                      >
                        {ev.status === "retrying" && <RefreshCw className="h-3 w-3" />}
                        {ev.status === "passed" && <CheckCircle2 className="h-3 w-3" />}
                        {(ev.status === "blocked" || ev.status === "flagged") && (
                          <ShieldAlert className="h-3 w-3" />
                        )}
                        {ev.status}
                      </span>
                    </div>
                    <p className="text-[#5f6368] leading-relaxed">{ev.summary}</p>
                    <p className="text-[10px] text-[#5f6368]">{ev.latency_ms} ms</p>
                  </li>
                );
              })}
            </ol>
          </section>

          {/* Right 7 cols: Final Copilot Output */}
          <section className="lg:col-span-7 space-y-4">
            {result && result.blocked ? (
              <div className="card p-5 text-xs text-[#be123c] bg-[#fff1f2] border-[#fecdd3]">
                {result.refusal_reason}
              </div>
            ) : result ? (
              <>
                <div className="card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-semibold text-sm">Verified Outreach Draft</h2>
                    <div className="flex items-center gap-1.5 text-[11px]">
                      {result.retries_used > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#b45309] font-medium">
                          Self-corrected ({result.retries_used} retry)
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#057642] font-medium">
                        {result.verification_passed ? "Claim Verifier Passed" : "Flagged"}
                      </span>
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed bg-[#f8fafc] border border-[#e2e0da] rounded-lg p-3.5 text-[#191919]">
                    {result.outreach_draft}
                  </p>
                  {result.warm_intro_path.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs pt-1">
                      <span className="text-[#5f6368] font-medium">Warm Intro Path:</span>
                      {result.warm_intro_path.map((name, idx) => (
                        <span key={name} className="inline-flex items-center gap-1">
                          <span className="px-2 py-0.5 rounded-full bg-[#eef5fc] text-[#0a66c2] font-medium">
                            {name}
                          </span>
                          {idx < result.warm_intro_path.length - 1 && (
                            <ArrowRight className="h-3 w-3 text-[#5f6368]" />
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-sm">2-Week Learning & Build Roadmap</h2>
                    <span className="text-xs font-semibold text-[#0a66c2]">
                      {result.match_percentage}% current fit
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {result.matched_required_skills.map((s) => (
                      <span
                        key={s}
                        className="text-[11px] px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#057642]"
                      >
                        ✓ {s}
                      </span>
                    ))}
                    {result.missing_required_skills.map((s) => (
                      <span
                        key={s}
                        className="text-[11px] px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#b45309]"
                      >
                        Gap: {s}
                      </span>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {result.roadmap.map((w) => (
                      <div key={w.week} className="rounded-lg border border-[#e2e0da] p-3 text-xs space-y-2">
                        <p className="font-semibold text-[#191919]">
                          Week {w.week}: {w.focus}
                        </p>
                        <ul className="list-disc pl-4 space-y-1 text-[#5f6368]">
                          {w.tasks.map((task, idx) => (
                            <li key={idx}>{task}</li>
                          ))}
                        </ul>
                        <p className="text-[11px] text-[#057642] font-medium">
                          Deliverable: {w.deliverable}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}

export default function CopilotPage() {
  return (
    <Suspense fallback={<div className="card p-6 text-sm text-[#5f6368]">Loading Copilot...</div>}>
      <CopilotWorkspace />
    </Suspense>
  );
}
