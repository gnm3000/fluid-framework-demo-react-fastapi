import { useEffect, useState, useCallback, useRef } from 'react'
import { AzureClient } from '@fluidframework/azure-client'
import type { AzureContainerServices } from '@fluidframework/azure-client'
import { InsecureTokenProvider } from '@fluidframework/test-client-utils'
import { SharedMap } from 'fluid-framework/legacy'
import type { IFluidContainer } from 'fluid-framework'

// ── Stable user identity per browser ────────────────────────────────────────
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

// ── Container schema ─────────────────────────────────────────────────────────
const containerSchema = {
  initialObjects: {
    productFields: SharedMap, // { name: string, price: string }
    presence: SharedMap,      // { [userId]: { field: string|null, color: string, name: string } }
  },
} as const

// ── Tinylicious client (dev) ─────────────────────────────────────────────────
const RELAY_URL = import.meta.env.VITE_FLUID_RELAY_URL ?? 'http://localhost:7070'

function createLocalClient(): AzureClient {
  return new AzureClient({
    connection: {
      type: 'local',
      tokenProvider: new InsecureTokenProvider('', Object.assign(
        { id: LOCAL_USER_ID },
        { name: LOCAL_USER_NAME },
      )),
      endpoint: RELAY_URL,
    },
  })
}

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8076'

// Container ID lives only in the backend — no localStorage.
// This ensures every browser, incognito window, and device joins the same container.
async function getContainerId(productId: string): Promise<string | null> {
  try {
    const res = await fetch(`${API_URL}/api/fluid/container/${productId}`)
    const data = await res.json()
    return data.container_id ?? null
  } catch {
    return null
  }
}

