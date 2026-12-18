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

interface PersonaContextValue {
  personaId: string;
  personaRole: string;
  personaLabel: string;
  tokenReady: boolean;
  switchPersona: (userId: string) => void;
}

const PersonaContext = createContext<PersonaContextValue>({
  personaId: "u_aarav",
  personaRole: "Candidate",
  personaLabel: "Aarav Sharma",
  tokenReady: false,
  switchPersona: () => {},
});

export function PersonaProvider({ children }: { children: React.ReactNode }) {
  const [personaId, setPersonaId] = useState("u_aarav");
  const [tokenReady, setTokenReady] = useState(false);

  const mintToken = useCallback(async (uid: string) => {
    setTokenReady(false);
    try {
      const res = await api.issueToken(uid);
      setAuthToken(res.access_token);
    } catch {
      setAuthToken("");
    } finally {
      setTokenReady(true);
    }
  }, []);

  useEffect(() => {
    void mintToken(personaId);
  }, [personaId, mintToken]);

  const switchPersona = useCallback((userId: string) => {
    setPersonaId(userId);
  }, []);

  const current = PERSONA_OPTIONS.find((p) => p.id === personaId) ?? PERSONA_OPTIONS[0];
  return (
    <PersonaContext.Provider
      value={{
        personaId,
        personaRole: current.roleLabel,
        personaLabel: current.label,
        tokenReady,
        switchPersona,
      }}
    >
      {children}
    </PersonaContext.Provider>
  );
}

export function usePersona() {
  return useContext(PersonaContext);
}
