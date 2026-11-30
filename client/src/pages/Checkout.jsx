import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, money } from '../api'
import { useStore } from '../store'

const STEPS = ['Address', 'Delivery', 'Payment', 'Review']

export default function Checkout() {
  const { cart, cartTotal, token, clearCart } = useStore()
  const [step, setStep] = useState(0)
  const [addresses, setAddresses] = useState([])
  const [slots, setSlots] = useState([])
  const [addrId, setAddrId] = useState('')
  const [newAddr, setNewAddr] = useState({ label: 'Home', line: '', city: '', phone: '' })
  const [slot, setSlot] = useState('')
  const [card, setCard] = useState({ number: '4242 4242 4242 4242', name: '', exp: '12/30', cvc: '123' })
  const [promoInput, setPromoInput] = useState('')
  const [promo, setPromo] = useState('')
  const [price, setPrice] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)

  useEffect(() => {
    api('/addresses', { token }).then(a => { setAddresses(a); if (a[0]) setAddrId(String(a[0].id)) }).catch(() => {})
    api('/slots').then(s => { setSlots(s); setSlot(s[0] || '') }).catch(() => {})
  }, [token])
  useEffect(() => {
    api('/promos/validate', { method: 'POST', body: { subtotal: cartTotal, code: promo || undefined } })
      .then(r => { setPrice(r); setError('') })
      .catch(e => { setPromo(''); setError(e.message) })
  }, [cartTotal, promo])

  async function addAddress() {
    try {
      const a = await api('/addresses', { method: 'POST', token, body: newAddr })
      setAddresses(list => [...list, a]); setAddrId(String(a.id)); setError(''); return true
    } catch (e) { setError(e.message); return false }
  }

  async function next() {
    setError('')
    if (step === 0 && !addrId) { if (!(await addAddress())) return }
    if (step === 1 && !slot) return setError('Choose a delivery slot')
    if (step === 2 && card.number.replace(/\D/g, '').length < 12) return setError('Enter a valid card number')
    setStep(s => s + 1)
  }

  async function place() {
    setBusy(true); setError('')
    try {
      const order = await api('/orders', { method: 'POST', token, body: { addressId: Number(addrId), slot, promoCode: promo || undefined, card: { number: card.number }, items: cart.map(l => ({ productId: l.product.id, quantity: l.quantity })) } })
      clearCart(); setDone(order)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  if (done) return <div className="card empty"><h1>Thank you! 🎉</h1><p>Order #{done.id} placed. Total {money(done.total_cents)}.</p><Link className="btn" to={`/orders/${done.id}`}>Track your order</Link></div>
  if (cart.length === 0) return <p className="muted">Your cart is empty. <Link to="/products">Browse products</Link></p>

  const total = price ? price.total : cartTotal
  const addr = addresses.find(a => String(a.id) === addrId)
  return (
    <div className="checkout">
      <div>
        <ol className="steps" aria-label="Checkout steps">
          {STEPS.map((s, i) => <li key={s} className={i === step ? 'cur' : i < step ? 'done' : ''}>{i + 1}. {s}</li>)}
        </ol>
        <div className="card form">
          {step === 0 && (
            <>
              <h2>Delivery address</h2>
              {addresses.map(a => (
                <label key={a.id} className="check box"><input type="radio" name="addr" checked={addrId === String(a.id)} onChange={() => setAddrId(String(a.id))} /> <span><strong>{a.label}</strong><br />{a.line}, {a.city}{a.phone && ` (${a.phone})`}</span></label>
              ))}
              {(addresses.length === 0 || !addrId) && (
                <>
                  <label>Label<input value={newAddr.label} onChange={e => setNewAddr({ ...newAddr, label: e.target.value })} /></label>
                  <label>Street address<input value={newAddr.line} onChange={e => setNewAddr({ ...newAddr, line: e.target.value })} /></label>
                  <label>City<input value={newAddr.city} onChange={e => setNewAddr({ ...newAddr, city: e.target.value })} /></label>
                  <label>Phone<input value={newAddr.phone} onChange={e => setNewAddr({ ...newAddr, phone: e.target.value })} /></label>
                </>
              )}
              {addresses.length > 0 && <button type="button" className="link" onClick={() => setAddrId('')}>Use a new address</button>}
            </>
          )}
          {step === 1 && (
            <>
              <h2>Delivery slot</h2>
              {slots.map(s => <label key={s} className="check box"><input type="radio" name="slot" checked={slot === s} onChange={() => setSlot(s)} /> {s}</label>)}
            </>
          )}
          {step === 2 && (
            <>
              <h2>Payment (demo)</h2>
              <p className="muted small">This is a simulation. No real payment is made. Use test card 4242 4242 4242 4242.</p>
              <label>Card number<input inputMode="numeric" value={card.number} onChange={e => setCard({ ...card, number: e.target.value })} autoComplete="off" /></label>
              <label>Name on card<input value={card.name} onChange={e => setCard({ ...card, name: e.target.value })} autoComplete="off" /></label>
              <div className="two">
                <label>Expiry<input value={card.exp} onChange={e => setCard({ ...card, exp: e.target.value })} autoComplete="off" /></label>
                <label>CVC<input value={card.cvc} onChange={e => setCard({ ...card, cvc: e.target.value })} autoComplete="off" /></label>
              </div>
            </>
          )}
          {step === 3 && (
            <>
              <h2>Review your order</h2>
              <p><strong>Deliver to:</strong> {addr ? `${addr.label}: ${addr.line}, ${addr.city}` : '—'}</p>
              <p><strong>Slot:</strong> {slot}</p>
              <p><strong>Card:</strong> •••• {card.number.replace(/\D/g, '').slice(-4)}</p>
            </>
          )}
          {error && <p role="alert" className="error">{error}</p>}
          <div className="row">
            {step > 0 && <button type="button" className="ghost" onClick={() => setStep(step - 1)}>Back</button>}
            {step < 3 ? <button type="button" onClick={next}>Continue</button> : <button type="button" disabled={busy} onClick={place}>{busy ? 'Placing…' : `Place order · ${money(total)}`}</button>}
          </div>
        </div>
      </div>
      <aside className="card summary">
        <h2>Order summary</h2>
        <ul className="plain">{cart.map(l => <li key={l.product.id}>{l.quantity} × {l.product.name} <span>{money(l.product.price_cents * l.quantity)}</span></li>)}</ul>
        <div className="promo">
          <input aria-label="Promo code" placeholder="Promo code" value={promoInput} onChange={e => setPromoInput(e.target.value)} />
          <button type="button" className="ghost" onClick={() => setPromo(promoInput.trim())}>Apply</button>
        </div>
        <dl>
          <dt>Subtotal</dt><dd>{money(cartTotal)}</dd>
          {price && price.discount > 0 && <><dt>Discount</dt><dd className="ok">-{money(price.discount)}</dd></>}
          <dt>Delivery</dt><dd>{price ? (price.delivery ? money(price.delivery) : 'Free') : '…'}</dd>
          <dt><strong>Total</strong></dt><dd><strong>{money(total)}</strong></dd>
        </dl>
      </aside>
    </div>
  )
}
