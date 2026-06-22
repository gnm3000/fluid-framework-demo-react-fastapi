const PEER_COLORS = [
  '#a78bfa', '#34d399', '#fb923c', '#f472b6',
  '#38bdf8', '#facc15', '#f87171', '#6ee7b7',
]

function getOrCreate(key: string, factory: () => string): string {
  let v = localStorage.getItem(key)
  if (!v) { v = factory(); localStorage.setItem(key, v) }
  return v
}

export const LOCAL_USER_ID = getOrCreate(
  'fluid-uid',
  () => `u-${Math.random().toString(36).slice(2, 9)}`,
)
export const LOCAL_USER_COLOR = PEER_COLORS[
  LOCAL_USER_ID.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % PEER_COLORS.length
]
export const LOCAL_USER_NAME = getOrCreate(
  'fluid-uname',
  () => `User ${LOCAL_USER_ID.slice(-4).toUpperCase()}`,
)
