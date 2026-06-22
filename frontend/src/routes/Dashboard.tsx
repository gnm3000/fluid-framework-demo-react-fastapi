import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'

interface Product {
  id: number
  name: string
  price: number
}

async function fetchProducts(): Promise<Product[]> {
  const res = await fetch(`${import.meta.env.VITE_API_URL}/products`)
  if (!res.ok) throw new Error('Failed to fetch products')
  return res.json()
}

export function Dashboard() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['products'],
    queryFn: fetchProducts,
  })

  return (
    <div className="min-h-screen bg-[#0f1117] px-6 py-10">
      <div className="max-w-5xl mx-auto">

        {/* Header */}
        <div className="flex items-center justify-between mb-10">
          <div>
            <h1 className="text-3xl font-bold text-[#e2e8f0] tracking-tight">Products</h1>
            <p className="text-sm text-[#8892a4] mt-1">
              Select a product to edit collaboratively in real-time
            </p>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full
                          bg-[#1a1d27] border border-[#2e3350]">
            <span className="w-2 h-2 rounded-full bg-[#34d399] animate-pulse" />
            <span className="text-xs font-medium text-[#8892a4]">Fluid Framework</span>
          </div>
        </div>

        {/* Loading */}
        {isLoading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-28 rounded-xl bg-[#1a1d27] border border-[#2e3350]
                                       animate-pulse" />
            ))}
          </div>
        )}

        {/* Error */}
        {isError && (
          <div className="rounded-xl bg-[#1a1d27] border border-red-900/40 p-6">
            <p className="text-red-400 text-sm">Failed to load products. Is the backend running?</p>
          </div>
        )}

        {/* Grid */}
        {data && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.map((product) => (
              <Link
                key={product.id}
                to="/products/$productId"
                params={{ productId: String(product.id) }}
                className="group block"
              >
                <div className="h-full bg-[#1a1d27] border border-[#2e3350] rounded-xl p-5
                                transition-all duration-200
                                hover:border-[#a78bfa]/50 hover:bg-[#1e2138]
                                hover:shadow-[0_0_24px_rgba(167,139,250,0.07)]">
                  <div className="flex items-start justify-between mb-3">
                    <span className="text-[10px] font-mono font-medium text-[#8892a4]
                                     bg-[#0f1117] px-2 py-0.5 rounded-md border border-[#2e3350]">
                      #{product.id}
                    </span>
                    <span className="text-[11px] text-[#a78bfa] opacity-0
                                     group-hover:opacity-100 transition-opacity duration-150
                                     flex items-center gap-1">
                      Edit live
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                        <path d="M2 8L8 2M8 2H4M8 2V6" stroke="currentColor"
                              strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </span>
                  </div>
                  <p className="font-semibold text-[#e2e8f0] text-[15px] leading-snug mb-3 line-clamp-2">
                    {product.name}
                  </p>
                  <p className="text-xl font-bold text-[#a78bfa]">
                    ${product.price.toFixed(2)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}

        <p className="mt-6 text-xs text-[#8892a4]">
          {data?.length ?? 0} products · edits sync across all open tabs
        </p>
      </div>
    </div>
  )
}
