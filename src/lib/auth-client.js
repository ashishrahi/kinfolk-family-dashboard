let redirectingToLogin = false;

export function redirectToLogin() {
  if (typeof window === "undefined" || window.location.pathname === "/login" || redirectingToLogin) return;
  redirectingToLogin = true;
  window.localStorage.removeItem("family-dashboard-family");
  window.location.replace("/login");
}
