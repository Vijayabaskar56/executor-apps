import { refreshPlan } from "@backend"
import { ArrowRight, Moon, PanelLeft, RefreshCw, Sun } from "lucide-react"
import { motion } from "motion/react"
import { type ReactNode, useState } from "react"
import { Button, ButtonLink } from "@/components/ui/button.tsx"
import { EmptyState, ErrorState } from "@/components/ui/empty-state.tsx"
import { Hint } from "@/components/ui/hint.tsx"
import { Skeleton } from "@/components/ui/layout.tsx"
import { cn } from "@/lib/cn.ts"
import { usePlan, useSetup } from "@/lib/data.tsx"
import { taskAppName } from "@/lib/format.ts"
import { Icon } from "@/lib/icons.tsx"
import { hrefFor, useBareUrl, usePath } from "@/lib/route.ts"
import { setTheme, useTheme } from "@/lib/theme.ts"
import { type Section, SETTINGS_ID, sectionFor, sections } from "./sections.tsx"

const COLLAPSED_KEY = "life-os-sidebar-collapsed"

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1"
  } catch {
    // Storage can be blocked; the sidebar then opens wide on every visit.
    return false
  }
}

function saveCollapsed(collapsed: boolean) {
  try {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0")
  } catch {
    // Not remembered, which only costs one click next time.
  }
}

/** A label that fades out as the sidebar narrows, and takes no clicks or focus once hidden. */
function SidebarLabel({ collapsed, children }: { collapsed: boolean; children: ReactNode }) {
  return (
    <span className={cn("truncate transition-opacity duration-150", collapsed && "pointer-events-none opacity-0")} aria-hidden={collapsed}>
      {children}
    </span>
  )
}

function SidebarLink({ section, active, collapsed }: { section: Section; active: boolean; collapsed: boolean }) {
  const link = (
    <a
      href={hrefFor(section.id)}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? section.label : undefined}
      className={cn(
        "relative flex h-9 items-center gap-2.5 rounded-control px-[10px] text-sm font-medium transition-colors duration-150",
        active ? "text-ink" : "text-ink-2 hover:bg-inset hover:text-ink",
      )}
    >
      {active && (
        <motion.span
          layoutId="sidebar-active"
          className="absolute inset-0 rounded-control bg-inset"
          transition={{ type: "spring", duration: 0.3, bounce: 0.15 }}
        />
      )}
      <Icon icon={section.icon} size={18} className="relative shrink-0" />
      <span className="relative min-w-0">
        <SidebarLabel collapsed={collapsed}>{section.label}</SidebarLabel>
      </span>
    </a>
  )
  return collapsed ? <Hint label={section.label} side="right">{link}</Hint> : link
}

function ThemeButton({ collapsed }: { collapsed: boolean }) {
  const theme = useTheme()
  const next = theme === "dark" ? "light" : "dark"
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={`Switch to ${next} theme`}
      className="flex h-9 w-full items-center gap-2.5 rounded-control px-[10px] text-sm font-medium text-ink-2 transition-colors duration-150 hover:bg-inset hover:text-ink"
    >
      <Icon icon={theme === "dark" ? Sun : Moon} size={18} className="shrink-0" />
      <SidebarLabel collapsed={collapsed}>{theme === "dark" ? "Light theme" : "Dark theme"}</SidebarLabel>
    </button>
  )
}

function Sidebar({ path, collapsed, onToggle }: { path: string; collapsed: boolean; onToggle: () => void }) {
  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-30 hidden flex-col overflow-hidden border-r border-line bg-page px-2.5 pt-3 pb-3 transition-[width] duration-200 ease-out-quart md:flex",
        collapsed ? "w-[60px]" : "w-[224px]",
      )}
    >
      <div className="mb-3 flex h-9 items-center justify-between pl-[10px]">
        <span className={cn("text-[15px] font-semibold tracking-tight text-ink transition-opacity duration-150", collapsed && "opacity-0")} aria-hidden={collapsed}>
          Personal OS
        </span>
        <Hint label={collapsed ? "Open sidebar" : "Close sidebar"} side="right">
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggle}
            aria-label={collapsed ? "Open sidebar" : "Close sidebar"}
            aria-expanded={!collapsed}
            className={cn("absolute top-3.5 transition-[left] duration-200 ease-out-quart", collapsed ? "left-[14px]" : "left-[180px]")}
          >
            <Icon icon={PanelLeft} size={18} />
          </Button>
        </Hint>
      </div>
      <nav aria-label="Sections" className="flex flex-col gap-0.5">
        {sections.map((section) => (
          <SidebarLink key={section.id} section={section} active={section.id === path} collapsed={collapsed} />
        ))}
      </nav>
      <div className="mt-auto">
        <ThemeButton collapsed={collapsed} />
      </div>
    </aside>
  )
}

