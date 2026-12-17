import { LogOut } from 'lucide-react'
import type { Schemas } from '../api/client'
import { DemoClock } from '../features/demo/DemoClock'
import { useSession } from '../lib/session'
import { ModeToggle } from './ModeToggle'

const ROLE_LABEL: Record<Schemas['StaffRole'], string> = { secretary: 'Secretaría', manager: 'Jefatura' }

export function Header({ staff }: { staff: Schemas['StaffOut'] }) {
  const { signOut } = useSession()
  return (
    <header className="border-b-4 border-brand-line bg-brand text-brand-ink [&_:focus-visible]:outline-brand-ink">
      <div className="flex h-14 items-center gap-4 px-4 lg:px-6">
        <img src="/brand/uc-christus-wordmark.png" alt="UC Christus" width={124} height={14} className="h-3.5 w-auto" />
        <span aria-hidden className="h-6 w-px bg-brand-ink/30" />
        <p className="text-[0.9375rem] font-semibold">Cupos que no se pierden</p>
        <div className="ml-auto flex items-center gap-1">
          <DemoClock />
          <p className="hidden px-3 text-sm sm:block">
            <span className="font-medium">{staff.full_name}</span>
            <span className="text-brand-ink/75">, {ROLE_LABEL[staff.role]}</span>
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
