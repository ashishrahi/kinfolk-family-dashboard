"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Info, TriangleAlert, X, XCircle } from "lucide-react";
import { TOAST_EVENT } from "@/lib/toast-events";

const toastStyles = {
  success: { Icon: CheckCircle2, className: "border-emerald-200 text-emerald-950", role: "status" },
  error: { Icon: XCircle, className: "border-rose-200 text-rose-950", role: "alert" },
  warning: { Icon: TriangleAlert, className: "border-amber-200 text-amber-950", role: "status" },
  info: { Icon: Info, className: "border-sky-200 text-sky-950", role: "status" },
  information: { Icon: Info, className: "border-sky-200 text-sky-950", role: "status" },
};

export function Toaster() {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());
  const recentNotifications = useRef(new Map());
  const nextId = useRef(0);

  useEffect(() => {
    const activeTimers = timers.current;
    function showToast(event) {
      const { type = "info", title, description } = event.detail || {};
      const toastType = toastStyles[type] ? type : "info";
      const key = `${toastType}:${title}:${description || ""}`;
      const now = Date.now();
      if (now - (recentNotifications.current.get(key) || 0) < 800) return;
      recentNotifications.current.forEach((createdAt, notificationKey) => {
        if (now - createdAt > 10000) recentNotifications.current.delete(notificationKey);
      });
      recentNotifications.current.set(key, now);
      const id = ++nextId.current;
      setToasts((current) => [...current.slice(-3), { id, type: toastType, title, description }]);
      timers.current.set(id, window.setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
        timers.current.delete(id);
      }, 5000));
    }

    window.addEventListener(TOAST_EVENT, showToast);
    return () => {
      window.removeEventListener(TOAST_EVENT, showToast);
      activeTimers.forEach((timer) => window.clearTimeout(timer));
      activeTimers.clear();
    };
  }, []);

  function dismiss(id) {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[100] flex flex-col items-center gap-2 p-4 sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-[min(24rem,calc(100vw-2rem))] sm:items-stretch sm:p-0" aria-label="Notifications">
      {toasts.map((toast) => {
        const { Icon, className, role } = toastStyles[toast.type];
        return (
          <div key={toast.id} role={role} className={`pointer-events-auto flex w-full items-start gap-3 rounded-xl border bg-white p-4 shadow-lg ${className}`}>
            <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{toast.title}</p>
              {toast.description && <p className="mt-1 break-words text-sm opacity-80">{toast.description}</p>}
            </div>
            <button type="button" className="shrink-0 rounded-md p-1 opacity-65 hover:bg-black/5 hover:opacity-100" onClick={() => dismiss(toast.id)} aria-label="Dismiss notification">
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
