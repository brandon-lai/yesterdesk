// A small promise wrapper over IndexedDB. One database, "yesterdesk":
//   desks    era -> DeskState (each era's current instance)
//   archive  era -> DeskState (the instance ?fresh set aside)
//   meta     key -> value (seeded flag, storage backend, persist result)
//   files    path -> FileRecord (the volume, when OPFS isn't usable)
const DB_NAME = "yesterdesk"
const VERSION = 1

export type StoreName = "desks" | "archive" | "meta" | "files"

let dbp: Promise<IDBDatabase> | null = null

export function openDb(): Promise<IDBDatabase> {
  if (dbp) return dbp
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains("desks")) db.createObjectStore("desks")
      if (!db.objectStoreNames.contains("archive")) db.createObjectStore("archive")
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta")
      if (!db.objectStoreNames.contains("files")) {
        const files = db.createObjectStore("files", { keyPath: "path" })
        files.createIndex("parent", "parent")
      }
    }
    req.onsuccess = () => {
      const db = req.result
      // Another tab upgrading or the site's data being cleared closes us cleanly.
      db.onversionchange = () => {
        db.close()
        dbp = null
      }
      resolve(db)
    }
    req.onerror = () => {
      dbp = null
      reject(req.error)
    }
    req.onblocked = () => reject(new Error("IndexedDB is blocked by another tab"))
  })
  return dbp
}

/** Close and forget the connection (tests, and before deleting the database). */
export async function closeDb(): Promise<void> {
  if (!dbp) return
  const db = await dbp.catch(() => null)
  db?.close()
  dbp = null
}

function done(t: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    t.oncomplete = () => resolve()
    t.onerror = () => reject(t.error)
    t.onabort = () => reject(t.error ?? new Error("transaction aborted"))
  })
}

/**
 * Commit now rather than after the requests' callbacks come back. A write
 * made while the page is hiding gets no later task, and a transaction that
 * waits for one is aborted with the page.
 */
function commit(t: IDBTransaction): void {
  try {
    t.commit?.()
  } catch {
    // Already finishing (or an old browser without commit): auto-commit does it.
  }
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}

export async function get<T>(store: StoreName, key: IDBValidKey): Promise<T | undefined> {
  const db = await openDb()
  return req(db.transaction(store).objectStore(store).get(key)) as Promise<T | undefined>
}

export async function put(store: StoreName, value: unknown, key?: IDBValidKey): Promise<void> {
  const db = await openDb()
  const t = db.transaction(store, "readwrite")
  t.objectStore(store).put(value, key)
  commit(t)
  await done(t)
}

export async function del(store: StoreName, key: IDBValidKey): Promise<void> {
  const db = await openDb()
  const t = db.transaction(store, "readwrite")
  t.objectStore(store).delete(key)
  commit(t)
  await done(t)
}

export async function getAll<T>(store: StoreName, index?: string, query?: IDBValidKey | IDBKeyRange): Promise<T[]> {
  const db = await openDb()
  const s = db.transaction(store).objectStore(store)
  return req((index ? s.index(index) : s).getAll(query)) as Promise<T[]>
}

/** Every key and value in a store, read in one transaction so they pair up. */
export async function entries<T>(store: StoreName): Promise<[string, T][]> {
  const db = await openDb()
  const s = db.transaction(store).objectStore(store)
  const [keys, vals] = await Promise.all([req(s.getAllKeys()), req(s.getAll())])
  return keys.map((k, i) => [String(k), vals[i] as T])
}

export async function getAllKeys(store: StoreName): Promise<IDBValidKey[]> {
  const db = await openDb()
  return req(db.transaction(store).objectStore(store).getAllKeys())
}

/**
 * Run several writes in one transaction: they all land or none do. The
 * callback must queue its requests synchronously.
 */
export async function atomic(stores: StoreName[], fn: (t: IDBTransaction) => void): Promise<void> {
  const db = await openDb()
  const t = db.transaction(stores, "readwrite")
  fn(t)
  commit(t)
  await done(t)
}
