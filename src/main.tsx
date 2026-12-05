import { StrictMode, lazy, Suspense } from "react"
import { createRoot } from "react-dom/client"
import "./index.css"
import App from "./App.tsx"
import { Crash } from "./shell/Crash.tsx"
import { watchForUpdates } from "./lib/stale"

watchForUpdates()

const Spike = import.meta.env.DEV ? lazy(() => import("./dev/Spike.tsx")) : null

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {Spike && location.pathname === "/__spike" ? (
      <Suspense>
        <Spike />
      </Suspense>
    ) : (
      <Crash>
        <App />
      </Crash>
    )}
  </StrictMode>,
)
