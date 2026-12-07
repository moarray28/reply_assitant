'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'

function AppLayout({ user, children }) {
  const router = useRouter()
  const pathname = usePathname()
  const [logoutError, setLogoutError] = useState('')

  const handleLogout = async () => {
    setLogoutError('')
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' })
      if (!response.ok) throw new Error('Unable to log out.')
      router.replace('/login')
      router.refresh()
    } catch (error) {
      setLogoutError(error.message || 'Unable to log out.')
    }
  }

  const initials = (user?.email || 'Agent').slice(0, 1).toUpperCase()
  const links = [
    { href: '/', label: 'Inbox', icon: '◫' },
    { href: '/knowledge', label: 'Knowledge', icon: '◇' },
    { href: '/insights', label: 'Insights', icon: '◷' },
    ...(user?.role === 'admin' ? [{ href: '/agents', label: 'Team', icon: '◎' }] : []),
  ]

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link href="/" className="brand-lockup" aria-label="CX Reply Assistant home">
          <span className="brand-mark">cx</span>
          <span><span className="brand-name">CX Reply Assistant</span><span className="brand-caption">customer care workspace</span></span>
        </Link>
        <div className="topbar-right">
          <nav className="main-nav" aria-label="Main navigation">
            {links.map(({ href, label, icon }) => (
              <Link key={href} href={href} className={`nav-link ${pathname === href ? 'nav-link-active' : ''}`}>
                <span className="nav-icon" aria-hidden="true">{icon}</span>{label}
              </Link>
            ))}
          </nav>
          <div className="profile-chip">
            <span className="avatar">{initials}</span>
            <span><span className="profile-email">{user?.email || 'Agent'}</span><span className="profile-role">{user?.role || 'agent'}</span></span>
          </div>
          <button type="button" onClick={handleLogout} className="logout-button">Sign out</button>
        </div>
      </header>
      {logoutError && <p role="alert" className="notice" style={{ margin: '16px clamp(18px, 4vw, 56px) 0' }}>{logoutError}</p>}
      <main className="app-main">{children}</main>
    </div>
  )
}

export default function AppLayoutClient({ user, children }) {
  return (
    <AppLayout user={user}>
      {children}
    </AppLayout>
  )
}
