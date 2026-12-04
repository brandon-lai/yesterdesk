// Publishing, end to end on the server: the real handlers against a real
// Postgres (a throwaway local database, yd_test). Skipped when no Postgres
// answers; `createdb` needs nothing more than a local server.
import { strToU8 } from "fflate"
import postgres from "postgres"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { fetchSnapshot, OFF_MESSAGE, publish, status, takeDown } from "../../api/_snapshots.js"
import { openStore } from "../../api/_store.js"
import type { DeskState } from "../../src/engine/data-types.js"
import { packBackup, type BackupContent } from "../../src/fs/backup-format.js"
import { SNAPSHOT_LIMITS } from "../../src/fs/snapshot-format.js"

const SERVER = process.env.YD_TEST_PG ?? "postgres://localhost:5432"
const URL_ = `${SERVER}/yd_test`

const up = await (async () => {
  const admin = postgres(`${SERVER}/postgres`, { connect_timeout: 2, onnotice: () => {} })
  try {
    const [{ n }] = await admin`select count(*)::int as n from pg_database where datname = 'yd_test'`
    if (!n) await admin.unsafe("create database yd_test")
    return true
  } catch {
    return false
  } finally {
    await admin.end({ timeout: 1 }).catch(() => {})
  }
})()

const BASE = "https://yesterdesk.test/api/snapshots"
const blankDesk = (era: string, wallpaper: { id: string }): DeskState => ({
  v: 1,
  id: `desk-${era}`,
  era,
  createdAt: 0,
  savedAt: 0,
  windows: [],
  focusedId: null,
  zTop: 0,
  icons: {},
  wallpaper,
  settings: { sound: true, effects: "auto", skipBoot: false },
  scores: {},
  boots: 1,
})
const snapshot = (text = "Written in 1984."): Uint8Array => {
  const c: BackupContent = {
    desks: [{ ...blankDesk("system1", { id: "grey" }), icons: { "/Desktop/Note": { x: 8, y: 30 } } }],
    archived: [],
    trashOrigins: {},
    folders: [],
    files: [{ path: "/Desktop/Note", bytes: strToU8(text) }],
  }
  return packBackup(c)
}
const post = (body: Uint8Array, ip = "198.51.100.1", headers: Record<string, string> = {}) =>
  publish(new Request(BASE, { method: "POST", body: body as Uint8Array<ArrayBuffer>, headers: { "content-type": "application/zip", ...(ip ? { "x-real-ip": ip } : {}), ...headers } }))
const get = (id: string) => fetchSnapshot(new Request(`${BASE}/${id}`))
const del = (id: string, token?: string) =>
  takeDown(new Request(`${BASE}/${id}`, { method: "DELETE", headers: token ? { authorization: `Bearer ${token}` } : {} }))
const ENV = ["SNAPSHOT_DATABASE_URL", "SNAPSHOT_PER_HOUR", "SNAPSHOT_PER_DAY", "SNAPSHOT_MAX_TOTAL_MB", "SNAPSHOT_ADMIN_TOKEN", "SNAPSHOT_SALT"]

describe("publishing switched off", () => {
  beforeEach(() => ENV.forEach((k) => delete process.env[k]))

  it("refuses at every entry point with 503 and says so, touching no database", async () => {
    const answers = await Promise.all([status(), post(snapshot()), get("abcdefgh"), del("abcdefgh", "x")])
    for (const r of answers) {
      expect(r.status).toBe(503)
      expect(r.headers.get("retry-after")).toBe("86400")
      expect(await r.json()).toEqual({ error: "publishing-off", message: OFF_MESSAGE })
    }
  })
})

