"use client";

import { useEffect, useState } from "react";
import { Activity, RefreshCw, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { MetricsSummary, TraceRecord } from "@/lib/types";

export default function AIConsolePage() {
  const [metrics, setMetrics] = useState<MetricsSummary | null>(null);
  const [traces, setTraces] = useState<TraceRecord[]>([]);
  const [selected, setSelected] = useState<TraceRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState("");

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const [m, t] = await Promise.all([api.getMetrics(), api.getTraces()]);
      setMetrics(m);
      setTraces(t);
      if (t.length > 0 && !selected) setSelected(t[0]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleClearCache() {
    try {
      await api.clearCache();
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleFeedback(traceId: string, rating: 1 | -1) {
    try {
      await api.submitFeedback(traceId, rating, "From AI Console");
      setFeedbackMsg(`Recorded ${rating === 1 ? "👍" : "👎"} on ${traceId}`);
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <Activity className="h-5 w-5 text-[#0a66c2]" />
            AI Observability Console
          </h1>
          <p className="text-xs text-[#5f6368] mt-1">
            Live telemetry across guardrails, semantic cache, model router, RAG, and multi-agent
            traces.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleClearCache}
            className="btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear Cache
          </button>
          <button
            onClick={refresh}
            className="btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[#fecdd3] bg-[#fff1f2] text-[#be123c] px-4 py-3 text-xs">
          {error}
        </div>
      )}
      {feedbackMsg && (
        <div className="rounded-lg border border-[#bbf7d0] bg-[#f0fdf4] text-[#057642] px-4 py-2 text-xs">
          {feedbackMsg}
        </div>
      )}

      {metrics && (
        <section className="space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: "Total AI Requests", value: String(metrics.total_requests) },
              {
                label: "Semantic Cache Hit Rate",
                value: `${Math.round(metrics.cache_hit_rate * 100)}%`,
              },
              {
                label: "Verification Pass Rate",
                value: `${Math.round(metrics.verification_pass_rate * 100)}%`,
              },
              {
                label: "Avg / P95 Latency",
                value: `${metrics.avg_latency_ms} / ${metrics.p95_latency_ms} ms`,
              },
              {
                label: "Guardrail Flag Rate",
                value: `${Math.round(metrics.guardrail_flag_rate * 100)}%`,
              },
              {
                label: "Cache Entries (thr " + metrics.semantic_cache.threshold + ")",
                value: `${metrics.semantic_cache.size} / ${metrics.semantic_cache.max_size}`,
              },
              {
                label: "Index Hits / DB Vectors",
                value: `${metrics.index_manager?.index_cache_hits ?? 0} / ${metrics.index_manager?.embeddings_loaded_from_db ?? 0}`,
              },
              {
                label: "Feedback (👍 / 👎)",
                value: `${metrics.feedback.thumbs_up} / ${metrics.feedback.thumbs_down}`,
              },
            ].map((stat) => (
              <div key={stat.label} className="card p-4">
                <p className="text-[11px] text-[#5f6368] font-medium">{stat.label}</p>
                <p className="text-lg font-semibold mt-1 text-[#191919]">{stat.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="card p-4 space-y-1.5">
              <p className="font-semibold text-[#191919]">Versioned Prompts</p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(metrics.prompt_versions ?? {}).map(([pid, ver]) => (
                  <span
                    key={pid}
                    className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#f4f2ee] text-[#191919]"
                  >
                    {pid}@{ver}
                  </span>
                ))}
              </div>
            </div>
            <div className="card p-4 space-y-1.5">
              <p className="font-semibold text-[#191919]">Circuit Breakers</p>
              {Object.keys(metrics.circuit_breakers ?? {}).length === 0 ? (
                <p className="text-[#5f6368]">
                  All providers closed/idle (local demo mode active).
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(metrics.circuit_breakers ?? {}).map(([prov, info]) => (
                    <span
                      key={prov}
                      className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                        info.state === "open"
                          ? "bg-[#ffe4e6] text-[#be123c]"
                          : "bg-[#dcfce7] text-[#057642]"
                      }`}
                    >
                      {prov}: {info.state}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 card overflow-hidden">
          <div className="px-4 py-3 border-b border-[#e2e0da] font-semibold text-sm">
            Recent Traces ({traces.length})
          </div>
          {loading ? (
            <p className="p-4 text-xs text-[#5f6368]">Loading traces...</p>
          ) : traces.length === 0 ? (
            <p className="p-4 text-xs text-[#5f6368]">
              No traces yet. Run a Search/RAG query, AI Twin chat, or Career Copilot session first.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f8fafc] text-[#5f6368] border-b border-[#e2e0da]">
                  <tr>
                    <th className="px-3 py-2 font-medium">Endpoint</th>
                    <th className="px-3 py-2 font-medium">Tier</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e0da]">
                  {traces.map((t) => {
                    const active = selected?.id === t.id;
                    return (
                      <tr
                        key={t.id}
                        onClick={() => setSelected(t)}
                        className={`cursor-pointer hover:bg-[#f4f2ee] ${
                          active ? "bg-[#eef5fc]" : ""
                        }`}
                      >
                        <td className="px-3 py-2 font-mono text-[11px]">{t.endpoint}</td>
                        <td className="px-3 py-2">{t.model_tier}</td>
                        <td className="px-3 py-2">
                          {t.cache_hit ? (
                            <span className="text-[#b45309] font-medium">Cache Hit</span>
                          ) : t.guardrail_flagged ? (
                            <span className="text-[#be123c] font-medium">Flagged</span>
                          ) : (
                            <span className="text-[#057642] font-medium">Verified</span>
                          )}
                        </td>
                        <td className="px-3 py-2">{t.total_latency_ms} ms</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 card p-4 space-y-3">
          <h2 className="font-semibold text-sm">Span Inspector</h2>
          {selected ? (
            <>
              <div className="text-xs space-y-1">
                <p>
                  <strong>Trace ID:</strong> <code>{selected.id}</code>
                </p>
                {selected.request_id && (
                  <p>
                    <strong>Request ID:</strong> <code>{selected.request_id}</code>
                  </p>
                )}
                <p>
                  <strong>Model:</strong> {selected.model_name} ({selected.model_tier})
                </p>
                <p>
                  <strong>Cost:</strong> ${selected.estimated_cost_usd.toFixed(6)}
                </p>
              </div>
              <pre className="text-[11px] bg-[#f4f2ee] rounded-md p-3 overflow-x-auto max-h-80">
                {JSON.stringify(selected.spans, null, 2)}
              </pre>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#5f6368]">Rate this trace:</span>
                <button
                  onClick={() => handleFeedback(selected.id, 1)}
                  className="btn-secondary px-3 py-1 inline-flex items-center gap-1"
                >
                  <ThumbsUp className="h-3.5 w-3.5" /> Good
                </button>
                <button
                  onClick={() => handleFeedback(selected.id, -1)}
                  className="btn-secondary px-3 py-1 inline-flex items-center gap-1"
                >
                  <ThumbsDown className="h-3.5 w-3.5" /> Needs Fix
                </button>
              </div>
            </>
          ) : (
            <p className="text-xs text-[#5f6368]">Select a trace row to inspect its spans.</p>
          )}
        </section>
      </div>
    </div>
  );
}
