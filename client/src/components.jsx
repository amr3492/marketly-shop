import { Link } from 'react-router-dom'
import { discountPct, money } from './api'
import { useStore } from './store'

export function Stars({ value = 0, count }) {
  const v = Math.round(value || 0)
  return (
    <span className="stars" aria-label={`${value || 0} out of 5`}>
      {'★'.repeat(v)}<span className="off">{'★'.repeat(5 - v)}</span>
      {count !== undefined && <small className="muted"> ({count})</small>}
    </span>
  )
}

export function Price({ p }) {
  const pct = discountPct(p)
  return (
    <span className="price">
      <strong>{money(p.price_cents)}</strong>
      {pct > 0 && <><s className="muted">{money(p.old_price_cents)}</s><span className="badge">-{pct}%</span></>}
    </span>
  )
}

export function ProductCard({ p }) {
  const { addToCart, wishlist, toggleWishlist } = useStore()
  const saved = wishlist.includes(p.id)
  return (
    <article className="pcard">
      <button className={`heart ${saved ? 'on' : ''}`} aria-label={saved ? `Remove ${p.name} from wishlist` : `Save ${p.name}`} onClick={() => toggleWishlist(p)}>{saved ? '♥' : '♡'}</button>
      <Link to={`/product/${p.id}`} className="pimg" aria-label={p.name}>{p.emoji}</Link>
      <small className="muted">{p.brand}</small>
      <Link to={`/product/${p.id}`} className="pname">{p.name}</Link>
      <Stars value={p.rating} count={p.review_count} />
      <Price p={p} />
      {p.stock === 0 ? <span className="muted">Out of stock</span> : <button onClick={() => addToCart(p)}>Add to cart</button>}
    </article>
  )
}

export function Spinner() { return <p className="muted" role="status">Loading…</p> }
