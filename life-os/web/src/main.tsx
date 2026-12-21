import "@fontsource-variable/geist"
import { MotionConfig } from "motion/react"
import { Tooltip } from "radix-ui"
import { createRoot } from "react-dom/client"
import { Toaster } from "sonner"
import { Shell } from "./app/shell.tsx"
import { DataProvider } from "./lib/data.tsx"
import { startTheme, useTheme } from "./lib/theme.ts"
import "./style.css"

startTheme()

function App() {
  const theme = useTheme()
  return (
    // "user" turns motion's movement off for people who ask their system for less of it.
    <MotionConfig reducedMotion="user">
      <Tooltip.Provider delayDuration={400} skipDelayDuration={200}>
        <DataProvider>
          <Shell />
        </DataProvider>
        <Toaster
          theme={theme}
          position="bottom-center"
          offset={{ bottom: 24 }}
          mobileOffset={{ bottom: 76 }}
          toastOptions={{
            style: {
              background: "var(--surface)",
              color: "var(--ink)",
              border: "1px solid var(--line)",
              borderRadius: "12px",
              boxShadow: "var(--shadow-pop)",
              fontFamily: "var(--font-sans)",
            },
          }}
        />
      </Tooltip.Provider>
    </MotionConfig>
  )
}

const root = document.getElementById("root")
if (root === null) throw new Error("Missing app root")
createRoot(root).render(<App />)
