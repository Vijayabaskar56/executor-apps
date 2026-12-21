import { fileURLToPath } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { createReadStream, existsSync } from "node:fs"
import { join, normalize } from "node:path"
import { defineConfig, type Plugin } from "vite"

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

// Executor's hosted compiler runs out of memory on this UI's libraries, so the page is built
// here and shipped as static files: ui/index.html loads /assets/app.js from ui/public.
/**
 * `npx vite --mode fixtures` previews the page without Executor: the fixture backend reads saved
 * query results at /__fixtures. By default they are the invented demo in ./demo (also used for
 * the listing screenshots); `LIFE_OS_FIXTURES=<folder>` serves your own saved results instead.
 * Keep real results outside the repo: they are someone's health data.
 */
function fixtures(): Plugin {
  const folder = process.env.LIFE_OS_FIXTURES ?? here("./demo")
  return {
    name: "life-os-fixtures",
    configureServer(server) {
      server.middlewares.use("/__fixtures", (request, response, next) => {
        const name = normalize(decodeURIComponent((request.url ?? "").split("?")[0] ?? "")).replace(/^[/\\]+/, "")
        const file = name.includes("..") ? undefined : join(folder, name)
        if (file === undefined || !file.endsWith(".json") || !existsSync(file)) return next()
        response.setHeader("content-type", "application/json")
        createReadStream(file).pipe(response)
      })
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === "fixtures" ? [fixtures()] : [])],
  resolve: {
    alias: {
      "@backend": here(mode === "fixtures" ? "./src/lib/backend.fixture.ts" : "./src/lib/backend.live.ts"),
      "@": here("./src"),
    },
    // `apps` lives in the app's own node_modules; it must share this folder's React.
    dedupe: ["react", "react-dom"],
  },
  build: {
    outDir: here("../ui/public/assets"),
    emptyOutDir: true,
    assetsDir: "",
    cssCodeSplit: false,
    rollupOptions: {
      input: here("./src/main.tsx"),
      output: {
        entryFileNames: "app.js",
        chunkFileNames: "[name]-[hash].js",
        assetFileNames: (asset) => (asset.names.some((name) => name.endsWith(".css")) ? "app.css" : "[name]-[hash][extname]"),
      },
    },
  },
  // The built files are served from /assets on Executor; the local preview serves from the root.
  base: mode === "fixtures" ? "/" : "/assets/",
}))
