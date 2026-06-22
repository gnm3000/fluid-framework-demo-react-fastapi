import { API_URL } from '../lib/config'

export async function getContainerId(productId: string): Promise<string | null> {
  try {
    const res = await fetch(`${API_URL}/api/fluid/container/${productId}`)
    const data = await res.json()
    return data.container_id ?? null
  } catch {
    return null
  }
}

export async function saveContainerId(productId: string, containerId: string): Promise<void> {
  try {
    await fetch(`${API_URL}/api/fluid/container/${productId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ container_id: containerId }),
    })
  } catch {
    // non-fatal — session still works, other browsers won't discover this container
  }
}
