"use client";

export function setClientSessionToken(token: string) {
  if (typeof window !== "undefined" && token) {
    try {
      window.sessionStorage.setItem("tg_session_token", token);
    } catch {
      // Ignore storage restrictions inside strict iframes
    }
  }
}

export function getClientAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const headers: Record<string, string> = {};
  try {
    const tok = window.sessionStorage.getItem("tg_session_token");
    if (tok) headers["x-session-token"] = tok;
  } catch {
    // Ignore storage restrictions
  }
  const initData = (
    window as unknown as {
      Telegram?: { WebApp?: { initData?: string } };
    }
  )?.Telegram?.WebApp?.initData;
  if (initData) headers["x-telegram-init-data"] = initData;
  return headers;
}

export function apiFetch(input: string, init?: RequestInit) {
  const authHeaders = getClientAuthHeaders();
  return fetch(input, {
    ...init,
    headers: {
      ...authHeaders,
      ...(init?.headers || {}),
    },
  });
}
