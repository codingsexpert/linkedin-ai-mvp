"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Bookmark,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Globe,
  Image as ImageIcon,
  Info,
  MessageSquare,
  MoreHorizontal,
  Newspaper,
  Pencil,
  Repeat2,
  Send,
  ShieldAlert,
  Smile,
  Sparkles,
  ThumbsUp,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type {
  CommentItem,
  MetricsSummary,
  Post,
  PostReactionItem,
  ReactionType,
  ThreadSummaryResponse,
  User,
} from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { usePersona } from "@/components/PersonaContext";
import {
  getReactionMeta,
  ReactionBadges,
  ReactionPicker,
  ReactionsModal,
} from "@/components/Reactions";
import { CommentThread } from "@/components/CommentThread";

type Tone = "professional" | "storytelling" | "concise" | "technical";

const NEWS_ITEMS = [
  {
    title: "Hybrid BM25 + vector RRF beats naive RAG",
    meta: "2h ago • 6,287 readers",
    query: "BM25 RRF hybrid retrieval",
  },
  {
    title: "Recruiters prioritize evals over chat demos",
    meta: "5h ago • 5,311 readers",
    query: "offline evaluation Recall@5 MRR",
  },
  {
    title: "Indirect prompt-injection defense in RAG",
    meta: "8h ago • 4,740 readers",
    query: "guardrails PII prompt injection",
  },
  {
    title: "Multi-agent self-check loops cut fake claims",
    meta: "11h ago • 3,912 readers",
    query: "bounded retry loop LangGraph",
  },
  {
    title: "Semantic caching slashes LLM API costs",
    meta: "14h ago • 8,729 readers",
    query: "semantic caching LLM costs",
  },
];

function formatShortAge(iso: string): string {
  const diffHrs = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 3600000));
  if (diffHrs < 1) return "Just now";
  if (diffHrs < 24) return `${diffHrs}h`;
  return `${Math.floor(diffHrs / 24)}d`;
}

function extractMentionQuery(text: string): string | null {
  const m = text.match(/(?:^|\s)@([a-zA-Z0-9_.\s]{0,24})$/);
  if (!m) return null;
  // Don't keep suggesting if user added two spaces
  if (m[1].includes("  ")) return null;
  return m[1].toLowerCase();
}

function insertMention(text: string, userName: string): string {
  return text.replace(/(?:^|\s)@[a-zA-Z0-9_.\s]{0,24}$/, (match) => {
    const lead = match.startsWith(" ") ? " " : "";
    return `${lead}@${userName} `;
  });
}

function renderTextWithMentions(text: string, users: User[]) {
  if (!text.includes("@")) return text;
  const sorted = [...users].sort((a, b) => b.name.length - a.name.length);
  const parts: (string | ReactNode)[] = [];
  let remaining = text;
  let keyIdx = 0;

  while (remaining.length > 0) {
    const atIdx = remaining.indexOf("@");
    if (atIdx === -1) {
      parts.push(remaining);
      break;
    }
    if (atIdx > 0) {
      parts.push(remaining.slice(0, atIdx));
      remaining = remaining.slice(atIdx);
    }
    const matched = sorted.find((u) =>
      remaining.toLowerCase().startsWith(`@${u.name.toLowerCase()}`)
    );
    if (matched) {
      const label = remaining.slice(0, matched.name.length + 1);
      parts.push(
        <Link
          key={`m-${keyIdx++}`}
          href={`/profile/${matched.id}`}
          className="font-semibold text-[#0a66c2] hover:underline"
        >
          {label}
        </Link>
      );
      remaining = remaining.slice(matched.name.length + 1);
    } else {
      parts.push("@");
      remaining = remaining.slice(1);
    }
  }
  return parts;
}

