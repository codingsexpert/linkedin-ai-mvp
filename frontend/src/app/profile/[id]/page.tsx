"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  CheckCircle2,
  FileText,
  MapPin,
  Send,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { api } from "@/lib/api";
import type { RAGResponse, ResumeParseResponse, User } from "@/lib/types";
import { Avatar } from "@/components/Avatar";

const SAMPLE_RESUME = `Riya Sen
3rd year B.Tech CS Student | riya.sen@example.com | +91 98765 43210
- Built a hybrid RAG search service using Python, FastAPI, BM25, and Pydantic.
- Added pytest unit tests and boosted Recall@5 by 18%.`;

export default function ProfilePage() {
  const params = useParams<{ id: string }>();
  const userId = params?.id || "u_aarav";

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // AI Career Twin chat
  const [question, setQuestion] = useState(
    "What projects has this engineer built with FastAPI and RAG?"
  );
  const [twinRes, setTwinRes] = useState<RAGResponse | null>(null);
  const [asking, setAsking] = useState(false);

  // Resume parser
  const [resumeText, setResumeText] = useState(SAMPLE_RESUME);
  const [parsedResume, setParsedResume] = useState<ResumeParseResponse | null>(null);
  const [parsing, setParsing] = useState(false);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setTwinRes(null);
    api
      .getUser(userId)
      .then((u) => {
        if (mounted) setUser(u);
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
  }, [userId]);

  async function askTwin(override?: string) {
    const q = (override ?? question).trim();
    if (!q) return;
    if (override) setQuestion(override);
    setAsking(true);
    setError("");
    try {
      const res = await api.askTwin(userId, q);
      setTwinRes(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAsking(false);
    }
  }

  async function handleParseResume() {
    if (resumeText.trim().length < 20) return;
    setParsing(true);
    setError("");
    try {
      const res = await api.parseResume(resumeText);
      setParsedResume(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setParsing(false);
    }
  }

  if (loading) {
    return <div className="card p-6 text-sm text-[#5f6368]">Loading profile...</div>;
  }

  if (!user) {
    return (
      <div className="card p-6 text-sm text-[#be123c]">
        {error || "Profile not found."}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left 7 cols: Profile details */}
      <section className="lg:col-span-7 space-y-4">
        <div className="card overflow-hidden">
          <div className="h-24 bg-[#0a66c2]" />
          <div className="px-5 pb-5 -mt-10 space-y-3">
            <div className="ring-4 ring-white rounded-full inline-block">
              <Avatar name={user.name} size="lg" />
            </div>
            <div>
              <h1 className="text-xl font-semibold flex items-center gap-1.5">
                {user.name}
                {user.verified_builder && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#057642]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verified Builder
                  </span>
                )}
              </h1>
              <p className="text-sm text-[#191919] mt-0.5">{user.headline}</p>
              <p className="text-xs text-[#5f6368] mt-1 flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {user.location} · {user.company} ·{" "}
                <span className="capitalize">{user.experience_level}</span>
                {user.open_to_work && (
                  <span className="ml-2 px-2 py-0.5 rounded-full bg-[#eef5fc] text-[#0a66c2] font-medium text-[10px]">
                    Open to Work
                  </span>
                )}
              </p>
            </div>
            {user.bio && <p className="text-xs leading-relaxed text-[#191919]">{user.bio}</p>}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {user.skills.map((skill) => (
                <span
                  key={skill}
                  className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-[#f4f2ee] text-[#191919]"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>
        </div>

        {user.experience.length > 0 && (
          <div className="card p-5 space-y-3">
            <h2 className="font-semibold text-sm">Experience</h2>
            {user.experience.map((exp, idx) => (
              <div key={idx} className="text-xs space-y-1">
                <p className="font-semibold text-[#191919]">
                  {exp.title} · {exp.company}
                </p>
                <p className="text-[#5f6368]">{exp.duration}</p>
                <ul className="list-disc pl-4 space-y-0.5 text-[#191919]">
                  {exp.highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        {user.projects.length > 0 && (
          <div className="card p-5 space-y-3">
            <h2 className="font-semibold text-sm">Projects</h2>
            {user.projects.map((proj, idx) => (
              <div key={idx} className="border-t first:border-t-0 border-[#e2e0da] pt-3 first:pt-0 text-xs space-y-1">
                <p className="font-semibold text-[#191919]">{proj.name}</p>
                <p className="text-[#5f6368]">{proj.summary}</p>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {proj.tech.map((t) => (
                    <span
                      key={t}
                      className="text-[10px] px-2 py-0.5 rounded bg-[#eef5fc] text-[#0a66c2] font-medium"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Right 5 cols: AI Career Twin + Resume Parser */}
      <aside className="lg:col-span-5 space-y-4">
        <div className="card p-5 space-y-3 border-t-4 border-t-[#0a66c2]">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Sparkles className="h-4 w-4 text-[#0a66c2]" />
            <span>Ask {user.name.split(" ")[0]}&apos;s AI Career Twin</span>
          </div>
          <p className="text-xs text-[#5f6368]">
            Strictly grounded in this profile & authored posts. Refuses unverified skill claims.
          </p>

          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => askTwin(`What projects has ${user.name.split(" ")[0]} built?`)}
              className="text-[11px] bg-[#f4f2ee] hover:bg-[#e7e5e0] rounded-full px-2.5 py-1"
            >
              Verified projects
            </button>
            <button
              onClick={() =>
                askTwin(
                  `Does ${user.name.split(" ")[0]} have production experience with Kubernetes and Terraform?`
                )
              }
              className="text-[11px] bg-[#fffbeb] border border-[#fde68a] text-[#b45309] rounded-full px-2.5 py-1"
            >
              Test refusal (Kubernetes?)
            </button>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") askTwin();
              }}
              className="flex-1 rounded-full border border-[#d6d3cd] px-3 py-1.5 text-xs focus:outline-none focus:border-[#0a66c2]"
            />
            <button
              onClick={() => askTwin()}
              disabled={asking}
              className="btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>

          {twinRes && (
            <div className="rounded-lg bg-[#f8fafc] border border-[#e2e0da] p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between text-[11px]">
                {twinRes.refused ? (
                  <span className="inline-flex items-center gap-1 font-medium text-[#b45309]">
                    <ShieldAlert className="h-3.5 w-3.5" /> Honest Refusal (Unverified Skill)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-medium text-[#057642]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Grounded & Verified
                  </span>
                )}
                <span className="text-[#5f6368]">{twinRes.total_latency_ms} ms</span>
              </div>
              <p className="whitespace-pre-wrap leading-relaxed text-[#191919]">
                {twinRes.answer}
              </p>
            </div>
          )}
        </div>

        {/* Resume Parser */}
        <div className="card p-5 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <FileText className="h-4 w-4 text-[#0a66c2]" />
            <span>Resume → Structured Profile JSON</span>
          </div>
          <p className="text-xs text-[#5f6368]">
            Scrubs PII (email/phone/API keys) before extracting validated JSON + resume feedback.
          </p>
          <textarea
            value={resumeText}
            onChange={(e) => setResumeText(e.target.value)}
            rows={4}
            className="w-full rounded-lg border border-[#d6d3cd] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#0a66c2]"
          />
          <button
            onClick={handleParseResume}
            disabled={parsing}
            className="btn-secondary px-4 py-1.5 text-xs"
          >
            {parsing ? "Parsing..." : "Parse & Scrub PII"}
          </button>

          {parsedResume && (
            <div className="space-y-2 pt-2 border-t border-[#e2e0da] text-xs">
              {parsedResume.pii_redacted.length > 0 && (
                <p className="text-[11px] text-[#057642] bg-[#dcfce7] rounded px-2.5 py-1">
                  PII scrubbed before processing: {parsedResume.pii_redacted.join(", ")}
                </p>
              )}
              <pre className="text-[11px] bg-[#f4f2ee] rounded-md p-2.5 overflow-x-auto max-h-60">
                {JSON.stringify(
                  {
                    detected_name: parsedResume.detected_name,
                    suggested_headline: parsedResume.suggested_headline,
                    experience_level: parsedResume.experience_level,
                    skills: parsedResume.skills,
                    improvement_suggestions: parsedResume.improvement_suggestions,
                  },
                  null,
                  2
                )}
              </pre>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
