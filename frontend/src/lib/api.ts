import type {
  AgentTraceEvent,
  AppNotification,
  CommentItem,
  ComposePostResponse,
  CopilotResponse,
  Job,
  JobMatch,
  MetricsSummary,
  Post,
  PostReactionItem,
  RAGResponse,
  ReactionType,
  RecruiterSearchResponse,
  ResumeParseResponse,
  SearchResponse,
  SearchSuggestResponse,
  ThreadSummaryResponse,
  TraceRecord,
  User,
  WarmIntroPath,
} from "./types";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://127.0.0.1:8000";

export const ACTIVE_USER_ID = "u_aarav";

let currentAuthToken = "";

export function setAuthToken(token: string) {
  currentAuthToken = token;
}

async function request<T>(path: string, init?: RequestInit, retried = false): Promise<T> {
  const authHeader: Record<string, string> = currentAuthToken
    ? { Authorization: `Bearer ${currentAuthToken}` }
    : {};
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...authHeader,
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = (await res.json()) as { detail?: string };
      if (err.detail) detail = err.detail;
    } catch {
      // ignore non-json errors
    }
    // Auto-clear expired/stale bearer token and retry once so UI never gets stuck
    if (
      res.status === 401 &&
      !retried &&
      currentAuthToken &&
      /token|expired|signature/i.test(detail)
    ) {
      currentAuthToken = "";
      if (typeof window !== "undefined") {
        try {
          const raw = window.localStorage.getItem("linkai_session_v1");
          if (raw) {
            const parsed = JSON.parse(raw) as Record<string, unknown>;
            delete parsed.token;
            window.localStorage.setItem("linkai_session_v1", JSON.stringify(parsed));
          }
        } catch {
          // ignore
        }
      }
      return request<T>(path, init, true);
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

export const api = {
  getUsers: () => request<User[]>("/api/users"),
  getUser: (userId: string) => request<User>(`/api/users/${userId}`),
  updateUser: (
    userId: string,
    payload: Partial<{
      name: string;
      headline: string;
      bio: string;
      company: string;
      location: string;
      open_to_work: boolean;
      skills: string[];
      github_url: string;
      avatar_url: string;
      cover_url: string;
      experience: { title: string; company: string; duration: string; highlights: string[] }[];
      education: { degree: string; institution: string; year: string }[];
      projects: { name: string; summary: string; tech: string[] }[];
      certifications: {
        title: string;
        issuer: string;
        issue_date: string;
        credential_id?: string;
        credential_url?: string;
      }[];
    }>
  ) =>
    request<User>(`/api/users/${encodeURIComponent(userId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  heartbeat: (userId: string) =>
    request<{ user_id: string; last_active_at: string }>(
      `/api/users/${encodeURIComponent(userId)}/heartbeat`,
      { method: "POST" }
    ),
  getBlocks: (userId: string) =>
    request<{ blocked_id: string; name: string; headline: string; created_at: string }[]>(
      `/api/blocks?user_id=${encodeURIComponent(userId)}`
    ),
  getBlockStatus: (blockerId: string, targetId: string) =>
    request<{ blocked_by_me: boolean; blocked_me: boolean }>(
      `/api/blocks/status?blocker_id=${encodeURIComponent(blockerId)}&target_id=${encodeURIComponent(targetId)}`
    ),
  blockUser: (blocker_id: string, blocked_id: string) =>
    request<{ blocker_id: string; blocked_id: string; status: string }>("/api/blocks", {
      method: "POST",
      body: JSON.stringify({ blocker_id, blocked_id }),
    }),
  unblockUser: (blockerId: string, blockedId: string) =>
    fetch(
      `${API_BASE}/api/blocks?blocker_id=${encodeURIComponent(blockerId)}&blocked_id=${encodeURIComponent(blockedId)}`,
      { method: "DELETE" }
    ).then((res) => {
      if (!res.ok) throw new Error(`Failed (${res.status})`);
    }),
  getNotifications: (userId: string) =>
    request<{ items: AppNotification[]; unread_count: number }>(
      `/api/notifications?user_id=${encodeURIComponent(userId)}`
    ),
  markNotificationRead: (notificationId: string) =>
    request<{ is_read: boolean }>(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: "POST",
    }),
  markAllNotificationsRead: (userId: string) =>
    request<{ marked_read: number }>(
      `/api/notifications/read-all?user_id=${encodeURIComponent(userId)}`,
      { method: "POST" }
    ),
  repostPost: (postId: string, user_id?: string) =>
    request<Post>(`/api/posts/${encodeURIComponent(postId)}/repost`, {
      method: "POST",
      body: JSON.stringify({ user_id }),
    }),

  getPosts: (
    tag?: string,
    viewer_id?: string,
    author_id?: string,
    opts?: { feed_mode?: "for_you" | "network"; sort?: "top" | "recent"; limit?: number; offset?: number }
  ) => {
    const sp = new URLSearchParams();
    if (tag) sp.set("tag", tag);
    if (viewer_id) sp.set("viewer_id", viewer_id);
    if (author_id) sp.set("author_id", author_id);
    if (opts?.feed_mode) sp.set("feed_mode", opts.feed_mode);
    if (opts?.sort) sp.set("sort", opts.sort);
    if (opts?.limit !== undefined) sp.set("limit", String(opts.limit));
    if (opts?.offset !== undefined) sp.set("offset", String(opts.offset));
    const qs = sp.toString();
    return request<Post[]>(qs ? `/api/posts?${qs}` : "/api/posts");
  },
  createPost: (author_id: string, content: string, tags: string[] = [], image_url = "") =>
    request<Post>("/api/posts", {
      method: "POST",
      body: JSON.stringify({ author_id, content, tags, image_url }),
    }),
  updatePost: (
    postId: string,
    payload: { content?: string; tags?: string[]; image_url?: string },
    actorId?: string
  ) => {
    const qs = actorId ? `?actor_id=${encodeURIComponent(actorId)}` : "";
    return request<Post>(`/api/posts/${encodeURIComponent(postId)}${qs}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  deletePost: (postId: string) =>
    fetch(`${API_BASE}/api/posts/${encodeURIComponent(postId)}`, {
      method: "DELETE",
      headers: currentAuthToken ? { Authorization: `Bearer ${currentAuthToken}` } : undefined,
    }).then((res) => {
      if (!res.ok) throw new Error(`Delete failed (${res.status})`);
    }),
  likePost: (postId: string, user_id?: string, reaction_type: ReactionType = "like") =>
    request<Post>(`/api/posts/${postId}/like`, {
      method: "POST",
      body: JSON.stringify({ user_id, reaction_type }),
    }),
  getPostReactions: (postId: string) =>
    request<{
      post_id: string;
      total: number;
      counts: Record<string, number>;
      items: PostReactionItem[];
    }>(`/api/posts/${encodeURIComponent(postId)}/reactions`),
  getComments: (postId: string, viewerId?: string) => {
    const qs = viewerId ? `?viewer_id=${encodeURIComponent(viewerId)}` : "";
    return request<CommentItem[]>(`/api/posts/${postId}/comments${qs}`);
  },
  createComment: (postId: string, author_id: string, content: string, parent_id?: string | null) =>
    request<CommentItem>(`/api/posts/${postId}/comments`, {
      method: "POST",
      body: JSON.stringify({ author_id, content, parent_id: parent_id ?? null }),
    }),
  reactToComment: (
    postId: string,
    commentId: string,
    user_id: string,
    reaction_type: ReactionType = "like"
  ) =>
    request<CommentItem>(
      `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/react`,
      { method: "POST", body: JSON.stringify({ user_id, reaction_type }) }
    ),

  getJobs: () => request<Job[]>("/api/jobs"),
  getJobMatchesForUser: (userId: string) =>
    request<JobMatch[]>(`/api/jobs/matches/for-user/${userId}`),

  getConnections: (userId?: string, status?: string) => {
    const sp = new URLSearchParams();
    if (userId) sp.set("user_id", userId);
    if (status) sp.set("status", status);
    const qs = sp.toString();
    return request<
      {
        id: string;
        user_a_id: string;
        user_b_id: string;
        status: string;
        requester_id: string;
        context: string;
        created_at: string;
      }[]
    >(qs ? `/api/connections?${qs}` : "/api/connections");
  },
  getInvitations: (userId: string) =>
    request<
      {
        connection_id: string;
        requester_id: string;
        context: string;
        created_at: string;
        sender: {
          id: string;
          name: string;
          handle: string;
          headline: string;
          company: string;
          location: string;
          verified_builder: boolean;
        };
      }[]
    >(`/api/connections/invitations?user_id=${encodeURIComponent(userId)}`),
  getConnectionStatus: (sourceId: string, targetId: string) =>
    request<{
      status: "self" | "accepted" | "pending_outgoing" | "pending_incoming" | "none";
      connection_id: string | null;
    }>(
      `/api/connections/status?source_id=${encodeURIComponent(sourceId)}&target_id=${encodeURIComponent(targetId)}`
    ),
  createConnection: (
    user_a_id: string,
    user_b_id: string,
    context = "Sent connection request via LinkAI"
  ) =>
    request<{ id: string; user_a_id: string; user_b_id: string; status: string }>(
      "/api/connections",
      {
        method: "POST",
        body: JSON.stringify({ user_a_id, user_b_id, requester_id: user_a_id, context }),
      }
    ),
  acceptConnection: (connectionId: string) =>
    request<{ id: string; status: string }>(
      `/api/connections/${encodeURIComponent(connectionId)}/accept`,
      { method: "POST" }
    ),
  ignoreConnection: (connectionId: string) =>
    fetch(`${API_BASE}/api/connections/${encodeURIComponent(connectionId)}/ignore`, {
      method: "POST",
    }).then((res) => {
      if (!res.ok) throw new Error(`Failed (${res.status})`);
    }),
  getDirectMessages: (userId: string, otherUserId: string) =>
    request<
      {
        id: string;
        sender_id: string;
        recipient_id: string;
        content: string;
        is_read: boolean;
        created_at: string;
      }[]
    >(
      `/api/messages?user_id=${encodeURIComponent(userId)}&other_user_id=${encodeURIComponent(otherUserId)}`
    ),
  sendDirectMessage: (sender_id: string, recipient_id: string, content: string) =>
    request<{
      id: string;
      sender_id: string;
      recipient_id: string;
      content: string;
      is_read: boolean;
      created_at: string;
    }>("/api/messages", {
      method: "POST",
      body: JSON.stringify({ sender_id, recipient_id, content }),
    }),
  getInboxPreviews: (userId: string) =>
    request<
      Record<
        string,
        {
          last_message: string;
          last_sender_id: string;
          last_at: string;
          unread_count: number;
        }
      >
    >(`/api/messages/inbox?user_id=${encodeURIComponent(userId)}`),
  register: (payload: {
    name: string;
    email: string;
    password: string;
    headline?: string;
    location?: string;
    role_type?: string;
  }) =>
    request<{ access_token: string; user_id: string; name: string; role: string }>(
      "/api/auth/register",
      { method: "POST", body: JSON.stringify(payload) }
    ),
  login: (email: string, password: string) =>
    request<{ access_token: string; user_id: string; name: string; role: string }>(
      "/api/auth/login",
      { method: "POST", body: JSON.stringify({ email, password }) }
    ),
  getMutuals: (userId: string, otherUserId: string) =>
    request<User[]>(
      `/api/connections/${encodeURIComponent(userId)}/mutuals?other_user_id=${encodeURIComponent(otherUserId)}`
    ),
  getWarmIntroPath: (sourceId: string, targetId: string) =>
    request<WarmIntroPath>(
      `/api/connections/path?source_id=${encodeURIComponent(sourceId)}&target_id=${encodeURIComponent(targetId)}`
    ),

  searchSuggest: (q: string, viewer_id?: string, signal?: AbortSignal) => {
    const sp = new URLSearchParams({ q, limit: "7" });
    if (viewer_id) sp.set("viewer_id", viewer_id);
    return request<SearchSuggestResponse>(`/api/search/suggest?${sp.toString()}`, { signal });
  },

  search: (params: {
    q: string;
    mode: "hybrid" | "bm25" | "vector";
    entity_types?: string;
    is_remote?: boolean;
    experience_level?: string;
  }) => {
    const sp = new URLSearchParams({ q: params.q, mode: params.mode, top_k: "10" });
    if (params.entity_types) sp.set("entity_types", params.entity_types);
    if (params.is_remote !== undefined) sp.set("is_remote", String(params.is_remote));
    if (params.experience_level) sp.set("experience_level", params.experience_level);
    return request<SearchResponse>(`/api/search?${sp.toString()}`);
  },

  askNetwork: (query: string, top_k = 5) =>
    request<RAGResponse>("/api/ai/ask-network", {
      method: "POST",
      body: JSON.stringify({ query, top_k }),
    }),

  askTwin: (userId: string, question: string) =>
    request<RAGResponse>(`/api/ai/twin/${encodeURIComponent(userId)}`, {
      method: "POST",
      body: JSON.stringify({ question }),
    }),

  composePost: (
    idea: string,
    tone: "professional" | "storytelling" | "concise" | "technical"
  ) =>
    request<ComposePostResponse>("/api/ai/compose-post", {
      method: "POST",
      body: JSON.stringify({ idea, tone }),
    }),

  summarizeThread: (postId: string) =>
    request<ThreadSummaryResponse>(`/api/ai/summarize-thread/${encodeURIComponent(postId)}`, {
      method: "POST",
    }),

  parseResume: (raw_text: string) =>
    request<ResumeParseResponse>("/api/ai/parse-resume", {
      method: "POST",
      body: JSON.stringify({ raw_text }),
    }),

  recruiterSearch: (query: string, top_k = 6) =>
    request<RecruiterSearchResponse>("/api/ai/recruiter-search", {
      method: "POST",
      body: JSON.stringify({ query, top_k }),
    }),

  getMetrics: () => request<MetricsSummary>("/api/metrics"),
  getTraces: () => request<TraceRecord[]>("/api/traces?limit=40"),
  issueToken: (user_id: string) =>
    request<{ access_token: string; user_id: string; name: string; role: string }>(
      "/api/auth/token",
      {
        method: "POST",
        body: JSON.stringify({ user_id }),
      }
    ),
  submitFeedback: (trace_id: string, rating: 1 | -1, note = "") =>
    request<{ id: string }>("/api/feedback", {
      method: "POST",
      body: JSON.stringify({ trace_id, rating, note }),
    }),
  clearCache: () => request<{ status: string }>("/api/ai/cache/clear", { method: "POST" }),
};

export async function streamCopilot(
  payload: {
    user_id: string;
    job_id: string;
    goal: string;
    simulate_ungrounded_first_draft: boolean;
  },
  onTrace: (event: AgentTraceEvent) => void,
  onResult: (result: CopilotResponse) => void
): Promise<void> {
  const res = await fetch(`${API_BASE}/api/ai/copilot/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok || !res.body) {
    throw new Error(`Copilot stream failed (${res.status})`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() ?? "";

    for (const chunk of chunks) {
      let eventType = "";
      let dataLine = "";
      for (const line of chunk.split("\n")) {
        if (line.startsWith("event: ")) eventType = line.slice(7).trim();
        if (line.startsWith("data: ")) dataLine = line.slice(6).trim();
      }
      if (!eventType || !dataLine) continue;
      const parsed = JSON.parse(dataLine);
      if (eventType === "trace") {
        onTrace(parsed as AgentTraceEvent);
      } else if (eventType === "result") {
        onResult(parsed as CopilotResponse);
      }
    }
  }
}
