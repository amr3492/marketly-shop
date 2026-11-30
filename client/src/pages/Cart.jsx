import { Link } from 'react-router-dom'
import { money } from '../api'
import { useStore } from '../store'

export default function Cart() {
  const { cart, cartTotal, setQty, removeFromCart } = useStore()
  if (cart.length === 0) return <div className="card empty"><h1>Your cart is empty</h1><p className="muted">Browse the shop and add something you like.</p><Link className="btn" to="/products">Browse products</Link></div>
  const freeLeft = Math.max(0, 5000 - cartTotal)
  return (
    <>
      <h1>Shopping cart</h1>
      <p className={freeLeft ? 'muted' : 'ok'}>{freeLeft ? `Add ${money(freeLeft)} more for free delivery` : 'You get free delivery'}</p>
      <div className="card">
        <ul className="drawer-list">
          {cart.map(l => (
            <li key={l.product.id}>
              <span className="thumb">{l.product.emoji}</span>
              <div>
                <Link to={`/product/${l.product.id}`}><strong>{l.product.name}</strong></Link>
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
        <div className="row end"><p>Subtotal <strong>{money(cartTotal)}</strong></p><Link className="btn" to="/checkout">Proceed to checkout</Link></div>
      </div>
    </>
  )
}
