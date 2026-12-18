import { ArrowRight } from 'lucide-react'
import { useNavigate } from 'react-router'
import { useStaff } from '../../api/hooks'
import { ErrorState, Skeleton } from '../../components/ui'
import { ModeToggle } from '../../components/ModeToggle'
import { ROLE_LABEL } from '../../lib/roles'
import { useSession } from '../../lib/session'

const ROLE_HINT = {
  secretary: 'Agenda del día, cancelaciones y lista de espera',
  manager: 'Panel de cupos recuperados; agenda solo lectura',
} as const

export function StartScreen() {
  const staff = useStaff()
  const { signIn } = useSession()
  const navigate = useNavigate()
  return (
    <div className="flex min-h-dvh flex-col bg-paper-2">
      <header className="border-b-4 border-brand-line bg-brand text-brand-ink [&_:focus-visible]:outline-brand-ink">
        <div className="mx-auto flex h-14 max-w-5xl items-center px-6">
          <img src="/brand/uc-christus-wordmark.png" alt="UC Christus" width={124} height={14} className="h-3.5 w-auto" />
          <ModeToggle className="ml-auto text-brand-ink hover:bg-brand-ink/12" />
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-5xl flex-1 content-center gap-10 px-6 py-12 md:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] md:gap-16">
        <div className="self-center">
          <h1 className="text-3xl font-semibold text-accent md:text-4xl">Cupos que no se pierden</h1>
          <p className="mt-4 max-w-[46ch] text-lg text-ink-2">
            Cuando alguien cancela, el cupo pasa a la persona correcta de la lista de espera.
          </p>
        </div>
        <section aria-labelledby="who" className="rounded-[var(--radius-card)] border border-rule bg-paper p-6">
          <h2 id="who" className="text-lg font-semibold">¿Quién eres?</h2>
          <p className="mt-1 text-sm text-muted">Prototipo sin contraseña, con datos ficticios.</p>
          <div className="mt-5 flex flex-col gap-2">
            {staff.isPending &&
              [0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}
            {staff.isError && <ErrorState message={staff.error.message} onRetry={() => staff.refetch()} />}
            {staff.data?.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  signIn(s)
                  // The manager's question is the dashboard; the secretary works from the agenda.
                  navigate(s.role === 'manager' ? '/panel' : '/')
                }}
                className="group flex min-h-16 cursor-pointer items-center gap-3 rounded-[var(--radius-control)] border border-rule bg-paper px-4 py-3 text-left hover:border-accent hover:bg-accent-soft"
              >
                <span className="flex-1">
                  <span className="block font-medium text-ink">{s.full_name}</span>
                  <span className="block text-sm font-medium text-accent">{ROLE_LABEL[s.role]}</span>
                  <span className="block text-sm text-muted">{ROLE_HINT[s.role]}</span>
                </span>
                <ArrowRight aria-hidden className="size-5 text-muted group-hover:text-accent" />
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}
