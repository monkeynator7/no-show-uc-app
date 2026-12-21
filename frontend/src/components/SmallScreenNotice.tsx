import { Monitor } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Sheet } from './Sheet'
import { Button } from './ui'

/** Below this width the agenda grid and the header no longer fit. */
const QUERY = '(max-width: 1023px)'
const DISMISSED = 'small-screen-notice-dismissed'

/** Warns once per visit that the app is built for a desktop screen. */
export function SmallScreenNotice() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (typeof window.matchMedia !== 'function' || sessionStorage.getItem(DISMISSED)) return
    const media = window.matchMedia(QUERY)
    const update = () => setOpen(media.matches && !sessionStorage.getItem(DISMISSED))
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  const close = () => {
    sessionStorage.setItem(DISMISSED, '1')
    setOpen(false)
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => !next && close()}
      side="center"
      title="Mejor en un computador"
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <Monitor aria-hidden className="mt-0.5 size-6 shrink-0 text-accent" />
          <p className="text-[0.9375rem] text-ink-2">
            Esta app está hecha para verse en escritorio, donde la agenda muestra a todos los
            profesionales a la vez. En esta pantalla parte de la información puede quedar cortada.
            La versión móvil viene más adelante.
          </p>
        </div>
        <Button variant="primary" onClick={close} className="self-end">
          Entendido
        </Button>
      </div>
    </Sheet>
  )
}
