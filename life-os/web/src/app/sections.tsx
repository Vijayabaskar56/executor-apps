import { HeartPulse, House, type LucideIcon, SlidersHorizontal, Target } from "lucide-react"
import type { ComponentType } from "react"
import { Health } from "@/pages/health.tsx"
import { Home } from "@/pages/home.tsx"
import { Life } from "@/pages/life.tsx"
import { Settings } from "@/pages/settings.tsx"

export interface Section {
  /** The hash route: "" is Home, "health" is #/health. */
  id: string
  label: string
  icon: LucideIcon
  page: ComponentType
  /** Shown before Settings are saved. Other sections wait for a task app and a goals list. */
  worksBeforeSetup?: boolean
  /** The first-run panel's sentence for this section, saying what it will show once set up. */
  promise: string
}

export const SETTINGS_ID = "settings"

/**
 * The sections in the sidebar and the phone's tab bar, in order. To add one, write its page and
 * add a line here; the phone's bar holds five before it needs a "More" tab.
 */
export const sections: readonly Section[] = [
  { id: "", label: "Home", icon: House, page: Home, promise: "Today's habits, this week's steps and tasks, and every goal's next step." },
  { id: "life", label: "Life", icon: Target, page: Life, promise: "Your goals with their steps and progress, and each habit's streaks over 16 weeks." },
  { id: "health", label: "Health", icon: HeartPulse, page: Health, promise: "Steps, sleep, training and weight from your phone, over three months or a year." },
  { id: SETTINGS_ID, label: "Settings", icon: SlidersHorizontal, page: Settings, worksBeforeSetup: true, promise: "" },
]

/** The section for a route; an unknown route shows Home. */
export const sectionFor = (path: string) => sections.find((section) => section.id === path) ?? sections[0]
