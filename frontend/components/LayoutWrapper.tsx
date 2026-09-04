"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import Header from "@/components/Header";
import { verifyTokenApi, clearSession, UserProfile } from "@/lib/auth";
import { Loader2 } from "lucide-react";

export default function LayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLoginPage = pathname === "/login";

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    verifyTokenApi().then((authenticatedUser) => {
      if (!isMounted) return;

      if (authenticatedUser) {
        setUser(authenticatedUser);
        if (isLoginPage) {
          router.replace("/dashboard");
        } else {
          setLoading(false);
        }
      } else {
        setUser(null);
        if (!isLoginPage) {
          clearSession();
          router.replace("/login");
        } else {
          setLoading(false);
        }
      }
    });

    return () => {
      isMounted = false;
    };
  }, [pathname, isLoginPage, router]);

  if (isLoginPage) {
    if (loading) {
      return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center">
          <Loader2 className="animate-spin text-sky-600" size={24} />
        </div>
      );
    }
    return <main className="min-h-screen bg-slate-50">{children}</main>;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center gap-3">
        <Loader2 className="animate-spin text-sky-600" size={28} />
        <span className="text-xs font-semibold text-slate-500 font-mono">
          Memverifikasi Sesi Autentikasi...
        </span>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50 font-sans">
      <Sidebar />
      <div className="ml-56 flex-1 flex flex-col min-w-0 min-h-screen">
        <Header user={user} />
        <main className="p-5 md:p-6 flex-1">{children}</main>
      </div>
    </div>
  );
}
