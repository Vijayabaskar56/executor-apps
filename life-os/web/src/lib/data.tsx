import { createContext, type ReactNode, use } from "react"
import { type Queries, useQueries } from "@backend"

const QueriesContext = createContext<Queries | undefined>(undefined)

/** Opens the page's queries once and keeps them open while the user moves between sections. */
export function DataProvider({ children }: { children: ReactNode }) {
  return <QueriesContext value={useQueries()}>{children}</QueriesContext>
}

function useData() {
  const queries = use(QueriesContext)
  if (queries === undefined) throw new Error("useData needs a DataProvider above it")
  return queries
}

/** What is linked and chosen; `ready` is false until a task app and a goals list are saved. */
export const useSetup = () => useData().setup

/** This week, this month, habits and goals, from the task app. */
export const usePlan = () => useData().plan

/** This week's and month's health totals, and steps and sleep for each day this week. */
export const useVitals = () => useData().vitals

/** A year of daily health, weekly training, workouts and weights. */
export const useHealth = () => useData().health