async function saveContainerId(productId: string, containerId: string): Promise<void> {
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

// ── Public types ─────────────────────────────────────────────────────────────
export interface ProductFields {
  name: string
  price: string
}

export interface PeerPresence {
  userId: string
  field: string | null
  color: string
  name: string
}

interface UseFluidProductOptions {
  productId: string
  initialName?: string
  initialPrice?: string
}

export interface UseFluidProductReturn {
  fields: ProductFields | null
  setField: (key: keyof ProductFields, value: string) => void
  setFocus: (field: string | null) => void
  peerCount: number
  connected: boolean
  peers: PeerPresence[]
  error: string | null
}

// ── Hook ─────────────────────────────────────────────────────────────────────
export function useFluidProduct({
  productId,
  initialName = '',
  initialPrice = '',
}: UseFluidProductOptions): UseFluidProductReturn {
  const [fields, setFields]     = useState<ProductFields | null>(null)
  const [peerCount, setPeerCount] = useState(0)
  const [connected, setConnected] = useState(false)
  const [peers, setPeers]       = useState<PeerPresence[]>([])
  const [error, setError]       = useState<string | null>(null)

  const containerRef   = useRef<IFluidContainer | null>(null)
  const servicesRef    = useRef<AzureContainerServices | null>(null)
  const fieldsMapRef   = useRef<SharedMap | null>(null)
  const presenceMapRef = useRef<SharedMap | null>(null)
  const currentFocusRef = useRef<string | null>(null)

  const syncFields = useCallback(() => {
    const m = fieldsMapRef.current
    if (!m) return
    setFields({
      name:  (m.get('name')  as string) ?? '',
      price: (m.get('price') as string) ?? '',
    })
  }, [])

  const syncPresence = useCallback(() => {
    const m = presenceMapRef.current
    if (!m) return
    const result: PeerPresence[] = []
    m.forEach((entry: { field: string | null; color: string; name: string }, uid: string) => {
      if (uid !== LOCAL_USER_ID && entry?.color) {
        result.push({ userId: uid, ...entry })
      }
    })
    setPeers(result)
  }, [])

  useEffect(() => {
    let disposed = false
    setError(null)
    const client = createLocalClient()

    async function connectContainer(seedName: string, seedPrice: string): Promise<{ container: IFluidContainer; services: AzureContainerServices }> {
      const existingId = await getContainerId(productId)  // now async — checks backend

      if (existingId) {
        try {
          return await client.getContainer(existingId, containerSchema, '2')
        } catch {
          // Relay restarted — container gone, create a fresh one and update backend
        }
      }

      // Create new container seeded with REST API values
      const result = await client.createContainer(containerSchema, '2')
      const m = result.container.initialObjects.productFields as SharedMap
      m.set('name', seedName)
      m.set('price', seedPrice)
      const newId = await result.container.attach()
      await saveContainerId(productId, newId)  // saves to localStorage + backend
      return result
    }

    connectContainer(initialName, initialPrice)
      .then(({ container, services }) => {
        if (disposed) { container.dispose(); return }

        containerRef.current   = container
        servicesRef.current    = services
        fieldsMapRef.current   = container.initialObjects.productFields as SharedMap
        presenceMapRef.current = container.initialObjects.presence as SharedMap

        // Listen for field changes (local + remote)
        fieldsMapRef.current.on('valueChanged', syncFields)
        syncFields()

        // Listen for presence changes
        presenceMapRef.current.on('valueChanged', syncPresence)

        // Register own presence immediately — so we appear in other users' peer list
        presenceMapRef.current.set(LOCAL_USER_ID, {
          field: null,
          color: LOCAL_USER_COLOR,
          name:  LOCAL_USER_NAME,
        })
        syncPresence()

        // Audience (connected peers) — accessed via services in v2
        const syncAudience = () => {
          const size = services.audience.getMembers().size
          setPeerCount(Math.max(0, size - 1))
        }

        // Re-announce own presence so new joiners receive a valueChanged event and see us immediately
        const reannouncePresence = () => {
          presenceMapRef.current?.set(LOCAL_USER_ID, {
            field: currentFocusRef.current,
            color: LOCAL_USER_COLOR,
            name:  LOCAL_USER_NAME,
          })
        }

        container.on('connected', () => {
          setConnected(true)
          syncAudience()
          syncPresence()       // re-read presence after container is fully synced
          reannouncePresence() // announce self so peers that were already here see us via valueChanged
        })
        container.on('disconnected', () => { setConnected(false) })
        services.audience.on('membersChanged', () => {
          syncAudience()
          reannouncePresence() // new member joined — re-announce so they see us via valueChanged

          // Remove presence entries for users that have left
          const m = presenceMapRef.current
          if (m) {
            const connectedIds = new Set(
              Array.from(services.audience.getMembers().values()).map(member => member.id)
            )
            m.forEach((_: unknown, uid: string) => {
              if (uid !== LOCAL_USER_ID && !connectedIds.has(uid)) {
                m.delete(uid)
              }
            })
          }
        })

        if ((container.connectionState as number) === 3) {
          setConnected(true)
          syncAudience()
          syncPresence()
        }
      })
      .catch((err) => {
        if (!disposed) setError(String(err?.message ?? err))
      })

    return () => {
      disposed = true
      // Clear own presence
      presenceMapRef.current?.set(LOCAL_USER_ID, {
        field: null, color: LOCAL_USER_COLOR, name: LOCAL_USER_NAME,
      })
      containerRef.current?.dispose()
      containerRef.current   = null
      servicesRef.current    = null
      fieldsMapRef.current   = null
      presenceMapRef.current = null
    }
  }, [productId, initialName, initialPrice, syncFields, syncPresence])

  const setField = useCallback((key: keyof ProductFields, value: string) => {
    fieldsMapRef.current?.set(key, value)
  }, [])

  const setFocus = useCallback((field: string | null) => {
    currentFocusRef.current = field
    presenceMapRef.current?.set(LOCAL_USER_ID, {
      field,
      color: LOCAL_USER_COLOR,
      name: LOCAL_USER_NAME,
    })
  }, [])

  return { fields, setField, setFocus, peerCount, connected, peers, error }
}
