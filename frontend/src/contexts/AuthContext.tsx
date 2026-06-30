import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

import { api, AuthOut, getToken, setToken, SubscriptionStatus, User } from "@/src/api";

type AuthState = {
  user: User | null;
  subscription: SubscriptionStatus | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  refreshSubscription: () => Promise<void>;
};

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshSubscription = useCallback(async () => {
    try {
      const s = await api<SubscriptionStatus>("/subscription/status");
      setSubscription(s);
    } catch {
      setSubscription(null);
    }
  }, []);

  const refresh = useCallback(async () => {
    const token = await getToken();
    if (!token) {
      setUser(null);
      setSubscription(null);
      return;
    }
    try {
      const me = await api<User>("/auth/me");
      setUser(me);
      await refreshSubscription();
    } catch {
      await setToken(null);
      setUser(null);
      setSubscription(null);
    }
  }, [refreshSubscription]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await refresh();
      setLoading(false);
    })();
  }, [refresh]);

  const signIn = async (email: string, password: string) => {
    const out = await api<AuthOut>("/auth/login", {
      method: "POST",
      body: { email, password },
      auth: false,
    });
    await setToken(out.token);
    setUser(out.user);
    await refreshSubscription();
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    const out = await api<AuthOut>("/auth/register", {
      method: "POST",
      body: { email, password, full_name: fullName },
      auth: false,
    });
    await setToken(out.token);
    setUser(out.user);
    await refreshSubscription();
  };

  const signOut = async () => {
    await setToken(null);
    setUser(null);
    setSubscription(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, subscription, loading, signIn, signUp, signOut, refresh, refreshSubscription }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
