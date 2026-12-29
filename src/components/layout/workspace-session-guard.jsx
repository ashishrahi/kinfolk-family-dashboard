"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { redirectToLogin } from "@/lib/auth-client";
import { notifyToast } from "@/lib/toast-events";

export function WorkspaceSessionGuard({ children }) {
  const [verificationError, setVerificationError] = useState(false);

  const verifySession = useCallback(async () => {
    setVerificationError(false);
    try {
      const response = await fetch("/api/auth/me", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (response.status === 401) {
        redirectToLogin();
        return;
      }
      if (response.ok || response.status === 403) {
        document.documentElement.style.visibility = "";
        return;
      }
      throw new Error("Unable to verify the current session.");
    } catch {
      document.documentElement.style.visibility = "";
      setVerificationError(true);
      notifyToast("error", "Session verification failed", "Your workspace is hidden until your session can be confirmed.");
    }
  }, []);

  useEffect(() => {
    function hideBeforePageCache(event) {
      if (event.persisted) document.documentElement.style.visibility = "hidden";
    }

    function verifyOnRestore(event) {
      if (event.persisted) void verifySession();
    }

    window.addEventListener("pagehide", hideBeforePageCache);
    window.addEventListener("pageshow", verifyOnRestore);
    return () => {
      window.removeEventListener("pagehide", hideBeforePageCache);
      window.removeEventListener("pageshow", verifyOnRestore);
    };
  }, [verifySession]);

  return (
    <>
      {children}
      {verificationError && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-white px-6 text-center" role="alert">
          <div className="max-w-sm">
            <p className="font-semibold">We couldn&apos;t verify your session.</p>
            <p className="mt-2 text-sm text-slate-600">Your workspace is hidden until your session can be confirmed.</p>
            <div className="mt-4 flex justify-center gap-4 text-sm">
              <button type="button" className="font-medium underline" onClick={() => void verifySession()}>Try again</button>
              <Link className="font-medium underline" href="/login">Sign in</Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