/** The phone's sections, along the bottom edge where a thumb reaches. */
function TabBar({ path }: { path: string }) {
  return (
    <nav
      aria-label="Sections"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-page/90 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden"
    >
      {sections.map((section) => {
        const active = section.id === path
        return (
          <a
            key={section.id}
            href={hrefFor(section.id)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors duration-150 select-none",
              active ? "text-ink" : "text-ink-3",
            )}
          >
            <span className="relative grid h-7 w-12 place-items-center">
              {active && (
                <motion.span
                  layoutId="tab-active"
                  className="absolute inset-0 rounded-full bg-inset"
                  transition={{ type: "spring", duration: 0.3, bounce: 0.15 }}
                />
              )}
              <Icon icon={section.icon} size={20} className="relative" />
            </span>
            {section.label}
          </a>
        )
      })}
    </nav>
  )
}

interface PageHeaderProps {
  title: string
  /** One line under the title: the date, the period, or when the data last arrived. */
  subtitle?: ReactNode
  /** Controls on the right, such as a range switch or a log button. */
  actions?: ReactNode
}

/** The top of every page. */
export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      {/* The title gives way first, so one or two controls stay beside it on a phone. */}
      <div className="min-w-0 flex-1 basis-56">
        <h1 className="text-[26px] leading-8 font-semibold tracking-tight text-ink">{title}</h1>
        {subtitle !== undefined && <p className="mt-1 text-sm text-ink-2">{subtitle}</p>}
      </div>
      {actions !== undefined && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  )
}

/** Reads the task app again; the icon turns while the read is on its way. */
export function RefreshButton() {
  const { data: plan, pending } = usePlan()
  const label = `Read ${taskAppName(plan?.taskApp)} again`
  return (
    <Hint label={label}>
      <Button variant="outline" size="icon" onClick={refreshPlan} aria-label={label}>
        <Icon icon={RefreshCw} className={cn(pending && "animate-spin")} />
      </Button>
    </Hint>
  )
}

/** What a section shows before Settings are saved: what it will hold, and the way to Settings. */
function FirstRun({ section }: { section: Section }) {
  return (
    <>
      <PageHeader title={section.label} />
      <EmptyState
        icon={section.icon}
        title="Set up Personal OS first"
        size="page"
        action={
          <ButtonLink href={hrefFor(SETTINGS_ID)} variant="primary" size="lg">
            Open Settings
            <Icon icon={ArrowRight} size={15} />
          </ButtonLink>
        }
      >
        {section.promise} Connect a task app and choose your goals list to fill it in.
      </EmptyState>
    </>
  )
}

/** Holds the page's shape while the setup loads, so Home never flashes before Settings. */
function ShellSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Skeleton className="mb-2 h-8 w-64" />
      <Skeleton className="mb-6 h-5 w-80 max-w-full" />
      <Skeleton className="h-64 rounded-panel" />
    </div>
  )
}

/**
 * The page for a route. Until Settings are saved the app opens on Settings, and the other
 * sections explain what they will show instead of failing.
 */
function Content({ path }: { path: string }) {
  const setup = useSetup()
  if (setup.data === undefined) {
    if (setup.error === undefined) return <ShellSkeleton />
    return <ErrorState what="your setup" message={setup.error} onRetry={() => window.location.reload()} />
  }
  const section = sectionFor(path)
  if (!setup.data.ready && section.worksBeforeSetup !== true) return <FirstRun section={section} />
  const Page = section.page
  return <Page />
}

/** The frame around every page: the sidebar on a wide screen, the tab bar on a phone. */
export function Shell() {
  const route = sectionFor(usePath()).id
  const setup = useSetup().data
  const bare = useBareUrl()
  // Before setup, the app opens on Settings. Only the bare URL does: a tap on Home ("#/") still
  // shows Home's first-run panel.
  const path = setup?.ready === false && bare ? SETTINGS_ID : route
  const [collapsed, setCollapsed] = useState(readCollapsed)

  function toggleSidebar() {
    saveCollapsed(!collapsed)
    setCollapsed(!collapsed)
  }

  return (
    <>
      <Sidebar path={path} collapsed={collapsed} onToggle={toggleSidebar} />
      {/* The page's left edge moves in one step while the sidebar slides over it: one layout, not one per frame. */}
      <main className={cn("min-h-dvh pb-24 md:pb-10", collapsed ? "md:pl-[60px]" : "md:pl-[224px]")}>
        {/* A new section fades up from half opacity, so there is never a blank frame between two. */}
        <motion.div
          key={path}
          initial={{ opacity: 0.5, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.25, 1, 0.5, 1] }}
          className="mx-auto w-full max-w-[1120px] px-4 pt-6 sm:px-6 md:px-8 md:pt-8"
        >
          <Content path={path} />
        </motion.div>
      </main>
      <TabBar path={path} />
    </>
  )
}
