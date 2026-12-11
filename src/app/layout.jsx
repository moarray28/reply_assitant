import './globals.css'

export const metadata = {
  title: 'CX Reply Assistant',
  description: 'Find current brand policy, prepare an evidence-based customer response, and keep the employee in control.',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
