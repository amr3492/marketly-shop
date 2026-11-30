import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { api, money } from './api'
import { useStore } from './store'
import Home from './pages/Home'
import Products from './pages/Products'
import Product from './pages/Product'
import Cart from './pages/Cart'
import Checkout from './pages/Checkout'
import Orders from './pages/Orders'
import Account from './pages/Account'
import Admin from './pages/Admin'
import { Login, Register } from './pages/Auth'

function Protected({ children, admin }) {
  const { token, user } = useStore()
  if (!token) return <Navigate to="/login" />
  if (admin && user && user.role !== 'admin') return <Navigate to="/" />
  return children
}

function SearchBox() {
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [hints, setHints] = useState([])
  useEffect(() => {
    if (q.trim().length < 2) return setHints([])
    const t = setTimeout(() => api(`/suggest?q=${encodeURIComponent(q.trim())}`).then(setHints).catch(() => {}), 200)
    return () => clearTimeout(t)
  }, [q])
  function submit(e) {
    e.preventDefault()
    setHints([])
    nav(`/products?search=${encodeURIComponent(q.trim())}`)
  }
  return (
    <form className="search" role="search" onSubmit={submit}>
      <input aria-label="Search products" placeholder="Search products, brands and categories" value={q} onChange={e => setQ(e.target.value)} />
      <button aria-label="Search">Search</button>
      {hints.length > 0 && (
        <ul className="hints">
          {hints.map(h => (
            <li key={h.id}><button type="button" onClick={() => { setHints([]); setQ(''); nav(`/product/${h.id}`) }}>{h.name} <small className="muted">in {h.category}</small></button></li>
          ))}
        </ul>
      )}
    </form>
  )
}

function CartDrawer() {
  const { drawer, setDrawer, cart, cartTotal, setQty, removeFromCart } = useStore()
  if (!drawer) return null
  return (
    <div className="overlay" onClick={() => setDrawer(false)}>
      <aside className="drawer" role="dialog" aria-label="Cart" onClick={e => e.stopPropagation()}>
        <div className="drawer-head"><h2>Your cart</h2><button className="ghost" onClick={() => setDrawer(false)} aria-label="Close cart">✕</button></div>
        {cart.length === 0 && <p className="muted">Your cart is empty.</p>}
        <ul className="drawer-list">
          {cart.map(l => (
            <li key={l.product.id}>
              <span className="thumb">{l.product.emoji}</span>
              <div>
                <strong>{l.product.name}</strong>
                <div className="qty">
                  <button className="ghost" aria-label={`Decrease ${l.product.name}`} onClick={() => setQty(l.product.id, l.quantity - 1)}>−</button>
                  <span>{l.quantity}</span>
                  <button className="ghost" aria-label={`Increase ${l.product.name}`} onClick={() => setQty(l.product.id, l.quantity + 1)}>+</button>
                  <button className="link" onClick={() => removeFromCart(l.product.id)}>Remove</button>
                </div>
              </div>
              <span>{money(l.product.price_cents * l.quantity)}</span>
            </li>
          ))}
        </ul>
        {cart.length > 0 && (
          <div className="drawer-foot">
            <p>Subtotal <strong>{money(cartTotal)}</strong></p>
            <Link className="btn" to="/checkout" onClick={() => setDrawer(false)}>Checkout</Link>
            <Link className="btn ghost" to="/cart" onClick={() => setDrawer(false)}>View cart</Link>
          </div>
        )}
      </aside>
    </div>
  )
}

export default function App() {
  const { user, logout, cartCount, setDrawer, toast } = useStore()
  const [cats, setCats] = useState([])
  useEffect(() => { api('/categories').then(setCats).catch(() => {}) }, [])
  return (
    <>
      <header className="top">
        <div className="top-row">
          <Link to="/" className="brand"><span className="mark">M</span> Marketly</Link>
          <SearchBox />
          <div className="links">
            {user ? (
              <>
                <NavLink to="/account">Hi, {user.name.split(' ')[0]}</NavLink>
                <NavLink to="/orders">Orders</NavLink>
                {user.role === 'admin' && <NavLink to="/admin">Admin</NavLink>}
                <button className="link" onClick={logout}>Log out</button>
              </>
            ) : (
              <>
                <NavLink to="/login">Log in</NavLink>
                <NavLink to="/register">Sign up</NavLink>
              </>
            )}
            <button className="cart-btn" onClick={() => setDrawer(true)} aria-label={`Open cart, ${cartCount} items`}>🛒 <span className="count">{cartCount}</span></button>
          </div>
        </div>
        <nav className="cats" aria-label="Categories">
          <NavLink to="/products" end>All</NavLink>
          {cats.map(c => <NavLink key={c.name} to={`/products?category=${encodeURIComponent(c.name)}`}>{c.name}</NavLink>)}
          <NavLink to="/products?deals=1" className="deal">Deals</NavLink>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/products" element={<Products />} />
          <Route path="/product/:id" element={<Product />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Protected><Checkout /></Protected>} />
          <Route path="/orders" element={<Protected><Orders /></Protected>} />
          <Route path="/orders/:id" element={<Protected><Orders /></Protected>} />
          <Route path="/account" element={<Protected><Account /></Protected>} />
          <Route path="/admin" element={<Protected admin><Admin /></Protected>} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="*" element={<p className="muted">Page not found. <Link to="/">Go home</Link></p>} />
        </Routes>
      </main>
      <CartDrawer />
      {toast && <div className="toast" role="status">{toast}</div>}
      <footer>
        <p><strong>Marketly</strong> is a demo store for a portfolio. Payments are simulated and no real charges are made. Product images are emoji.</p>
      </footer>
    </>
  )
            }
