"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import { Send, User, Loader2, Trash2, Sparkles } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { apiFetch } from "@/lib/api";

interface Message {
  role: "user" | "assistant";
  content: string;
  ts?: string;
}

const WELCOME_MESSAGE: Message = {
  role: "assistant",
  content: "Tanyakan kondisi sensor, tren gas/suhu, atau langkah penanganan K3.",
};

const QUICK_PROMPTS = [
  "Bagaimana kondisi sensor 24 jam terakhir?",
  "Apakah ada tren kenaikan gas MQ-2?",
  "Apa langkah aman jika suhu atau gas mendekati batas waspada?",
];

function AIAssistantContent() {
  const searchParams = useSearchParams();
  const deviceParam = searchParams.get("device") || "";
  const tsParam = searchParams.get("ts") || "";

  const initialMessages = useMemo<Message[]>(() => {
    if (deviceParam && tsParam) {
      const formattedTs = new Date(tsParam).toLocaleString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
      return [
        {
          role: "assistant",
          content: `Konteks insiden dimuat untuk perangkat \`${deviceParam}\` pada **${formattedTs} WIB**. Tanyakan analisis atau langkah lanjutan yang ingin Anda periksa.`,
        },
      ];
    }
    return [WELCOME_MESSAGE];
  }, [deviceParam, tsParam]);

  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [input, setInput] = useState(() =>
    deviceParam && tsParam
      ? `Jelaskan analisis kondisi perangkat ${deviceParam} di sekitar waktu insiden ${tsParam} dan tindakan pencegahan selanjutnya.`
      : "",
  );
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const buildHistory = (msgs: Message[]) =>
    msgs
      .filter((m) => m.role !== "assistant" || m.ts !== undefined)
      .map((m) => ({
        role: m.role === "user" ? "user" : "model",
        parts: [{ text: m.content }],
      }));

  const sendMessage = async (text: string) => {
    if (!text.trim() || loading) return;
    const userMsg: Message = { role: "user", content: text.trim(), ts: new Date().toISOString() };
    const next = [...messages, userMsg];
    setMessages(next);
    setInput("");
    if (inputRef.current) {
      inputRef.current.style.height = "auto";
    }
    setLoading(true);

    try {
      const data = await apiFetch<{ response?: string }>("/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          message: text.trim(),
          device_id: deviceParam || undefined,
          chat_history: buildHistory(next.slice(0, -1)),
        }),
      });
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.response || "Maaf, tidak ada respons.", ts: new Date().toISOString() },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Koneksi gagal. Pastikan server berjalan.", ts: new Date().toISOString() },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = `${Math.min(e.target.scrollHeight, 128)}px`;
  };

  return (
    <div className="flex flex-col" style={{ height: "calc(100vh - var(--header-height) - (var(--main-pad) * 2))" }}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={loading}
              onClick={() => void sendMessage(prompt)}
              className="inline-flex items-center gap-1.5 py-1 text-xs font-medium text-slate-600 hover:text-sky-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Sparkles size={12} className="text-sky-500" />
              {prompt}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn-secondary-white shrink-0 text-xs py-1.5 px-1 self-start sm:self-auto"
          onClick={() => setMessages(initialMessages)}
        >
          <Trash2 size={14} /> Hapus percakapan
        </button>
      </div>

      {/* Chat Messages Body */}
      <div className="ui-card flex-1 overflow-y-auto mb-3 space-y-4 p-5">
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex gap-3 max-w-[85%] ${msg.role === "user" ? "ml-auto flex-row-reverse" : ""}`}
          >
            {/* Avatar */}
            {msg.role === "user" ? (
              <div className="w-9 h-9 flex items-center justify-center flex-shrink-0 text-sky-700">
                <User size={17} />
              </div>
            ) : (
              <Image
                src="/assistant-robot.jpg"
                alt="Robot demonstrasi untuk asisten"
                width={36}
                height={36}
                className="h-9 w-9 flex-shrink-0 object-cover object-top"
              />
            )}

            {/* Bubble */}
            <div
              className={`rounded-2xl p-4 shadow-xs text-sm break-words min-w-0 ${
                msg.role === "user"
                  ? "bg-sky-600 text-white"
                  : "bg-white border border-slate-200/90 text-slate-800"
              }`}
            >
              {msg.role === "assistant" ? (
                <div className="markdown-light">
                  <ReactMarkdown>{msg.content}</ReactMarkdown>
                </div>
              ) : (
                <p className="whitespace-pre-wrap font-medium">{msg.content}</p>
              )}
              {msg.ts && (
                <div
                  className={`text-[10px] font-mono mt-2 text-right ${
                    msg.role === "user" ? "text-sky-100" : "text-slate-400"
                  }`}
                >
                  {new Date(msg.ts).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex gap-3">
            <Image
              src="/assistant-robot.jpg"
              alt=""
              width={36}
              height={36}
              className="h-9 w-9 flex-shrink-0 object-cover object-top"
            />
            <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-xs text-sm text-slate-500 flex items-center gap-2">
              <Loader2 size={16} className="animate-spin text-sky-600" />
              Memproses...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input Form */}
      <div className="bg-white rounded-2xl border border-slate-300 shadow-md p-3 flex items-end gap-3">
        <textarea
          ref={inputRef}
          value={input}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder="Tulis pesan..."
          rows={1}
          className="flex-1 resize-none text-sm text-slate-800 placeholder-slate-400 border-none outline-none font-medium px-2 py-1 max-h-32"
          disabled={loading}
        />
        <button
          type="button"
          className="btn-primary-blue py-2.5 px-4 shrink-0"
          onClick={() => void sendMessage(input)}
          disabled={loading || !input.trim()}
          aria-label="Kirim pesan"
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
        </button>
      </div>
    </div>
  );
}

export default function AIAssistantPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center h-48">
          <Loader2 className="animate-spin text-sky-600" />
        </div>
      }
    >
      <AIAssistantContent />
    </Suspense>
  );
}
