/**
 * Centralized API client for SOURDATE.
 * Reads EXPO_PUBLIC_BACKEND_URL from env, prepends "/api".
 */
import { storage } from "@/src/utils/storage";

const RAW_BASE = process.env.EXPO_PUBLIC_BACKEND_URL ?? "";
export const API_BASE = `${RAW_BASE.replace(/\/$/, "")}/api`;

const TOKEN_KEY = "sourdate.auth.token";

export async function getToken(): Promise<string | null> {
  return (await storage.secureGet(TOKEN_KEY, "" as string)) || null;
}

export async function setToken(token: string | null) {
  if (token) await storage.secureSet(TOKEN_KEY, token);
  else await storage.secureRemove(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type FetchOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: any;
  auth?: boolean;
};

export async function api<T = any>(path: string, opts: FetchOptions = {}): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.auth !== false) {
    const token = await getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: opts.method ?? "GET",
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!res.ok) {
    const msg =
      (data && (data.detail || data.message)) ||
      `Erreur ${res.status}`;
    throw new ApiError(typeof msg === "string" ? msg : JSON.stringify(msg), res.status);
  }
  return data as T;
}

// Typed helpers
export type User = {
  id: string;
  email: string;
  full_name: string;
  created_at: string;
  trial_ends_at: string;
  subscription_active_until: string | null;
  preferences: Record<string, any>;
};

export type AuthOut = { token: string; user: User };

export type SubscriptionStatus = {
  state: "trial" | "active" | "expired";
  trial_ends_at: string;
  subscription_active_until: string | null;
  days_remaining: number;
  requires_payment: boolean;
};

export type SoundEvent = {
  category: string;
  label_fr: string;
  emoji: string;
  severity: "info" | "warning" | "danger" | "critical";
  confidence: number;
  transcription_hint?: string | null;
  detected_at: string;
};

export type EmergencyContact = {
  id: string;
  name: string;
  phone: string;
  relationship?: string | null;
  created_at: string;
};
