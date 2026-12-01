import { getToken } from "@/lib/auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_URL}${path}`, { ...options, headers });
  const body = await response.text();
  let payload: unknown;

  if (body) {
    try {
      payload = JSON.parse(body);
    } catch {
      throw new Error("Respons server tidak valid.");
    }
  }

  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "detail" in payload
        ? String(payload.detail)
        : `Permintaan gagal (${response.status}).`;
    throw new Error(message);
  }

  return payload as T;
}

export async function apiStream<T>(
  path: string,
  onMessage: (message: T) => void,
  onOpen: () => void,
  signal: AbortSignal,
): Promise<void> {
  const headers = new Headers({ Accept: "text/event-stream" });
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${API_URL}${path}`, {
    headers,
    signal,
    cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.text();
    let detail = `Permintaan gagal (${response.status}).`;
    if (body) {
      try {
        const payload: unknown = JSON.parse(body);
        if (typeof payload === "object" && payload !== null && "detail" in payload) {
          detail = String(payload.detail);
        }
      } catch {
        throw new Error("Respons server tidak valid.");
      }
    }
    throw new Error(detail);
  }
  if (!response.body) throw new Error("Server tidak menyediakan stream.");

  onOpen();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");

    let boundary = buffer.indexOf("\n\n");
    while (boundary >= 0) {
      const event = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const data = event
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n");
      if (data) onMessage(JSON.parse(data) as T);
      boundary = buffer.indexOf("\n\n");
    }
  }
}
