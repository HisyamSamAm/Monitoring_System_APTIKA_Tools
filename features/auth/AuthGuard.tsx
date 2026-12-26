"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/shared/lib/auth-context";
import { LoginScreen } from "./LoginScreen";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isCheckingSession, loginWithCredentials } = useAuth();

  if (isCheckingSession) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-canvas text-ink">
        <Loader2
          className="h-6 w-6 animate-spin text-brand motion-reduce:animate-none"
          aria-label="Memeriksa sesi login"
        />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginScreen onLogin={loginWithCredentials} />;
  }

  return <>{children}</>;
}
