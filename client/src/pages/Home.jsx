import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { ProductCard, Spinner } from '../components'

const ICONS = { Electronics: '💻', Stationery: '✏️', Home: '🏠', Fitness: '🏋️', Kitchen: '🍳', Books: '📚', Fashion: '👕' }

export default function Home() {
  const [products, setProducts] = useState(null)
  const [cats, setCats] = useState([])
  useEffect(() => {
    api('/products').then(setProducts).catch(() => setProducts([]))
    api('/categories').then(setCats).catch(() => {})
  }, [])
  if (!products) return <Spinner />
  const deals = products.filter(p => p.old_price_cents).slice(0, 4)
  const top = [...products].sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 4)
  const fresh = [...products].sort((a, b) => b.id - a.id).slice(0, 4)
  return (
    <>
      <section className="hero">
        <div>
          <h1>Everything you need, delivered when you want it.</h1>
          <p>Pick a delivery slot at checkout. Free delivery on orders over $50. Use code <strong>WELCOME10</strong> for 10% off.</p>
          <Link className="btn light" to="/products">Start shopping</Link>
        </div>
        <div className="hero-art" aria-hidden="true">🛍️</div>
      </section>
      <section className="tiles" aria-label="Shop by category">
        {cats.map(c => (
          <Link key={c.name} to={`/products?category=${encodeURIComponent(c.name)}`} className="tile">
            <span>{ICONS[c.name] || '📦'}</span>{c.name}<small className="muted">{c.count} items</small>
          </Link>
        ))}
      </section>
      <Row title="Today's deals" link="/products?deals=1" items={deals} />
      <Row title="Top rated" link="/products?sort=rating" items={top} />
      <Row title="New arrivals" link="/products?sort=newest" items={fresh} />
    </>
  )
}

function Row({ title, link, items }) {
  if (items.length === 0) return null
  return (
    <section>
      <div className="row-head"><h2>{title}</h2><Link to={link}>See all</Link></div>
      <div className="pgrid">{items.map(p => <ProductCard key={p.id} p={p} />)}</div>
    </section>
  )
}
