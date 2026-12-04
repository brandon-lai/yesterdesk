// Publishing read-only snapshots of a desk.
//
// It needs a database this site doesn't have yet. With no
// SNAPSHOT_DATABASE_URL, hasBackend() is false and every entry point refuses
// with 503 and says so plainly: it never pretends to publish. The "on" path
// loads its database driver and the snapshot rules only when it runs, so the
// refusal depends on nothing else.
//
// Limits on an anonymous public upload, all enforced here on the server:
//   size        1 MB as uploaded; 4 MB and 500 entries unpacked     413, 400
//   per client  5 publishes an hour, keyed by a salted daily hash of
//               the address. Raw addresses are never stored.         429
//   site-wide   100 new snapshots a day, and 250 MB stored in all   429, 507
//   takedown    DELETE with the publisher's token, or the admin token
//
// Switching it on is in the README, under "Publishing".
import { createHash, randomBytes, timingSafeEqual } from "node:crypto"

export const hasBackend = (): boolean => Boolean(process.env.SNAPSHOT_DATABASE_URL)

export const OFF_MESSAGE =
  "Publishing isn't switched on for this site yet, so no desk can be shared or opened from a link. Your own desks are unaffected: they live in your browser."

const NOT_FOUND = "No desk is shared at this address. The link may be mistyped, or its owner took the desk down."
const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

const whole = (v: string | undefined, fallback: number) => {
  const n = Number(v)
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : fallback
}

/** The server's own limits, each adjustable by an env var. */
export function limits() {
  return {
    perHour: whole(process.env.SNAPSHOT_PER_HOUR, 5),
    perDay: whole(process.env.SNAPSHOT_PER_DAY, 100),
    totalBytes: whole(process.env.SNAPSHOT_MAX_TOTAL_MB, 250) * 1024 * 1024,
  }
}

export function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  })
}

export function refuseOff(): Response {
  return json(503, { error: "publishing-off", message: OFF_MESSAGE }, { "retry-after": "86400" })
}

const notFound = () => json(404, { error: "not-found", message: NOT_FOUND })

/** The id from /api/snapshots/<id>, however the platform passes it. */
export function idFrom(request: Request): string | null {
  const m = /\/api\/snapshots\/([A-Za-z0-9_-]{4,64})\/?$/.exec(new URL(request.url).pathname)
  return m ? m[1] : null
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex")
const sameHex = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"))

let processSalt: string | undefined
const salt = () => process.env.SNAPSHOT_SALT || (processSalt ??= randomBytes(32).toString("hex"))

/**
 * Who is publishing, as a key that can't be turned back into an address. It
 * changes every day, so keys can't link one day's publishing to the next.
 */
export function clientKey(request: Request, now = new Date()): string {
  const h = request.headers
  const ip = (h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0] || "").trim() || "unknown"
  return sha256(`${salt()}|${now.toISOString().slice(0, 10)}|${ip}`)
}

/** The body, or null as soon as it passes `max` bytes. */
async function readCapped(request: Request, max: number): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array(0)
  const reader = request.body.getReader()
  const parts: Uint8Array[] = []
  let n = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    n += value.length
    if (n > max) {
      await reader.cancel().catch(() => {})
      return null
    }
    parts.push(value)
  }
  const out = new Uint8Array(n)
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

const inMinutes = (ms: number) => {
  const m = Math.max(1, Math.ceil(ms / 60_000))
  return m >= 90 ? `${Math.round(m / 60)} hours` : `${m} minute${m === 1 ? "" : "s"}`
}

/** A database that doesn't answer is a plain 503 too, never a bare 500. */
async function withStore(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn()
  } catch (e) {
    console.error("yesterdesk snapshots:", e)
    return json(503, { error: "store-down", message: "Publishing is switched on, but its storage didn't answer. Try again in a minute." }, { "retry-after": "60" })
  }
}

/** GET /api/snapshots: is publishing on, and what will it take? */
export async function status(): Promise<Response> {
  if (!hasBackend()) return refuseOff()
  const { SNAPSHOT_LIMITS } = await import("../src/fs/snapshot-format.js")
  return json(200, { enabled: true, maxBytes: SNAPSHOT_LIMITS.zipBytes, perHour: limits().perHour })
}

