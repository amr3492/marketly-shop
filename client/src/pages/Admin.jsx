import { useCallback, useEffect, useState } from 'react'
import { api, money, STATUS_LABEL } from '../api'
import { useStore } from '../store'

const STATUSES = ['placed', 'packed', 'out_for_delivery', 'delivered', 'cancelled']
const blank = { name: '', category: '', price: '', stock: '', description: '', emoji: '📦' }

export default function Admin() {
  const { token } = useStore()
  const [tab, setTab] = useState('overview')
  const [stats, setStats] = useState(null)
  const [orders, setOrders] = useState([])
  const [products, setProducts] = useState([])
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api('/admin/stats', { token }).then(setStats).catch(e => setError(e.message))
    api('/admin/orders', { token }).then(setOrders).catch(() => {})
    api('/products').then(setProducts).catch(() => {})
  }, [token])
  useEffect(load, [load])

  async function setStatus(id, status) {
    await api(`/admin/orders/${id}`, { method: 'PATCH', token, body: { status } })
    load()
  }
  async function save(e) {
    e.preventDefault(); setError('')
    try {
      await api(editing ? `/products/${editing}` : '/products', { method: editing ? 'PUT' : 'POST', token, body: form })
      setForm(blank); setEditing(null); load()
    } catch (err) { setError(err.message) }
  }
  async function remove(id) {
    setError('')
    try { await api(`/products/${id}`, { method: 'DELETE', token }); load() } catch (err) { setError(err.message) }
  }
  function edit(p) {
    setEditing(p.id)
    setForm({ name: p.name, category: p.category, price: (p.price_cents / 100).toFixed(2), stock: String(p.stock), description: p.description, emoji: p.emoji })
    setTab('products')
  }

  return (
    <>
      <h1>Admin dashboard</h1>
      <div className="tabs" role="tablist">
        {['overview', 'orders', 'products'].map(t => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : 'ghost'} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
      </div>
      {error && <p role="alert" className="error">{error}</p>}

      {tab === 'overview' && stats && (
        <>
          <div className="stats">
            <div className="card stat"><span className="muted">Revenue</span><strong>{money(stats.revenue_cents)}</strong></div>
            <div className="card stat"><span className="muted">Orders</span><strong>{stats.orders}</strong></div>
            <div className="card stat"><span className="muted">Customers</span><strong>{stats.customers}</strong></div>
          </div>
          <div className="two-col">
            <div className="card"><h2>Top products</h2>{stats.top_products.length === 0 && <p className="muted">No sales yet.</p>}<ul className="plain">{stats.top_products.map(t => <li key={t.name}>{t.name}<span>{t.sold} sold</span></li>)}</ul></div>
            <div className="card"><h2>Low stock</h2>{stats.low_stock.length === 0 && <p className="muted">All stocked.</p>}<ul className="plain">{stats.low_stock.map(t => <li key={t.id}>{t.name}<span>{t.stock} left</span></li>)}</ul></div>
          </div>
          <div className="card"><h2>Orders by status</h2><ul className="plain">{stats.by_status.map(s => <li key={s.status}>{STATUS_LABEL[s.status] || s.status}<span>{s.count}</span></li>)}</ul></div>
        </>
      )}

      {tab === 'orders' && (
        <div className="card scroll">
          <table>
            <thead><tr><th>#</th><th>Customer</th><th>Total</th><th>Slot</th><th>Status</th></tr></thead>
            <tbody>
              {orders.map(o => (
                <tr key={o.id}>
                  <td>{o.id}</td><td>{o.email}</td><td>{money(o.total_cents)}</td><td>{o.slot}</td>
                  <td><select aria-label={`Status of order ${o.id}`} value={o.status} onChange={e => setStatus(o.id, e.target.value)}>{STATUSES.map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></td>
                </tr>
              ))}
            </tbody>
          </table>
          {orders.length === 0 && <p className="muted">No orders yet.</p>}
        </div>
      )}

      {tab === 'products' && (
        <>
          <form className="card form" onSubmit={save}>
            <h2>{editing ? 'Edit product' : 'Add product'}</h2>
            <label>Name<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
            <label>Category<input required value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} /></label>
            <div className="two">
              <label>Price ($)<input required inputMode="decimal" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} /></label>
              <label>Stock<input required inputMode="numeric" value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value })} /></label>
            </div>
            <label>Emoji<input value={form.emoji} onChange={e => setForm({ ...form, emoji: e.target.value })} /></label>
            <label>Description<textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
            <div className="row"><button>{editing ? 'Save changes' : 'Add product'}</button>{editing && <button type="button" className="ghost" onClick={() => { setEditing(null); setForm(blank) }}>Cancel</button>}</div>
          </form>
          <div className="card scroll">
            <table>
              <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th /></tr></thead>
              <tbody>
                {products.map(p => (
                  <tr key={p.id}>
                    <td>{p.emoji} {p.name}</td><td>{p.category}</td><td>{money(p.price_cents)}</td><td>{p.stock}</td>
                    <td className="row"><button className="ghost" onClick={() => edit(p)}>Edit</button><button className="ghost" onClick={() => remove(p.id)}>Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  )
}
