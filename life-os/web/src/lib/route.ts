import { useSyncExternalStore } from "react"

// The page lives at one URL on Executor's host, so sections are hash routes: "#/health" opens
// Health, survives a reload and works with the browser's back button.

const subscribe = (listener: () => void) => {
  window.addEventListener("hashchange", listener)
  return () => window.removeEventListener("hashchange", listener)
}

const currentPath = () => window.location.hash.replace(/^#\/?/, "")

/** The section id in the URL, such as "health"; empty for Home. */
export function usePath() {
  return useSyncExternalStore(subscribe, currentPath)
}

export const hrefFor = (sectionId: string) => `#/${sectionId}`

export function goTo(sectionId: string) {
  window.location.hash = `/${sectionId}`
}

/** True while the URL has no hash at all, as when the app is first opened; a tap on Home sets "#/". */
export function useBareUrl() {
  return useSyncExternalStore(subscribe, () => window.location.hash === "")
}
