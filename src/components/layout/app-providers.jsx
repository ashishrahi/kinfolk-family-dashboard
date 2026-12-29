"use client";

import { Toaster } from "@/components/ui/toaster";

export function AppProviders({ children }) {
  return (
    <>
      {children}
      <Toaster />
    </>
  );
}
