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
  return localStorage.getItem("ronda_token") || sessionStorage.getItem("ronda_token");
}

export function setSession(token: string, user: UserProfile, remember = true) {
  if (typeof window === "undefined") return;
  const storage = remember ? localStorage : sessionStorage;
  const otherStorage = remember ? sessionStorage : localStorage;
  otherStorage.removeItem("ronda_token");
  otherStorage.removeItem("ronda_user");
  storage.setItem("ronda_token", token);
  storage.setItem("ronda_user", JSON.stringify(user));
}

export function clearSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("ronda_token");
  localStorage.removeItem("ronda_user");
  sessionStorage.removeItem("ronda_token");
  sessionStorage.removeItem("ronda_user");
  document.cookie = "ronda_token=; path=/; max-age=0;";
}

export async function loginApi(
  email: string,
  password_raw: string,
  remember = true,
): Promise<AuthResponse> {
  const res = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim(), password: password_raw }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || "Gagal masuk. Periksa email dan kata sandi Anda.");
  }

  setSession(data.access_token, data.user, remember);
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
    return null;
  }
}