export default function FeedPage() {
  const { personaId, personaLabel } = usePersona();
  const [activeUser, setActiveUser] = useState<User | null>(null);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [connectedIds, setConnectedIds] = useState<Set<string>>(new Set());
  const [posts, setPosts] = useState<Post[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [sendPostModal, setSendPostModal] = useState<Post | null>(null);
  const [sendRecipientId, setSendRecipientId] = useState("");
  const [sendNote, setSendNote] = useState("");
  const [sendingShare, setSendingShare] = useState(false);
  const [emojiOpenPostId, setEmojiOpenPostId] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<MetricsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState("");
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const PAGE_SIZE = 4;

  // LinkedIn feed controls
  const [feedTab, setFeedTab] = useState<"for-you" | "network">("for-you");
  const [sortBy, setSortBy] = useState<"top" | "recent">("top");
  const [followingIds, setFollowingIds] = useState<Record<string, boolean>>({});
  const [dismissedIds, setDismissedIds] = useState<Record<string, boolean>>({});
  const [showAllNews, setShowAllNews] = useState(false);

  // Composer drawer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [draftImage, setDraftImage] = useState("");
  const [tone, setTone] = useState<Tone>("professional");
  const [composing, setComposing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const postFileInputRef = useRef<HTMLInputElement | null>(null);

  // Post 3-dots menu, edit & repost state
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editPostText, setEditPostText] = useState("");
  const [savingEditId, setSavingEditId] = useState<string | null>(null);
  const [repostingIds, setRepostingIds] = useState<Record<string, boolean>>({});

  // Comments & thread summary state
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentsMap, setCommentsMap] = useState<Record<string, CommentItem[]>>({});
  const [commentInput, setCommentInput] = useState<Record<string, string>>({});
  const [summaryMap, setSummaryMap] = useState<Record<string, ThreadSummaryResponse>>({});
  const [summarizingId, setSummarizingId] = useState<string | null>(null);
  const [likingIds, setLikingIds] = useState<Record<string, boolean>>({});
  const [hoveredReactionPostId, setHoveredReactionPostId] = useState<string | null>(null);
  const [reactionsModalOpen, setReactionsModalOpen] = useState(false);
  const [reactionsLoading, setReactionsLoading] = useState(false);
  const [reactionsItems, setReactionsItems] = useState<PostReactionItem[]>([]);
  const [reactionsCounts, setReactionsCounts] = useState<Record<string, number>>({});
  const hoverTimerRef = useRef<number | null>(null);

  const feedModeParam: "for_you" | "network" = feedTab === "network" ? "network" : "for_you";

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(""), 2600);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(`linkai_saved_posts_v1_${personaId}`);
      if (raw) setSavedIds(new Set(JSON.parse(raw) as string[]));
      else setSavedIds(new Set());
    } catch {
      setSavedIds(new Set());
    }
    setShowSavedOnly(false);
  }, [personaId]);

  function toggleSavePost(postId: string) {
    setOpenMenuId(null);
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (next.has(postId)) {
        next.delete(postId);
        showToast("Removed from saved items");
      } else {
        next.add(postId);
        showToast("Post saved to Saved items");
      }
      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          `linkai_saved_posts_v1_${personaId}`,
          JSON.stringify(Array.from(next))
        );
      }
      return next;
    });
  }

  async function handleCopyPostLink(post: Post) {
    setOpenMenuId(null);
    try {
      const url = `${window.location.origin}/profile/${post.author_id}`;
      await navigator.clipboard?.writeText(url);
      showToast("Link copied to clipboard!");
    } catch {
      showToast("Could not copy link");
    }
  }

  async function handleSendPostDM() {
    if (!sendPostModal || !sendRecipientId || sendingShare) return;
    setSendingShare(true);
    try {
      const snippet = sendPostModal.content.slice(0, 180);
      const body = `${sendNote.trim() ? `${sendNote.trim()}\n\n` : ""}Shared a post by ${sendPostModal.author?.name ?? "Member"}:\n"${snippet}${sendPostModal.content.length > 180 ? "…" : ""}"\n${window.location.origin}/profile/${sendPostModal.author_id}`;
      await api.sendDirectMessage(personaId, sendRecipientId, body);
      setSendPostModal(null);
      setSendNote("");
      showToast("Post sent as a direct message!");
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setSendingShare(false);
    }
  }

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.getUser(personaId),
      api.getUsers().catch(() => [] as User[]),
      api.getConnections(personaId, "accepted").catch(() => []),
      api.getMetrics().catch(() => null),
    ])
      .then(([user, uList, conns, m]) => {
        if (!mounted) return;
        setActiveUser(user);
        setAllUsers(uList);
        const cSet = new Set<string>();
        for (const e of conns) {
          cSet.add(e.user_a_id === personaId ? e.user_b_id : e.user_a_id);
        }
        setConnectedIds(cSet);
        if (m) setMetrics(m);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [personaId]);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError("");
    api
      .getPosts(undefined, personaId, undefined, {
        feed_mode: feedModeParam,
        sort: sortBy,
        limit: PAGE_SIZE,
        offset: 0,
      })
      .then((batch) => {
        if (!mounted) return;
        setPosts(batch);
        setHasMore(batch.length === PAGE_SIZE);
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
  }, [personaId, feedModeParam, sortBy]);

  const loadMorePosts = useCallback(async () => {
    if (loading || loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextBatch = await api.getPosts(undefined, personaId, undefined, {
        feed_mode: feedModeParam,
        sort: sortBy,
        limit: PAGE_SIZE,
        offset: posts.length,
      });
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...nextBatch.filter((p) => !seen.has(p.id))];
      });
      setHasMore(nextBatch.length === PAGE_SIZE);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoadingMore(false);
    }
  }, [loading, loadingMore, hasMore, personaId, feedModeParam, sortBy, posts.length]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loading) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMorePosts();
        }
      },
      { rootMargin: "220px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading, loadMorePosts]);

  async function handleAIDraft() {
    if (draft.trim().length < 5) return;
    setComposing(true);
    setError("");
    try {
      const res = await api.composePost(draft.trim(), tone);
      setDraft(res.draft);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setComposing(false);
    }
  }

  function handlePostImageSelect(file: File | null) {
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setError("Please select an image smaller than 3MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setDraftImage(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handlePublish() {
    if (!draft.trim() && !draftImage) return;
    setPublishing(true);
    setError("");
    try {
      const created = await api.createPost(personaId, draft.trim() || "Shared a photo", [], draftImage);
      setPosts((prev) => [created, ...prev]);
      setDraft("");
      setDraftImage("");
      setComposerOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPublishing(false);
    }
  }

  async function handleSavePostEdit(postId: string) {
    if (!editPostText.trim()) return;
    setSavingEditId(postId);
    setError("");
    try {
      const updated = await api.updatePost(postId, { content: editPostText.trim() }, personaId);
      setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
      setEditingPostId(null);
      setEditPostText("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingEditId(null);
    }
  }

  async function handleDeletePost(postId: string) {
    setOpenMenuId(null);
    setError("");
    try {
      await api.deletePost(postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleRepost(postId: string) {
    if (repostingIds[postId]) return;
    setRepostingIds((prev) => ({ ...prev, [postId]: true }));
    setError("");
    try {
      const updated = await api.repostPost(postId, personaId);
      setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRepostingIds((prev) => ({ ...prev, [postId]: false }));
    }
  }

  async function handleLike(postId: string, reaction: ReactionType = "like") {
    if (likingIds[postId]) return;
    setHoveredReactionPostId(null);
    setLikingIds((prev) => ({ ...prev, [postId]: true }));
    try {
      const updated = await api.likePost(postId, personaId, reaction);
      setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLikingIds((prev) => ({ ...prev, [postId]: false }));
    }
  }

  async function openReactionsModal(postId: string) {
    setReactionsModalOpen(true);
    setReactionsLoading(true);
    try {
      const res = await api.getPostReactions(postId);
      setReactionsItems(res.items);
      setReactionsCounts(res.counts);
    } catch {
      setReactionsItems([]);
      setReactionsCounts({});
    } finally {
      setReactionsLoading(false);
    }
  }

  async function toggleComments(postId: string) {
    const next = !openComments[postId];
    setOpenComments((prev) => ({ ...prev, [postId]: next }));
    if (next && !commentsMap[postId]) {
      try {
        const items = await api.getComments(postId, personaId);
        setCommentsMap((prev) => ({ ...prev, [postId]: items }));
      } catch (err) {
        setError((err as Error).message);
      }
    }
  }

  async function handleAddComment(postId: string, override?: string, parentId?: string | null) {
    const text = (override ?? commentInput[postId] ?? "").trim();
    if (!text) return;
    try {
      const item = await api.createComment(postId, personaId, text, parentId ?? null);
      setCommentsMap((prev) => ({ ...prev, [postId]: [...(prev[postId] ?? []), item] }));
      if (!parentId) {
        setCommentInput((prev) => ({ ...prev, [postId]: "" }));
      }
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, comments_count: p.comments_count + 1 } : p))
      );
      setOpenComments((prev) => ({ ...prev, [postId]: true }));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleReactComment(postId: string, commentId: string, reaction: ReactionType) {
    try {
      const updated = await api.reactToComment(postId, commentId, personaId, reaction);
      setCommentsMap((prev) => ({
        ...prev,
        [postId]: (prev[postId] ?? []).map((c) => (c.id === commentId ? updated : c)),
      }));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleSummarize(postId: string) {
    setSummarizingId(postId);
    try {
      const res = await api.summarizeThread(postId);
      setSummaryMap((prev) => ({ ...prev, [postId]: res }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSummarizingId(null);
    }
  }

  const visiblePosts = posts
    .filter((p) => !dismissedIds[p.id])
    .filter((p) => (showSavedOnly ? savedIds.has(p.id) : true));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[225px_minmax(0,1fr)_300px] gap-6 items-start">
      {/* ── Left Sidebar (Exact LinkedIn 4-card stack) ─────────────────────── */}
      <aside className="space-y-2.5">
        {/* Card 1: Profile Summary */}
        <div className="card overflow-hidden">
          <div className="h-[58px] bg-gradient-to-r from-[#2c3e50] via-[#1f4e79] to-[#0a66c2] overflow-hidden">
            {activeUser?.cover_url && (
              <img
                src={activeUser.cover_url}
                alt="Cover"
                className="w-full h-full object-cover"
              />
            )}
          </div>
          <div className="px-3.5 pb-4 -mt-9">
            <div className="ring-2 ring-white rounded-full inline-block">
              <Avatar name={activeUser?.name ?? personaLabel} src={activeUser?.avatar_url} size="lg" />
            </div>
            <Link
              href={`/profile/${personaId}`}
              className="mt-2 block text-[18px] font-semibold leading-snug text-black/90 hover:underline"
            >
              {activeUser?.name ?? personaLabel}
            </Link>
            <p className="text-[12px] text-black/75 mt-0.5 leading-snug">
              {activeUser?.headline ?? "Loading profile..."}
            </p>
            <p className="text-[12px] text-black/50 mt-1">{activeUser?.location}</p>
            {activeUser?.company && (
              <div className="mt-2.5 flex items-center gap-1.5 text-[12px] font-semibold text-black/85">
                <span className="h-4 w-4 rounded-[3px] bg-[#0a66c2] text-white text-[9px] inline-flex items-center justify-center font-bold">
                  {activeUser.company.slice(0, 1).toUpperCase()}
                </span>
                <span className="truncate">{activeUser.company}</span>
              </div>
            )}
          </div>
        </div>

        {/* Card 2: AI Builder Highlight (mirrors Premium promo card) */}
        <Link
          href="/ai-console"
          className="card block p-3.5 hover:bg-[#f8f7f4] transition-colors"
        >
          <p className="text-[12px] text-black/60 leading-snug">
            Inspect live AI traces, latency & cache hits
          </p>
          <div className="mt-1.5 flex items-center gap-2 text-[12px] font-semibold text-black/90">
            <span className="h-3.5 w-3.5 rounded-[2px] bg-[#e7a33e] shrink-0" />
            <span>Open AI Console</span>
          </div>
        </Link>

        {/* Card 3: Analytics */}
        <div className="card py-3 px-3.5 space-y-2 text-[12px]">
          <Link
            href="/ai-console"
            className="flex items-center justify-between hover:underline"
          >
            <span className="font-medium text-black/60">AI requests logged</span>
            <span className="font-semibold text-[#0a66c2]">
              {metrics ? metrics.total_requests : 0}
            </span>
          </Link>
          <Link
            href="/ai-console"
            className="flex items-center justify-between hover:underline"
          >
            <span className="font-medium text-black/60">Cache hit rate</span>
            <span className="font-semibold text-[#0a66c2]">
              {metrics ? `${Math.round(metrics.cache_hit_rate * 100)}%` : "0%"}
            </span>
          </Link>
        </div>

        {/* Card 4: Saved / Quick links (exact LinkedIn labels, all interactive!) */}
        <div className="card py-2.5 px-3.5 space-y-2.5 text-[12px] font-semibold text-black/75">
          <button
            type="button"
            onClick={() => setShowSavedOnly((v) => !v)}
            className={`w-full flex items-center justify-between hover:text-black ${
              showSavedOnly ? "text-[#0a66c2]" : ""
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Bookmark
                className="h-4 w-4 text-black/60"
                fill={showSavedOnly ? "currentColor" : "none"}
              />
              Saved items
            </span>
            {savedIds.size > 0 && (
              <span className="text-[11px] font-bold text-[#0a66c2]">{savedIds.size}</span>
            )}
          </button>
          <Link href="/search?q=groups&type=groups" className="flex items-center gap-2.5 hover:text-black">
            <Users className="h-4 w-4 text-black/60" /> Groups
          </Link>
          <Link href="/search?q=AI&type=posts" className="flex items-center gap-2.5 hover:text-black">
            <Newspaper className="h-4 w-4 text-black/60" /> Newsletters
          </Link>
          <Link href="/search?q=events&type=events" className="flex items-center gap-2.5 hover:text-black">
            <CalendarDays className="h-4 w-4 text-black/60" /> Events
          </Link>
        </div>
      </aside>

      {/* ── Center Feed Column ─────────────────────────────────────────────── */}
      <section className="space-y-2.5 min-w-0">
        {/* For you | Network tabs bar */}
        <div className="card flex items-center px-2 h-[44px] gap-1">
          {[
            { key: "for-you" as const, label: "For you" },
            { key: "network" as const, label: "Network" },
          ].map((tab) => {
            const active = feedTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFeedTab(tab.key)}
                className={`h-full px-4 text-[14px] font-semibold border-b-2 transition-colors ${
                  active
                    ? "text-black/90 border-black/90"
                    : "text-black/55 border-transparent hover:text-black/85"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Start a post card */}
        <div className="card p-3.5 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <Avatar name={activeUser?.name ?? personaLabel} size="md" />
            <button
              type="button"
              onClick={() => setComposerOpen(true)}
              className="flex-1 h-[46px] rounded-full border border-black/25 px-4 text-left text-[14px] font-medium text-black/60 hover:bg-[#f4f2ee] transition-colors"
            >
              {draft.trim() ? draft.trim().slice(0, 56) : "Start a post"}
            </button>
          </div>

          {!composerOpen ? (
            <div className="flex items-center justify-around pt-0.5 text-[13px] font-semibold text-black/65">
              <button
                type="button"
                onClick={() => {
                  setDraft("Quick walkthrough: how hybrid BM25 + vector RRF improves RAG precision");
                  setTone("concise");
                  setComposerOpen(true);
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-md hover:bg-[#f4f2ee]"
              >
                <Video className="h-5 w-5 text-[#5f9b41]" />
                <span>Video</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setComposerOpen(true);
                  window.setTimeout(() => postFileInputRef.current?.click(), 50);
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-md hover:bg-[#f4f2ee]"
              >
                <ImageIcon className="h-5 w-5 text-[#378fe9]" />
                <span>Photo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTone("technical");
                  setComposerOpen(true);
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-md hover:bg-[#f4f2ee]"
              >
                <Newspaper className="h-5 w-5 text-[#e06847]" />
                <span>Write with AI</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5 pt-1 border-t border-[#dfdedb]">
              <div className="flex items-center justify-between text-[11px] text-black/55">
                <span>AI Composer (type @ to tag people · attach image · auto-tags)</span>
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="hover:text-black"
                >
                  Close
                </button>
              </div>
              <div className="relative">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  rows={4}
                  placeholder="Share an update, type @ to mention someone, or click AI Draft..."
                  className="w-full rounded-lg border border-black/20 px-3 py-2 text-[14px] focus:outline-none focus:border-[#0a66c2] resize-y"
                />
                {(() => {
                  const mq = extractMentionQuery(draft);
                  if (mq === null) return null;
                  const matches = allUsers
                    .filter((u) => u.name.toLowerCase().includes(mq) || u.handle.toLowerCase().includes(mq))
                    .slice(0, 5);
                  if (matches.length === 0) return null;
                  return (
                    <div className="absolute left-0 right-0 top-full mt-1 card shadow-xl py-1 z-40 max-h-52 overflow-y-auto">
                      {matches.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => setDraft((prev) => insertMention(prev, u.name))}
                          className="w-full px-3 py-2 text-left hover:bg-[#edf3f8] flex items-center gap-2.5 text-xs"
                        >
                          <Avatar name={u.name} src={u.avatar_url} size="sm" />
                          <div className="min-w-0">
                            <p className="font-semibold text-black/90 truncate">{u.name}</p>
                            <p className="text-[11px] text-black/55 truncate">{u.headline}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  );
                })()}
              </div>
              {draftImage && (
                <div className="relative rounded-lg overflow-hidden border border-[#dfdedb]">
                  <img src={draftImage} alt="Preview" className="w-full max-h-64 object-cover" />
                  <button
                    type="button"
                    onClick={() => setDraftImage("")}
                    aria-label="Remove image"
                    className="absolute top-2 right-2 h-7 w-7 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input
                    ref={postFileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      handlePostImageSelect(e.target.files?.[0] ?? null);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => postFileInputRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-full border border-black/20 text-xs font-medium inline-flex items-center gap-1 hover:bg-[#f4f2ee]"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-[#378fe9]" /> Photo
                  </button>
                  <select
                    value={tone}
                    onChange={(e) => setTone(e.target.value as Tone)}
                    aria-label="Post tone"
                    className="text-xs rounded-full border border-black/20 bg-white px-3 py-1.5 font-medium"
                  >
                    <option value="professional">Professional</option>
                    <option value="technical">Technical</option>
                    <option value="storytelling">Storytelling</option>
                    <option value="concise">Concise</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleAIDraft()}
                    disabled={composing || draft.trim().length < 5}
                    className="btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {composing ? "Drafting..." : "AI Draft"}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void handlePublish()}
                  disabled={publishing || (!draft.trim() && !draftImage)}
                  className="btn-primary px-4 py-1.5 text-xs"
                >
                  {publishing ? "Posting..." : "Post"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sort by divider */}
        <div className="flex items-center gap-2 px-1 py-0.5">
          <div className="flex-1 h-px bg-black/15" />
          <button
            type="button"
            onClick={() => setSortBy((s) => (s === "top" ? "recent" : "top"))}
            className="inline-flex items-center gap-1 text-[12px] text-black/60 hover:text-black shrink-0"
          >
            <span>Sort by:</span>
            <strong className="text-black/90 capitalize">{sortBy}</strong>
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-[#fecdd3] bg-[#fff1f2] text-[#be123c] px-4 py-2.5 text-xs">
            {error}
          </div>
        )}

        {loading ? (
          <div className="card p-6 text-sm text-black/60">Loading feed...</div>
        ) : (
          visiblePosts.map((post) => {
            const summary = summaryMap[post.id];
            const isOpen = !!openComments[post.id];
            const comments = commentsMap[post.id] ?? [];
            const isFollowing = !!followingIds[post.author_id];

            return (
              <article key={post.id} className="card">
                {/* Social proof strip (real known reactor like Screenshot #2!) */}
                <div className="px-3.5 py-2 border-b border-[#dfdedb]/70 flex items-center justify-between text-[12px] text-black/60">
                  <span className="truncate inline-flex items-center gap-2 min-w-0">
                    {post.known_reactor ? (
                      <>
                        <Link href={`/profile/${post.known_reactor.user_id}`} className="shrink-0">
                          <Avatar
                            name={post.known_reactor.name}
                            src={post.known_reactor.avatar_url}
                            size="sm"
                          />
                        </Link>
                        <span className="truncate">
                          <Link
                            href={`/profile/${post.known_reactor.user_id}`}
                            className="font-semibold text-black/90 hover:text-[#0a66c2] hover:underline"
                          >
                            {post.known_reactor.name}
                          </Link>{" "}
                          {getReactionMeta(post.known_reactor.reaction_type).verb}
                        </span>
                      </>
                    ) : post.author?.verified_builder ? (
                      <>
                        <strong className="text-black/85">Verified AI Builder</strong> · auto-tagged
                        by LinkAI
                      </>
                    ) : (
                      <span>Suggested post from your network</span>
                    )}
                  </span>
                  <div className="flex items-center gap-2 shrink-0 relative">
                    <button
                      type="button"
                      onClick={() => setOpenMenuId((cur) => (cur === post.id ? null : post.id))}
                      aria-label="Post options"
                      className="p-1 rounded-full hover:bg-[#f4f2ee] hover:text-black"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                    {openMenuId === post.id && (
                      <div className="absolute right-0 top-7 w-[200px] card shadow-xl py-1.5 text-[12px] z-40">
                        <button
                          type="button"
                          onClick={() => toggleSavePost(post.id)}
                          className="w-full text-left px-3 py-2 hover:bg-[#f4f2ee] flex items-center gap-2 text-black/85"
                        >
                          <Bookmark
                            className="h-3.5 w-3.5"
                            fill={savedIds.has(post.id) ? "currentColor" : "none"}
                          />
                          {savedIds.has(post.id) ? "Unsave post" : "Save post"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyPostLink(post)}
                          className="w-full text-left px-3 py-2 hover:bg-[#f4f2ee] flex items-center gap-2 text-black/85"
                        >
                          <Copy className="h-3.5 w-3.5" /> Copy link to post
                        </button>
                        {post.author_id === personaId && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setEditingPostId(post.id);
                                setEditPostText(post.content);
                              }}
                              className="w-full text-left px-3 py-2 hover:bg-[#f4f2ee] flex items-center gap-2 text-black/85"
                            >
                              <Pencil className="h-3.5 w-3.5" /> Edit post
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeletePost(post.id)}
                              className="w-full text-left px-3 py-2 hover:bg-[#fff1f2] flex items-center gap-2 text-[#be123c]"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete post
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            setDismissedIds((prev) => ({ ...prev, [post.id]: true }));
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-[#f4f2ee] flex items-center gap-2 text-black/75"
                        >
                          <X className="h-3.5 w-3.5" /> Hide post
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setDismissedIds((prev) => ({ ...prev, [post.id]: true }))}
                      aria-label="Hide post"
                      className="hover:text-black"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="p-3.5 space-y-2.5">
                  {/* Author row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Link href={`/profile/${post.author_id}`} className="shrink-0">
                        <Avatar
                          name={post.author?.name ?? "User"}
                          src={post.author?.avatar_url}
                          size="md"
                        />
                      </Link>
                      <div className="min-w-0">
                        <Link
                          href={`/profile/${post.author_id}`}
                          className="text-[14px] font-semibold text-black/90 hover:text-[#0a66c2] hover:underline inline-flex items-center gap-1"
                        >
                          <span className="truncate">{post.author?.name ?? post.author_id}</span>
                          {post.author?.verified_builder && (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#057642] shrink-0" />
                          )}
                          <span className="text-[12px] font-normal text-black/50">
                            ·{" "}
                            {post.author_id === personaId
                              ? "You"
                              : connectedIds.has(post.author_id)
                                ? "1st"
                                : "2nd"}
                          </span>
                        </Link>
                        <p className="text-[12px] text-black/60 truncate">
                          {post.author?.headline}
                        </p>
                        <p className="text-[11px] text-black/50 flex items-center gap-1">
                          {formatShortAge(post.created_at)} · <Globe className="h-3 w-3" />
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setFollowingIds((prev) => ({
                          ...prev,
                          [post.author_id]: !prev[post.author_id],
                        }))
                      }
                      className={`text-[13px] font-semibold px-2 py-1 rounded hover:bg-[#edf3f8] shrink-0 ${
                        isFollowing ? "text-black/60" : "text-[#0a66c2]"
                      }`}
                    >
                      {isFollowing ? "Following" : "+ Follow"}
                    </button>
                  </div>

                  {/* Body copy (editable inline for own posts, @mentions clickable!) */}
                  {editingPostId === post.id ? (
                    <div className="space-y-2">
                      <textarea
                        rows={3}
                        value={editPostText}
                        onChange={(e) => setEditPostText(e.target.value)}
                        className="w-full rounded-lg border border-[#0a66c2] px-3 py-2 text-[14px] focus:outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPostId(null);
                            setEditPostText("");
                          }}
                          className="px-3 py-1 rounded-full text-xs font-semibold text-black/65 hover:bg-[#f4f2ee]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSavePostEdit(post.id)}
                          disabled={savingEditId === post.id || !editPostText.trim()}
                          className="btn-primary px-4 py-1 text-xs"
                        >
                          {savingEditId === post.id ? "Saving..." : "Save"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[14px] leading-[1.45] text-black/90 whitespace-pre-wrap">
                      {renderTextWithMentions(post.content, allUsers)}
                    </p>
                  )}

                  {post.image_url && (
                    <div className="rounded-lg overflow-hidden border border-[#dfdedb]">
                      <img
                        src={post.image_url}
                        alt="Post attachment"
                        className="w-full max-h-[460px] object-cover"
                      />
                    </div>
                  )}

                  {post.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {post.tags.map((tag) => (
                        <Link
                          key={tag}
                          href={`/search?q=${encodeURIComponent(tag.replace("#", ""))}`}
                          className="text-[13px] font-semibold text-[#0a66c2] hover:underline"
                        >
                          {tag}
                        </Link>
                      ))}
                    </div>
                  )}

                  {post.moderation_status === "flagged" && (
                    <div className="flex items-start gap-2 rounded-md bg-[#fffbeb] border border-[#fde68a] px-3 py-1.5 text-[11px] text-[#b45309]">
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>Guardrail flags: {post.moderation_flags.join(" · ")}</span>
                    </div>
                  )}

                  {/* Reaction stats bar (stacked reaction icons + clickable modal!) */}
                  <div className="pt-1 flex items-center justify-between text-[12px] text-black/55">
                    <ReactionBadges
                      reactionCounts={post.reaction_counts}
                      total={post.likes_count}
                      onClick={() => void openReactionsModal(post.id)}
                    />
                    <button
                      type="button"
                      onClick={() => void toggleComments(post.id)}
                      className="hover:underline hover:text-[#0a66c2]"
                    >
                      {post.comments_count} {post.comments_count === 1 ? "comment" : "comments"} ·{" "}
                      {post.shares_count} reposts
                    </button>
                  </div>

                  {/* LinkedIn 5-button action bar with hover 6-reaction picker! */}
                  <div className="pt-1 border-t border-[#dfdedb] grid grid-cols-5 gap-1 text-[12px] sm:text-[13px] font-semibold text-black/65">
                    <div
                      className="relative"
                      onMouseEnter={() => {
                        if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
                        setHoveredReactionPostId(post.id);
                      }}
                      onMouseLeave={() => {
                        hoverTimerRef.current = window.setTimeout(() => {
                          setHoveredReactionPostId((cur) => (cur === post.id ? null : cur));
                        }, 220);
                      }}
                    >
                      {hoveredReactionPostId === post.id && (
                        <ReactionPicker onSelect={(r) => void handleLike(post.id, r)} />
                      )}
                      {(() => {
                        const activeMeta = post.my_reaction
                          ? getReactionMeta(post.my_reaction)
                          : null;
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              void handleLike(
                                post.id,
                                (post.my_reaction as ReactionType) || "like"
                              )
                            }
                            disabled={!!likingIds[post.id]}
                            className={`w-full flex items-center justify-center gap-1.5 py-2.5 rounded-md hover:bg-[#edf3f8] transition-colors disabled:opacity-60 ${
                              activeMeta ? `${activeMeta.text} font-bold` : "text-black/65"
                            }`}
                          >
                            {activeMeta ? (
                              <span className="text-[15px] leading-none">{activeMeta.emoji}</span>
                            ) : (
                              <ThumbsUp className="h-4 w-4" />
                            )}
                            <span className="hidden sm:inline">
                              {activeMeta ? activeMeta.label : "Like"}
                            </span>
                          </button>
                        );
                      })()}
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleComments(post.id)}
                      className="flex items-center justify-center gap-1.5 py-2.5 rounded-md hover:bg-[#f4f2ee]"
                    >
                      <MessageSquare className="h-4 w-4" />
                      <span className="hidden sm:inline">Comment</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRepost(post.id)}
                      disabled={!!repostingIds[post.id]}
                      className="flex items-center justify-center gap-1.5 py-2.5 rounded-md hover:bg-[#edf3f8] hover:text-[#0a66c2] disabled:opacity-60"
                    >
                      <Repeat2 className="h-4 w-4" />
                      <span className="hidden sm:inline">
                        {repostingIds[post.id] ? "..." : "Repost"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSummarize(post.id)}
                      disabled={summarizingId === post.id}
                      className="flex items-center justify-center gap-1.5 py-2.5 rounded-md hover:bg-[#edf3f8] text-[#0a66c2]"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span className="hidden sm:inline">
                        {summarizingId === post.id ? "..." : "AI Sum"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSendPostModal(post);
                        const firstOther = allUsers.find((u) => u.id !== personaId);
                        if (firstOther && !sendRecipientId) setSendRecipientId(firstOther.id);
                      }}
                      className="flex items-center justify-center gap-1.5 py-2.5 rounded-md hover:bg-[#f4f2ee]"
                    >
                      <Send className="h-4 w-4" />
                      <span className="hidden sm:inline">Send</span>
                    </button>
                  </div>

                  {/* Quick Add a comment bar (always visible like real LinkedIn!) */}
                  {!isOpen && (
                    <div className="flex items-center gap-2 pt-1 relative">
                      <Avatar name={personaLabel} src={activeUser?.avatar_url} size="sm" />
                      <div className="flex-1 flex items-center rounded-full border border-black/25 bg-white px-3 py-1 gap-1.5 focus-within:border-[#0a66c2]">
                        <input
                          type="text"
                          value={commentInput[post.id] ?? ""}
                          onChange={(e) =>
                            setCommentInput((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && (commentInput[post.id] ?? "").trim()) {
                              void handleAddComment(post.id);
                            }
                          }}
                          placeholder="Add a comment..."
                          className="flex-1 bg-transparent text-xs focus:outline-none py-0.5"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setEmojiOpenPostId((cur) => (cur === post.id ? null : post.id))
                          }
                          aria-label="Add emoji"
                          className="text-black/55 hover:text-[#0a66c2]"
                        >
                          <Smile className="h-4 w-4" />
                        </button>
                        {(commentInput[post.id] ?? "").trim() && (
                          <button
                            type="button"
                            onClick={() => void handleAddComment(post.id)}
                            className="text-[11px] font-semibold text-[#0a66c2] hover:underline"
                          >
                            Post
                          </button>
                        )}
                      </div>
                      {emojiOpenPostId === post.id && (
                        <div className="absolute right-2 bottom-full mb-1 z-40 card shadow-lg px-2 py-1.5 flex items-center gap-1.5">
                          {["👏", "🔥", "🎉", "💡", "❤️", "👍", "🚀", "🙌"].map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => {
                                setCommentInput((prev) => ({
                                  ...prev,
                                  [post.id]: `${prev[post.id] ?? ""}${em}`,
                                }));
                                setEmojiOpenPostId(null);
                              }}
                              className="text-base hover:scale-125 transition-transform"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* AI Thread Summary */}
                  {summary && (
                    <div className="rounded-lg bg-[#edf3f8]/70 border border-[#bfdbfe] p-3 space-y-2 text-xs">
                      <p className="font-semibold text-[#0a66c2] flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5" />
                        Thread Takeaways ({summary.comment_count} comments)
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-black/85">
                        {summary.takeaways.map((t, idx) => (
                          <li key={idx}>{t}</li>
                        ))}
                      </ul>
                      {summary.open_questions.length > 0 && (
                        <p className="text-black/70">
                          <strong>Open question:</strong> {summary.open_questions[0]}
                        </p>
                      )}
                      <div className="pt-1 flex flex-wrap gap-1.5">
                        {summary.smart_replies.map((reply, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => void handleAddComment(post.id, reply)}
                            className="text-left text-[11px] bg-white border border-black/15 rounded-full px-2.5 py-1 hover:border-[#0a66c2] hover:text-[#0a66c2]"
                          >
                            {reply.length > 58 ? `${reply.slice(0, 57)}…` : reply}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Comments with @mention autocomplete */}
                  {isOpen && (
                    <div className="space-y-2.5 pt-1">
                      <div className="relative flex gap-2 items-center">
                        <Avatar name={personaLabel} src={activeUser?.avatar_url} size="sm" />
                        <input
                          type="text"
                          value={commentInput[post.id] ?? ""}
                          onChange={(e) =>
                            setCommentInput((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void handleAddComment(post.id);
                          }}
                          placeholder="Add a comment (type @ to mention)..."
                          className="flex-1 rounded-full border border-black/25 px-3.5 py-1.5 text-xs focus:outline-none focus:border-[#0a66c2]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleAddComment(post.id)}
                          className="btn-primary px-3 py-1.5 text-xs"
                        >
                          Post
                        </button>
                        {(() => {
                          const cmq = extractMentionQuery(commentInput[post.id] ?? "");
                          if (cmq === null) return null;
                          const matches = allUsers
                            .filter(
                              (u) =>
                                u.name.toLowerCase().includes(cmq) ||
                                u.handle.toLowerCase().includes(cmq)
                            )
                            .slice(0, 5);
                          if (matches.length === 0) return null;
                          return (
                            <div className="absolute left-10 right-14 top-full mt-1 card shadow-xl py-1 z-40 max-h-48 overflow-y-auto">
                              {matches.map((u) => (
                                <button
                                  key={u.id}
                                  type="button"
                                  onClick={() =>
                                    setCommentInput((prev) => ({
                                      ...prev,
                                      [post.id]: insertMention(prev[post.id] ?? "", u.name),
                                    }))
                                  }
                                  className="w-full px-3 py-1.5 text-left hover:bg-[#edf3f8] flex items-center gap-2 text-xs"
                                >
                                  <Avatar name={u.name} src={u.avatar_url} size="sm" />
                                  <span className="font-semibold text-black/90 truncate">
                                    {u.name}
                                  </span>
                                </button>
                              ))}
                            </div>
                          );
                        })()}
                      </div>
                      <CommentThread
                        comments={comments}
                        allUsers={allUsers}
                        personaName={personaLabel}
                        personaAvatarUrl={activeUser?.avatar_url}
                        onReact={(commentId, reaction) =>
                          void handleReactComment(post.id, commentId, reaction)
                        }
                        onReplySubmit={async (parentId, text) => {
                          await handleAddComment(post.id, text, parentId);
                        }}
                        renderMentions={renderTextWithMentions}
                      />
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}

        {/* Lazy-loading infinite scroll sentinel */}
        {!loading && visiblePosts.length > 0 && (
          <div ref={sentinelRef} className="py-3 text-center">
            {loadingMore ? (
              <div className="card p-4 text-[12px] text-black/60 animate-pulse">
                Loading more posts...
              </div>
            ) : hasMore ? (
              <button
                type="button"
                onClick={() => void loadMorePosts()}
                className="btn-secondary px-5 py-1.5 text-[12px]"
              >
                Load more posts
              </button>
            ) : (
              <p className="text-[12px] text-black/45">
                {feedTab === "network"
                  ? "You're caught up with your connections."
                  : "You're all caught up on For you."}
              </p>
            )}
          </div>
        )}
        {!loading && visiblePosts.length === 0 && feedTab === "network" && (
          <div className="card p-6 text-center space-y-2">
            <p className="text-[14px] font-semibold text-black/85">
              No posts from your connections yet
            </p>
            <p className="text-[12px] text-black/55">
              Connect with people and once they accept, their posts will appear here.
            </p>
            <Link href="/network" className="btn-primary inline-flex px-4 py-1.5 text-[12px]">
              Grow your network
            </Link>
          </div>
        )}
      </section>

      {/* ── Right Sidebar (Exact LinkedIn News + Modules + Footer) ────────── */}
      <aside className="space-y-2.5">
        {/* LinkAI News */}
        <div className="card p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-black/90">LinkAI News</h2>
            <Info className="h-4 w-4 text-black/65" />
          </div>
          <p className="text-[13px] font-semibold text-black/55">Top stories</p>
          <ul className="space-y-2.5">
            {(showAllNews ? NEWS_ITEMS : NEWS_ITEMS.slice(0, 4)).map((item) => (
              <li key={item.title}>
                <Link
                  href={`/search?q=${encodeURIComponent(item.query)}`}
                  className="block group"
                >
                  <p className="text-[13px] font-semibold text-black/90 group-hover:text-[#0a66c2] leading-snug">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-black/55 mt-0.5">{item.meta}</p>
                </Link>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setShowAllNews((v) => !v)}
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-black/65 hover:text-black pt-0.5"
          >
            {showAllNews ? "Show less" : "Show more news"}
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>

        {/* AI Engineering Modules (mirrors Today's puzzles card) */}
        <div className="card p-3.5 space-y-2.5">
          <h2 className="text-[15px] font-semibold text-black/90">Today&apos;s AI Tools</h2>
          <div className="space-y-1">
            {[
              {
                title: "Hybrid Search",
                sub: "BM25 + Vector RRF (k=60)",
                href: "/search",
                color: "bg-[#0a66c2]",
                Icon: Sparkles,
              },
              {
                title: "Career Copilot",
                sub: "6-node agent w/ retry loop",
                href: "/copilot",
                color: "bg-[#e06847]",
                Icon: Repeat2,
              },
              {
                title: "AI Career Twin",
                sub: "Verified profile Q&A",
                href: `/profile/${personaId}`,
                color: "bg-[#057642]",
                Icon: CheckCircle2,
              },
              {
                title: "AI Console",
                sub: "Traces, cache & breakers",
                href: "/ai-console",
                color: "bg-[#5f6368]",
                Icon: Activity,
              },
            ].map(({ title, sub, href, color, Icon }) => (
              <Link
                key={title}
                href={href}
                className="flex items-center justify-between gap-2.5 p-1.5 -mx-1.5 rounded-md hover:bg-[#f4f2ee] transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`h-9 w-9 rounded-[6px] ${color} text-white flex items-center justify-center shrink-0`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-black/90 truncate">{title}</p>
                    <p className="text-[11px] text-black/55 truncate">{sub}</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-black/50 shrink-0" />
              </Link>
            ))}
          </div>
        </div>

        {/* Minimal LinkedIn Footer */}
        <footer className="px-4 py-2 text-center space-y-1.5 text-[11px] text-black/55">
          <div className="flex flex-wrap justify-center gap-x-3 gap-y-1">
            <Link href="/ai-console" className="hover:text-[#0a66c2] hover:underline">
              Telemetry
            </Link>
            <Link href="/search" className="hover:text-[#0a66c2] hover:underline">
              RAG Engine
            </Link>
            <Link href="/copilot" className="hover:text-[#0a66c2] hover:underline">
              Agents
            </Link>
            <a
              href="https://github.com/codingsexpert/linkedin-ai-mvp"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#0a66c2] hover:underline"
            >
              GitHub
            </a>
          </div>
          <p className="font-medium text-black/75">
            <span className="text-[#0a66c2] font-bold">LinkAI</span> © 2026 · Built with FastAPI &
            Next.js
          </p>
        </footer>
      </aside>
      <ReactionsModal
        open={reactionsModalOpen}
        loading={reactionsLoading}
        items={reactionsItems}
        counts={reactionsCounts}
        onClose={() => setReactionsModalOpen(false)}
      />

      {/* Send Post via Real DM Modal */}
      {sendPostModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setSendPostModal(null)}
        >
          <div
            className="card w-full max-w-md p-5 space-y-3.5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#dfdedb] pb-3">
              <h2 className="text-[16px] font-semibold text-black/90">Send post as message</h2>
              <button type="button" onClick={() => setSendPostModal(null)}>
                <X className="h-5 w-5 text-black/60" />
              </button>
            </div>
            <p className="text-xs text-black/65 line-clamp-2 bg-[#f4f2ee] rounded-md p-2.5">
              {sendPostModal.content}
            </p>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-black/75">Select recipient</span>
              <select
                value={sendRecipientId}
                onChange={(e) => setSendRecipientId(e.target.value)}
                className="w-full rounded border border-black/25 px-3 py-2 text-xs bg-white"
              >
                {allUsers
                  .filter((u) => u.id !== personaId)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} — {u.headline.slice(0, 40)}
                    </option>
                  ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-black/75">Add a note (optional)</span>
              <input
                type="text"
                value={sendNote}
                onChange={(e) => setSendNote(e.target.value)}
                placeholder="Thought you'd find this useful!"
                className="w-full rounded border border-black/25 px-3 py-2 text-xs"
              />
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSendPostModal(null)}
                className="px-4 py-1.5 rounded-full text-xs font-semibold text-black/65 hover:bg-[#f4f2ee]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSendPostDM()}
                disabled={sendingShare || !sendRecipientId}
                className="btn-primary px-5 py-1.5 text-xs"
              >
                {sendingShare ? "Sending..." : "Send DM"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Feedback Toast */}
      {toastMsg && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[#191919] text-white text-xs font-medium px-4 py-2 shadow-lg">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
