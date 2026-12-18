"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Ban,
  Check,
  CheckCheck,
  Image as ImageIcon,
  MoreHorizontal,
  Paperclip,
  RefreshCw,
  Search,
  Smile,
  Sparkles,
  SquarePen,
  Star,
} from "lucide-react";
import { api } from "@/lib/api";
import type { RAGResponse, User } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { usePersona } from "@/components/PersonaContext";

interface ThreadMessage {
  id: string;
  sender_id: string;
  author: string;
  text: string;
  time: string;
  is_read?: boolean;
  meta?: string;
}

const FILTER_PILLS = ["Focused", "Unread", "Connections", "AI Assistant"];
const ONLINE_WINDOW_MS = 2 * 60 * 1000;

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function isUserOnline(lastActive?: string | null): boolean {
  if (!lastActive) return false;
  return Date.now() - new Date(lastActive).getTime() <= ONLINE_WINDOW_MS;
}

function formatLastSeen(lastActive?: string | null): string {
  if (!lastActive) return "Offline";
  const diffMs = Date.now() - new Date(lastActive).getTime();
  if (diffMs <= ONLINE_WINDOW_MS) return "Online";
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `Last seen ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Last seen ${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return "Last seen yesterday";
  if (days < 7) return `Last seen ${days}d ago`;
  const weeks = Math.floor(days / 7);
  return `Last seen ${weeks}w ago`;
}

function MessagingWorkspace() {
  const searchParams = useSearchParams();
  const { personaId, personaLabel } = usePersona();
  const initialUserId = searchParams.get("userId") || "rag_network";

  const [users, setUsers] = useState<User[]>([]);
  const [connectedIds, setConnectedIds] = useState<Set<string>>(new Set());
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());
  const [activeBlock, setActiveBlock] = useState<{ blocked_by_me: boolean; blocked_me: boolean }>({
    blocked_by_me: false,
    blocked_me: false,
  });
  const [activeId, setActiveId] = useState(initialUserId);
  const [activePill, setActivePill] = useState("Focused");
  const [searchList, setSearchList] = useState("");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [inbox, setInbox] = useState<
    Record<
      string,
      { last_message: string; last_sender_id: string; last_at: string; unread_count: number }
    >
  >({});
  const [dmMessages, setDmMessages] = useState<ThreadMessage[]>([]);
  const [ragMessages, setRagMessages] = useState<ThreadMessage[]>([
    {
      id: "rag-init",
      sender_id: "rag_network",
      author: "Ask My Network (AI)",
      text: "Dedicated AI Assistant thread — ask anything grounded in LinkAI profiles, posts, jobs & companies.",
      time: "AI",
    },
  ]);

  useEffect(() => {
    const paramId = searchParams.get("userId");
    if (paramId) setActiveId(paramId);
  }, [searchParams]);

  // Lightweight online heartbeat while messaging is open
  useEffect(() => {
    void api.heartbeat(personaId).catch(() => {});
    const id = window.setInterval(() => {
      void api.heartbeat(personaId).catch(() => {});
    }, 45000);
    return () => window.clearInterval(id);
  }, [personaId]);

  const refreshInbox = useCallback(async () => {
    try {
      const [list, previews, conns, blocks] = await Promise.all([
        api.getUsers(),
        api.getInboxPreviews(personaId),
        api.getConnections(personaId, "accepted").catch(() => []),
        api.getBlocks(personaId).catch(() => []),
      ]);
      setUsers(list);
      setInbox(previews);
      const cSet = new Set<string>();
      for (const e of conns) {
        cSet.add(e.user_a_id === personaId ? e.user_b_id : e.user_a_id);
      }
      setConnectedIds(cSet);
      setBlockedIds(new Set(blocks.map((b) => b.blocked_id)));
    } catch {
      // ignore transient error
    }
  }, [personaId]);

  const loadThread = useCallback(async () => {
    if (activeId === "rag_network") {
      setActiveBlock({ blocked_by_me: false, blocked_me: false });
      return;
    }
    try {
      const [rows, blk] = await Promise.all([
        api.getDirectMessages(personaId, activeId),
        api
          .getBlockStatus(personaId, activeId)
          .catch(() => ({ blocked_by_me: false, blocked_me: false })),
      ]);
      setActiveBlock(blk);
      const partner = users.find((u) => u.id === activeId);
      setDmMessages(
        rows.map((m) => ({
          id: m.id,
          sender_id: m.sender_id,
          author: m.sender_id === personaId ? personaLabel : partner?.name || m.sender_id,
          text: m.content,
          time: formatTime(m.created_at),
          is_read: m.is_read,
        }))
      );
      setInbox((prev) =>
        prev[activeId] ? { ...prev, [activeId]: { ...prev[activeId], unread_count: 0 } } : prev
      );
    } catch {
      setDmMessages([]);
    }
  }, [activeId, personaId, personaLabel, users]);

  useEffect(() => {
    void refreshInbox();
  }, [refreshInbox]);

  useEffect(() => {
    void loadThread();
  }, [loadThread]);

  const otherUsers = users.filter((u) => u.id !== personaId);
  const myUser = users.find((u) => u.id === personaId);

  const realConversations = otherUsers
    .map((u) => {
      const pv = inbox[u.id];
      const lastTs = pv?.last_at ? new Date(pv.last_at).getTime() : 0;
      const online = isUserOnline(u.last_active_at);
      return {
        id: u.id,
        name: u.name,
        avatar_url: u.avatar_url || "",
        headline: u.headline,
        preview: pv
          ? `${pv.last_sender_id === personaId ? "You: " : ""}${pv.last_message}`
          : "Send a direct message (real user chat)",
        date: pv ? formatTime(pv.last_at) : "",
        lastTs,
        unread: pv?.unread_count ?? 0,
        isConnected: connectedIds.has(u.id),
        isBlocked: blockedIds.has(u.id),
        online,
        lastSeenLabel: formatLastSeen(u.last_active_at),
        isAI: false,
      };
    })
    // Most recent conversation always floats to the top!
    .sort((a, b) => b.lastTs - a.lastTs || a.name.localeCompare(b.name));

  const aiConv = {
    id: "rag_network",
    name: "Ask My Network (AI)",
    avatar_url: "",
    headline: "Dedicated grounded RAG assistant",
    preview: "Ask about skills, jobs, posts...",
    date: "AI",
    lastTs: Number.MAX_SAFE_INTEGER,
    unread: 0,
    isConnected: false,
    isBlocked: false,
    online: true,
    lastSeenLabel: "AI Assistant (Grounded RAG)",
    isAI: true,
  };

  const allConversations = [aiConv, ...realConversations];
  const conversations = allConversations
    .filter((c) => c.name.toLowerCase().includes(searchList.trim().toLowerCase()))
    .filter((c) => {
      if (activePill === "AI Assistant") return c.isAI;
      if (activePill === "Unread") return !c.isAI && c.unread > 0;
      if (activePill === "Connections") return !c.isAI && c.isConnected;
      return true;
    })
    .sort((a, b) => {
      // In Focused tab, keep the person you most recently talked to on top (even above unchatted AI)
      if (activePill === "Focused") {
        if (a.lastTs !== b.lastTs && (a.lastTs > 0 || b.lastTs > 0)) {
          if (a.isAI && b.lastTs > 0 && b.lastTs !== Number.MAX_SAFE_INTEGER) return 1;
          if (b.isAI && a.lastTs > 0 && a.lastTs !== Number.MAX_SAFE_INTEGER) return -1;
        }
        return b.lastTs - a.lastTs;
      }
      return b.lastTs - a.lastTs;
    });

  const activeConv = allConversations.find((c) => c.id === activeId) ?? conversations[0] ?? aiConv;
  const activeMsgs = activeConv.isAI ? ragMessages : dmMessages;

  async function handleSend() {
    const text = input.trim();
    if (!text || sending || !activeConv) return;
    setErrorMsg("");
    setInput("");
    setSending(true);
    try {
      if (activeConv.isAI) {
        setRagMessages((prev) => [
          ...prev,
          { id: `u-${Date.now()}`, sender_id: personaId, author: personaLabel, text, time: "Now" },
        ]);
        const res: RAGResponse = await api.askNetwork(text, 5);
        setRagMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            sender_id: "rag_network",
            author: "Ask My Network (AI)",
            text: res.answer,
            time: `${res.total_latency_ms}ms`,
            meta: `${res.model_name}${res.cache_hit ? " · cached" : ""}`,
          },
        ]);
      } else {
        const saved = await api.sendDirectMessage(personaId, activeConv.id, text);
        setDmMessages((prev) => [
          ...prev,
          {
            id: saved.id,
            sender_id: saved.sender_id,
            author: personaLabel,
            text: saved.content,
            time: formatTime(saved.created_at),
            is_read: saved.is_read,
          },
        ]);
        setInbox((prev) => ({
          ...prev,
          [activeConv.id]: {
            last_message: saved.content,
            last_sender_id: saved.sender_id,
            last_at: saved.created_at,
            unread_count: 0,
          },
        }));
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
      setInput(text);
    } finally {
      setSending(false);
    }
  }

  async function handleToggleBlock() {
    if (activeConv.isAI) return;
    try {
      if (activeBlock.blocked_by_me) {
        await api.unblockUser(personaId, activeConv.id);
        setActiveBlock((b) => ({ ...b, blocked_by_me: false }));
        setBlockedIds((prev) => {
          const next = new Set(prev);
          next.delete(activeConv.id);
          return next;
        });
      } else {
        await api.blockUser(personaId, activeConv.id);
        setActiveBlock((b) => ({ ...b, blocked_by_me: true }));
        setBlockedIds((prev) => new Set(prev).add(activeConv.id));
        setConnectedIds((prev) => {
          const next = new Set(prev);
          next.delete(activeConv.id);
          return next;
        });
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }

  const totalUnread = Object.values(inbox).reduce((sum, p) => sum + (p.unread_count || 0), 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_240px] gap-6 items-start">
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
            <button
              type="button"
              onClick={() => {
                void refreshInbox();
                void loadThread();
              }}
              aria-label="Refresh messages"
              className="hover:text-[#0a66c2]"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <MoreHorizontal className="h-4 w-4" />
            <Link href="/copilot" aria-label="Open Career Copilot">
              <SquarePen className="h-4 w-4 hover:text-[#0a66c2]" />
            </Link>
          </div>
        </div>

        {/* Filter pills */}
        <div className="px-4 py-2 border-b border-[#dfdedb] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {FILTER_PILLS.map((pill) => {
            const active = activePill === pill;
            const label =
              pill === "Unread" && totalUnread > 0 ? `Unread (${totalUnread})` : pill;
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
                {label}
              </button>
            );
          })}
        </div>

        {/* 2-Pane Split */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-[290px_minmax(0,1fr)] min-h-0">
          <div className="border-r border-[#dfdedb] overflow-y-auto divide-y divide-[#dfdedb]/60">
            {conversations.length === 0 ? (
              <p className="p-4 text-[12px] text-black/55">
                {activePill === "Unread"
                  ? "No unread messages right now."
                  : activePill === "Connections"
                    ? "No accepted connections yet."
                    : "No matching conversations."}
              </p>
            ) : (
              conversations.map((conv) => {
                const selected = conv.id === activeConv.id;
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
                        <Avatar name={conv.name} src={conv.avatar_url} size="md" />
                      )}
                      {conv.online && (
                        <span
                          title="Online"
                          className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-[#057642] ring-2 ring-white"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[13px] font-semibold text-black/90 truncate">
                          {conv.name}
                          {conv.isBlocked && (
                            <span className="ml-1 text-[10px] text-[#be123c] font-normal">
                              (Blocked)
                            </span>
                          )}
                        </p>
                        <span className="text-[11px] text-black/50 shrink-0">{conv.date}</span>
                      </div>
                      <div className="flex items-center justify-between gap-1 mt-0.5">
                        <p
                          className={`text-[12px] truncate ${
                            conv.unread > 0 ? "font-semibold text-black/90" : "text-black/55"
                          }`}
                        >
                          {conv.preview}
                        </p>
                        {conv.unread > 0 && (
                          <span className="h-4 min-w-[16px] px-1 rounded-full bg-[#0a66c2] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                            {conv.unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="flex flex-col min-h-0 bg-white">
            <div className="px-4 py-2.5 border-b border-[#dfdedb] flex items-center justify-between gap-2">
              <div className="min-w-0">
                {!activeConv.isAI ? (
                  <Link
                    href={`/profile/${activeConv.id}`}
                    className="text-[14px] font-semibold text-black/90 hover:text-[#0a66c2] hover:underline truncate block"
                  >
                    {activeConv.name}
                  </Link>
                ) : (
                  <p className="text-[14px] font-semibold text-black/90 truncate">
                    {activeConv.name}
                  </p>
                )}
                <p
                  className={`text-[11px] truncate flex items-center gap-1.5 ${
                    activeConv.online && !activeConv.isAI
                      ? "text-[#057642] font-medium"
                      : "text-black/55"
                  }`}
                >
                  {activeConv.online && !activeConv.isAI && (
                    <span className="h-2 w-2 rounded-full bg-[#057642] inline-block" />
                  )}
                  {activeConv.isAI ? "AI Assistant (Grounded RAG)" : activeConv.lastSeenLabel}
                </p>
              </div>
              <div className="flex items-center gap-2 text-black/60 shrink-0">
                {!activeConv.isAI && (
                  <button
                    type="button"
                    onClick={() => void handleToggleBlock()}
                    title={activeBlock.blocked_by_me ? "Unblock user" : "Block user"}
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                      activeBlock.blocked_by_me
                        ? "border-[#be123c] text-[#be123c] bg-[#fff1f2]"
                        : "border-black/20 text-black/65 hover:bg-[#f4f2ee]"
                    }`}
                  >
                    <Ban className="h-3 w-3" />
                    {activeBlock.blocked_by_me ? "Unblock" : "Block"}
                  </button>
                )}
                <Star className="h-4 w-4" />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div className="flex flex-col items-start pb-2 border-b border-[#dfdedb]/60">
                {activeConv.isAI ? (
                  <span className="h-14 w-14 rounded-full bg-[#0a66c2] text-white flex items-center justify-center">
                    <Sparkles className="h-7 w-7" />
                  </span>
                ) : (
                  <Link href={`/profile/${activeConv.id}`} className="hover:opacity-90">
                    <Avatar name={activeConv.name} src={activeConv.avatar_url} size="lg" />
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
                    · {activeConv.isAI ? "AI Assistant" : "Direct Message"}
                  </span>
                </p>
                <p className="text-[12px] text-black/60">{activeConv.headline}</p>
              </div>

              {activeMsgs.length === 0 ? (
                <p className="text-[12px] text-black/50 py-4">
                  No messages yet. Say hi — messages are saved in the database so{" "}
                  <strong>{activeConv.name}</strong> can read and reply when they sign in!
                </p>
              ) : (
                activeMsgs.map((msg) => {
                  const isMine = msg.sender_id === personaId;
                  return (
                    <div key={msg.id} className="flex items-start gap-2.5 text-[13px]">
                      <div className="shrink-0 mt-0.5">
                        {isMine ? (
                          <Avatar name={personaLabel} src={myUser?.avatar_url} size="sm" />
                        ) : activeConv.isAI ? (
                          <span className="h-8 w-8 rounded-full bg-[#0a66c2] text-white flex items-center justify-center">
                            <Sparkles className="h-4 w-4" />
                          </span>
                        ) : (
                          <Link href={`/profile/${msg.sender_id}`}>
                            <Avatar name={msg.author} src={activeConv.avatar_url} size="sm" />
                          </Link>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {!isMine && !activeConv.isAI ? (
                            <Link
                              href={`/profile/${msg.sender_id}`}
                              className="font-semibold text-black/90 hover:text-[#0a66c2] hover:underline"
                            >
                              {msg.author}
                            </Link>
                          ) : (
                            <span className="font-semibold text-black/90">{msg.author}</span>
                          )}
                          <span className="text-[11px] text-black/50">{msg.time}</span>
                          {isMine && !activeConv.isAI && (
                            <span
                              className="ml-auto inline-flex items-center"
                              title={msg.is_read ? "Seen" : "Sent (not seen yet)"}
                            >
                              {msg.is_read ? (
                                <CheckCheck className="h-3.5 w-3.5 text-[#0a66c2]" />
                              ) : (
                                <Check className="h-3.5 w-3.5 text-black/40" />
                              )}
                            </span>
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
                  );
                })
              )}
              {sending && activeConv.isAI && (
                <p className="text-[12px] text-black/50 pl-10">Searching & synthesizing...</p>
              )}
            </div>

            <div className="border-t border-[#dfdedb] p-3 space-y-2">
              {errorMsg && <p className="text-[11px] text-[#be123c]">{errorMsg}</p>}
              {activeBlock.blocked_by_me || activeBlock.blocked_me ? (
                <div className="rounded-md bg-[#fff1f2] border border-[#fecdd3] px-3 py-2 text-[12px] text-[#be123c]">
                  {activeBlock.blocked_by_me
                    ? "You blocked this user. Unblock them to resume messaging."
                    : "You cannot message this user."}
                </div>
              ) : (
                <>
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
                    placeholder={
                      activeConv.isAI
                        ? "Ask the AI Network Assistant..."
                        : `Message ${activeConv.name} (no auto AI reply)...`
                    }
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
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <aside className="hidden lg:block px-2 py-2 text-center text-[11px] text-black/55 space-y-2">
        <div className="flex flex-wrap justify-center gap-x-3 gap-y-1">
          <Link href="/login" className="hover:underline">
            Switch Account
          </Link>
          <Link href="/network" className="hover:underline">
            Invitations
          </Link>
          <Link href="/notifications" className="hover:underline">
            Notifications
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
