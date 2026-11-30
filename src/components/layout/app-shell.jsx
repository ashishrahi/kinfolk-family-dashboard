"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";
import { FamilyProvider } from "@/components/layout/family-context";

export function AppShell({ children }) {
  const [collapsed, setCollapsed] = useState(false);
  const [preferenceLoaded, setPreferenceLoaded] = useState(false);

  useEffect(() => {
    setCollapsed(window.localStorage.getItem("family-dashboard-sidebar-collapsed") === "true");
    setPreferenceLoaded(true);
  }, []);

  useEffect(() => {
    if (preferenceLoaded) {
      window.localStorage.setItem("family-dashboard-sidebar-collapsed", String(collapsed));
    }
  }, [collapsed, preferenceLoaded]);

  return (
    <FamilyProvider>
      <div className="min-h-screen">
        <aside
          id="desktop-sidebar"
          className={`fixed inset-y-0 left-0 z-40 hidden overflow-hidden transition-[width] duration-200 motion-reduce:transition-none lg:block ${collapsed ? "w-[76px]" : "w-[252px]"}`}
        >
          <Sidebar collapsed={collapsed} />
        </aside>
        <div className={`min-h-screen transition-[padding] duration-200 motion-reduce:transition-none ${collapsed ? "lg:pl-[76px]" : "lg:pl-[252px]"}`}>
          <Header
            sidebarCollapsed={collapsed}
            onToggleSidebar={() => setCollapsed((value) => !value)}
          />
          <main className="mx-auto w-full max-w-[1540px] px-4 pb-10 pt-7 sm:px-6 lg:px-8 lg:pt-8">
            {children}
          </main>
        </div>
      </div>
    </FamilyProvider>
  );
}
