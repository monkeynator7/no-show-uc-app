import { Outlet } from 'react-router'
import { Header } from './components/Header'
import { SmallScreenNotice } from './components/SmallScreenNotice'
import { PanguiButton } from './features/helper/PanguiButton'
import { StartScreen } from './features/session/StartScreen'
import { Announcer } from './lib/announcer'
import { useSession } from './lib/session'

export default function App() {
  const { staff, isLoading } = useSession()
  if (isLoading) return <div aria-busy className="min-h-dvh bg-paper" />
  if (!staff)
    return (
      <>
        <StartScreen />
        <SmallScreenNotice />
      </>
    )
  return (
    <div className="flex h-dvh flex-col">
      <SmallScreenNotice />
      <a
        href="#contenido"
        className="sr-only z-50 rounded-[var(--radius-control)] bg-paper px-3 py-2 text-sm font-medium text-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:px-3 focus:py-2"
      >
        Saltar al contenido
      </a>
      <Header staff={staff} />
      <div id="contenido" tabIndex={-1} className="flex min-h-0 flex-1 flex-col focus-visible:-outline-offset-2">
        <Outlet context={staff} />
      </div>
      <PanguiButton staff={staff} />
      <Announcer />
    </div>
  )
}
