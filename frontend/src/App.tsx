import { Header } from './components/Header'
import { AgendaPage } from './features/agenda/AgendaPage'
import { StartScreen } from './features/session/StartScreen'
import { Announcer } from './lib/announcer'
import { useSession } from './lib/session'

export default function App() {
  const { staff, isLoading } = useSession()
  if (isLoading) return <div aria-busy className="min-h-dvh bg-paper" />
  if (!staff) return <StartScreen />
  return (
    <div className="flex h-dvh flex-col">
      <Header staff={staff} />
      <AgendaPage staff={staff} />
      <Announcer />
    </div>
  )
}
