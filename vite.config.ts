import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs"
import path from "node:path"
import type { IncomingMessage, ServerResponse } from "node:http"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin, type ViteDevServer } from "vite"
import type { OutputBundle, OutputChunk } from "rolldown"

const root = import.meta.dirname

interface EraInfo {
  id: string
  route: string
  name: string
  year: string
  blurb: string
}

/** Each era's manifest, read as text (the build runs before any of it is bundled). */
function eras(): EraInfo[] {
  const dir = path.join(root, "src/packs")
  return readdirSync(dir).flatMap((id) => {
    const file = path.join(dir, id, "manifest.ts")
    if (!existsSync(file)) return []
    const src = readFileSync(file, "utf8")
    const field = (k: string) => new RegExp(`\\b${k}:\\s*["'\`]([^"'\`]+)["'\`]`).exec(src)?.[1] ?? ""
    const year = /\byear:\s*(\d{4})/.exec(src)?.[1] ?? ""
    return [{ id, route: field("route"), name: field("name"), year, blurb: field("blurb") }]
  })
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")

/**
 * The static host serves a real page for every era route (with its own title
 * and description, and its pack's code preloaded so a direct visit opens
 * quickly) and a 404.html for everything else, so a missing path answers 404
 * rather than the app with 200.
 */
function sitePages(): Plugin {
  return {
    name: "yesterdesk:site-pages",
    apply: "build",
    enforce: "post",
    writeBundle(opts, bundle: OutputBundle) {
      const out = opts.dir ?? path.join(root, "dist")
      const html = readFileSync(path.join(out, "index.html"), "utf8")
      const chunks = Object.values(bundle).filter((c): c is OutputChunk => c.type === "chunk")
      const byFile = new Map(chunks.map((c) => [c.fileName, c]))
      const preloads = (entries: string[]) => {
        const js = new Set<string>()
        const css = new Set<string>()
        const visit = (c: OutputChunk | undefined) => {
          if (!c || js.has(c.fileName)) return
          js.add(c.fileName)
          for (const f of (c as OutputChunk & { viteMetadata?: { importedCss: Set<string> } }).viteMetadata?.importedCss ?? []) css.add(f)
          for (const i of c.imports) visit(byFile.get(i))
        }
        for (const e of entries) visit(chunks.find((c) => c.facadeModuleId?.endsWith(e)))
        return [...[...css].map((f) => `<link rel="stylesheet" crossorigin href="/${f}">`), ...[...js].filter((f) => !html.includes(f)).map((f) => `<link rel="modulepreload" crossorigin href="/${f}">`)].join("\n    ")
      }
      const page = (title: string, description: string, url: string, extra: string) =>
        html
          .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
          .replace(/(<meta name="description" content=")[^"]*"/, `$1${esc(description)}"`)
          .replace(/(<meta property="og:title" content=")[^"]*"/, `$1${esc(title)}"`)
          .replace(/(<meta name="twitter:title" content=")[^"]*"/, `$1${esc(title)}"`)
          .replace(/(<meta property="og:url" content=")[^"]*"/, `$1${esc(url)}"`)
          .replace("</head>", `    ${extra}\n  </head>`)
      for (const e of eras()) {
        if (!e.route.startsWith("/")) continue
        const desc = `${e.name} (${e.year}), rebuilt in your browser as a desk of your own. ${e.blurb}`
        const extra = preloads(["/src/shell/EraPage.tsx", `/src/packs/${e.id}/index.tsx`])
        writeFileSync(path.join(out, `${e.route.slice(1)}.html`), page(`${e.name} · Yesterdesk`, desc, `https://yesterdesk.vercel.app${e.route}`, extra))
      }
      writeFileSync(path.join(out, "404.html"), page("Not found · Yesterdesk", "There's nothing at this address. Every era is on the timeline.", "https://yesterdesk.vercel.app/", '<meta name="robots" content="noindex">'))
    },
  }
}

/** In dev, /api/* runs the same handlers the host deploys (Web Request in, Response out). */
function devApi(): Plugin {
  const routes: [RegExp, string][] = [
    [/^\/api\/snapshots\/?$/, "/api/snapshots/index.ts"],
    [/^\/api\/snapshots\/[^/]+\/?$/, "/api/snapshots/[id].ts"],
  ]
  const handle = async (server: ViteDevServer, req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = new URL(req.url ?? "/", "http://localhost")
    const hit = routes.find(([re]) => re.test(url.pathname))
    if (!hit) return next()
    const mod = (await server.ssrLoadModule(hit[1])) as Record<string, ((r: Request) => Promise<Response>) | undefined>
    const fn = mod[req.method ?? "GET"]
    if (!fn) {
      res.statusCode = 405
      return res.end()
    }
    const chunks: Buffer[] = []
    for await (const c of req) chunks.push(c as Buffer)
    const body = chunks.length ? Buffer.concat(chunks) : undefined
    const headers = new Headers()
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v)
    const r = await fn(new Request(new URL(req.url ?? "/", `http://${req.headers.host}`), { method: req.method, headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : body }))
    res.statusCode = r.status
    r.headers.forEach((v, k) => res.setHeader(k, v))
    res.end(Buffer.from(await r.arrayBuffer()))
  }
  return {
    name: "yesterdesk:dev-api",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => void handle(server, req, res, next).catch(next))
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), sitePages(), devApi()],
  resolve: {
    alias: { "@": path.resolve(root, "./src") },
  },
  build: {
    target: "es2022",
  },
})
