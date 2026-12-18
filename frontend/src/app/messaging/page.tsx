"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckCheck,
  Image as ImageIcon,
  MoreHorizontal,
  Paperclip,
  Search,
  Smile,
  Sparkles,
  SquarePen,
  Star,
} from "lucide-react";
import { api } from "@/lib/api";
import type { RAGResponse, User } from "@/lib/types";
import { Avatar } from "@/components/Avatar";

interface ThreadMessage {
  id: string;
  sender: "me" | "them";
  author: string;
  text: string;
  time: string;
  meta?: string;
}

const FILTER_PILLS = ["Focused", "Jobs", "Unread", "Connections", "AI Twin"];

function MessagingWorkspace() {
  const searchParams = useSearchParams();
  const initialUserId = searchParams.get("userId") || "rag_network";
  const [users, setUsers] = useState<User[]>([]);
  const [activeId, setActiveId] = useState(initialUserId);

  useEffect(() => {
    const paramId = searchParams.get("userId");
    if (paramId) setActiveId(paramId);
  }, [searchParams]);
  const [activePill, setActivePill] = useState("Focused");
  const [searchList, setSearchList] = useState("");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const [threads, setThreads] = useState<Record<string, ThreadMessage[]>>({
    rag_network: [
      {
        id: "m1",
        sender: "them",
        author: "Ask My Network (RAG)",
        text: "Ask me anything grounded in LinkAI profiles, posts, and jobs. Every answer cites real records ([U1], [P1], [J1]) and uses live Groq/Gemini routing.",
        time: "Now",
      },
    ],
  });

  useEffect(() => {
    api
      .getUsers()
      .then((list) => setUsers(list))
      .catch(() => {});
  }, []);

  const conversations = [
    {
      id: "rag_network",
      name: "Ask My Network (RAG)",
      headline: "Live citation-backed Q&A across LinkAI",
      preview: "Ask about skills, jobs, posts...",
      date: "Live",
      isAI: true,
    },
    ...users.map((u, idx) => ({
      id: u.id,
      name: u.name,
      headline: u.headline,
      preview:
        u.role_type === "recruiter"
          ? "Ask their AI Twin about open roles"
          : `Ask ${u.name.split(" ")[0]}'s AI Career Twin`,
      date: idx === 0 ? "Today" : `Dec ${18 - idx}`,
      isAI: false,
    })),
  ].filter((c) => c.name.toLowerCase().includes(searchList.trim().toLowerCase()));

  const activeConv = conversations.find((c) => c.id === activeId) ?? conversations[0];
  const activeMsgs = threads[activeId] ?? [
    {
      id: `init-${activeId}`,
      sender: "them",
      author: activeConv?.name ?? "AI Twin",
      text: `You are chatting with ${activeConv?.name}'s grounded AI Career Twin. Ask about verified skills, projects, or experience — unverified claims are honestly refused.`,
      time: "Verified",
    },
  ];

  async function handleSend() {
    const q = input.trim();
    if (!q || sending) return;
    setInput("");
    const userMsg: ThreadMessage = {
      id: `u-${Date.now()}`,
      sender: "me",
      author: "You",
      text: q,
      time: "Just now",
    };
    setThreads((prev) => ({ ...prev, [activeId]: [...(prev[activeId] ?? activeMsgs), userMsg] }));
    setSending(true);
    try {
      const res: RAGResponse =
        activeId === "rag_network"
          ? await api.askNetwork(q, 5)
          : await api.askTwin(activeId, q);
      const aiMsg: ThreadMessage = {
        id: `a-${Date.now()}`,
        sender: "them",
        author: activeConv?.name ?? "LinkAI",
        text: res.answer,
        time: `${res.total_latency_ms}ms`,
        meta: `${res.model_name}${res.cache_hit ? " · semantic cache hit" : ""}${res.refused ? " · grounded refusal" : ""}`,
      };
      setThreads((prev) => ({ ...prev, [activeId]: [...(prev[activeId] ?? []), aiMsg] }));
    } catch (err) {
      setThreads((prev) => ({
        ...prev,
        [activeId]: [
          ...(prev[activeId] ?? []),
          {
            id: `e-${Date.now()}`,
            sender: "them",
            author: "System",
            text: `Error: ${(err as Error).message}`,
            time: "Now",
          },
        ],
      }));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_240px] gap-6 items-start">
      {/* Main 2-pane LinkedIn Messaging Card (Screenshot #4) */}
      <div className="card overflow-hidden flex flex-col h-[calc(100vh-116px)] min-h-[560px]">
        {/* Top bar */}
        <div className="px-4 py-2.5 border-b border-[#dfdedb] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 flex-1 min-w-[200px]">
            <h1 className="text-[16px] font-semibold text-black/90">Messaging</h1>
            <div className="relative flex-1 max-w-[240px]">
              <Search className="h-3.5 w-3.5 text-black/55 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchList}
                onChange={(e) => setSearchList(e.target.value)}
                placeholder="Search messages"
                className="w-full h-8 rounded-[4px] bg-[#edf3f8] pl-8 pr-3 text-[12px] focus:outline-none focus:ring-1 focus:ring-[#0a66c2]"
              />
            </div>
          </div>
          <div className="flex items-center gap-2 text-black/60">
            <MoreHorizontal className="h-4 w-4" />
            <Link href="/copilot" aria-label="Open Multi-Agent Copilot">
              <SquarePen className="h-4 w-4 hover:text-[#0a66c2]" />
            </Link>
          </div>
        </div>

        {/* Filter pills */}
        <div className="px-4 py-2 border-b border-[#dfdedb] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {FILTER_PILLS.map((pill) => {
            const active = activePill === pill;
            return (
              <button
                key={pill}
                type="button"
                onClick={() => setActivePill(pill)}
                className={`px-3 py-1 rounded-full text-[12px] font-semibold border whitespace-nowrap transition-colors ${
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

        {/* 2-Pane Split */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-[290px_minmax(0,1fr)] min-h-0">
          {/* Left list */}
          <div className="border-r border-[#dfdedb] overflow-y-auto divide-y divide-[#dfdedb]/60">
            {conversations.map((conv) => {
              const selected = conv.id === activeId;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setActiveId(conv.id)}
                  className={`w-full text-left px-3.5 py-3 flex items-start gap-2.5 transition-colors border-l-4 ${
                    selected
                      ? "bg-[#edf3f8] border-l-[#01754f]"
                      : "hover:bg-[#f4f2ee] border-l-transparent"
                  }`}
                >
                  <div className="relative shrink-0">
                    {conv.isAI ? (
                      <span className="h-11 w-11 rounded-full bg-[#0a66c2] text-white flex items-center justify-center">
                        <Sparkles className="h-5 w-5" />
                      </span>
                    ) : (
                      <Avatar name={conv.name} size="md" />
                    )}
                    <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-[#057642] ring-2 ring-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[13px] font-semibold text-black/90 truncate">
                        {conv.name}
                      </p>
                      <span className="text-[11px] text-black/50 shrink-0">{conv.date}</span>
                    </div>
                    <p className="text-[12px] text-black/55 truncate mt-0.5">{conv.preview}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right active thread */}
          <div className="flex flex-col min-h-0 bg-white">
            <div className="px-4 py-2.5 border-b border-[#dfdedb] flex items-center justify-between gap-2">
              <div className="min-w-0">
                {activeConv && !activeConv.isAI ? (
                  <Link
                    href={`/profile/${activeConv.id}`}
                    className="text-[14px] font-semibold text-black/90 hover:text-[#0a66c2] hover:underline truncate block"
                  >
                    {activeConv.name}
                  </Link>
                ) : (
                  <p className="text-[14px] font-semibold text-black/90 truncate">
                    {activeConv?.name}
                  </p>
                )}
                <p className="text-[11px] text-black/55 truncate">{activeConv?.headline}</p>
              </div>
              <div className="flex items-center gap-2 text-black/60 shrink-0">
                <MoreHorizontal className="h-4 w-4" />
                <Star className="h-4 w-4" />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {activeConv && (
                <div className="flex flex-col items-start pb-2 border-b border-[#dfdedb]/60">
                  {activeConv.isAI ? (
                    <span className="h-14 w-14 rounded-full bg-[#0a66c2] text-white flex items-center justify-center">
                      <Sparkles className="h-7 w-7" />
                    </span>
                  ) : (
                    <Link href={`/profile/${activeConv.id}`} className="hover:opacity-90">
                      <Avatar name={activeConv.name} size="lg" />
                    </Link>
                  )}
                  <p className="text-[16px] font-semibold mt-2 text-black/90">
                    {activeConv.isAI ? (
                      activeConv.name
                    ) : (
                      <Link
                        href={`/profile/${activeConv.id}`}
                        className="hover:text-[#0a66c2] hover:underline"
                      >
                        {activeConv.name}
                      </Link>
                    )}{" "}
                    <span className="text-[12px] font-normal text-black/50">
                      · {activeConv.isAI ? "Grounded RAG" : "AI Career Twin"}
                    </span>
                  </p>
                  <p className="text-[12px] text-black/60">{activeConv.headline}</p>
                </div>
              )}

              {activeMsgs.map((msg) => (
                <div key={msg.id} className="flex items-start gap-2.5 text-[13px]">
                  <div className="shrink-0 mt-0.5">
                    {msg.sender === "me" ? (
                      <Avatar name="You" size="sm" />
                    ) : activeConv?.isAI ? (
                      <span className="h-8 w-8 rounded-full bg-[#0a66c2] text-white flex items-center justify-center">
                        <Sparkles className="h-4 w-4" />
                      </span>
                    ) : (
                      <Link href={`/profile/${activeConv.id}`}>
                        <Avatar name={msg.author} size="sm" />
                      </Link>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {msg.sender === "them" && activeConv && !activeConv.isAI ? (
                        <Link
                          href={`/profile/${activeConv.id}`}
                          className="font-semibold text-black/90 hover:text-[#0a66c2] hover:underline"
                        >
                          {msg.author}
                        </Link>
                      ) : (
                        <span className="font-semibold text-black/90">{msg.author}</span>
                      )}
                      <span className="text-[11px] text-black/50">{msg.time}</span>
                      {msg.sender === "me" && (
                        <CheckCheck className="h-3.5 w-3.5 text-black/45 ml-auto" />
                      )}
                    </div>
                    <p className="mt-1 leading-relaxed text-black/85 whitespace-pre-wrap">
                      {msg.text}
                    </p>
                    {msg.meta && (
                      <p className="text-[11px] text-[#0a66c2] font-medium mt-1">{msg.meta}</p>
                    )}
                  </div>
                </div>
              ))}
              {sending && (
                <p className="text-[12px] text-black/50 pl-10">
                  Retrieving grounded context & synthesizing answer...
                </p>
              )}
            </div>

            {/* LinkedIn-style composer */}
            <div className="border-t border-[#dfdedb] p-3 space-y-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                rows={2}
                placeholder="Write a message..."
                className="w-full rounded-md bg-[#f4f2ee] px-3 py-2 text-[13px] focus:outline-none focus:ring-1 focus:ring-[#0a66c2] resize-none"
              />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 text-black/55">
                  <ImageIcon className="h-4 w-4" />
                  <Paperclip className="h-4 w-4" />
                  <Smile className="h-4 w-4" />
                </div>
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={sending || !input.trim()}
                  className="btn-primary px-4 py-1 text-[12px]"
                >
                  Send
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Minimal right footer */}
      <aside className="hidden lg:block px-2 py-2 text-center text-[11px] text-black/55 space-y-2">
        <div className="flex flex-wrap justify-center gap-x-3 gap-y-1">
          <Link href="/search" className="hover:underline">
            RAG Engine
          </Link>
          <Link href="/copilot" className="hover:underline">
            Career Copilot
          </Link>
          <Link href="/ai-console" className="hover:underline">
            AI Console
          </Link>
        </div>
        <p className="font-medium text-black/75">
          <span className="text-[#0a66c2] font-bold">LinkAI</span> © 2026
        </p>
      </aside>
    </div>
  );
}

export default function MessagingPage() {
  return (
    <Suspense fallback={<div className="card p-6 text-sm text-black/60">Loading messaging...</div>}>
      <MessagingWorkspace />
    </Suspense>
  );
}
