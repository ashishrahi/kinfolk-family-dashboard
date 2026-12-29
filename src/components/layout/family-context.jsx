"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { redirectToLogin } from "@/lib/auth-client";
import { notifyToast } from "@/lib/toast-events";

const FamilyContext = createContext({
  families: [],
  family: null,
  user: null,
  loading: true,
  error: null,
  setFamilyId: () => {},
  refresh: async () => {},
});

async function fetchCurrentUser(signal) {
  const response = await fetch("/api/auth/me", { credentials: "same-origin", signal, cache: "no-store" });
  if (response.status === 401) redirectToLogin();
  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(result.message || "Unable to load your family.");
  }
  return result.data;
}

export function FamilyProvider({ children }) {
  const [families, setFamilies] = useState([]);
  const [user, setUser] = useState(null);
  const [familyId, setFamilyId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15000);
    setLoading(true);
    setError(null);
    fetchCurrentUser(controller.signal)
      .then(({ user: currentUser, families: userFamilies }) => {
        setUser(currentUser);
        setFamilies(userFamilies);
        const savedFamilyId = window.localStorage.getItem("family-dashboard-family");
        const selectedFamily = userFamilies.find((item) => item.id === savedFamilyId) || userFamilies[0] || null;
        setFamilyId(selectedFamily?.id || null);
      })
      .catch((requestError) => {
        if (requestError.name !== "AbortError") {
          setUser(null);
          setFamilies([]);
          setFamilyId(null);
          setError(requestError.message);
          notifyToast("error", "Unable to load your family", requestError.message);
        } else if (timedOut) {
          setUser(null);
          setFamilies([]);
          setFamilyId(null);
          setError("Loading your family timed out. Check your connection and try again.");
        }
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        if (!controller.signal.aborted) setLoading(false);
        else if (timedOut) setLoading(false);
      });
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [refreshVersion]);

  useEffect(() => {
    if (familyId) window.localStorage.setItem("family-dashboard-family", familyId);
  }, [familyId]);

  const family = families.find((item) => item.id === familyId) || null;
  const refresh = async () => setRefreshVersion((version) => version + 1);

  return (
    <FamilyContext.Provider value={{ families, family, user, loading, error, setFamilyId, refresh }}>
      {children}
    </FamilyContext.Provider>
  );
}

export function useFamily() {
  return useContext(FamilyContext);
}
