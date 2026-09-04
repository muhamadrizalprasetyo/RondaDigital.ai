"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Send, User, Loader2, Trash2, Info, Sparkles } from "lucide-react";
import ReactMarkdown from "react-markdown";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface Message {
  role: "user" | "assistant";
  content: string;
  ts: string;
}

const WELCOME_MESSAGE: Message = {
  role: "assistant",
  content: `# Halo! Saya AI Assistant RondaDigital 👋

Saya adalah asisten AI yang terhubung secara real-time dengan data telemetry sensor **esp32-zone1**.

### Kemampuan Saya:
- 📊 **Analisis Tren**: Memantau fluktuasi suhu & gas metana.
- ⚠️ **Evaluasi Alert**: Menganalisis riwayat insiden dan ambang bahaya.
- 🔧 **Saran Pemeliharaan**: Memberikan rekomendasi tindakan preventif.

Silakan ajukan pertanyaan seputar kondisi zona industri Anda!`,
  ts: new Date().toISOString(),
};

const QUICK_PROMPTS = [
  "Apa tren sensor hari ini?",
  "Apakah ada anomali gas metana?",
  "Berikan ringkasan kondisi Zone 1",
  "Kapan insiden terakhir terjadi?",
];

export default function AIAssistantPage() {
  const [messages, setMessages]       = useState<Message[]>([WELCOME_MESSAGE]);
  const [input, setInput]             = useState("");
  const [loading, setLoading]         = useState(false);
  const bottomRef                     = useRef<HTMLDivElement>(null);
  const inputRef                      = useRef<HTMLTextAreaElement>(null);

  const buildHistory = (msgs: Message[]) =>
    msgs
      .filter((m) => m.role !== "assistant" || m.content !== WELCOME_MESSAGE.content)
      .map((m) => ({
        role:  m.role === "user" ? "user" : "model",
        parts: [{ text: m.content }],
      }));

  const sendMessage = async (text: string) => {
    if (!text.trim() || loading) return;
    const userMsg: Message = { role: "user", content: text.trim(), ts: new Date().toISOString() };
    const next = [...messages, userMsg];
    setMessages(next);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/ai/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message:      text.trim(),
          chat_history: buildHistory(next.slice(0, -1)),
        }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.response || "Maaf, tidak ada respons.", ts: new Date().toISOString() },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "❌ Koneksi ke AI gagal. Pastikan backend Python berjalan.", ts: new Date().toISOString() },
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
      sendMessage(input);
    }
  };

  return (
    <div className="flex flex-col" style={{ height: "calc(100vh - 6rem)" }}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs mb-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">AI Safety Assistant</h1>
          <p className="text-xs font-semibold text-slate-500 mt-1 flex items-center gap-1.5">
            <Sparkles size={14} className="text-sky-600" />
            Powered by Gemini 2.0 Flash with 24-Hour Telemetry Context
          </p>
        </div>
        <button
          className="btn-secondary-white text-xs py-1.5 px-3 self-start sm:self-auto"
          onClick={() => setMessages([WELCOME_MESSAGE])}
        >
          <Trash2 size={14} /> Clear Chat
        </button>
      </div>

      {/* Info notice */}
      <div className="flex items-center gap-2 mb-3 px-4 py-2.5 rounded-xl bg-sky-50 border border-sky-100 text-sky-800 text-xs font-medium">
        <Info size={15} className="text-sky-600 flex-shrink-0" />
        Sistem secara otomatis menyuntikkan ringkasan data sensor 24 jam terakhir ke dalam konteks AI pada setiap pertanyaan.
      </div>

      {/* Chat Messages Body */}
      <div className="ui-card flex-1 overflow-y-auto mb-3 space-y-4 p-5">
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex gap-3 max-w-[85%] ${msg.role === "user" ? "ml-auto flex-row-reverse" : ""}`}
          >
            {/* Avatar */}
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 shadow-xs ${
                msg.role === "user"
                  ? "bg-sky-600 text-white"
                  : "bg-slate-100 text-sky-700 border border-slate-200"
              }`}
            >
              {msg.role === "user" ? <User size={17} /> : <Bot size={17} />}
            </div>

            {/* Bubble */}
            <div
              className={`rounded-2xl p-4 shadow-xs text-sm ${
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
              <div
                className={`text-[10px] font-mono mt-2 text-right ${
                  msg.role === "user" ? "text-sky-100" : "text-slate-400"
                }`}
              >
                {new Date(msg.ts).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
              </div>
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 text-sky-700 flex items-center justify-center">
              <Bot size={17} />
            </div>
            <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-xs text-sm text-slate-500 flex items-center gap-2">
              <Loader2 size={16} className="animate-spin text-sky-600" />
              Menganalisis telemetry &amp; menyusun jawaban...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick Prompts */}
      <div className="flex gap-2 mb-3 overflow-x-auto pb-1">
        {QUICK_PROMPTS.map((p) => (
          <button
            key={p}
            className="btn-secondary-white text-xs py-1.5 px-3.5 whitespace-nowrap rounded-full bg-white hover:bg-sky-50 hover:text-sky-700 hover:border-sky-200"
            onClick={() => sendMessage(p)}
            disabled={loading}
          >
            {p}
          </button>
        ))}
      </div>

      {/* Input Form */}
      <div className="bg-white rounded-2xl border border-slate-300 shadow-md p-3 flex items-center gap-3">
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Tanyakan sesuatu tentang data sensor... (Enter untuk kirim)"
          rows={1}
          className="flex-1 resize-none text-sm text-slate-800 placeholder-slate-400 border-none outline-none font-medium px-2"
          disabled={loading}
        />
        <button
          className="btn-primary-blue py-2.5 px-4"
          onClick={() => sendMessage(input)}
          disabled={loading || !input.trim()}
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
        </button>
      </div>
    </div>
  );
}
