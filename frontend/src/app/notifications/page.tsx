"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCheck,
  ChevronRight,
  MessageSquare,
  Repeat2,
  ThumbsUp,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { api } from "@/lib/api";
import type { AppNotification, User } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { usePersona } from "@/components/PersonaContext";

type NotifFilter = "All" | "Unread" | "Likes & Comments" | "Connections" | "Messages";

function formatAge(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

function KindBadge({ kind }: { kind: string }) {
  if (kind === "like") {
    return (
      <span className="h-5 w-5 rounded-full bg-[#0a66c2] text-white flex items-center justify-center">
        <ThumbsUp className="h-3 w-3" />
      </span>
    );
  }
  if (kind === "comment") {
    return (
      <span className="h-5 w-5 rounded-full bg-[#01754f] text-white flex items-center justify-center">
        <MessageSquare className="h-3 w-3" />
      </span>
    );
  }
  if (kind === "repost") {
    return (
      <span className="h-5 w-5 rounded-full bg-[#7c3aed] text-white flex items-center justify-center">
        <Repeat2 className="h-3 w-3" />
      </span>
    );
  }
  if (kind === "connection_request") {
    return (
      <span className="h-5 w-5 rounded-full bg-[#b45309] text-white flex items-center justify-center">
        <UserPlus className="h-3 w-3" />
      </span>
    );
  }
  if (kind === "connection_accepted") {
    return (
      <span className="h-5 w-5 rounded-full bg-[#057642] text-white flex items-center justify-center">
        <UserCheck className="h-3 w-3" />
      </span>
    );
  }
  return (
    <span className="h-5 w-5 rounded-full bg-[#0a66c2] text-white flex items-center justify-center">
      <MessageSquare className="h-3 w-3" />
    </span>
  );
}

export default function NotificationsPage() {
  const { personaId, personaLabel } = usePersona();
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<NotifFilter>("All");
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const [u, data] = await Promise.all([
        api.getUser(personaId),
        api.getNotifications(personaId),
      ]);
      setUser(u);
      setItems(data.items);
      setUnreadCount(data.unread_count);
    } catch {
      setItems([]);
      setUnreadCount(0);
    } finally {
      setLoading(false);
    }
  }, [personaId]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  async function handleMarkRead(id: string) {
    try {
      await api.markNotificationRead(id);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  }

  async function handleMarkAllRead() {
    try {
      await api.markAllNotificationsRead(personaId);
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  }

  const visible = items.filter((n) => {
    if (filter === "Unread") return !n.is_read;
    if (filter === "Likes & Comments") return ["like", "comment", "repost"].includes(n.kind);
    if (filter === "Connections") {
      return ["connection_request", "connection_accepted"].includes(n.kind);
    }
    if (filter === "Messages") return n.kind === "message";
    return true;
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[225px_minmax(0,1fr)_240px] gap-6 items-start">
      {/* Left rail */}
      <aside className="space-y-2.5">
        <div className="card overflow-hidden">
          <div className="h-[58px] bg-gradient-to-r from-[#2c3e50] via-[#1f4e79] to-[#0a66c2]" />
          <div className="px-3.5 pb-4 -mt-9">
            <div className="ring-2 ring-white rounded-full inline-block">
              <Avatar name={user?.name ?? personaLabel} src={user?.avatar_url} size="lg" />
            </div>
            <Link
              href={`/profile/${personaId}`}
              className="mt-2 block text-[17px] font-semibold text-black/90 hover:underline"
            >
              {user?.name ?? personaLabel}
            </Link>
            <p className="text-[12px] text-black/65 mt-0.5 leading-snug">{user?.headline}</p>
            <p className="text-[11px] text-black/50 mt-1">{user?.location}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleMarkAllRead()}
          disabled={unreadCount === 0}
          className="card w-full px-3.5 py-3 flex items-center justify-between text-[13px] font-semibold text-black/85 hover:bg-[#f8f7f4] disabled:opacity-50"
        >
          <span className="inline-flex items-center gap-1.5">
            <CheckCheck className="h-4 w-4 text-[#0a66c2]" />
            Mark all read ({unreadCount})
          </span>
          <ChevronRight className="h-4 w-4 text-black/55" />
        </button>
      </aside>

      {/* Center real notifications feed */}
      <section className="space-y-2.5">
        <div className="card px-3.5 py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {(["All", "Unread", "Likes & Comments", "Connections", "Messages"] as NotifFilter[]).map(
            (pill) => {
              const active = filter === pill;
              return (
                <button
                  key={pill}
                  type="button"
                  onClick={() => setFilter(pill)}
                  className={`px-3.5 py-1 rounded-full text-[12px] font-semibold border whitespace-nowrap transition-colors ${
                    active
                      ? "bg-[#01754f] text-white border-[#01754f]"
                      : "bg-white text-black/70 border-black/25 hover:bg-[#f4f2ee]"
                  }`}
                >
                  {pill === "Unread" && unreadCount > 0 ? `Unread (${unreadCount})` : pill}
                </button>
              );
            }
          )}
        </div>

        <div className="card divide-y divide-[#dfdedb] overflow-hidden">
          {loading ? (
            <p className="p-6 text-[13px] text-black/55">Loading notifications...</p>
          ) : visible.length === 0 ? (
            <div className="p-8 text-center space-y-1">
              <p className="text-[14px] font-semibold text-black/85">No notifications yet</p>
              <p className="text-[12px] text-black/55">
                When someone likes, comments, reposts, sends a connection request, or messages you,
                it will appear right here in real time.
              </p>
            </div>
          ) : (
            visible.map((n) => (
              <Link
                key={n.id}
                href={n.href}
                onClick={() => {
                  if (!n.is_read) void handleMarkRead(n.id);
                }}
                className={`flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-[#f8f7f4] ${
                  !n.is_read ? "bg-[#edf3f8]/65" : "bg-white"
                }`}
              >
                <div className="relative shrink-0 mt-0.5">
                  <Avatar name={n.actor_name} src={n.actor_avatar_url} size="md" />
                  <div className="absolute -bottom-1 -right-1 ring-2 ring-white rounded-full">
                    <KindBadge kind={n.kind} />
                  </div>
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-[13px] text-black/90 leading-snug">
                    <span className="font-semibold">{n.actor_name}</span>{" "}
                    {n.title.startsWith(n.actor_name)
                      ? n.title.slice(n.actor_name.length).trim()
                      : n.title}
                  </p>
                  {n.body && <p className="text-[12px] text-black/60 line-clamp-2">{n.body}</p>}
                </div>
                <div className="shrink-0 flex flex-col items-end gap-1.5">
                  <span className="text-[11px] text-black/50">{formatAge(n.created_at)}</span>
                  {!n.is_read && <span className="h-2.5 w-2.5 rounded-full bg-[#0a66c2]" />}
                </div>
              </Link>
            ))
          )}
        </div>
      </section>

      <aside className="hidden lg:block px-2 py-2 text-center text-[11px] text-black/55 space-y-2">
        <p>Real-time activity persisted in SQLite for every account.</p>
        <p className="font-medium text-black/75">
          <span className="text-[#0a66c2] font-bold">LinkAI</span> © 2026
        </p>
      </aside>
    </div>
  );
}
