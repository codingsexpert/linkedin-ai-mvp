"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  MessageSquare,
  Send,
  ShieldAlert,
  Sparkles,
  ThumbsUp,
} from "lucide-react";
import { api } from "@/lib/api";
import { usePersona } from "@/components/PersonaContext";
import type { CommentItem, Post, ThreadSummaryResponse, User } from "@/lib/types";
import { Avatar } from "@/components/Avatar";

type Tone = "professional" | "storytelling" | "concise" | "technical";

function formatRelative(iso: string): string {
  const diffHrs = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 3600000));
  if (diffHrs < 1) return "Just now";
  if (diffHrs < 24) return `${diffHrs}h ago`;
  return `${Math.floor(diffHrs / 24)}d ago`;
}

export default function FeedPage() {
  const { personaId, personaLabel } = usePersona();
  const [activeUser, setActiveUser] = useState<User | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Post composer state
  const [draft, setDraft] = useState("");
  const [tone, setTone] = useState<Tone>("professional");
  const [composing, setComposing] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Comments & thread summary state
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentsMap, setCommentsMap] = useState<Record<string, CommentItem[]>>({});
  const [commentInput, setCommentInput] = useState<Record<string, string>>({});
  const [summaryMap, setSummaryMap] = useState<Record<string, ThreadSummaryResponse>>({});
  const [summarizingId, setSummarizingId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    Promise.all([api.getUser(personaId), api.getPosts()])
      .then(([user, feed]) => {
        if (!mounted) return;
        setActiveUser(user);
        setPosts(feed);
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

  async function handlePublish() {
    if (!draft.trim()) return;
    setPublishing(true);
    setError("");
    try {
      const created = await api.createPost(personaId, draft.trim(), []);
      setPosts((prev) => [created, ...prev]);
      setDraft("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPublishing(false);
    }
  }

  async function handleLike(postId: string) {
    try {
      const updated = await api.likePost(postId);
      setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function toggleComments(postId: string) {
    const next = !openComments[postId];
    setOpenComments((prev) => ({ ...prev, [postId]: next }));
    if (next && !commentsMap[postId]) {
      try {
        const items = await api.getComments(postId);
        setCommentsMap((prev) => ({ ...prev, [postId]: items }));
      } catch (err) {
        setError((err as Error).message);
      }
    }
  }

  async function handleAddComment(postId: string, override?: string) {
    const text = (override ?? commentInput[postId] ?? "").trim();
    if (!text) return;
    try {
      const item = await api.createComment(postId, personaId, text);
      setCommentsMap((prev) => ({ ...prev, [postId]: [...(prev[postId] ?? []), item] }));
      setCommentInput((prev) => ({ ...prev, [postId]: "" }));
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, comments_count: p.comments_count + 1 } : p))
      );
      setOpenComments((prev) => ({ ...prev, [postId]: true }));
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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left Rail */}
      <aside className="lg:col-span-3 space-y-4">
        <div className="card overflow-hidden">
          <div className="h-14 bg-[#0a66c2]" />
          <div className="px-4 pb-4 -mt-8">
            <div className="ring-2 ring-white rounded-full inline-block">
              <Avatar name={activeUser?.name ?? personaLabel} size="lg" />
            </div>
            <div className="mt-2">
              <Link
                href={`/profile/${personaId}`}
                className="font-semibold text-[15px] hover:underline flex items-center gap-1"
              >
                {activeUser?.name ?? personaLabel}
                {activeUser?.verified_builder && (
                  <CheckCircle2 className="h-4 w-4 text-[#057642]" />
                )}
              </Link>
              <p className="text-xs text-[#5f6368] mt-1 leading-relaxed">
                {activeUser?.headline ?? "Loading profile..."}
              </p>
            </div>
            <div className="mt-3 pt-3 border-t border-[#e2e0da] flex flex-wrap gap-1.5">
              {(activeUser?.skills ?? []).slice(0, 5).map((skill) => (
                <span
                  key={skill}
                  className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#f4f2ee] text-[#191919]"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="card p-4 space-y-2 text-xs">
          <p className="font-semibold text-[#191919]">Quick Actions</p>
          <Link href="/copilot" className="block text-[#0a66c2] hover:underline">
            Launch Multi-Agent Career Copilot →
          </Link>
          <Link href="/search" className="block text-[#0a66c2] hover:underline">
            Try Hybrid Search & Ask Network →
          </Link>
          <Link href="/ai-console" className="block text-[#0a66c2] hover:underline">
            Inspect Live AI Traces & Metrics →
          </Link>
        </div>
      </aside>

      {/* Center Feed */}
      <section className="lg:col-span-6 space-y-4">
        <div className="card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-sm">Start a post</p>
            <span className="text-[11px] text-[#5f6368]">
              Auto-tagged & PII-scrubbed on publish
            </span>
          </div>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={3}
            placeholder="Share a rough idea (e.g., 'Why BM25 + vector RRF beats plain cosine search') and let the AI Composer polish it..."
            className="w-full rounded-lg border border-[#d6d3cd] px-3 py-2 text-sm focus:outline-none focus:border-[#0a66c2] resize-y"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as Tone)}
                className="text-xs rounded-full border border-[#d6d3cd] bg-white px-3 py-1.5 font-medium"
                aria-label="Post tone"
              >
                <option value="professional">Professional</option>
                <option value="technical">Technical</option>
                <option value="storytelling">Storytelling</option>
                <option value="concise">Concise</option>
              </select>
              <button
                onClick={handleAIDraft}
                disabled={composing || draft.trim().length < 5}
                className="btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {composing ? "Drafting..." : "AI Draft"}
              </button>
            </div>
            <button
              onClick={handlePublish}
              disabled={publishing || !draft.trim()}
              className="btn-primary px-4 py-1.5 text-xs"
            >
              {publishing ? "Publishing..." : "Post"}
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-[#fecdd3] bg-[#fff1f2] text-[#be123c] px-4 py-2.5 text-xs">
            {error}. Ensure the FastAPI backend is running on port 8000.
          </div>
        )}

        {loading ? (
          <div className="card p-6 text-sm text-[#5f6368]">Loading feed...</div>
        ) : (
          posts.map((post) => {
            const summary = summaryMap[post.id];
            const isOpen = !!openComments[post.id];
            const comments = commentsMap[post.id] ?? [];

            return (
              <article key={post.id} className="card p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Avatar name={post.author?.name ?? "User"} />
                    <div className="min-w-0">
                      <Link
                        href={`/profile/${post.author_id}`}
                        className="font-semibold text-sm hover:underline flex items-center gap-1"
                      >
                        <span className="truncate">{post.author?.name ?? post.author_id}</span>
                        {post.author?.verified_builder && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#057642] shrink-0" />
                        )}
                      </Link>
                      <p className="text-xs text-[#5f6368] truncate">{post.author?.headline}</p>
                      <p className="text-[11px] text-[#5f6368]">{formatRelative(post.created_at)}</p>
                    </div>
                  </div>
                  {post.moderation_status === "flagged" && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#b45309] shrink-0">
                      <ShieldAlert className="h-3 w-3" />
                      Moderated
                    </span>
                  )}
                </div>

                <p className="text-sm leading-relaxed whitespace-pre-wrap text-[#191919]">
                  {post.content}
                </p>

                {post.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {post.tags.map((tag) => (
                      <span key={tag} className="text-xs font-medium text-[#0a66c2]">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {post.moderation_flags.length > 0 && (
                  <p className="text-[11px] text-[#b45309] bg-[#fffbeb] border border-[#fde68a] rounded-md px-2.5 py-1.5">
                    Guardrail flags: {post.moderation_flags.join(" · ")}
                  </p>
                )}

                <div className="pt-2 border-t border-[#e2e0da] flex items-center justify-between gap-2 text-xs text-[#5f6368]">
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleLike(post.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md hover:bg-[#f4f2ee] font-medium"
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                      <span>{post.likes_count}</span>
                    </button>
                    <button
                      onClick={() => toggleComments(post.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md hover:bg-[#f4f2ee] font-medium"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>{post.comments_count} Comments</span>
                    </button>
                  </div>
                  <button
                    onClick={() => handleSummarize(post.id)}
                    disabled={summarizingId === post.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md hover:bg-[#eef5fc] text-[#0a66c2] font-medium"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{summarizingId === post.id ? "Summarizing..." : "Summarize Thread"}</span>
                  </button>
                </div>

                {summary && (
                  <div className="rounded-lg bg-[#f8fafc] border border-[#dbeafe] p-3 space-y-2 text-xs">
                    <p className="font-semibold text-[#0a66c2]">
                      AI Thread Takeaways ({summary.comment_count} comments)
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-[#191919]">
                      {summary.takeaways.map((t, idx) => (
                        <li key={idx}>{t}</li>
                      ))}
                    </ul>
                    {summary.open_questions.length > 0 && (
                      <p className="text-[#5f6368]">
                        <strong className="text-[#191919]">Open question:</strong>{" "}
                        {summary.open_questions[0]}
                      </p>
                    )}
                    <div className="pt-1 flex flex-wrap gap-1.5">
                      {summary.smart_replies.map((reply, idx) => (
                        <button
                          key={idx}
                          onClick={() => handleAddComment(post.id, reply)}
                          className="text-left text-[11px] bg-white border border-[#cbd5e1] rounded-full px-2.5 py-1 hover:border-[#0a66c2] hover:text-[#0a66c2]"
                        >
                          {reply.length > 62 ? `${reply.slice(0, 61)}…` : reply}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {isOpen && (
                  <div className="space-y-2.5 pt-1">
                    {comments.map((comment) => (
                      <div key={comment.id} className="flex gap-2 items-start">
                        <Avatar name={comment.author?.name ?? "User"} size="sm" />
                        <div className="bg-[#f4f2ee] rounded-lg px-3 py-2 text-xs flex-1">
                          <p className="font-semibold">{comment.author?.name ?? comment.author_id}</p>
                          <p className="text-[#191919] mt-0.5">{comment.content}</p>
                        </div>
                      </div>
                    ))}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={commentInput[post.id] ?? ""}
                        onChange={(e) =>
                          setCommentInput((prev) => ({ ...prev, [post.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleAddComment(post.id);
                        }}
                        placeholder="Add a comment..."
                        className="flex-1 rounded-full border border-[#d6d3cd] px-3 py-1.5 text-xs focus:outline-none focus:border-[#0a66c2]"
                      />
                      <button
                        onClick={() => handleAddComment(post.id)}
                        className="btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1"
                        aria-label="Send comment"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>

      {/* Right Rail */}
      <aside className="lg:col-span-3 space-y-4">
        <div className="card p-4 space-y-3">
          <h2 className="font-semibold text-sm">AI Engineering Stack</h2>
          <ul className="space-y-2 text-xs text-[#5f6368] leading-relaxed">
            <li>
              <strong className="text-[#191919]">Hybrid Retrieval:</strong> BM25Okapi + 384-d dense
              vectors + RRF (k=60) + reranker.
            </li>
            <li>
              <strong className="text-[#191919]">Grounded RAG:</strong> Inline citations verified
              against retrieved context.
            </li>
            <li>
              <strong className="text-[#191919]">Agent Graph:</strong> 6-node Career Copilot with
              bounded self-correction retries.
            </li>
            <li>
              <strong className="text-[#191919]">Zero-Key Mode:</strong> Runs natively without API
              keys or Docker.
            </li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
