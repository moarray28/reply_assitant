import './globals.css'

export const metadata = {
  title: 'CX Reply Assistant',
  description: 'A brand-aware customer support workspace for grounded, human-reviewed replies.',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
