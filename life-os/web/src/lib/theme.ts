import { useSyncExternalStore } from "react"

export type Theme = "light" | "dark"

const STORAGE_KEY = "life-os-theme"
const systemDark = window.matchMedia("(prefers-color-scheme: dark)")
const listeners = new Set<() => void>()

/** The person's own choice, or undefined while they follow the system. */
function savedTheme(): Theme | undefined {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved === "light" || saved === "dark" ? saved : undefined
  } catch {
    // Private windows can refuse storage; the page then follows the system.
    return undefined
  }
}

const currentTheme = (): Theme => savedTheme() ?? (systemDark.matches ? "dark" : "light")

function applyTheme() {
  document.documentElement.dataset.theme = currentTheme()
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Stamps the theme on <html> before the first paint and follows the system until a choice is saved. */
export function startTheme() {
  applyTheme()
  systemDark.addEventListener("change", applyTheme)
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Without storage the choice lasts for this visit only.
    document.documentElement.dataset.theme = theme
    for (const listener of listeners) listener()
    return
  }
  applyTheme()
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"))
}
