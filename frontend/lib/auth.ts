const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface UserProfile {
  email: string;
  name: string;
  role: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: UserProfile;
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("ronda_token");
}

export function setSession(token: string, user: UserProfile) {
  if (typeof window === "undefined") return;
  localStorage.setItem("ronda_token", token);
  localStorage.setItem("ronda_user", JSON.stringify(user));
  document.cookie = `ronda_token=${token}; path=/; max-age=86400; SameSite=Lax`;
}

export function clearSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("ronda_token");
  localStorage.removeItem("ronda_user");
  document.cookie = "ronda_token=; path=/; max-age=0;";
}

export async function loginApi(email: string, password_raw: string): Promise<AuthResponse> {
  const res = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim(), password: password_raw }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || "Gagal masuk. Periksa email dan kata sandi Anda.");
  }

  setSession(data.access_token, data.user);
  return data;
}

export async function verifyTokenApi(): Promise<UserProfile | null> {
  const token = getToken();
  if (!token) return null;

  try {
    const res = await fetch(`${API_URL}/api/auth/me`, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${token}`,
      },
    });

    if (!res.ok) {
      clearSession();
      return null;
    }

    const data = await res.json();
    if (data.user) {
      localStorage.setItem("ronda_user", JSON.stringify(data.user));
    }
    return data.user || null;
  } catch {
    // If backend is unreachable, fallback to cached user session
    const cached = localStorage.getItem("ronda_user");
    if (cached) {
      try { return JSON.parse(cached); } catch {}
    }
    return null;
  }
}
