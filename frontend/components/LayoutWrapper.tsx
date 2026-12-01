"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import Header from "@/components/Header";
import { PageTransition } from "@/components/MotionPrimitives";
import { verifyTokenApi, clearSession, UserProfile } from "@/lib/auth";
import { Loader2 } from "lucide-react";

export default function LayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLoginPage = pathname === "/login";

  const [authCheck, setAuthCheck] = useState<{
    pathname: string;
    user: UserProfile | null;
  }>({ pathname: "", user: null });
  const user = authCheck.pathname === pathname ? authCheck.user : null;
  const loading =
    authCheck.pathname !== pathname ||
    (isLoginPage ? Boolean(authCheck.user) : !authCheck.user);

  useEffect(() => {
    let isMounted = true;

    verifyTokenApi().then((authenticatedUser) => {
      if (!isMounted) return;

      setAuthCheck({ pathname, user: authenticatedUser });
      if (authenticatedUser) {
        if (isLoginPage) {
          router.replace("/dashboard");
        }
      } else {
        if (!isLoginPage) {
          clearSession();
          router.replace("/login");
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
    <div className="layout-wrapper">
      <Sidebar />
      <div className="app-shell-content">
        <Header user={user} />
        <main className="app-main">
          <div className="app-page">
            <PageTransition routeKey={pathname}>{children}</PageTransition>
          </div>
        </main>
      </div>
    </div>
  );
}
