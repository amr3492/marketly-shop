import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { ProductCard, Spinner } from '../components'

export default function Products() {
  const [params, setParams] = useSearchParams()
  const [items, setItems] = useState(null)
  const [cats, setCats] = useState([])
  const f = {
    search: params.get('search') || '', category: params.get('category') || '', sort: params.get('sort') || '',
    min: params.get('min') || '', max: params.get('max') || '', deals: params.get('deals') || '', inStock: params.get('inStock') || '',
  }
  const key = params.toString()
  useEffect(() => { api('/categories').then(setCats).catch(() => {}) }, [])
  useEffect(() => {
    const qs = new URLSearchParams(key)
    api('/products?' + qs.toString()).then(setItems).catch(() => setItems([]))
  }, [key])

  function set(name, value) {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value); else next.delete(name)
    setParams(next)
  }

  return (
    <div className="listing">
      <aside className="filters" aria-label="Filters">
        <h2>Filters</h2>
        <label>Category
          <select value={f.category} onChange={e => set('category', e.target.value)}>
            <option value="">All</option>
            {cats.map(c => <option key={c.name}>{c.name}</option>)}
          </select>
        </label>
        <div className="two">
          <label>Min $<input inputMode="decimal" value={f.min} onChange={e => set('min', e.target.value)} /></label>
          <label>Max $<input inputMode="decimal" value={f.max} onChange={e => set('max', e.target.value)} /></label>
        </div>
        <label className="check"><input type="checkbox" checked={!!f.deals} onChange={e => set('deals', e.target.checked ? '1' : '')} /> Deals only</label>
        <label className="check"><input type="checkbox" checked={!!f.inStock} onChange={e => set('inStock', e.target.checked ? '1' : '')} /> In stock</label>
        <button className="ghost" onClick={() => setParams({})}>Clear filters</button>
      </aside>
      <section>
        <div className="row-head">
          <h1>{f.search ? `Results for "${f.search}"` : f.category || (f.deals ? 'Deals' : 'All products')}</h1>
          <label className="inline">Sort
            <select aria-label="Sort" value={f.sort} onChange={e => set('sort', e.target.value)}>
              <option value="">Featured</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
              <option value="rating">Top rated</option>
              <option value="newest">Newest</option>
            </select>
          </label>
        </div>
        {!items ? <Spinner /> : items.length === 0 ? <p className="muted">No products match. Try clearing a filter.</p> : (
          <>
            <p className="muted">{items.length} product{items.length === 1 ? '' : 's'}</p>
            <div className="pgrid">{items.map(p => <ProductCard key={p.id} p={p} />)}</div>
          </>
        )}
      </section>
    </div>
  )
}
