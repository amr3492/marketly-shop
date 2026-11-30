import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api } from './api'

const Ctx = createContext(null)
export const useStore = () => useContext(Ctx)

function persisted(key, initial) {
  try { return JSON.parse(localStorage.getItem(key)) ?? initial } catch { return initial }
}

export function StoreProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('token'))
  const [user, setUser] = useState(null)
  const [cart, setCart] = useState(() => persisted('cart', [])) // [{product, quantity}]
  const [wishlist, setWishlist] = useState([]) // product ids
  const [drawer, setDrawer] = useState(false)
  const [toast, setToast] = useState('')

  useEffect(() => localStorage.setItem('cart', JSON.stringify(cart)), [cart])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2500)
    return () => clearTimeout(t)
  }, [toast])

  const logout = useCallback(() => {
    localStorage.removeItem('token'); setToken(null); setUser(null); setWishlist([])
  }, [])

  useEffect(() => {
    if (!token) return
    api('/auth/me', { token }).then(setUser).catch(logout)
    api('/wishlist', { token }).then(rows => setWishlist(rows.map(r => r.id))).catch(() => {})
  }, [token, logout])

  function login(data) { localStorage.setItem('token', data.token); setToken(data.token); setUser(data.user) }

  function addToCart(product, quantity = 1, open = true) {
    setCart(c => {
      const line = c.find(l => l.product.id === product.id)
      if (line) return c.map(l => (l.product.id === product.id ? { ...l, product, quantity: Math.min(l.quantity + quantity, product.stock) } : l))
      return [...c, { product, quantity: Math.min(quantity, product.stock) }]
    })
    setToast(`${product.name} added to cart`)
    if (open) setDrawer(true)
  }
  const setQty = (id, q) => setCart(c => c.map(l => (l.product.id === id ? { ...l, quantity: Math.max(1, Math.min(q, l.product.stock)) } : l)))
  const removeFromCart = id => setCart(c => c.filter(l => l.product.id !== id))
  const clearCart = () => setCart([])

  async function toggleWishlist(product) {
    if (!token) return setToast('Log in to save items')
    const has = wishlist.includes(product.id)
    await api(`/wishlist/${product.id}`, { method: has ? 'DELETE' : 'PUT', token })
    setWishlist(w => (has ? w.filter(id => id !== product.id) : [...w, product.id]))
    setToast(has ? 'Removed from wishlist' : 'Saved to wishlist')
  }

  const cartTotal = cart.reduce((s, l) => s + l.product.price_cents * l.quantity, 0)
  const cartCount = cart.reduce((s, l) => s + l.quantity, 0)

  return (
    <Ctx.Provider value={{ token, user, login, logout, cart, addToCart, setQty, removeFromCart, clearCart, cartTotal, cartCount, wishlist, toggleWishlist, drawer, setDrawer, toast, setToast }}>
      {children}
    </Ctx.Provider>
  )
}
