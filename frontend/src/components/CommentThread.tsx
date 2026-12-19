"use client";

import { type ReactNode, useRef, useState } from "react";
import Link from "next/link";
import { MessageSquare, ThumbsUp } from "lucide-react";
import type { CommentItem, ReactionType, User } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { getReactionMeta, ReactionPicker } from "@/components/Reactions";

function formatAge(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

function CommentRow({
  comment,
  allUsers,
  isReply,
  replyCount,
  onReact,
  onOpenReply,
  renderMentions,
}: {
  comment: CommentItem;
  allUsers: User[];
  isReply: boolean;
  replyCount: number;
  onReact: (commentId: string, reaction: ReactionType) => void;
  onOpenReply?: (comment: CommentItem) => void;
  renderMentions: (text: string, users: User[]) => ReactNode;
}) {
  const [showPicker, setShowPicker] = useState(false);
  const timerRef = useRef<number | null>(null);

  const activeMeta = comment.my_reaction ? getReactionMeta(comment.my_reaction) : null;
  const rxKeys = Object.entries(comment.reaction_counts ?? {})
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => k);

  return (
    <div className="flex items-start gap-2.5">
      <Link href={`/profile/${comment.author_id}`} className="shrink-0">
        <Avatar
          name={comment.author?.name ?? "User"}
          src={comment.author?.avatar_url}
          size="sm"
        />
      </Link>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Link
                href={`/profile/${comment.author_id}`}
                className="text-[13px] font-semibold text-black/90 hover:text-[#0a66c2] hover:underline truncate"
              >
                {comment.author?.name ?? comment.author_id}
              </Link>
              {comment.is_post_author && (
                <span className="px-1.5 py-0.5 rounded bg-[#e8eef3] text-[#4b5563] text-[10px] font-semibold leading-none">
                  Author
                </span>
              )}
            </div>
            {comment.author?.headline && (
              <p className="text-[11px] text-black/55 truncate leading-tight">
                {comment.author.headline}
              </p>
            )}
          </div>
          <span className="text-[11px] text-black/50 shrink-0">{formatAge(comment.created_at)}</span>
        </div>

        <p className="text-[13px] text-black/90 leading-snug whitespace-pre-wrap pt-0.5">
          {renderMentions(comment.content, allUsers)}
        </p>

        {/* Action row: Hover Reaction Picker | Reply | Right-aligned reaction icons */}
        <div className="flex items-center justify-between pt-0.5 text-[12px] text-black/60">
          <div className="flex items-center gap-4">
            <div
              className="relative"
              onMouseEnter={() => {
                if (timerRef.current) window.clearTimeout(timerRef.current);
                setShowPicker(true);
              }}
              onMouseLeave={() => {
                timerRef.current = window.setTimeout(() => setShowPicker(false), 200);
              }}
            >
              {showPicker && (
                <div className="absolute bottom-full left-0 mb-1 z-50 scale-90 origin-bottom-left">
                  <ReactionPicker
                    onSelect={(r) => {
                      setShowPicker(false);
                      onReact(comment.id, r);
                    }}
                  />
                </div>
              )}
              <button
                type="button"
                onClick={() => onReact(comment.id, (comment.my_reaction as ReactionType) || "like")}
                className={`inline-flex items-center gap-1 hover:text-[#0a66c2] font-semibold ${
                  activeMeta ? activeMeta.text : "text-black/65"
                }`}
              >
                {activeMeta ? (
                  <span className="text-[13px] leading-none">{activeMeta.emoji}</span>
                ) : (
                  <ThumbsUp className="h-3.5 w-3.5" />
                )}
                {(comment.likes_count ?? 0) > 0 && <span>{comment.likes_count}</span>}
              </button>
            </div>

            {!isReply && onOpenReply && (
              <button
                type="button"
                onClick={() => onOpenReply(comment)}
                className="inline-flex items-center gap-1 hover:text-[#0a66c2] font-semibold text-black/65"
                title="Reply"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                {replyCount > 0 && <span>{replyCount}</span>}
              </button>
            )}
          </div>

          {rxKeys.length > 0 && (
            <span className="inline-flex -space-x-1">
              {rxKeys.map((k) => {
                const meta = getReactionMeta(k);
                return (
                  <span
                    key={k}
                    title={meta.label}
                    className={`h-4 w-4 rounded-full ${meta.bg} text-[9px] flex items-center justify-center ring-1 ring-white`}
                  >
                    {meta.emoji}
                  </span>
                );
              })}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function CommentThread({
  comments,
  allUsers,
  personaName,
  personaAvatarUrl,
  onReact,
  onReplySubmit,
  renderMentions,
}: {
  comments: CommentItem[];
  allUsers: User[];
  personaName: string;
  personaAvatarUrl?: string;
  onReact: (commentId: string, reaction: ReactionType) => void;
  onReplySubmit: (parentId: string, text: string) => Promise<void>;
  renderMentions: (text: string, users: User[]) => ReactNode;
}) {
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const topLevel = comments.filter((c) => !c.parent_id);
  const repliesByParent: Record<string, CommentItem[]> = {};
  for (const c of comments) {
    if (c.parent_id) {
      if (!repliesByParent[c.parent_id]) repliesByParent[c.parent_id] = [];
      repliesByParent[c.parent_id].push(c);
    }
  }

  function openReply(parent: CommentItem) {
    setReplyingToId(parent.id);
    const name = parent.author?.name ?? "";
    setReplyText(name ? `@${name} ` : "");
  }

  async function submitReply(parentId: string) {
    const clean = replyText.trim();
    if (!clean || submitting) return;
    setSubmitting(true);
    try {
      await onReplySubmit(parentId, clean);
      setReplyText("");
      setReplyingToId(null);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4 pt-1">
      {topLevel.map((comment) => {
        const replies = repliesByParent[comment.id] ?? [];
        const hasBranch = replies.length > 0 || replyingToId === comment.id;
        return (
          <div key={comment.id} className="relative">
            {hasBranch && (
              <div
                aria-hidden="true"
                className="absolute left-4 top-9 bottom-4 w-5 border-l-2 border-b-2 border-[#dfdedb] rounded-bl-xl pointer-events-none"
              />
            )}

            <CommentRow
              comment={comment}
              allUsers={allUsers}
              isReply={false}
              replyCount={replies.length}
              onReact={onReact}
              onOpenReply={openReply}
              renderMentions={renderMentions}
            />

            {hasBranch && (
              <div className="pl-11 pt-3 space-y-3">
                {replies.map((reply) => (
                  <CommentRow
                    key={reply.id}
                    comment={reply}
                    allUsers={allUsers}
                    isReply={true}
                    replyCount={0}
                    onReact={onReact}
                    renderMentions={renderMentions}
                  />
                ))}

                {replyingToId === comment.id && (
                  <div className="flex items-center gap-2 pt-1">
                    <Avatar name={personaName} src={personaAvatarUrl} size="sm" />
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void submitReply(comment.id);
                        if (e.key === "Escape") setReplyingToId(null);
                      }}
                      autoFocus
                      placeholder="Write a reply..."
                      className="flex-1 rounded-full border border-black/25 px-3 py-1 text-xs focus:outline-none focus:border-[#0a66c2]"
                    />
                    <button
                      type="button"
                      onClick={() => void submitReply(comment.id)}
                      disabled={submitting || !replyText.trim()}
                      className="btn-primary px-3 py-1 text-xs"
                    >
                      {submitting ? "..." : "Reply"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
