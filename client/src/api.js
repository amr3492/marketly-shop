export async function api(path, { method = 'GET', body, token } = {}) {
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  })
  if (res.status === 204) return null
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Request failed')
  return data
}
export const money = cents => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
export const discountPct = p => (p.old_price_cents ? Math.round((1 - p.price_cents / p.old_price_cents) * 100) : 0)
export const STATUS_STEPS = ['placed', 'packed', 'out_for_delivery', 'delivered']
export const STATUS_LABEL = { placed: 'Order placed', packed: 'Packed', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled' }
