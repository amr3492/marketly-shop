import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, money, STATUS_LABEL, STATUS_STEPS } from '../api'
import { Spinner } from '../components'
import { useStore } from '../store'

function Tracker({ o }) {
  if (o.status === 'cancelled') return <p className="error">This order was cancelled.</p>
  const idx = STATUS_STEPS.indexOf(o.status)
  return (
    <ol className="track" aria-label="Order progress">
      {STATUS_STEPS.map((s, i) => <li key={s} className={i <= idx ? 'on' : ''}>{STATUS_LABEL[s]}</li>)}
    </ol>
  )
}

export default function Orders() {
  const { id } = useParams()
  const { token } = useStore()
  const [orders, setOrders] = useState(null)
  const [msg, setMsg] = useState('')
  const load = useCallback(() => api('/orders', { token }).then(setOrders).catch(() => setOrders([])), [token])
  useEffect(() => {
    load()
    const t = setInterval(load, 8000)
    return () => clearInterval(t)
  }, [load])

  async function cancel(o) {
    setMsg('')
    try { await api(`/orders/${o.id}/cancel`, { method: 'POST', token }); load() } catch (e) { setMsg(e.message) }
  }

  if (!orders) return <Spinner />
  const shown = id ? orders.filter(o => String(o.id) === id) : orders
  return (
    <>
      <h1>{id ? `Order #${id}` : 'My orders'}</h1>
      {id && <p><Link to="/orders">← All orders</Link></p>}
      {msg && <p role="alert" className="error">{msg}</p>}
      {shown.length === 0 && <p className="muted">No orders yet. <Link to="/products">Start shopping</Link></p>}
      {shown.map(o => (
        <article className="card" key={o.id}>
          <div className="row-head">
            <h2><Link to={`/orders/${o.id}`}>Order #{o.id}</Link></h2>
            <span className={`pill ${o.status}`}>{STATUS_LABEL[o.status] || o.status}</span>
          </div>
          <Tracker o={o} />
          <p className="muted small">Placed {o.created_at.slice(0, 16).replace('T', ' ')} · Slot {o.slot || 'n/a'} · {o.address}</p>
          <ul className="plain">{o.items.map(i => <li key={i.product_id}>{i.quantity} × {i.name} <span>{money(i.price_cents * i.quantity)}</span></li>)}</ul>
          <p className="row end">
            {o.discount_cents > 0 && <span className="ok">Saved {money(o.discount_cents)}{o.promo_code ? ` (${o.promo_code})` : ''}</span>}
            <strong>Total {money(o.total_cents)}</strong>
          </p>
          {o.status === 'placed' && <button className="ghost" onClick={() => cancel(o)}>Cancel order</button>}
        </article>
      ))}
    </>
  )
}
