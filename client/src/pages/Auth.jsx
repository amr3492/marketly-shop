import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useStore } from '../store'

function AuthForm({ mode }) {
  const { login } = useStore()
  const nav = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const reg = mode === 'register'
  const set = k => e => setForm({ ...form, [k]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    setError(''); setBusy(true)
    try {
      const data = await api(reg ? '/auth/register' : '/auth/login', { method: 'POST', body: { ...form, email: form.email.trim() } })
      login(data)
      nav('/')
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  return (
    <form className="card form narrow" onSubmit={submit}>
      <h1>{reg ? 'Create your account' : 'Log in'}</h1>
      {reg && <label>Name<input required value={form.name} onChange={set('name')} autoComplete="name" /></label>}
      <label>Email<input required type="email" value={form.email} onChange={set('email')} autoComplete="email" /></label>
      <label>Password<input required type="password" minLength={reg ? 6 : undefined} value={form.password} onChange={set('password')} autoComplete={reg ? 'new-password' : 'current-password'} /></label>
      {error && <p role="alert" className="error">{error}</p>}
      <button disabled={busy}>{busy ? 'Please wait…' : reg ? 'Sign up' : 'Log in'}</button>
      <p className="muted">{reg ? <>Already have an account? <Link to="/login">Log in</Link></> : <>New here? <Link to="/register">Create an account</Link></>}</p>
      {!reg && <p className="muted small">Demo admin: admin@shop.test / admin123</p>}
    </form>
  )
}
export const Login = () => <AuthForm mode="login" />
export const Register = () => <AuthForm mode="register" />
