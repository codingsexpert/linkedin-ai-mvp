"use client";

import { useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import type { PostReactionItem, ReactionType } from "@/lib/types";
import { Avatar } from "@/components/Avatar";

export const REACTIONS: {
  key: ReactionType;
  label: string;
  verb: string;
  emoji: string;
  bg: string;
  text: string;
}[] = [
  { key: "like", label: "Like", verb: "likes this", emoji: "👍", bg: "bg-[#378fe9]", text: "text-[#0a66c2]" },
  { key: "celebrate", label: "Celebrate", verb: "celebrates this", emoji: "👏", bg: "bg-[#6dae4f]", text: "text-[#44712e]" },
  { key: "support", label: "Support", verb: "supports this", emoji: "🫶", bg: "bg-[#a872e8]", text: "text-[#7b4eb2]" },
  { key: "love", label: "Love", verb: "loves this", emoji: "❤️", bg: "bg-[#df704d]", text: "text-[#b24020]" },
  { key: "insightful", label: "Insightful", verb: "finds this insightful", emoji: "💡", bg: "bg-[#f5bb5c]", text: "text-[#915907]" },
  { key: "funny", label: "Funny", verb: "finds this funny", emoji: "😄", bg: "bg-[#4db8d4]", text: "text-[#0e7490]" },
];

export function getReactionMeta(key?: string | null) {
  return REACTIONS.find((r) => r.key === key) ?? REACTIONS[0];
}

export function ReactionBadges({
  reactionCounts,
  total,
  onClick,
}: {
  reactionCounts?: Record<string, number>;
  total: number;
  onClick?: () => void;
}) {
  const entries = Object.entries(reactionCounts ?? {})
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const keys = entries.length > 0 ? entries.map(([k]) => k) : total > 0 ? ["like"] : [];

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={total === 0}
      className="inline-flex items-center gap-1.5 hover:underline hover:text-[#0a66c2] disabled:no-underline disabled:hover:text-black/55"
    >
      <span className="inline-flex -space-x-1">
        {(keys.length > 0 ? keys : ["like"]).map((k) => {
          const meta = getReactionMeta(k);
          return (
            <span
              key={k}
              className={`inline-flex h-4 w-4 items-center justify-center rounded-full ${meta.bg} text-[9px] ring-1 ring-white`}
              title={meta.label}
            >
              {meta.emoji}
            </span>
          );
        })}
      </span>
      <span>{total}</span>
    </button>
  );
}

export function ReactionPicker({
  onSelect,
}: {
  onSelect: (reaction: ReactionType) => void;
}) {
  return (
    <div
      role="menu"
      aria-label="Choose a reaction"
      className="absolute bottom-full left-0 mb-1.5 z-50 flex items-center gap-1.5 rounded-full bg-white border border-black/10 px-2.5 py-1.5 shadow-xl"
    >
      {REACTIONS.map((r) => (
        <button
          key={r.key}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(r.key);
          }}
          title={r.label}
          className="group relative flex flex-col items-center focus:outline-none"
        >
          <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute -top-7 rounded-full bg-[#191919] text-white text-[10px] font-medium px-2 py-0.5 whitespace-nowrap">
            {r.label}
          </span>
          <span
            className={`h-9 w-9 rounded-full ${r.bg} flex items-center justify-center text-[18px] shadow-sm transition-transform duration-150 group-hover:scale-125 group-hover:-translate-y-1`}
          >
            {r.emoji}
          </span>
        </button>
      ))}
    </div>
  );
}

export function ReactionsModal({
  open,
  loading,
  items,
  counts,
  onClose,
}: {
  open: boolean;
  loading: boolean;
  items: PostReactionItem[];
  counts: Record<string, number>;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<string>("all");
  if (!open) return null;

  const activeTabs = REACTIONS.filter((r) => (counts[r.key] ?? 0) > 0);
  const filtered = tab === "all" ? items : items.filter((i) => i.reaction_type === tab);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="card w-full max-w-md shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[#dfdedb] flex items-center justify-between">
          <h2 className="text-[16px] font-semibold text-black/90">Reactions</h2>
          <button type="button" onClick={onClose} className="text-black/60 hover:text-black">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-3 border-b border-[#dfdedb] flex items-center gap-1 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setTab("all")}
            className={`px-3 py-2 text-[12px] font-semibold border-b-2 whitespace-nowrap ${
              tab === "all"
                ? "border-[#01754f] text-[#01754f]"
                : "border-transparent text-black/60 hover:text-black"
            }`}
          >
            All {items.length}
          </button>
          {activeTabs.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setTab(r.key)}
              className={`px-3 py-2 text-[12px] font-semibold border-b-2 inline-flex items-center gap-1 whitespace-nowrap ${
                tab === r.key
                  ? "border-[#01754f] text-[#01754f]"
                  : "border-transparent text-black/60 hover:text-black"
              }`}
            >
              <span>{r.emoji}</span>
              <span>{counts[r.key]}</span>
            </button>
          ))}
        </div>
        <div className="max-h-80 overflow-y-auto divide-y divide-[#dfdedb]">
          {loading ? (
            <p className="p-5 text-center text-xs text-black/55">Loading reactions...</p>
          ) : filtered.length === 0 ? (
            <p className="p-5 text-center text-xs text-black/55">
              No detailed reactions recorded yet.
            </p>
          ) : (
            filtered.map((item) => {
              const meta = getReactionMeta(item.reaction_type);
              return (
                <Link
                  key={`${item.user_id}-${item.reaction_type}`}
                  href={`/profile/${item.user_id}`}
                  onClick={onClose}
                  className="px-4 py-3 flex items-center gap-3 hover:bg-[#f8f7f4]"
                >
                  <div className="relative shrink-0">
                    <Avatar name={item.name} src={item.avatar_url} size="md" />
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full ${meta.bg} text-[9px] flex items-center justify-center ring-1 ring-white`}
                    >
                      {meta.emoji}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-black/90 truncate">{item.name}</p>
                    <p className="text-[11px] text-black/55 truncate">{item.headline}</p>
                  </div>
                  <span className={`text-[11px] font-semibold ${meta.text}`}>{meta.label}</span>
                </Link>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
