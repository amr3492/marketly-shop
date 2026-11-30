import { useEffect, useState } from 'react'
import { api } from '../api'
import { ProductCard } from '../components'
import { useStore } from '../store'

export default function Account() {
  const { token, user, wishlist } = useStore()
  const [addresses, setAddresses] = useState([])
  const [items, setItems] = useState([])
  const [form, setForm] = useState({ label: '', line: '', city: '', phone: '' })
  const [error, setError] = useState('')

  useEffect(() => { api('/addresses', { token }).then(setAddresses).catch(() => {}) }, [token])
  useEffect(() => { api('/wishlist', { token }).then(setItems).catch(() => {}) }, [token, wishlist])

  async function add(e) {
    e.preventDefault()
    setError('')
    try {
      const a = await api('/addresses', { method: 'POST', token, body: form })
      setAddresses(l => [...l, a]); setForm({ label: '', line: '', city: '', phone: '' })
    } catch (err) { setError(err.message) }
  }
  async function remove(id) {
    await api(`/addresses/${id}`, { method: 'DELETE', token })
    setAddresses(l => l.filter(a => a.id !== id))
  }

  return (
    <>
      <h1>My account</h1>
      <p className="muted">{user?.name} · {user?.email}</p>
      <section>
        <h2>Address book</h2>
        <div className="addr-grid">
          {addresses.map(a => (
            <div className="card" key={a.id}>
              <strong>{a.label}</strong><p>{a.line}<br />{a.city}{a.phone && <><br />{a.phone}</>}</p>
              <button className="ghost" aria-label={`Delete address ${a.label}`} onClick={() => remove(a.id)}>Delete</button>
            </div>
          ))}
        </div>
        <form className="card form" onSubmit={add}>
          <h3>Add an address</h3>
          <label>Label<input required value={form.label} onChange={e => setForm({ ...form, label: e.target.value })} placeholder="Home" /></label>
          <label>Street address<input required value={form.line} onChange={e => setForm({ ...form, line: e.target.value })} /></label>
          <label>City<input required value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} /></label>
          <label>Phone<input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></label>
          {error && <p role="alert" className="error">{error}</p>}
          <button>Save address</button>
        </form>
      </section>
      <section>
        <h2>Wishlist</h2>
        {items.length === 0 ? <p className="muted">Nothing saved yet. Tap the heart on any product.</p> : <div className="pgrid">{items.map(p => <ProductCard key={p.id} p={{ ...p, rating: null, review_count: 0 }} />)}</div>}
      </section>
    </>
  )
}
