"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, MoreHorizontal, Send, Sparkles, SquarePen } from "lucide-react";
import { api } from "@/lib/api";
import type { RAGResponse } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { usePersona } from "@/components/PersonaContext";

export function MessagingDock() {
  const { personaLabel } = usePersona();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<{ role: "user" | "ai"; text: string; meta?: string }[]>(
    [
      {
        role: "ai",
        text: "Ask me anything grounded in your LinkAI network (people, posts, jobs, skills).",
      },
    ]
  );

  async function handleAsk() {
    const q = query.trim();
    if (!q || loading) return;
    setQuery("");
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setLoading(true);
    try {
      const res: RAGResponse = await api.askNetwork(q, 4);
      const meta = `${res.model_name} · ${res.total_latency_ms}ms${res.cache_hit ? " · cached" : ""}`;
      setMessages((prev) => [...prev, { role: "ai", text: res.answer, meta }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "ai", text: `Error: ${(err as Error).message}` },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="hidden md:flex flex-col fixed bottom-0 right-5 z-40 w-[288px] bg-white border border-b-0 border-[#dfdedb] rounded-t-lg shadow-[0_0_0_1px_rgba(0,0,0,0.04),0_4px_16px_rgba(0,0,0,0.14)]">
      {/* Header bar — exact LinkedIn Messaging dock silhouette */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="h-[46px] px-3 flex items-center justify-between gap-2 w-full hover:bg-[#f4f2ee]/60 rounded-t-lg transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="relative">
            <Avatar name={personaLabel} size="sm" />
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[#057642] ring-2 ring-white" />
          </div>
          <span className="text-[14px] font-semibold text-black/90 truncate">Messaging</span>
        </div>
        <div className="flex items-center gap-2 text-black/60">
          <MoreHorizontal className="h-4 w-4" />
          <SquarePen className="h-4 w-4" />
          {open ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </div>
      </button>

      {open && (
        <div className="border-t border-[#dfdedb] flex flex-col h-[340px]">
          <div className="px-3 py-1.5 bg-[#edf3f8] text-[11px] text-[#0a66c2] font-medium flex items-center justify-between">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="h-3 w-3" /> Ask My Network (Live RAG)
            </span>
            <Link href="/copilot" className="hover:underline">
              Copilot →
            </Link>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-lg px-2.5 py-2 leading-relaxed whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-[#0a66c2] text-white ml-6"
                    : "bg-[#f4f2ee] text-black/90 mr-4"
                }`}
              >
                <p>{m.text}</p>
                {m.meta && <p className="text-[10px] text-black/50 mt-1">{m.meta}</p>}
              </div>
            ))}
            {loading && <p className="text-[11px] text-black/50">Searching & synthesizing...</p>}
          </div>
          <div className="p-2 border-t border-[#dfdedb] flex gap-1.5">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleAsk();
              }}
              placeholder="Ask about skills, jobs, posts..."
              className="flex-1 rounded-full border border-black/20 px-3 py-1.5 text-xs focus:outline-none focus:border-[#0a66c2]"
            />
            <button
              type="button"
              onClick={() => void handleAsk()}
              disabled={loading || !query.trim()}
              className="btn-primary h-7 w-7 flex items-center justify-center shrink-0"
              aria-label="Send message"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
