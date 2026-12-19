"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowRight,
  Award,
  Ban,
  Bell,
  BellOff,
  Briefcase,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Globe,
  GraduationCap,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Plus,
  Route,
  Send,
  ShieldAlert,
  Sparkles,
  ThumbsUp,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type {
  Post,
  RAGResponse,
  ResumeParseResponse,
  User,
  WarmIntroPath,
} from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { usePersona } from "@/components/PersonaContext";

const SAMPLE_RESUME = `Riya Sen
3rd year B.Tech CS Student | riya.sen@example.com | +91 98765 43210
- Built a hybrid RAG search service using Python, FastAPI, BM25, and Pydantic.
- Added pytest unit tests and boosted Recall@5 by 18%.`;

function formatAge(iso: string): string {
  const diffHrs = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 3600000));
  if (diffHrs < 1) return "Just now";
  if (diffHrs < 24) return `${diffHrs}h`;
  return `${Math.floor(diffHrs / 24)}d`;
}

export default function ProfilePage() {
  const params = useParams<{ id: string }>();
  const userId = params?.id || "u_aarav";
  const { personaId } = usePersona();
  const isSelf = personaId === userId;

  const [user, setUser] = useState<User | null>(null);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [connectionsCount, setConnectionsCount] = useState(0);
  const [mutuals, setMutuals] = useState<User[]>([]);
  const [introPath, setIntroPath] = useState<WarmIntroPath | null>(null);
  const [myAcceptedIds, setMyAcceptedIds] = useState<Set<string>>(new Set());
  const [myAcceptedConnIds, setMyAcceptedConnIds] = useState<Record<string, string>>({});
  const [myOutgoingPending, setMyOutgoingPending] = useState<Record<string, string>>({});
  const [myIncomingPending, setMyIncomingPending] = useState<Record<string, string>>({});
  const [blockStatus, setBlockStatus] = useState<{ blocked_by_me: boolean; blocked_me: boolean }>({
    blocked_by_me: false,
    blocked_me: false,
  });
  const [showAllPosts, setShowAllPosts] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  // Interactive UI states
  const [notifyOn, setNotifyOn] = useState(false);
  const [aboutExpanded, setAboutExpanded] = useState(false);
  const [activityTab, setActivityTab] = useState<"posts" | "projects" | "skills">("posts");
  const [contactOpen, setContactOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [connectedMenuOpen, setConnectedMenuOpen] = useState(false);
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [certTitle, setCertTitle] = useState("");
  const [certIssuer, setCertIssuer] = useState("");
  const [certDate, setCertDate] = useState("");
  const [certCredId, setCertCredId] = useState("");
  const [certCredUrl, setCertCredUrl] = useState("");
  const [savingCert, setSavingCert] = useState(false);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [likingIds, setLikingIds] = useState<Record<string, boolean>>({});
  const [followedIds, setFollowedIds] = useState<Record<string, boolean>>({});

  // Edit profile form
  const [editName, setEditName] = useState("");
  const [editHeadline, setEditHeadline] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editCompany, setEditCompany] = useState("");
  const [editGithub, setEditGithub] = useState("");
  const [editSkills, setEditSkills] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // AI Career Twin chat
  const [question, setQuestion] = useState("What projects has this engineer built?");
  const [twinRes, setTwinRes] = useState<RAGResponse | null>(null);
  const [asking, setAsking] = useState(false);

  // Resume parser
  const [resumeOpen, setResumeOpen] = useState(false);
  const [resumeText, setResumeText] = useState(SAMPLE_RESUME);
  const [parsedResume, setParsedResume] = useState<ResumeParseResponse | null>(null);
  const [parsing, setParsing] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2800);
  }, []);

  const loadProfileData = useCallback(async () => {
    setLoading(true);
    setError("");
    setTwinRes(null);
    try {
      const [u, usersList, userPosts, profileConns, myConns] = await Promise.all([
        api.getUser(userId),
        api.getUsers(),
        api.getPosts(undefined, personaId, userId),
        api.getConnections(userId, "accepted"),
        api.getConnections(personaId),
      ]);
      setUser(u);
      setAllUsers(usersList);
      setPosts(userPosts);
      setConnectionsCount(profileConns.length);
      setEditName(u.name);
      setEditHeadline(u.headline);
      setEditBio(u.bio);
      setEditLocation(u.location);
      setEditCompany(u.company);
      setEditGithub(u.github_url || "");
      setEditSkills(u.skills.join(", "));
      setShowAllPosts(false);

      const accepted = new Set<string>();
      const acceptedMap: Record<string, string> = {};
      const outgoing: Record<string, string> = {};
      const incoming: Record<string, string> = {};
      for (const edge of myConns) {
        const otherId = edge.user_a_id === personaId ? edge.user_b_id : edge.user_a_id;
        if (edge.status === "accepted") {
          accepted.add(otherId);
          acceptedMap[otherId] = edge.id;
        } else if (edge.status === "pending") {
          if (edge.requester_id === personaId) {
            outgoing[otherId] = edge.id;
          } else {
            incoming[otherId] = edge.id;
          }
        }
      }
      setMyAcceptedIds(accepted);
      setMyAcceptedConnIds(acceptedMap);
      setMyOutgoingPending(outgoing);
      setMyIncomingPending(incoming);

      if (personaId !== userId) {
        const [mList, path, blk] = await Promise.all([
          api.getMutuals(personaId, userId).catch(() => []),
          api.getWarmIntroPath(personaId, userId).catch(() => null),
          api
            .getBlockStatus(personaId, userId)
            .catch(() => ({ blocked_by_me: false, blocked_me: false })),
        ]);
        setMutuals(mList);
        setIntroPath(path);
        setBlockStatus(blk);
      } else {
        setMutuals([]);
        setIntroPath(null);
        setBlockStatus({ blocked_by_me: false, blocked_me: false });
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [userId, personaId]);

  useEffect(() => {
    void loadProfileData();
  }, [loadProfileData]);

  async function handleConnect(targetUserId: string) {
    if (
      connectingId ||
      targetUserId === personaId ||
      myAcceptedIds.has(targetUserId) ||
      myOutgoingPending[targetUserId] ||
      myIncomingPending[targetUserId]
    ) {
      return;
    }
    setConnectingId(targetUserId);
    try {
      const created = await api.createConnection(
        personaId,
        targetUserId,
        "Connection request sent from profile page"
      );
      if (created.status === "accepted") {
        setMyAcceptedIds((prev) => new Set(prev).add(targetUserId));
        if (targetUserId === userId) {
          setConnectionsCount((c) => c + 1);
          setIntroPath({
            source_id: personaId,
            target_id: targetUserId,
            connected: true,
            hops: 1,
            path: [],
          });
        }
        showToast("Connected!");
      } else {
        setMyOutgoingPending((prev) => ({ ...prev, [targetUserId]: created.id }));
        showToast("Invitation sent (Pending approval)");
      }
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setConnectingId(null);
    }
  }

  async function handleAccept(targetUserId: string, connectionId: string) {
    if (connectingId) return;
    setConnectingId(targetUserId);
    try {
      await api.acceptConnection(connectionId);
      setMyIncomingPending((prev) => {
        const next = { ...prev };
        delete next[targetUserId];
        return next;
      });
      setMyAcceptedIds((prev) => new Set(prev).add(targetUserId));
      if (targetUserId === userId) {
        setConnectionsCount((c) => c + 1);
        setIntroPath({
          source_id: personaId,
          target_id: targetUserId,
          connected: true,
          hops: 1,
          path: [],
        });
      }
      showToast("Invitation accepted — now connected!");
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setConnectingId(null);
    }
  }

  async function handleIgnore(targetUserId: string, connectionId: string, isWithdraw = false) {
    if (connectingId) return;
    setConnectingId(targetUserId);
    try {
      await api.ignoreConnection(connectionId);
      if (isWithdraw) {
        setMyOutgoingPending((prev) => {
          const next = { ...prev };
          delete next[targetUserId];
          return next;
        });
        showToast("Invitation withdrawn");
      } else {
        setMyIncomingPending((prev) => {
          const next = { ...prev };
          delete next[targetUserId];
          return next;
        });
        showToast("Invitation ignored");
      }
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setConnectingId(null);
    }
  }

  async function handleRemoveConnection(targetUserId: string) {
    const connId = myAcceptedConnIds[targetUserId];
    if (!connId || connectingId) return;
    setConnectingId(targetUserId);
    setMoreOpen(false);
    try {
      await api.ignoreConnection(connId);
      setMyAcceptedIds((prev) => {
        const next = new Set(prev);
        next.delete(targetUserId);
        return next;
      });
      setMyAcceptedConnIds((prev) => {
        const next = { ...prev };
        delete next[targetUserId];
        return next;
      });
      if (targetUserId === userId) {
        setConnectionsCount((c) => Math.max(0, c - 1));
      }
      showToast("Connection removed");
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setConnectingId(null);
    }
  }

  async function handleToggleBlock() {
    if (!user || isSelf) return;
    setMoreOpen(false);
    try {
      if (blockStatus.blocked_by_me) {
        await api.unblockUser(personaId, user.id);
        setBlockStatus((b) => ({ ...b, blocked_by_me: false }));
        showToast(`${firstName} unblocked`);
      } else {
        await api.blockUser(personaId, user.id);
        setBlockStatus((b) => ({ ...b, blocked_by_me: true }));
        setMyAcceptedIds((prev) => {
          const next = new Set(prev);
          next.delete(user.id);
          return next;
        });
        setMyOutgoingPending((prev) => {
          const next = { ...prev };
          delete next[user.id];
          return next;
        });
        setMyIncomingPending((prev) => {
          const next = { ...prev };
          delete next[user.id];
          return next;
        });
        showToast(`${firstName} blocked`);
      }
    } catch (err) {
      showToast((err as Error).message);
    }
  }

  async function handlePhotoUpload(file: File | null) {
    if (!file || !user || !isSelf) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast("Please choose an image smaller than 2MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      try {
        const updated = await api.updateUser(user.id, { avatar_url: dataUrl });
        setUser(updated);
        showToast("Profile photo updated!");
      } catch (err) {
        showToast((err as Error).message);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleCoverUpload(file: File | null) {
    if (!file || !user || !isSelf) return;
    if (file.size > 3 * 1024 * 1024) {
      showToast("Please choose a banner image smaller than 3MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      try {
        const updated = await api.updateUser(user.id, { cover_url: dataUrl });
        setUser(updated);
        showToast("Cover banner updated!");
      } catch (err) {
        showToast((err as Error).message);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleAddCertification() {
    if (!user || !isSelf || !certTitle.trim() || !certIssuer.trim()) return;
    setSavingCert(true);
    try {
      const next = [
        ...(user.certifications ?? []),
        {
          title: certTitle.trim(),
          issuer: certIssuer.trim(),
          issue_date: certDate.trim() || "2026",
          credential_id: certCredId.trim() || undefined,
          credential_url: certCredUrl.trim() || undefined,
        },
      ];
      const updated = await api.updateUser(user.id, { certifications: next });
      setUser(updated);
      setCertTitle("");
      setCertIssuer("");
      setCertDate("");
      setCertCredId("");
      setCertCredUrl("");
      setCertModalOpen(false);
      showToast("Certification added!");
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setSavingCert(false);
    }
  }

  async function handleDeleteCertification(index: number) {
    if (!user || !isSelf) return;
    const next = (user.certifications ?? []).filter((_, idx) => idx !== index);
    try {
      const updated = await api.updateUser(user.id, { certifications: next });
      setUser(updated);
      showToast("Certification removed");
    } catch (err) {
      showToast((err as Error).message);
    }
  }

  async function handleToggleOpenToWork() {
    if (!user || !isSelf) return;
    try {
      const updated = await api.updateUser(user.id, { open_to_work: !user.open_to_work });
      setUser(updated);
      showToast(updated.open_to_work ? "Marked Open to Work" : "Removed Open to Work");
    } catch (err) {
      showToast((err as Error).message);
    }
  }

  async function handleSaveEdit() {
    if (!user) return;
    setSavingEdit(true);
    try {
      const skills = editSkills
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const updated = await api.updateUser(user.id, {
        name: editName.trim() || user.name,
        headline: editHeadline.trim(),
        bio: editBio.trim(),
        location: editLocation.trim(),
        company: editCompany.trim(),
        github_url: editGithub.trim(),
        skills,
      });
      setUser(updated);
      setEditOpen(false);
      showToast("Profile updated!");
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleLikePost(postId: string) {
    if (likingIds[postId]) return;
    setLikingIds((prev) => ({ ...prev, [postId]: true }));
    try {
      const updated = await api.likePost(postId, personaId);
      setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setLikingIds((prev) => ({ ...prev, [postId]: false }));
    }
  }

  async function askTwin(override?: string) {
    const q = (override ?? question).trim();
    if (!q) return;
    if (override) setQuestion(override);
    setAsking(true);
    try {
      const res = await api.askTwin(userId, q);
      setTwinRes(res);
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setAsking(false);
    }
  }

  async function handleParseResume() {
    if (resumeText.trim().length < 20) return;
    setParsing(true);
    try {
      const res = await api.parseResume(resumeText);
      setParsedResume(res);
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setParsing(false);
    }
  }

  async function applyParsedToProfile() {
    if (!user || !parsedResume || !isSelf) return;
    try {
      const mergedSkills = Array.from(new Set([...user.skills, ...parsedResume.skills]));
      const updated = await api.updateUser(user.id, {
        headline: parsedResume.suggested_headline,
        bio: parsedResume.summary,
        skills: mergedSkills,
      });
      setUser(updated);
      showToast("Profile auto-filled from parsed resume!");
    } catch (err) {
      showToast((err as Error).message);
    }
  }

  function handleCopyLink() {
    if (typeof window !== "undefined") {
      void navigator.clipboard?.writeText(window.location.href);
      showToast("Profile link copied!");
      setMoreOpen(false);
    }
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 animate-pulse">
        <div className="space-y-3">
          <div className="card h-[380px] bg-[#eae8e3]" />
          <div className="card h-[160px] bg-[#eae8e3]" />
        </div>
        <div className="card h-[420px] bg-[#eae8e3]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="card p-6 text-sm text-[#be123c]">{error || "Profile not found."}</div>
    );
  }

  const firstName = user.name.split(" ")[0];
  const isConnected = myAcceptedIds.has(user.id);
  const outgoingConnId = myOutgoingPending[user.id];
  const incomingConnId = myIncomingPending[user.id];
  const degreeLabel = isSelf
    ? "You"
    : isConnected
      ? "1st"
      : introPath && introPath.connected && introPath.hops === 2
        ? "2nd"
        : introPath && introPath.connected && introPath.hops > 2
          ? "3rd"
          : "3rd+";

  const sidebarOthers = allUsers.filter((u) => u.id !== user.id && u.id !== personaId);
  const moreProfiles = sidebarOthers.slice(0, 5);
  const peopleYouMayKnow = sidebarOthers.slice(5);
  const primaryInstitution =
    user.education[0]?.institution || user.company || "Independent Builder";

  return (
    <div className="relative">
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[#191919] text-white text-xs font-medium px-4 py-2 shadow-lg">
          {toast}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">
        {/* ── Left Main Profile Column ─────────────────────────────────────── */}
        <div className="space-y-2.5 min-w-0">
          {/* 1. Hero Profile Card (No overflow-hidden on card so 3-dots & Connected menus pop out!) */}
          <section className="card">
            {/* Cover Banner */}
            <div className="h-[196px] rounded-t-lg overflow-hidden bg-gradient-to-br from-[#a9c2c9] via-[#bfd2d9] to-[#d9e5e8] relative">
              {user.cover_url && (
                <img
                  src={user.cover_url}
                  alt="Profile banner"
                  className="w-full h-full object-cover"
                />
              )}
              {isSelf && (
                <div className="absolute top-4 right-4 flex items-center gap-2">
                  <label
                    title="Change cover banner"
                    className="h-9 px-3 rounded-full bg-white/95 text-[#0a66c2] shadow flex items-center gap-1.5 text-xs font-semibold hover:bg-[#edf3f8] cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Change banner</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => void handleCoverUpload(e.target.files?.[0] ?? null)}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    aria-label="Edit profile"
                    className="h-9 w-9 rounded-full bg-white/95 text-[#0a66c2] shadow flex items-center justify-center hover:bg-[#edf3f8]"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="px-6 pb-6">
              {/* Avatar + right bell toggle */}
              <div className="flex items-end justify-between -mt-[86px] mb-3 relative z-10">
                <div className="relative">
                  <div className="rounded-full ring-4 ring-white overflow-hidden bg-white shadow-sm">
                    {user.avatar_url ? (
                      <img
                        src={user.avatar_url}
                        alt={user.name}
                        className="h-[144px] w-[144px] object-cover rounded-full"
                      />
                    ) : (
                      <div className="h-[144px] w-[144px] flex items-center justify-center rounded-full bg-[#0a66c2] text-white text-[44px] font-bold select-none">
                        {user.name
                          .split(/\s+/)
                          .map((p) => p[0])
                          .slice(0, 2)
                          .join("")
                          .toUpperCase()}
                      </div>
                    )}
                  </div>
                  {isSelf && (
                    <label
                      title="Change profile photo"
                      className="absolute bottom-2 right-2 h-9 w-9 rounded-full bg-white text-[#0a66c2] border border-black/15 shadow-md flex items-center justify-center hover:bg-[#edf3f8] cursor-pointer"
                    >
                      <Camera className="h-4 w-4" />
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => void handlePhotoUpload(e.target.files?.[0] ?? null)}
                      />
                    </label>
                  )}
                </div>
                {!isSelf && (
                  <button
                    type="button"
                    onClick={() => {
                      setNotifyOn((v) => !v);
                      showToast(
                        notifyOn
                          ? `Notifications turned off for ${firstName}`
                          : `You'll be notified when ${firstName} posts`
                      );
                    }}
                    aria-label="Toggle post notifications"
                    className={`mb-2 p-2 rounded-full hover:bg-[#f4f2ee] ${
                      notifyOn ? "text-[#0a66c2]" : "text-black/65"
                    }`}
                  >
                    {notifyOn ? (
                      <Bell className="h-5 w-5 fill-current" />
                    ) : (
                      <BellOff className="h-5 w-5" />
                    )}
                  </button>
                )}
              </div>

              {/* Name / Headline / Institution right column */}
              <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_220px] gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h1 className="text-[24px] font-semibold text-black/90 leading-tight">
                      {user.name}
                    </h1>
                    {user.verified_builder && (
                      <CheckCircle2
                        className="h-5 w-5 text-black/70 shrink-0"
                        aria-label="Verified builder"
                      />
                    )}
                    <span className="text-[14px] text-black/55">· {degreeLabel}</span>
                  </div>

                  <p className="text-[15px] text-black/90 leading-snug">{user.headline}</p>

                  <p className="text-[13px] text-black/60 flex flex-wrap items-center gap-x-1.5">
                    <span>{user.location}</span>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() => setContactOpen(true)}
                      className="text-[#0a66c2] font-semibold hover:underline"
                    >
                      Contact info
                    </button>
                  </p>

                  <p className="text-[13px] pt-0.5">
                    <Link href="/network" className="text-[#0a66c2] font-semibold hover:underline">
                      {connectionsCount > 0 ? `${connectionsCount} connections` : "New to LinkAI"}
                    </Link>
                    {user.open_to_work && (
                      <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full bg-[#dcfce7] text-[#057642] text-[11px] font-semibold">
                        #OpenToWork
                      </span>
                    )}
                  </p>

                  {/* Real mutual connections row */}
                  {!isSelf && mutuals.length > 0 && (
                    <div className="flex items-center gap-2 pt-1 text-[12px] text-black/60">
                      <div className="flex -space-x-2">
                        {mutuals.slice(0, 3).map((m) => (
                          <div key={m.id} className="ring-2 ring-white rounded-full">
                            <Avatar name={m.name} size="sm" />
                          </div>
                        ))}
                      </div>
                      <span>
                        <strong className="text-black/85">
                          {mutuals
                            .slice(0, 2)
                            .map((m) => m.name.split(" ")[0])
                            .join(", ")}
                        </strong>
                        {mutuals.length > 2
                          ? ` and ${mutuals.length - 2} other mutual connection${mutuals.length - 2 > 1 ? "s" : ""}`
                          : ` ${mutuals.length === 1 ? "is a" : "are"} mutual connection${mutuals.length > 1 ? "s" : ""}`}
                      </span>
                    </div>
                  )}
                </div>

                {/* Right institution badge */}
                <div className="hidden md:flex items-start gap-2.5 pt-1 text-[13px] font-semibold text-black/85">
                  <span className="h-8 w-8 rounded-[4px] bg-[#edf3f8] text-[#0a66c2] flex items-center justify-center shrink-0">
                    {user.education.length > 0 ? (
                      <GraduationCap className="h-4 w-4" />
                    ) : (
                      <Building2 className="h-4 w-4" />
                    )}
                  </span>
                  <span className="leading-snug">{primaryInstitution}</span>
                </div>
              </div>

              {/* Action Buttons Row */}
              <div className="flex flex-wrap items-center gap-2 mt-4 relative">
                {isSelf ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleToggleOpenToWork()}
                      className="btn-primary px-4 py-1.5 text-[14px]"
                    >
                      {user.open_to_work ? "Open to work ✓" : "Open to"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditOpen(true)}
                      className="btn-secondary px-4 py-1.5 text-[14px]"
                    >
                      Edit profile
                    </button>
                    <button
                      type="button"
                      onClick={() => setResumeOpen((v) => !v)}
                      className="px-4 py-1.5 rounded-full border border-black/45 text-[14px] font-semibold text-black/75 hover:bg-[#f4f2ee]"
                    >
                      {resumeOpen ? "Hide Resume Parser" : "Parse Resume"}
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      href={`/messaging?userId=${user.id}`}
                      className="btn-primary px-4 py-1.5 text-[14px] inline-flex items-center gap-1.5"
                    >
                      <Send className="h-3.5 w-3.5" /> Message
                    </Link>
                    {isConnected ? (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => {
                            setConnectedMenuOpen((v) => !v);
                            setMoreOpen(false);
                          }}
                          disabled={connectingId === user.id}
                          className="px-4 py-1.5 rounded-full text-[14px] font-semibold inline-flex items-center gap-1.5 border border-black/30 bg-[#f4f2ee] text-black/80 hover:bg-[#e8e6e1]"
                        >
                          <Check className="h-4 w-4" />
                          {connectingId === user.id ? "Removing..." : "Connected"}
                        </button>
                        {connectedMenuOpen && (
                          <div className="absolute left-0 top-11 w-[210px] card shadow-xl py-1.5 text-[13px] z-40">
                            <button
                              type="button"
                              onClick={() => {
                                setConnectedMenuOpen(false);
                                void handleRemoveConnection(user.id);
                              }}
                              className="w-full text-left px-3.5 py-2 hover:bg-[#fff1f2] flex items-center gap-2 text-[#be123c] font-medium"
                            >
                              <UserMinus className="h-4 w-4" /> Remove connection
                            </button>
                          </div>
                        )}
                      </div>
                    ) : incomingConnId ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleAccept(user.id, incomingConnId)}
                          disabled={connectingId === user.id}
                          className="px-4 py-1.5 rounded-full text-[14px] font-semibold inline-flex items-center gap-1.5 border border-[#0a66c2] bg-[#0a66c2] text-white hover:bg-[#004182]"
                        >
                          <Check className="h-4 w-4" />
                          {connectingId === user.id ? "Accepting..." : "Accept"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleIgnore(user.id, incomingConnId, false)}
                          disabled={connectingId === user.id}
                          className="px-4 py-1.5 rounded-full text-[14px] font-semibold inline-flex items-center gap-1.5 border border-black/40 text-black/70 hover:bg-[#f4f2ee]"
                        >
                          Ignore
                        </button>
                      </>
                    ) : outgoingConnId ? (
                      <button
                        type="button"
                        onClick={() => void handleIgnore(user.id, outgoingConnId, true)}
                        disabled={connectingId === user.id}
                        title="Click to withdraw pending invitation"
                        className="px-4 py-1.5 rounded-full text-[14px] font-semibold inline-flex items-center gap-1.5 border border-black/35 bg-[#f4f2ee] text-black/70 hover:bg-[#e8e6e1]"
                      >
                        <Clock className="h-4 w-4" />
                        {connectingId === user.id ? "Withdrawing..." : "Pending"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleConnect(user.id)}
                        disabled={connectingId === user.id}
                        className="px-4 py-1.5 rounded-full text-[14px] font-semibold inline-flex items-center gap-1.5 border border-[#0a66c2] text-[#0a66c2] hover:bg-[#edf3f8]"
                      >
                        <UserPlus className="h-4 w-4" />
                        {connectingId === user.id ? "Sending..." : "Connect"}
                      </button>
                    )}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setMoreOpen((v) => !v);
                          setConnectedMenuOpen(false);
                        }}
                        aria-label="More actions"
                        className="h-9 w-9 rounded-full border border-black/45 flex items-center justify-center text-black/75 hover:bg-[#f4f2ee]"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                      {moreOpen && (
                        <div className="absolute left-0 top-11 w-[220px] card shadow-xl py-1.5 text-[13px] z-40">
                          <button
                            type="button"
                            onClick={handleCopyLink}
                            className="w-full text-left px-3.5 py-2 hover:bg-[#f4f2ee] flex items-center gap-2"
                          >
                            <Copy className="h-4 w-4 text-black/60" /> Copy profile link
                          </button>
                          {isConnected && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveConnection(user.id)}
                              className="w-full text-left px-3.5 py-2 hover:bg-[#f4f2ee] flex items-center gap-2 text-[#b45309]"
                            >
                              <UserMinus className="h-4 w-4" /> Remove connection
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleToggleBlock()}
                            className="w-full text-left px-3.5 py-2 hover:bg-[#fff1f2] flex items-center gap-2 text-[#be123c]"
                          >
                            <Ban className="h-4 w-4" />
                            {blockStatus.blocked_by_me ? "Unblock user" : "Block user"}
                          </button>
                          <Link
                            href="/copilot"
                            onClick={() => setMoreOpen(false)}
                            className="block px-3.5 py-2 hover:bg-[#f4f2ee]"
                          >
                            Open Career Copilot
                          </Link>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* Optional Resume → Structured Profile Auto-Fill */}
          {resumeOpen && (
            <section className="card p-5 space-y-3 border-l-4 border-l-[#0a66c2]">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-semibold flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#0a66c2]" /> Resume → Structured Profile JSON
                </h2>
                <button type="button" onClick={() => setResumeOpen(false)}>
                  <X className="h-4 w-4 text-black/55" />
                </button>
              </div>
              <textarea
                value={resumeText}
                onChange={(e) => setResumeText(e.target.value)}
                rows={4}
                className="w-full rounded-lg border border-black/20 px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#0a66c2]"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleParseResume()}
                  disabled={parsing}
                  className="btn-secondary px-4 py-1.5 text-xs"
                >
                  {parsing ? "Parsing..." : "Parse & Scrub PII"}
                </button>
                {parsedResume && isSelf && (
                  <button
                    type="button"
                    onClick={() => void applyParsedToProfile()}
                    className="btn-primary px-4 py-1.5 text-xs"
                  >
                    Auto-Fill My Profile
                  </button>
                )}
              </div>
              {parsedResume && (
                <pre className="text-[11px] bg-[#f4f2ee] rounded-md p-3 overflow-x-auto max-h-56">
                  {JSON.stringify(
                    {
                      detected_name: parsedResume.detected_name,
                      suggested_headline: parsedResume.suggested_headline,
                      skills: parsedResume.skills,
                      pii_redacted: parsedResume.pii_redacted,
                      improvement_suggestions: parsedResume.improvement_suggestions,
                    },
                    null,
                    2
                  )}
                </pre>
              )}
            </section>
          )}

          {/* 2. About Card */}
          <section className="card p-5 space-y-2">
            <h2 className="text-[20px] font-semibold text-black/90">About</h2>
            <p className="text-[14px] leading-relaxed text-black/85 whitespace-pre-wrap">
              {user.bio
                ? aboutExpanded || user.bio.length <= 240
                  ? user.bio
                  : `${user.bio.slice(0, 240).trim()}…`
                : `${user.name} hasn't added a bio yet.`}
              {user.bio && user.bio.length > 240 && (
                <button
                  type="button"
                  onClick={() => setAboutExpanded((v) => !v)}
                  className="ml-1 text-black/60 font-semibold hover:text-[#0a66c2] hover:underline"
                >
                  {aboutExpanded ? "show less" : "more"}
                </button>
              )}
            </p>
          </section>

          {/* 3. Activity Card (Exact Screenshot Tabs + 2-column post cards!) */}
          <section className="card p-5 space-y-3.5">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-[20px] font-semibold text-black/90">Activity</h2>
                <p className="text-[13px] text-black/60">
                  {connectionsCount * 134} followers · {posts.length}{" "}
                  {posts.length === 1 ? "post" : "posts"}
                </p>
              </div>
              {isSelf && (
                <Link href="/" className="btn-secondary px-4 py-1 text-[13px]">
                  Create a post
                </Link>
              )}
            </div>

            <div className="flex items-center gap-2">
              {[
                { key: "posts" as const, label: "Posts" },
                { key: "projects" as const, label: "Projects" },
                { key: "skills" as const, label: "Skills" },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActivityTab(t.key)}
                  className={`px-3.5 py-1 rounded-full text-[13px] font-semibold border transition-colors ${
                    activityTab === t.key
                      ? "bg-[#01754f] text-white border-[#01754f]"
                      : "bg-white text-black/70 border-black/25 hover:bg-[#f4f2ee]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {activityTab === "posts" && (
              <>
                {posts.length === 0 ? (
                  <p className="text-[13px] text-black/55 py-2">
                    No posts published by {firstName} yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(showAllPosts ? posts : posts.slice(0, 4)).map((post) => (
                      <article
                        key={post.id}
                        className="rounded-lg border border-[#dfdedb] p-3.5 flex flex-col justify-between gap-2.5 bg-white"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start gap-2">
                            <Avatar name={user.name} size="sm" />
                            <div className="min-w-0">
                              <p className="text-[13px] font-semibold text-black/90 truncate">
                                {user.name}{" "}
                                <span className="font-normal text-black/50">· {degreeLabel}</span>
                              </p>
                              <p className="text-[11px] text-black/55 truncate">{user.headline}</p>
                              <p className="text-[11px] text-black/45 flex items-center gap-1">
                                {formatAge(post.created_at)} · <Globe className="h-3 w-3" />
                              </p>
                            </div>
                          </div>
                          <p className="text-[13px] text-black/85 leading-snug line-clamp-4">
                            {post.content}
                          </p>
                          {post.image_url && (
                            <img
                              src={post.image_url}
                              alt="Post attachment"
                              className="w-full max-h-48 object-cover rounded-md border border-[#dfdedb]"
                            />
                          )}
                          <div className="flex flex-wrap gap-1">
                            {post.tags.slice(0, 3).map((tag) => (
                              <span key={tag} className="text-[11px] font-medium text-[#0a66c2]">
                                {tag}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-[#dfdedb] flex items-center justify-between text-[12px] text-black/60">
                          <button
                            type="button"
                            onClick={() => void handleLikePost(post.id)}
                            disabled={!!likingIds[post.id]}
                            className={`inline-flex items-center gap-1 font-semibold hover:text-[#0a66c2] ${
                              post.liked_by_me ? "text-[#0a66c2]" : ""
                            }`}
                          >
                            <ThumbsUp
                              className="h-3.5 w-3.5"
                              fill={post.liked_by_me ? "currentColor" : "none"}
                            />
                            {post.likes_count}
                          </button>
                          <span className="inline-flex items-center gap-1">
                            <MessageSquare className="h-3.5 w-3.5" />
                            {post.comments_count}
                          </span>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
                <div className="border-t border-[#dfdedb] pt-2.5 text-center">
                  {posts.length > 4 ? (
                    <button
                      type="button"
                      onClick={() => setShowAllPosts((v) => !v)}
                      className="inline-flex items-center gap-1 text-[14px] font-semibold text-black/75 hover:text-[#0a66c2]"
                    >
                      {showAllPosts ? "Show fewer posts" : `Show all ${posts.length} posts`}{" "}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <span className="text-[12px] text-black/50">
                      Showing all {posts.length} {posts.length === 1 ? "post" : "posts"} by{" "}
                      {firstName}
                    </span>
                  )}
                </div>
              </>
            )}

            {activityTab === "projects" && (
              <div className="space-y-3">
                {user.projects.length === 0 ? (
                  <p className="text-[13px] text-black/55">No projects listed yet.</p>
                ) : (
                  user.projects.map((p, i) => (
                    <div key={i} className="rounded-lg border border-[#dfdedb] p-3.5 space-y-1.5">
                      <p className="text-[14px] font-semibold text-black/90">{p.name}</p>
                      <p className="text-[13px] text-black/70">{p.summary}</p>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {p.tech.map((t) => (
                          <span
                            key={t}
                            className="text-[11px] px-2 py-0.5 rounded bg-[#edf3f8] text-[#0a66c2] font-medium"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activityTab === "skills" && (
              <div className="flex flex-wrap gap-2">
                {user.skills.map((skill) => (
                  <Link
                    key={skill}
                    href={`/search?q=${encodeURIComponent(skill)}`}
                    className="text-[13px] font-medium px-3 py-1 rounded-full border border-[#dfdedb] bg-[#f8f7f4] hover:border-[#0a66c2] hover:text-[#0a66c2]"
                  >
                    {skill}
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* 4. Experience Card */}
          {user.experience.length > 0 && (
            <section className="card p-5 space-y-4">
              <h2 className="text-[20px] font-semibold text-black/90">Experience</h2>
              <div className="divide-y divide-[#dfdedb]">
                {user.experience.map((exp, idx) => (
                  <div key={idx} className="flex gap-3 pt-3 first:pt-0">
                    <span className="h-12 w-12 rounded-[4px] bg-[#edf3f8] text-[#0a66c2] flex items-center justify-center shrink-0">
                      <Briefcase className="h-5 w-5" />
                    </span>
                    <div className="space-y-1 text-[13px]">
                      <p className="text-[15px] font-semibold text-black/90">{exp.title}</p>
                      <p className="text-black/80">{exp.company}</p>
                      <p className="text-black/55 text-[12px]">{exp.duration}</p>
                      <ul className="list-disc pl-4 space-y-0.5 text-black/80 pt-1">
                        {exp.highlights.map((h, i) => (
                          <li key={i}>{h}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 5. Education Card */}
          {user.education.length > 0 && (
            <section className="card p-5 space-y-4">
              <h2 className="text-[20px] font-semibold text-black/90">Education</h2>
              <div className="divide-y divide-[#dfdedb]">
                {user.education.map((edu, idx) => (
                  <div key={idx} className="flex gap-3 pt-3 first:pt-0">
                    <span className="h-12 w-12 rounded-[4px] bg-[#f4f2ee] text-[#0a66c2] flex items-center justify-center shrink-0">
                      <GraduationCap className="h-5 w-5" />
                    </span>
                    <div className="text-[13px]">
                      <p className="text-[15px] font-semibold text-black/90">{edu.institution}</p>
                      <p className="text-black/80">{edu.degree}</p>
                      <p className="text-black/55 text-[12px]">{edu.year}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 5.5. Licenses & Certifications Card */}
          {(isSelf || (user.certifications && user.certifications.length > 0)) && (
            <section className="card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[20px] font-semibold text-black/90">
                  Licenses &amp; certifications
                </h2>
                {isSelf && (
                  <button
                    type="button"
                    onClick={() => setCertModalOpen(true)}
                    className="btn-secondary px-3 py-1 text-xs inline-flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                )}
              </div>
              {(!user.certifications || user.certifications.length === 0) ? (
                <p className="text-[13px] text-black/55">
                  No licenses or certifications added yet. Click &ldquo;Add&rdquo; to showcase yours.
                </p>
              ) : (
                <div className="divide-y divide-[#dfdedb]">
                  {user.certifications.map((cert, idx) => (
                    <div key={idx} className="flex items-start gap-3 pt-3 first:pt-0">
                      <span className="h-12 w-12 rounded-[4px] bg-[#edf3f8] text-[#0a66c2] flex items-center justify-center shrink-0">
                        <Award className="h-5 w-5" />
                      </span>
                      <div className="flex-1 min-w-0 text-[13px]">
                        <p className="text-[15px] font-semibold text-black/90">{cert.title}</p>
                        <p className="text-black/80">{cert.issuer}</p>
                        <p className="text-black/55 text-[12px]">
                          Issued {cert.issue_date}
                          {cert.credential_id ? ` · Credential ID ${cert.credential_id}` : ""}
                        </p>
                        {cert.credential_url && (
                          <a
                            href={cert.credential_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block mt-1 text-[12px] font-semibold text-[#0a66c2] hover:underline"
                          >
                            Show credential ↗
                          </a>
                        )}
                      </div>
                      {isSelf && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteCertification(idx)}
                          title="Delete certification"
                          className="p-1.5 rounded-full text-black/45 hover:text-[#be123c] hover:bg-[#fff1f2]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 6. Ask AI Career Twin (Grounded Single-Profile RAG) */}
          <section className="card p-5 space-y-3 border-l-4 border-l-[#0a66c2]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-semibold text-black/90 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#0a66c2]" />
                Ask {firstName}&apos;s AI Career Twin
              </h2>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#edf3f8] text-[#0a66c2]">
                Grounded RAG
              </span>
            </div>
            <p className="text-[12px] text-black/60">
              Answers strictly from {firstName}&apos;s verified profile & posts. Refuses unverified
              skills honestly.
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => void askTwin(`What projects has ${firstName} built?`)}
                className="text-[11px] bg-[#f4f2ee] hover:bg-[#e7e5e0] rounded-full px-3 py-1 font-medium"
              >
                Verified projects
              </button>
              <button
                type="button"
                onClick={() =>
                  void askTwin(
                    `Does ${firstName} have production experience with Kubernetes and Terraform?`
                  )
                }
                className="text-[11px] bg-[#fffbeb] border border-[#fde68a] text-[#b45309] rounded-full px-3 py-1 font-medium"
              >
                Test refusal (Kubernetes?)
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void askTwin();
                }}
                className="flex-1 rounded-full border border-black/25 px-3.5 py-2 text-[13px] focus:outline-none focus:border-[#0a66c2]"
              />
              <button
                type="button"
                onClick={() => void askTwin()}
                disabled={asking}
                className="btn-primary px-4 py-2 text-[13px] inline-flex items-center gap-1"
              >
                <Send className="h-3.5 w-3.5" />
                {asking ? "..." : "Ask"}
              </button>
            </div>
            {twinRes && (
              <div className="rounded-lg bg-[#f8fafc] border border-[#dfdedb] p-3 space-y-1.5 text-[13px]">
                <div className="flex items-center justify-between text-[11px]">
                  {twinRes.refused ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#b45309]">
                      <ShieldAlert className="h-3.5 w-3.5" /> Honest Refusal (Unverified Skill)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#057642]">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Verified & Cited
                    </span>
                  )}
                  <span className="text-black/50">
                    {twinRes.model_name} · {twinRes.total_latency_ms}ms
                  </span>
                </div>
                <p className="whitespace-pre-wrap leading-relaxed text-black/90">
                  {twinRes.answer}
                </p>
              </div>
            )}
          </section>
        </div>

        {/* ── Right Sidebar (Exact Screenshot Stack) ───────────────────────── */}
        <aside className="space-y-3">
          {/* Warm Intro BFS Path Card */}
          {!isSelf && introPath && introPath.connected && introPath.path.length > 1 && (
            <div className="card p-4 space-y-2">
              <h3 className="text-[14px] font-semibold text-black/90 flex items-center gap-1.5">
                <Route className="h-4 w-4 text-[#0a66c2]" />
                Warm Intro Path ({introPath.hops} {introPath.hops === 1 ? "hop" : "hops"})
              </h3>
              <div className="flex flex-wrap items-center gap-1 text-[11px]">
                {introPath.path.map((node, idx) => (
                  <span key={node.id} className="inline-flex items-center gap-1">
                    <Link
                      href={`/profile/${node.id}`}
                      className="font-semibold text-[#0a66c2] hover:underline"
                    >
                      {node.name.split(" ")[0]}
                    </Link>
                    {idx < introPath.path.length - 1 && (
                      <ArrowRight className="h-3 w-3 text-black/45" />
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* More profiles for you */}
          <div className="card p-4 space-y-3">
            <h3 className="text-[15px] font-semibold text-black/90">More profiles for you</h3>
            <div className="divide-y divide-[#dfdedb]">
              {moreProfiles.map((other) => {
                const otherAccepted = myAcceptedIds.has(other.id);
                const otherOutgoing = myOutgoingPending[other.id];
                const otherIncoming = myIncomingPending[other.id];
                return (
                  <div key={other.id} className="py-3 first:pt-0 last:pb-0 flex gap-2.5">
                    <Link href={`/profile/${other.id}`} className="shrink-0">
                      <Avatar name={other.name} size="md" />
                    </Link>
                    <div className="min-w-0 flex-1 space-y-1">
                      <Link
                        href={`/profile/${other.id}`}
                        className="text-[14px] font-semibold text-black/90 hover:text-[#0a66c2] hover:underline inline-flex items-center gap-1"
                      >
                        <span className="truncate">{other.name}</span>
                        {other.verified_builder && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-black/65 shrink-0" />
                        )}
                      </Link>
                      <p className="text-[12px] text-black/60 line-clamp-2 leading-snug">
                        {other.headline}
                      </p>
                      {otherAccepted ? (
                        <button
                          type="button"
                          disabled
                          className="mt-1 px-3.5 py-1 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 border border-black/25 text-black/60 bg-[#f4f2ee]"
                        >
                          <Check className="h-3.5 w-3.5" /> Connected
                        </button>
                      ) : otherIncoming ? (
                        <button
                          type="button"
                          onClick={() => void handleAccept(other.id, otherIncoming)}
                          disabled={connectingId === other.id}
                          className="mt-1 px-3.5 py-1 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 border border-[#0a66c2] bg-[#0a66c2] text-white hover:bg-[#004182]"
                        >
                          <Check className="h-3.5 w-3.5" /> Accept
                        </button>
                      ) : otherOutgoing ? (
                        <button
                          type="button"
                          onClick={() => void handleIgnore(other.id, otherOutgoing, true)}
                          disabled={connectingId === other.id}
                          title="Click to withdraw invitation"
                          className="mt-1 px-3.5 py-1 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 border border-black/30 text-black/65 bg-[#f4f2ee] hover:bg-[#e8e6e1]"
                        >
                          <Clock className="h-3.5 w-3.5" /> Pending
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleConnect(other.id)}
                          disabled={connectingId === other.id}
                          className="mt-1 px-3.5 py-1 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 border border-black/55 text-black/75 hover:bg-[#f4f2ee]"
                        >
                          <UserPlus className="h-3.5 w-3.5" /> Connect
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="pt-2 border-t border-[#dfdedb] text-center">
              <Link
                href="/network"
                className="text-[13px] font-semibold text-black/70 hover:text-black inline-flex items-center gap-1"
              >
                Show all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* People you may know */}
          {peopleYouMayKnow.length > 0 && (
            <div className="card p-4 space-y-3">
              <div>
                <h3 className="text-[15px] font-semibold text-black/90">People you may know</h3>
                <p className="text-[12px] text-black/55">From {firstName}&apos;s industry</p>
              </div>
              <div className="divide-y divide-[#dfdedb]">
                {peopleYouMayKnow.map((other) => {
                  const isFol = !!followedIds[other.id];
                  return (
                    <div key={other.id} className="py-3 first:pt-0 last:pb-0 flex gap-2.5">
                      <Link href={`/profile/${other.id}`} className="shrink-0">
                        <Avatar name={other.name} size="md" />
                      </Link>
                      <div className="min-w-0 flex-1 space-y-1">
                        <Link
                          href={`/profile/${other.id}`}
                          className="text-[14px] font-semibold text-black/90 hover:text-[#0a66c2] hover:underline block truncate"
                        >
                          {other.name}
                        </Link>
                        <p className="text-[12px] text-black/60 line-clamp-2 leading-snug">
                          {other.headline}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setFollowedIds((prev) => ({ ...prev, [other.id]: !prev[other.id] }))
                          }
                          className="mt-1 px-3.5 py-1 rounded-full border border-black/55 text-[12px] font-semibold text-black/75 hover:bg-[#f4f2ee]"
                        >
                          {isFol ? "Following ✓" : "+ Follow"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* ── Add Certification Modal ────────────────────────────────────────── */}
      {certModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="card w-full max-w-md p-5 space-y-3.5 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#dfdedb] pb-3">
              <h2 className="text-[18px] font-semibold">Add license or certification</h2>
              <button type="button" onClick={() => setCertModalOpen(false)}>
                <X className="h-5 w-5 text-black/60" />
              </button>
            </div>
            <div className="space-y-3 text-[13px]">
              <label className="block space-y-1">
                <span className="font-semibold text-black/75">Name *</span>
                <input
                  value={certTitle}
                  onChange={(e) => setCertTitle(e.target.value)}
                  placeholder="Ex: Deep Learning Specialization"
                  className="w-full rounded border border-black/25 px-3 py-1.5"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-black/75">Issuing organization *</span>
                <input
                  value={certIssuer}
                  onChange={(e) => setCertIssuer(e.target.value)}
                  placeholder="Ex: Coursera / AWS / Google"
                  className="w-full rounded border border-black/25 px-3 py-1.5"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-semibold text-black/75">Issue date</span>
                  <input
                    value={certDate}
                    onChange={(e) => setCertDate(e.target.value)}
                    placeholder="Ex: Dec 2026"
                    className="w-full rounded border border-black/25 px-3 py-1.5"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-black/75">Credential ID</span>
                  <input
                    value={certCredId}
                    onChange={(e) => setCertCredId(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded border border-black/25 px-3 py-1.5"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-semibold text-black/75">Credential URL</span>
                <input
                  value={certCredUrl}
                  onChange={(e) => setCertCredUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded border border-black/25 px-3 py-1.5"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#dfdedb]">
              <button
                type="button"
                onClick={() => setCertModalOpen(false)}
                className="px-4 py-1.5 rounded-full text-xs font-semibold text-black/65 hover:bg-[#f4f2ee]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleAddCertification()}
                disabled={savingCert || !certTitle.trim() || !certIssuer.trim()}
                className="btn-primary px-5 py-1.5 text-xs"
              >
                {savingCert ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Contact Info Modal ─────────────────────────────────────────────── */}
      {contactOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="card w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#dfdedb] pb-3">
              <h2 className="text-[18px] font-semibold">{user.name}</h2>
              <button type="button" onClick={() => setContactOpen(false)}>
                <X className="h-5 w-5 text-black/60" />
              </button>
            </div>
            <div className="space-y-3 text-[13px]">
              <div>
                <p className="font-semibold text-black/90">Profile URL</p>
                <p className="text-[#0a66c2]">linkai.local/profile/{user.id}</p>
              </div>
              <div>
                <p className="font-semibold text-black/90">Handle</p>
                <p className="text-black/70">@{user.handle}</p>
              </div>
              {user.github_url && (
                <div>
                  <p className="font-semibold text-black/90">GitHub</p>
                  <a
                    href={user.github_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#0a66c2] hover:underline"
                  >
                    {user.github_url}
                  </a>
                </div>
              )}
              <div>
                <p className="font-semibold text-black/90">Location</p>
                <p className="text-black/70">{user.location}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Edit Profile Modal ─────────────────────────────────────────────── */}
      {editOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="card w-full max-w-lg p-5 space-y-3.5 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#dfdedb] pb-3">
              <h2 className="text-[18px] font-semibold">Edit intro</h2>
              <button type="button" onClick={() => setEditOpen(false)}>
                <X className="h-5 w-5 text-black/60" />
              </button>
            </div>
            <div className="space-y-3 text-[13px]">
              <label className="block space-y-1">
                <span className="font-semibold text-black/75">Full name</span>
                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded border border-black/25 px-3 py-1.5"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-black/75">Headline</span>
                <input
                  value={editHeadline}
                  onChange={(e) => setEditHeadline(e.target.value)}
                  className="w-full rounded border border-black/25 px-3 py-1.5"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-black/75">About</span>
                <textarea
                  rows={3}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="w-full rounded border border-black/25 px-3 py-1.5"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-semibold text-black/75">Company</span>
                  <input
                    value={editCompany}
                    onChange={(e) => setEditCompany(e.target.value)}
                    className="w-full rounded border border-black/25 px-3 py-1.5"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-black/75">Location</span>
                  <input
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    className="w-full rounded border border-black/25 px-3 py-1.5"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-semibold text-black/75">GitHub URL</span>
                <input
                  value={editGithub}
                  onChange={(e) => setEditGithub(e.target.value)}
                  placeholder="https://github.com/..."
                  className="w-full rounded border border-black/25 px-3 py-1.5"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-black/75">Skills (comma-separated)</span>
                <input
                  value={editSkills}
                  onChange={(e) => setEditSkills(e.target.value)}
                  className="w-full rounded border border-black/25 px-3 py-1.5"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#dfdedb]">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="px-4 py-1.5 rounded-full text-xs font-semibold text-black/65 hover:bg-[#f4f2ee]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveEdit()}
                disabled={savingEdit}
                className="btn-primary px-5 py-1.5 text-xs"
              >
                {savingEdit ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
