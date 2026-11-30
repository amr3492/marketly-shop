import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { Price, ProductCard, Spinner, Stars } from '../components'
import { useStore } from '../store'

export default function Product() {
  const { id } = useParams()
  const { token, user, addToCart, wishlist, toggleWishlist } = useStore()
  const [p, setP] = useState(null)
  const [reviews, setReviews] = useState([])
  const [qty, setQty] = useState(1)
  const [form, setForm] = useState({ rating: 5, comment: '' })
  const [msg, setMsg] = useState('')
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    setP(null); setMissing(false); setQty(1)
    api(`/products/${id}`).then(setP).catch(() => setMissing(true))
    api(`/products/${id}/reviews`).then(setReviews).catch(() => {})
  }, [id])

  async function review(e) {
    e.preventDefault()
    setMsg('')
    try {
      await api(`/products/${id}/reviews`, { method: 'POST', token, body: form })
      setReviews(await api(`/products/${id}/reviews`))
      setP(await api(`/products/${id}`))
      setForm({ rating: 5, comment: '' })
      setMsg('Thanks for your review')
    } catch (err) { setMsg(err.message) }
  }

  if (missing) return <p className="muted">Product not found. <Link to="/products">Back to products</Link></p>
  if (!p) return <Spinner />
  const saved = wishlist.includes(p.id)
  return (
    <>
      <p className="crumbs"><Link to="/products">Products</Link> / <Link to={`/products?category=${encodeURIComponent(p.category)}`}>{p.category}</Link> / {p.name}</p>
      <div className="detail">
        <div className="gallery" aria-hidden="true"><div className="big">{p.emoji}</div></div>
        <div className="info">
          <small className="muted">{p.brand}</small>
          <h1>{p.name}</h1>
          <Stars value={p.rating} count={p.review_count} />
          <Price p={p} />
          <p>{p.description}</p>
          <p className={p.stock > 0 && p.stock <= 5 ? 'warn' : 'muted'}>{p.stock === 0 ? 'Out of stock' : p.stock <= 5 ? `Only ${p.stock} left` : 'In stock'}</p>
          {p.stock > 0 && (
            <div className="row">
              <label className="inline">Qty
                <select aria-label="Quantity" value={qty} onChange={e => setQty(Number(e.target.value))}>
                  {Array.from({ length: Math.min(p.stock, 10) }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
                </select>
              </label>
              <button onClick={() => addToCart(p, qty)}>Add to cart</button>
              <button className="ghost" onClick={() => toggleWishlist(p)}>{saved ? '♥ Saved' : '♡ Save'}</button>
            </div>
          )}
          <ul className="perks"><li>Free delivery over $50</li><li>Choose your delivery slot</li><li>Cancel before it is packed</li></ul>
        </div>
      </div>
      <section>
        <h2>Customer reviews</h2>
        {reviews.length === 0 && <p className="muted">No reviews yet.</p>}
        {reviews.map(r => (
          <div className="review" key={r.id}>
            <Stars value={r.rating} /> <strong>{r.name}</strong> <small className="muted">verified buyer · {r.created_at.slice(0, 10)}</small>
            {r.comment && <p>{r.comment}</p>}
          </div>
        ))}
        {user ? (
          <form className="card form" onSubmit={review}>
            <h3>Write a review</h3>
            <label>Rating
              <select value={form.rating} onChange={e => setForm({ ...form, rating: Number(e.target.value) })}>
                {[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} stars</option>)}
              </select>
            </label>
            <label>Comment<textarea value={form.comment} onChange={e => setForm({ ...form, comment: e.target.value })} /></label>
            {msg && <p role="status">{msg}</p>}
            <button>Submit review</button>
            <small className="muted">Only customers who bought this product can review it.</small>
          </form>
        ) : <p className="muted"><Link to="/login">Log in</Link> to review products you bought.</p>}
      </section>
      {p.related.length > 0 && (
        <section>
          <h2>Related items</h2>
          <div className="pgrid">{p.related.map(r => <ProductCard key={r.id} p={r} />)}</div>
        </section>
      )}
    </>
  )
}
