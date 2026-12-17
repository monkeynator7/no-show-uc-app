import { Moon, Sun } from 'lucide-react'
import { useState } from 'react'
import { currentMode, setMode, type Mode } from '../lib/mode'

export function ModeToggle({ className = '' }: { className?: string }) {
  const [mode, setState] = useState<Mode>(currentMode)
  const next: Mode = mode === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      onClick={() => {
        setMode(next)
        setState(next)
      }}
      aria-label={next === 'dark' ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'}
      className={`inline-flex size-10 cursor-pointer items-center justify-center rounded-[var(--radius-control)] ${className}`}
    >
      {mode === 'dark' ? <Sun aria-hidden className="size-5" /> : <Moon aria-hidden className="size-5" />}
    </button>
  )
}
