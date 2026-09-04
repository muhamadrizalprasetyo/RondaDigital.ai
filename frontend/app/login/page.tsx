"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";

import { loginApi } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("operator@rondadigital.ai");
  const [password, setPassword] = useState("password123");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError("Email dan kata sandi harus diisi");
      return;
    }

    setError("");
    setLoading(true);

    try {
      await loginApi(email, password);
      router.replace("/dashboard");
    } catch (err: any) {
      setError(err.message || "Email atau kata sandi tidak valid.");
    } finally {
      setLoading(false);
    }
  };

  const setDemoAccount = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setError("");
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5">
        {/* Logo */}
        <div className="flex justify-center py-1">
          <div className="relative w-40 h-10">
            <Image
              src="/logopanjang.jpeg"
              alt="RondaDigital.ai Logo"
              fill
              className="object-contain"
              priority
            />
          </div>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs px-3 py-2 rounded-md">
            {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              required
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:ring-1 focus:ring-sky-600 outline-none transition-all"
            />
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-xs font-medium text-slate-700">
                Kata Sandi
              </label>
              <button
                type="button"
                className="text-xs text-sky-600 hover:underline"
                onClick={() => alert("Hubungi Administrator untuk me-reset kata sandi.")}
              >
                Lupa kata sandi?
              </button>
            </div>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Kata sandi"
                required
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 pr-9 text-sm text-slate-900 focus:border-sky-600 focus:ring-1 focus:ring-sky-600 outline-none transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="flex items-center">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                defaultChecked
                className="w-4 h-4 rounded text-sky-600 border-slate-300 focus:ring-sky-500"
              />
              <span className="text-xs text-slate-600">Ingat saya</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-sky-600 hover:bg-sky-700 text-white font-medium py-2 px-4 rounded-lg text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-70"
          >
            {loading ? <Loader2 className="animate-spin" size={16} /> : "Masuk"}
          </button>
        </form>

        {/* Demo Fast Fill Links */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>Isi otomatis:</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDemoAccount("operator@rondadigital.ai", "password123")}
              className="text-sky-600 hover:underline font-medium"
            >
              Operator
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => setDemoAccount("admin@rondadigital.ai", "admin123")}
              className="text-sky-600 hover:underline font-medium"
            >
              Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
