import { LogOut } from 'lucide-react'
import { NavLink, useSearchParams } from 'react-router'
import type { Schemas } from '../api/client'
import { DemoClock } from '../features/demo/DemoClock'
import { canSeePanel, ROLE_LABEL } from '../lib/roles'
import { useSession } from '../lib/session'
import { ModeToggle } from './ModeToggle'

const NAV = [
  ['/', 'Agenda'],
  ['/recordatorios', 'Recordatorios'],
] as const
const PANEL = ['/panel', 'Panel de cupos'] as const
/** Agenda and reminders share the chosen day, so moving between them keeps it. */
const SHARES_DAY = new Set<string>(['/', '/recordatorios'])

export function Header({ staff }: { staff: Schemas['StaffOut'] }) {
  const { signOut } = useSession()
  const [params] = useSearchParams()
  const day = params.get('fecha')
  return (
    <header className="border-b-4 border-brand-line bg-brand text-brand-ink [&_:focus-visible]:outline-brand-ink">
      <div className="flex h-14 items-center gap-4 px-4 lg:px-6">
        <img src="/brand/uc-christus-wordmark.png" alt="UC Christus" width={124} height={14} className="h-3.5 w-auto" />
        <span aria-hidden className="h-6 w-px bg-brand-ink/30" />
        <p className="hidden text-[0.9375rem] font-semibold xl:block">Cupos que no se pierden</p>
        <nav aria-label="Secciones" className="flex h-full items-stretch gap-1">
          {(canSeePanel(staff.role) ? [...NAV, PANEL] : NAV).map(([to, label]) => (
            <NavLink
              key={to}
              to={day && SHARES_DAY.has(to) ? `${to}?fecha=${day}` : to}
              end
              className="flex items-center border-b-4 border-transparent px-3 pt-1 text-sm font-medium text-brand-ink/80 hover:text-brand-ink aria-[current=page]:border-brand-ink aria-[current=page]:text-brand-ink"
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <DemoClock />
          <p className="hidden px-3 text-sm sm:block">
            <span className="font-medium">{staff.full_name}</span>
            <span className="hidden text-brand-ink/75 xl:inline">, {ROLE_LABEL[staff.role]}</span>
          </p>
          <ModeToggle className="text-brand-ink hover:bg-brand-ink/12" />
          <button
            type="button"
            onClick={signOut}
            aria-label="Cambiar de usuaria"
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-[var(--radius-control)] text-brand-ink hover:bg-brand-ink/12"
          >
            <LogOut aria-hidden className="size-5" />
          </button>
        </div>
      </div>
    </header>
  )
}
