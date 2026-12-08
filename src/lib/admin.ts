/** Session snapshots keep the first paint instant when Komari hands off between pages. */
const NODES_KEY = "btop-char:nodes"

function readSession<T>(key: string): T | null {
  try {
    const raw = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(key) : null
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function writeSession(key: string, value: unknown) {
  try {
    if (typeof sessionStorage !== "undefined") sessionStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage may be disabled by the site.
  }
}

export function recordNodesSnapshot(nodes: unknown[]) {
  writeSession(NODES_KEY, nodes)
}

export function readNodesSnapshot<T>(): T[] | null {
  const cached = readSession<unknown>(NODES_KEY)
  return Array.isArray(cached) ? (cached as T[]) : null
}
