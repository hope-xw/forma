export function savedTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "dark";
  try {
    return localStorage.getItem("forma.ui-theme") === "light"
      ? "light"
      : "dark";
  } catch {
    return "dark";
  }
}
