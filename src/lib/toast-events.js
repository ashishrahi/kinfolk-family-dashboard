export const TOAST_EVENT = "kinfolk:toast";

export function notifyToast(type, title, description) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, {
    detail: { type, title, description },
  }));
}
