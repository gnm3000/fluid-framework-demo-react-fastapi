import { useEffect, useState, useCallback, useRef } from 'react'
import { AzureClient } from '@fluidframework/azure-client'
import type { AzureContainerServices } from '@fluidframework/azure-client'
import { InsecureTokenProvider } from '@fluidframework/test-client-utils'
import { SharedMap } from 'fluid-framework/legacy'
import type { IFluidContainer } from 'fluid-framework'
import { LOCAL_USER_ID, LOCAL_USER_COLOR, LOCAL_USER_NAME } from '../lib/identity'
import { getContainerId, saveContainerId } from '../api/fluid'
import { RELAY_URL } from '../lib/config'

// Re-export so existing consumers keep working with a single import point
export { LOCAL_USER_ID, LOCAL_USER_COLOR, LOCAL_USER_NAME } from '../lib/identity'

// ── Container schema ─────────────────────────────────────────────────────────
const containerSchema = {
  initialObjects: {
    productFields: SharedMap, // { name: string, price: string }
    presence: SharedMap,      // { [userId]: { field: string|null, color: string, name: string } }
  },
} as const

// ── Fluid client (dev — Tinylicious) ─────────────────────────────────────────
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
  const [fields, setFields]       = useState<ProductFields | null>(null)
  const [peerCount, setPeerCount] = useState(0)
  const [connected, setConnected] = useState(false)
  const [peers, setPeers]         = useState<PeerPresence[]>([])
  const [error, setError]         = useState<string | null>(null)

  const containerRef    = useRef<IFluidContainer | null>(null)
  const servicesRef     = useRef<AzureContainerServices | null>(null)
  const fieldsMapRef    = useRef<SharedMap | null>(null)
  const presenceMapRef  = useRef<SharedMap | null>(null)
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

    async function connectContainer(
      seedName: string,
      seedPrice: string,
    ): Promise<{ container: IFluidContainer; services: AzureContainerServices }> {
      const existingId = await getContainerId(productId)

      if (existingId) {
        try {
          return await client.getContainer(existingId, containerSchema, '2')
        } catch {
          // Relay restarted — container gone, create a fresh one and update backend
        }
      }

      const result = await client.createContainer(containerSchema, '2')
      const m = result.container.initialObjects.productFields as SharedMap
      m.set('name', seedName)
      m.set('price', seedPrice)
      const newId = await result.container.attach()
      await saveContainerId(productId, newId)
      return result
    }

    connectContainer(initialName, initialPrice)
      .then(({ container, services }) => {
        if (disposed) { container.dispose(); return }

        containerRef.current   = container
        servicesRef.current    = services
        fieldsMapRef.current   = container.initialObjects.productFields as SharedMap
        presenceMapRef.current = container.initialObjects.presence as SharedMap

        fieldsMapRef.current.on('valueChanged', syncFields)
        syncFields()

        presenceMapRef.current.on('valueChanged', syncPresence)
        presenceMapRef.current.set(LOCAL_USER_ID, {
          field: null,
          color: LOCAL_USER_COLOR,
          name:  LOCAL_USER_NAME,
        })
        syncPresence()

        const syncAudience = () => {
          const size = services.audience.getMembers().size
          setPeerCount(Math.max(0, size - 1))
        }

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
          syncPresence()
          reannouncePresence()
        })
        container.on('disconnected', () => { setConnected(false) })

        services.audience.on('membersChanged', () => {
          syncAudience()
          reannouncePresence()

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
