// Where published desks are kept: a Postgres database, through postgres.js.
//
// One small pool per function instance, made on first use and kept on
// globalThis, so a dev server's module reloads don't open new ones.
// prepare: false, because a transaction pooler (Supabase's port 6543, and
// most serverless poolers) can't hold prepared statements.
//
// The tables live in their own schema with row-level security on and no
// policies. On Supabase that keeps them out of the public Data API: the anon
// key in any client can't read or write them. Only this server, connecting
// as their owner, can.
import type { Sql } from "postgres"

export const SCHEMA = [
  `create schema if not exists yesterdesk`,
  `create table if not exists yesterdesk.snapshots (
    id text primary key,
    era text not null,
    size integer not null check (size > 0),
    token_hash text not null,
    created_at timestamptz not null default now(),
    zip bytea not null
  )`,
  // One row per counted publish: a salted daily hash of the address, or "site".
  `create table if not exists yesterdesk.hits (key text not null, at timestamptz not null default now())`,
  `create index if not exists hits_key_at on yesterdesk.hits (key, at)`,
  `create index if not exists hits_at on yesterdesk.hits (at)`,
  `alter table yesterdesk.snapshots enable row level security`,
  `alter table yesterdesk.hits enable row level security`,
]

export interface SnapshotMeta {
  id: string
  era: string
  size: number
  tokenHash: string
}

export interface Store {
  /** Count one hit for `key` if fewer than `count` landed in the last `ms`: 0. Otherwise nothing is counted, and it's the ms until one would be. */
  hit(key: string, count: number, ms: number): Promise<number>
  put(meta: SnapshotMeta, zip: Uint8Array): Promise<void>
  get(id: string): Promise<{ era: string; zip: Uint8Array; createdAt: Date } | null>
  meta(id: string): Promise<SnapshotMeta | null>
  remove(id: string): Promise<boolean>
  totalBytes(): Promise<number>
  end(): Promise<void>
}

type Pools = Map<string, Promise<Store>>
const pools = (): Pools => ((globalThis as typeof globalThis & { __ydSnapshotStores?: Pools }).__ydSnapshotStores ??= new Map())

export function openStore(url = process.env.SNAPSHOT_DATABASE_URL ?? ""): Promise<Store> {
  const all = pools()
  let s = all.get(url)
  if (!s) {
    s = connect(url)
    all.set(url, s)
    // A database that was down at the first request is tried again at the next.
    s.catch(() => all.delete(url))
  }
  return s
}

async function connect(url: string): Promise<Store> {
  const { default: postgres } = await import("postgres")
  const sql: Sql = postgres(url, { prepare: false, max: 3, idle_timeout: 20, connect_timeout: 10, onnotice: () => {} })
  try {
    // The tables are made on first use; two cold starts at once take turns.
    await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(7311)`
      for (const s of SCHEMA) await tx.unsafe(s)
    })
  } catch (e) {
    await sql.end({ timeout: 1 }).catch(() => {})
    throw e
  }
  const secs = (ms: number) => ms / 1000
  return {
    hit: (key, count, ms) =>
      sql.begin(async (tx) => {
        await tx`select pg_advisory_xact_lock(hashtext(${key}))`
        await tx`delete from yesterdesk.hits where key = ${key} and at <= now() - make_interval(secs => ${secs(ms)})`
        const [r] = await tx`
          select count(*)::int as n,
                 extract(epoch from (min(at) + make_interval(secs => ${secs(ms)}) - now())) * 1000 as wait
          from yesterdesk.hits where key = ${key}`
        if (r.n >= count) return Math.max(1000, Math.ceil(Number(r.wait)))
        await tx`insert into yesterdesk.hits (key) values (${key})`
        // Client keys change every day; drop the ones no request will ask about again.
        await tx`delete from yesterdesk.hits where at < now() - interval '2 days'`
        return 0
      }),
    async put(m, zip) {
      await sql`insert into yesterdesk.snapshots (id, era, size, token_hash, zip) values (${m.id}, ${m.era}, ${m.size}, ${m.tokenHash}, ${zip})`
    },
    async get(id) {
      const [r] = await sql`select era, zip, created_at from yesterdesk.snapshots where id = ${id}`
      return r ? { era: r.era as string, zip: r.zip as Uint8Array, createdAt: r.created_at as Date } : null
    },
    async meta(id) {
      const [r] = await sql`select id, era, size, token_hash from yesterdesk.snapshots where id = ${id}`
      return r ? { id: r.id as string, era: r.era as string, size: r.size as number, tokenHash: r.token_hash as string } : null
    },
    async remove(id) {
      const gone = await sql`delete from yesterdesk.snapshots where id = ${id} returning id`
      return gone.length > 0
    },
    async totalBytes() {
      const [r] = await sql`select coalesce(sum(size), 0)::bigint as n from yesterdesk.snapshots`
      return Number(r.n)
    },
    async end() {
      pools().delete(url)
      await sql.end({ timeout: 5 })
    },
  }
}
