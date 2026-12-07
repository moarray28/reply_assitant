'use client'

import { useState } from 'react'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Unable to sign in.')
      window.location.assign('/')
    } catch (loginError) {
      setError(loginError.message || 'Unable to sign in.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="login-shell">
      <section className="login-story">
        <div className="login-brand brand-lockup"><span className="brand-mark">cx</span><span><span className="brand-name">CX Reply Assistant</span><span className="brand-caption">customer care workspace</span></span></div>
        <div className="login-hero login-story-content">
          <span className="pill"><span className="status-dot" /> Human-led · AI-assisted</span>
          <h1>Support that feels <span>thoughtful.</span></h1>
          <p>A calmer workspace for customer conversations. Find the right policy, shape a helpful reply, and keep your team in control.</p>
          <div className="login-feature-list"><span className="login-feature">Brand-aware knowledge</span><span className="login-feature">Human-reviewed replies</span><span className="login-feature">Private by design</span></div>
        </div>
        <p className="login-footnote">CX REPLY ASSISTANT <span className="login-footnote-divider">·</span> PRIVATE WORKSPACE</p>
      </section>
      <section className="login-form-side">
        <form onSubmit={handleSubmit} className="login-card">
          <p className="eyebrow">Welcome back</p>
          <h2>Sign in to your workspace</h2>
          <p>Use your app-managed team credentials to continue.</p>
          <div className="login-form">
            <label htmlFor="email"><span className="field-label">Email address</span><input id="email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" className="dark-input" /></label>
            <label htmlFor="password"><span className="field-label">Password</span><input id="password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" className="dark-input" /></label>
            {error && <p role="alert" className="notice">{error}</p>}
            <button type="submit" disabled={isSubmitting} className="btn btn-primary login-submit">{isSubmitting ? 'Signing in...' : 'Sign in'} <span aria-hidden="true">→</span></button>
          </div>
          <p className="login-security"><span className="login-shield">◈</span> Protected with a secure, app-managed session</p>
        </form>
      </section>
    </div>
  )
}
