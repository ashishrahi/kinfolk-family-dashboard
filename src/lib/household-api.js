import { redirectToLogin } from "@/lib/auth-client";
import { notifyToast } from "@/lib/toast-events";

function serialize(value) {
  if (value instanceof Date) return value.toISOString();
  return value;
}

export async function householdRequest(path, { familyId, method = "GET", body, query = {}, signal } = {}) {
  const params = new URLSearchParams({ ...(familyId ? { familyId } : {}), ...query });
  let unauthorized = false;
  try {
    const response = await fetch(`${path}${params.size ? `?${params}` : ""}`, {
      method,
      credentials: "same-origin",
      signal,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body, (_key, value) => serialize(value)) : undefined,
    });
    if (response.status === 401) {
      unauthorized = true;
      redirectToLogin();
    }
    const result = await response.json();
    if (!response.ok || !result.success) {
      const details = result.errors?.map((item) => item.path ? `${item.path}: ${item.message}` : item.message).join("; ");
      throw new Error([result.message, details].filter(Boolean).join(" — ") || `Request failed with status ${response.status}.`);
    }
    return result;
  } catch (error) {
    if (error.name !== "AbortError") {
      notifyToast("error", unauthorized ? "Session expired" : "Request failed", unauthorized ? "Please sign in again." : error.message || "Household request failed.");
    }
    throw error;
  }
}

export async function fetchProjectAssignments(familyId, projectId, signal) {
  const result = await householdRequest("/api/household/assignments", {
    familyId,
    query: { projectId, limit: "100", status: "ACTIVE" },
    signal,
  });
  return result.data;
}

export function idOf(value) {
  return String(value?._id || value?.id || value || "");
}

export function dateInputValue(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}