/** POST /api/snapshots: publish a snapshot (the .zip is the body). */
export async function publish(request: Request): Promise<Response> {
  if (!hasBackend()) return refuseOff()
  return withStore(async () => {
    const [{ SNAPSHOT_LIMITS, checkSnapshot }, { openStore }] = await Promise.all([import("../src/fs/snapshot-format.js"), import("./_store.js")])
    const max = SNAPSHOT_LIMITS.zipBytes
    const tooBig = () => json(413, { error: "too-big", message: `A shared desk can be at most ${Math.round(max / 1024)} KB, and this one is bigger.` })
    // Refused before reading where the size is declared, and while reading where it isn't.
    if (Number(request.headers.get("content-length")) > max) return tooBig()
    const bytes = await readCapped(request, max)
    if (!bytes) return tooBig()

    const store = await openStore()
    const l = limits()
    // Counted before the content is checked, so a stream of junk is limited too.
    const wait = await store.hit(`client:${clientKey(request)}`, l.perHour, HOUR)
    if (wait) {
      return json(429, { error: "slow-down", message: `One place can publish ${l.perHour} desks an hour. Try again in ${inMinutes(wait)}.` }, { "retry-after": String(Math.ceil(wait / 1000)) })
    }
    let snap
    try {
      snap = checkSnapshot(bytes)
    } catch (e) {
      if (e instanceof Error && e.name === "BackupError") return json(400, { error: "not-a-snapshot", message: e.message })
      throw e
    }
    if ((await store.totalBytes()) + bytes.length > l.totalBytes) {
      return json(507, { error: "full", message: "Yesterdesk's room for shared desks is full, so nothing more can be published for now." })
    }
    const siteWait = await store.hit("site", l.perDay, DAY)
    if (siteWait) {
      return json(429, { error: "site-busy", message: `Yesterdesk has published all the desks it takes in a day. Try again in ${inMinutes(siteWait)}.` }, { "retry-after": String(Math.ceil(siteWait / 1000)) })
    }
    const id = randomBytes(8).toString("base64url")
    const token = randomBytes(24).toString("base64url")
    await store.put({ id, era: snap.desk.era, size: bytes.length, tokenHash: sha256(token) }, bytes)
    return json(201, { id, url: `/s/${id}`, token, era: snap.desk.era })
  })
}

/** GET /api/snapshots/<id>: the snapshot's .zip. */
export async function fetchSnapshot(request: Request): Promise<Response> {
  if (!hasBackend()) return refuseOff()
  const id = idFrom(request)
  if (!id) return notFound()
  return withStore(async () => {
    const { openStore } = await import("./_store.js")
    const row = await (await openStore()).get(id)
    if (!row) return notFound()
    return new Response(row.zip as Uint8Array<ArrayBuffer>, {
      status: 200,
      headers: {
        "content-type": "application/zip",
        "content-disposition": `attachment; filename="yesterdesk-shared-${id}.zip"`,
        // Never cached, so a desk taken down is gone at once.
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "content-security-policy": "sandbox; default-src 'none'",
        "x-yesterdesk-era": row.era,
      },
    })
  })
}

/** DELETE /api/snapshots/<id>: take a snapshot down, with its token or the admin token. */
export async function takeDown(request: Request): Promise<Response> {
  if (!hasBackend()) return refuseOff()
  const id = idFrom(request)
  if (!id) return notFound()
  const token = /^Bearer\s+(\S+)\s*$/i.exec(request.headers.get("authorization") ?? "")?.[1]
  if (!token) {
    return json(401, { error: "no-token", message: "Taking a shared desk down needs the token it was published with." }, { "www-authenticate": 'Bearer realm="yesterdesk"' })
  }
  return withStore(async () => {
    const { openStore } = await import("./_store.js")
    const store = await openStore()
    const row = await store.meta(id)
    if (!row) return notFound()
    const given = sha256(token)
    const admin = process.env.SNAPSHOT_ADMIN_TOKEN ?? ""
    const ok = sameHex(given, row.tokenHash) || (admin.length >= 32 && sameHex(given, sha256(admin)))
    if (!ok) return json(403, { error: "wrong-token", message: "That token doesn't take this desk down." })
    await store.remove(id)
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } })
  })
}