describe.runIf(up)("publishing against Postgres", () => {
  let sql: postgres.Sql
  beforeAll(async () => {
    sql = postgres(URL_, { onnotice: () => {} })
    await sql`drop schema if exists yesterdesk cascade`
  })
  beforeEach(async () => {
    ENV.forEach((k) => delete process.env[k])
    process.env.SNAPSHOT_DATABASE_URL = URL_
    // Every test starts with no counted publishes; the first one also makes the tables.
    if ((await sql`select to_regclass('yesterdesk.hits') as t`)[0].t) await sql`truncate yesterdesk.hits`
  })
  afterAll(async () => {
    await (await openStore(URL_)).end()
    await sql.end()
  })

  it("makes its tables on first use, with row-level security on and no way in without the owner", async () => {
    const r = await status()
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ enabled: true, maxBytes: SNAPSHOT_LIMITS.zipBytes, perHour: 5 })
    // status() doesn't open the store; the first publish does.
    expect((await post(strToU8("junk"), "198.51.100.0")).status).toBe(400)
    const t = await sql`select relname, relrowsecurity from pg_class where relnamespace = 'yesterdesk'::regnamespace and relkind = 'r' order by relname`
    expect(t.map((r) => [r.relname, r.relrowsecurity])).toEqual([["hits", true], ["snapshots", true]])
    expect((await sql`select count(*)::int as n from pg_policies where schemaname = 'yesterdesk'`)[0].n).toBe(0)
  })

  it("publishes, serves the same bytes back read-only, and takes it down with its token", async () => {
    const zip = snapshot()
    const r = await post(zip)
    expect(r.status).toBe(201)
    const { id, url, token, era } = await r.json()
    expect(id).toMatch(/^[A-Za-z0-9_-]{11}$/)
    expect({ url, era }).toEqual({ url: `/s/${id}`, era: "system1" })

    const g = await get(id)
    expect(g.status).toBe(200)
    expect(new Uint8Array(await g.arrayBuffer())).toEqual(zip)
    expect(Object.fromEntries(["content-type", "cache-control", "content-security-policy", "x-content-type-options", "x-yesterdesk-era"].map((h) => [h, g.headers.get(h)]))).toEqual({
      "content-type": "application/zip",
      "cache-control": "no-store",
      "content-security-policy": "sandbox; default-src 'none'",
      "x-content-type-options": "nosniff",
      "x-yesterdesk-era": "system1",
    })

    // The token is never stored, only its hash.
    const [row] = await sql`select token_hash from yesterdesk.snapshots where id = ${id}`
    expect(row.token_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(row.token_hash).not.toContain(token)

    expect((await del(id)).status).toBe(401)
    expect((await del(id, "not-the-token")).status).toBe(403)
    expect((await get(id)).status).toBe(200)
    expect((await del(id, token)).status).toBe(204)
    const gone = await get(id)
    expect(gone.status).toBe(404)
    expect((await gone.json()).error).toBe("not-found")
    expect((await del(id, token)).status).toBe(404)
  })

  it("takes any desk down with the admin token, but only one long enough to be a secret", async () => {
    const { id } = await (await post(snapshot())).json()
    process.env.SNAPSHOT_ADMIN_TOKEN = "short"
    expect((await del(id, "short")).status).toBe(403)
    process.env.SNAPSHOT_ADMIN_TOKEN = "a".repeat(40)
    expect((await del(id, "a".repeat(40))).status).toBe(204)
  })

  it("answers not-found for an id that was never published, or isn't an id", async () => {
    expect((await get("neverpublished")).status).toBe(404)
    expect((await get("a")).status).toBe(404)
    expect((await del("neverpublished", "x")).status).toBe(404)
  })

  it("refuses more than the size cap, by its declared length and by what actually arrives", async () => {
    const max = SNAPSHOT_LIMITS.zipBytes
    const declared = await post(snapshot(), "198.51.100.2", { "content-length": String(max + 1) })
    expect(declared.status).toBe(413)
    // A streamed body declares no length; reading stops once it passes the cap.
    const chunk = new Uint8Array(64 * 1024)
    let sent = 0
    const stream = new ReadableStream<Uint8Array>({
      pull(c) {
        if (sent > max + chunk.length) return c.close()
        sent += chunk.length
        c.enqueue(chunk)
      },
    })
    const streamed = await publish(new Request(BASE, { method: "POST", body: stream, headers: { "x-real-ip": "198.51.100.2" }, duplex: "half" } as RequestInit))
    expect(streamed.status).toBe(413)
    expect((await streamed.json()).error).toBe("too-big")
    expect((await sql`select count(*)::int as n from yesterdesk.snapshots where size > ${max}`)[0].n).toBe(0)
  })

  it("refuses what isn't one era's desk, saying why", async () => {
    const junk = await post(strToU8("not a zip"), "198.51.100.3")
    expect(junk.status).toBe(400)
    expect(await junk.json()).toMatchObject({ error: "not-a-snapshot" })
    const two = packBackup({ desks: [blankDesk("win95", { id: "teal" }), blankDesk("system1", { id: "grey" })], archived: [], trashOrigins: {}, folders: [], files: [] })
    const r = await post(two, "198.51.100.3")
    expect(r.status).toBe(400)
    expect((await r.json()).message).toMatch(/holds 2/)
  })

  it("lets one place publish five an hour, counting at once even when they arrive together", async () => {
    const answers = await Promise.all(Array.from({ length: 8 }, () => post(strToU8("junk"), "198.51.100.4")))
    const codes = answers.map((r) => r.status).sort()
    expect(codes).toEqual([400, 400, 400, 400, 400, 429, 429, 429])
    const slow = answers.find((r) => r.status === 429)!
    expect(Number(slow.headers.get("retry-after"))).toBeGreaterThan(3500)
    expect((await slow.json()).message).toMatch(/5 desks an hour\. Try again in (60|59) minutes/)
    // Another place isn't held up.
    expect((await post(snapshot(), "198.51.100.5")).status).toBe(201)
  })

  it("stops the whole site at its daily count", async () => {
    process.env.SNAPSHOT_PER_DAY = "2"
    expect((await post(snapshot("one"), "198.51.100.6")).status).toBe(201)
    expect((await post(snapshot("two"), "198.51.100.7")).status).toBe(201)
    const busy = await post(snapshot("three"), "198.51.100.8")
    expect(busy.status).toBe(429)
    expect((await busy.json()).error).toBe("site-busy")
  })

  it("stops when the room for shared desks is full", async () => {
    process.env.SNAPSHOT_MAX_TOTAL_MB = "1"
    const used = await sql`select coalesce(sum(size), 0)::int as n from yesterdesk.snapshots`
    const fill = 1024 * 1024 - used[0].n - 100
    await sql`insert into yesterdesk.snapshots (id, era, size, token_hash, zip) values ('filler', 'win95', ${fill}, 'x', ${new Uint8Array([1])})`
    try {
      const r = await post(snapshot(), "198.51.100.9")
      expect(r.status).toBe(507)
      expect((await r.json()).error).toBe("full")
    } finally {
      await sql`delete from yesterdesk.snapshots where id = 'filler'`
    }
  })

  it("never stores an address: no column is named for one, and none holds one", async () => {
    const ip = "203.0.113.77"
    expect((await post(snapshot(), ip)).status).toBe(201)
    expect((await post(strToU8("junk"), "", { "x-forwarded-for": `${ip}, 10.0.0.1` })).status).toBe(400)
    const cols = await sql`select table_name, column_name from information_schema.columns where table_schema = 'yesterdesk' and column_name ~ '(^|_)(ip|addr|address)($|_)'`
    expect(cols).toEqual([])
    const text = await sql`select key as v from yesterdesk.hits union all select id || era || token_hash from yesterdesk.snapshots`
    expect(text.filter((r) => String(r.v).includes(ip) || String(r.v).includes("10.0.0.1"))).toEqual([])
    const keys = await sql`select distinct key from yesterdesk.hits where key <> 'site'`
    expect(keys.length).toBeGreaterThan(0)
    for (const k of keys) expect(k.key).toMatch(/^client:[0-9a-f]{64}$/)
  })

  it("says the store is down rather than failing bare when the database doesn't answer", async () => {
    process.env.SNAPSHOT_DATABASE_URL = "postgres://localhost:1/nowhere"
    const r = await post(snapshot(), "198.51.100.10")
    expect(r.status).toBe(503)
    expect((await r.json()).error).toBe("store-down")
  })
})
