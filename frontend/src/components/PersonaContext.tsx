"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, setAuthToken } from "@/lib/api";

export interface PersonaOption {
  id: string;
  label: string;
  roleLabel: string;
}

export const PERSONA_OPTIONS: PersonaOption[] = [
  { id: "u_aarav", label: "Aarav Sharma", roleLabel: "Candidate" },
  { id: "u_meera", label: "Meera Kulkarni", roleLabel: "Recruiter" },
  { id: "u_priya", label: "Priya Nair", roleLabel: "Staff AI Eng" },
];

const STORAGE_KEY = "linkai_session_v1";

interface StoredSession {
  user_id: string;
  name: string;
  role: string;
  access_token?: string;
}

interface PersonaContextValue {
  personaId: string;
  personaRole: string;
  personaLabel: string;
  tokenReady: boolean;
  switchPersona: (userId: string) => void;
  setSession: (session: StoredSession) => void;
  logout: () => void;
}

const PersonaContext = createContext<PersonaContextValue>({
  personaId: "u_aarav",
  personaRole: "Candidate",
  personaLabel: "Aarav Sharma",
  tokenReady: false,
  switchPersona: () => {},
  setSession: () => {},
  logout: () => {},
});

export function PersonaProvider({ children }: { children: React.ReactNode }) {
  const [personaId, setPersonaId] = useState("u_aarav");
  const [personaLabel, setPersonaLabel] = useState("Aarav Sharma");
  const [personaRole, setPersonaRole] = useState("Candidate");
  const [tokenReady, setTokenReady] = useState(false);

  const persistSession = useCallback((s: StoredSession) => {
    setPersonaId(s.user_id);
    setPersonaLabel(s.name);
    setPersonaRole(s.role);
    if (s.access_token) setAuthToken(s.access_token);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch {
      // ignore storage quota errors
    }
    setTokenReady(true);
  }, []);

  const mintDemoToken = useCallback(
    async (uid: string) => {
      setTokenReady(false);
      try {
        const res = await api.issueToken(uid);
        const match = PERSONA_OPTIONS.find((p) => p.id === uid);
        persistSession({
          user_id: res.user_id,
          name: res.name || match?.label || uid,
          role: match?.roleLabel || res.role,
          access_token: res.access_token,
        });
      } catch {
        setAuthToken("");
        setTokenReady(true);
      }
    },
    [persistSession]
  );

  // Restore saved session on mount
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredSession;
        if (parsed.user_id && parsed.name) {
          setPersonaId(parsed.user_id);
          setPersonaLabel(parsed.name);
          setPersonaRole(parsed.role || "Member");
          if (parsed.access_token) setAuthToken(parsed.access_token);
          setTokenReady(true);
          return;
        }
      }
    } catch {
      // fall through to default demo session
    }
    void mintDemoToken("u_aarav");
  }, [mintDemoToken]);

  const switchPersona = useCallback(
    (userId: string) => {
      void mintDemoToken(userId);
    },
    [mintDemoToken]
  );

  const logout = useCallback(() => {
    setAuthToken("");
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
  }, []);

  return (
    <PersonaContext.Provider
      value={{
        personaId,
        personaRole,
        personaLabel,
        tokenReady,
        switchPersona,
        setSession: persistSession,
        logout,
      }}
    >
      {children}
    </PersonaContext.Provider>
  );
}

export function usePersona() {
  return useContext(PersonaContext);
}
