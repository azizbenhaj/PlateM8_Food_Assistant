import { BackgroundDecor } from '../Graphics.jsx'

export default function Layout({ children }) {
  return (
    <div className="app-shell">
      <BackgroundDecor />
      <main className="page">{children}</main>
    </div>
  )
}
