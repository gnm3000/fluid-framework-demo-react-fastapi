import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams, Link } from '@tanstack/react-router'
import { useState, useEffect, useRef } from 'react'
import {
  useFluidProduct,
  LOCAL_USER_COLOR,
  LOCAL_USER_NAME,
  type PeerPresence,
} from '../hooks/useFluidProduct'

interface Product {
  id: number
  name: string
  price: number
}

async function fetchProduct(id: string): Promise<Product> {
  const res = await fetch(`${import.meta.env.VITE_API_URL}/products/${id}`)
  if (!res.ok) throw new Error('Product not found')
  return res.json()
}

async function saveProduct(id: string, name: string, price: string): Promise<Product> {
  const res = await fetch(`${import.meta.env.VITE_API_URL}/products/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, price: parseFloat(price) || 0 }),
  })
  if (!res.ok) throw new Error('Save failed')
  return res.json()
}

// ── Peer avatar ──────────────────────────────────────────────────────────────
function Avatar({ color, name, size = 28 }: { color: string; name: string; size?: number }) {
  const initials = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
  return (
    <div
      title={name}
      style={{
        width: size, height: size,
        background: `${color}22`,
        border: `2px solid ${color}`,
        borderRadius: '50%',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: size * 0.36, fontWeight: 700, color,
        flexShrink: 0,
      }}
    >
      {initials}
    </div>
  )
}

// ── Field presence badge ─────────────────────────────────────────────────────
function FieldBadge({ peer }: { peer: PeerPresence }) {
  return (
    <span
      style={{ color: peer.color }}
      className="text-[11px] font-medium flex items-center gap-1"
    >
      <span
        style={{ background: peer.color }}
        className="w-1.5 h-1.5 rounded-full inline-block"
      />
      {peer.name} is editing
    </span>
  )
}

// ── Main editor (mounted only when product data is ready) ────────────────────
function ProductEditor({ product }: { product: Product }) {
  const { productId } = useParams({ from: '/products/$productId' })

  const queryClient = useQueryClient()

  const { fields, setField, setFocus, connected, peers, error } = useFluidProduct({
    productId,
    initialName:  product.name,
    initialPrice: String(product.price),
  })

  // Local controlled state — responsive to user typing
  const [name,  setName]  = useState(product.name)
  const [price, setPrice] = useState(String(product.price))
  const isEditing = useRef(false)

  // Sync remote Fluid changes into local state (skip when user is actively typing)
  useEffect(() => {
    if (fields && !isEditing.current) {
      setName(fields.name)
      setPrice(fields.price)
    }
  }, [fields])

  const saveMutation = useMutation({
    mutationFn: () => saveProduct(productId, name, price),
    onSuccess: (saved) => {
      queryClient.setQueryData(['product', productId], saved)
    },
  })

  const namePeer  = peers.find(p => p.field === 'name')
  const pricePeer = peers.find(p => p.field === 'price')

  return (
    <div className="min-h-screen bg-[#0f1117] px-6 py-10">
      <div className="max-w-lg mx-auto">

        {/* Top nav */}
        <div className="flex items-center justify-between mb-8">
          <Link
            to="/"
            className="flex items-center gap-1.5 text-sm text-[#8892a4]
                       hover:text-[#e2e8f0] transition-colors"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M9 2L4 7L9 12" stroke="currentColor"
                    strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            All products
          </Link>

          {/* Connection badge */}
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium
                           border transition-colors duration-300
                           ${connected
                             ? 'bg-[#1a1d27] border-[#34d399]/30 text-[#34d399]'
                             : 'bg-[#1a1d27] border-[#fb923c]/30 text-[#fb923c]'}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-[#34d399] animate-pulse' : 'bg-[#fb923c]'}`} />
            {connected ? 'Fluid synced' : 'Connecting…'}
          </div>
        </div>

        {/* Card */}
        <div className="bg-[#1a1d27] border border-[#2e3350] rounded-2xl overflow-hidden
                        shadow-[0_0_40px_rgba(0,0,0,0.4)]">

          {/* Card header */}
          <div className="px-6 pt-6 pb-4 border-b border-[#2e3350]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-mono text-[#8892a4] mb-1">
                  PRODUCT #{product.id}
                </p>
                <h2 className="text-lg font-bold text-[#e2e8f0] leading-snug">
                  {name || product.name}
                </h2>
              </div>

              {/* Presence — always visible, shows self + remote peers */}
              <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                <div className="flex items-center gap-1">
                  <Avatar color={LOCAL_USER_COLOR} name={`${LOCAL_USER_NAME} (you)`} size={26} />
                  {peers.map(p => (
                    <Avatar key={p.userId} color={p.color} name={p.name} size={26} />
                  ))}
                </div>
                <span className="text-[10px] text-[#8892a4]">
                  {peers.length === 0
                    ? 'Only you'
                    : `You + ${peers.length} ${peers.length === 1 ? 'other' : 'others'}`}
                </span>
              </div>
            </div>
          </div>

          {/* Fields */}
          <div className="px-6 py-6 space-y-5">

            {/* Error */}
            {error && (
              <div className="rounded-lg bg-red-950/30 border border-red-900/50 px-4 py-3">
                <p className="text-red-400 text-xs">
                  Fluid connection error — is Tinylicious running on port 7070?
                </p>
                <p className="text-red-500/60 text-[11px] mt-0.5 font-mono">{error}</p>
              </div>
            )}

            {/* Name field */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="field-name"
                  className="text-[11px] font-semibold text-[#8892a4] uppercase tracking-wider"
                >
                  Name
                </label>
                {namePeer && <FieldBadge peer={namePeer} />}
              </div>
              <input
                id="field-name"
                type="text"
                value={name}
                onChange={(e) => {
                  isEditing.current = true
                  setName(e.target.value)
                  setField('name', e.target.value)
                }}
                onFocus={() => setFocus('name')}
                onBlur={() => { isEditing.current = false; setFocus(null) }}
                style={namePeer
                  ? { borderColor: `${namePeer.color}60`, boxShadow: `0 0 0 2px ${namePeer.color}18` }
                  : {}}
                className="w-full bg-[#0f1117] border border-[#2e3350] rounded-lg px-3.5 py-2.5
                           text-[#e2e8f0] text-sm placeholder-[#8892a4]
                           focus:outline-none focus:border-[#a78bfa]/60
                           focus:shadow-[0_0_0_2px_rgba(167,139,250,0.12)]
                           transition-all duration-150"
              />
            </div>

            {/* Price field */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="field-price"
                  className="text-[11px] font-semibold text-[#8892a4] uppercase tracking-wider"
                >
                  Price
                </label>
                {pricePeer && <FieldBadge peer={pricePeer} />}
              </div>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2
                                 text-sm text-[#8892a4] select-none pointer-events-none">
                  $
                </span>
                <input
                  id="field-price"
                  type="text"
                  value={price}
                  onChange={(e) => {
                    isEditing.current = true
                    setPrice(e.target.value)
                    setField('price', e.target.value)
                  }}
                  onFocus={() => setFocus('price')}
                  onBlur={() => { isEditing.current = false; setFocus(null) }}
                  style={pricePeer
                    ? { borderColor: `${pricePeer.color}60`, boxShadow: `0 0 0 2px ${pricePeer.color}18` }
                    : {}}
                  className="w-full bg-[#0f1117] border border-[#2e3350] rounded-lg
                             pl-7 pr-3.5 py-2.5
                             text-[#e2e8f0] text-sm placeholder-[#8892a4]
                             focus:outline-none focus:border-[#a78bfa]/60
                             focus:shadow-[0_0_0_2px_rgba(167,139,250,0.12)]
                             transition-all duration-150"
                />
              </div>
            </div>
          </div>

          {/* Footer — Save button + status */}
          <div className="px-6 pb-5 pt-3 border-t border-[#2e3350] flex items-center justify-between gap-3">
            <p className="text-[11px] text-[#8892a4]">
              {connected ? 'Live sync active' : 'Waiting for relay…'}
            </p>

            <button
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending}
              className={[
                'flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150',
                saveMutation.isSuccess
                  ? 'bg-[#34d399]/15 border border-[#34d399]/40 text-[#34d399]'
                  : saveMutation.isError
                  ? 'bg-red-950/30 border border-red-900/50 text-red-400'
                  : 'bg-[#a78bfa]/15 border border-[#a78bfa]/40 text-[#a78bfa] hover:bg-[#a78bfa]/25 disabled:opacity-50 disabled:cursor-not-allowed',
              ].join(' ')}
            >
              {saveMutation.isPending && (
                <span className="w-3 h-3 border border-current border-t-transparent
                                 rounded-full animate-spin" />
              )}
              {saveMutation.isSuccess
                ? '✓ Saved'
                : saveMutation.isError
                ? '✕ Error'
                : 'Save to API'}
            </button>
          </div>
        </div>

      </div>
    </div>
  )
}

// ── Route component ──────────────────────────────────────────────────────────
export function ProductView() {
  const { productId } = useParams({ from: '/products/$productId' })

  const { data: product, isLoading, isError } = useQuery({
    queryKey: ['product', productId],
    queryFn: () => fetchProduct(productId),
  })

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0f1117] flex items-center justify-center">
        <div className="flex items-center gap-3 text-[#8892a4]">
          <span className="w-4 h-4 border-2 border-[#8892a4] border-t-transparent
                           rounded-full animate-spin" />
          Loading product…
        </div>
      </div>
    )
  }

  if (isError || !product) {
    return (
      <div className="min-h-screen bg-[#0f1117] flex flex-col items-center justify-center gap-4">
        <p className="text-red-400">Product not found.</p>
        <Link to="/" className="text-sm text-[#a78bfa] hover:underline">← Back to products</Link>
      </div>
    )
  }

  return <ProductEditor product={product} />
}

