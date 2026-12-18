"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Avatar } from "@/components/Avatar";
import { PERSONA_OPTIONS, usePersona } from "@/components/PersonaContext";

export default function LoginPage() {
  const router = useRouter();
  const { setSession, switchPersona } = usePersona();
  const [tab, setTab] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [headline, setHeadline] = useState("AI Engineer | Building with FastAPI & RAG");
  const [roleType, setRoleType] = useState<"engineer" | "recruiter">("engineer");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res =
        tab === "login"
          ? await api.login(email.trim(), password)
          : await api.register({
              name: name.trim(),
              email: email.trim(),
              password,
              headline: headline.trim(),
              role_type: roleType,
            });
      setSession({
        user_id: res.user_id,
        name: res.name,
        role: res.role,
        access_token: res.access_token,
      });
      router.push("/");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function handleDemoLogin(userId: string) {
    switchPersona(userId);
    router.push("/");
  }

  return (
    <div className="max-w-md mx-auto py-8 space-y-5">
      <div className="text-center space-y-1">
        <div className="inline-flex items-center gap-2">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-[5px] bg-[#0a66c2] text-white font-bold text-[22px] leading-none tracking-tighter">
            in
          </span>
          <span className="text-2xl font-bold tracking-tight text-black/90">
            Link<span className="text-[#0a66c2]">AI</span>
          </span>
        </div>
        <p className="text-sm text-black/60">
          Sign in or create two accounts to test real requests, accept/ignore, and direct messages.
        </p>
      </div>

      <div className="card p-6 space-y-4 shadow-sm">
        <div className="grid grid-cols-2 border-b border-[#dfdedb]">
          <button
            type="button"
            onClick={() => {
              setTab("login");
              setError("");
            }}
            className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors ${
              tab === "login"
                ? "text-[#0a66c2] border-[#0a66c2]"
                : "text-black/55 border-transparent hover:text-black"
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("register");
              setError("");
            }}
            className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors ${
              tab === "register"
                ? "text-[#0a66c2] border-[#0a66c2]"
                : "text-black/55 border-transparent hover:text-black"
            }`}
          >
            Create account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          {tab === "register" && (
            <>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-black/75">Full name</span>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Mukesh Singh"
                  className="w-full rounded-md border border-black/25 px-3 py-2 focus:outline-none focus:border-[#0a66c2]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-black/75">Headline</span>
                <input
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  className="w-full rounded-md border border-black/25 px-3 py-2 focus:outline-none focus:border-[#0a66c2]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-black/75">Role</span>
                <select
                  value={roleType}
                  onChange={(e) => setRoleType(e.target.value as "engineer" | "recruiter")}
                  className="w-full rounded-md border border-black/25 bg-white px-3 py-2"
                >
                  <option value="engineer">Engineer / Student</option>
                  <option value="recruiter">Recruiter</option>
                </select>
              </label>
            </>
          )}

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-black/75">Email</span>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-md border border-black/25 px-3 py-2 focus:outline-none focus:border-[#0a66c2]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-black/75">Password</span>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-md border border-black/25 px-3 py-2 focus:outline-none focus:border-[#0a66c2]"
            />
          </label>

          {error && (
            <p className="text-xs text-[#be123c] bg-[#fff1f2] border border-[#fecdd3] rounded px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full py-2.5 text-sm mt-1"
          >
            {loading
              ? "Please wait..."
              : tab === "login"
                ? "Sign in"
                : "Create account & Sign in"}
          </button>
        </form>
      </div>

      <div className="card p-5 space-y-3">
        <p className="text-xs font-semibold text-black/60 uppercase tracking-wide">
          Or Quick Sign-In With Demo Accounts
        </p>
        <div className="space-y-2">
          {PERSONA_OPTIONS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handleDemoLogin(p.id)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-[#dfdedb] hover:bg-[#edf3f8] hover:border-[#0a66c2] transition-colors text-left"
            >
              <div className="flex items-center gap-2.5">
                <Avatar name={p.label} size="sm" />
                <div>
                  <p className="text-sm font-semibold text-black/90">{p.label}</p>
                  <p className="text-[11px] text-black/55">{p.roleLabel}</p>
                </div>
              </div>
              <span className="text-xs font-semibold text-[#0a66c2]">Continue →</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
