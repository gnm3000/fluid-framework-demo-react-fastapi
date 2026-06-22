import type { Product } from '../types/product'
import { API_URL } from '../lib/config'

export async function fetchProducts(): Promise<Product[]> {
  const res = await fetch(`${API_URL}/products`)
  if (!res.ok) throw new Error('Failed to fetch products')
  return res.json()
}

export async function fetchProduct(id: string): Promise<Product> {
  const res = await fetch(`${API_URL}/products/${id}`)
  if (!res.ok) throw new Error('Product not found')
  return res.json()
}

export async function saveProduct(id: string, name: string, price: string): Promise<Product> {
  const res = await fetch(`${API_URL}/products/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, price: parseFloat(price) || 0 }),
  })
  if (!res.ok) throw new Error('Save failed')
  return res.json()
}
