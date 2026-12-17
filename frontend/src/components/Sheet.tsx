import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'

interface SheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  side?: 'right' | 'center'
  children: ReactNode
}

/** Modal surface: a side sheet for records, a centred dialog for short forms. */
export function Sheet({ open, onOpenChange, title, description, side = 'right', children }: SheetProps) {
  const position =
    side === 'right'
      ? 'inset-y-0 right-0 w-full max-w-md border-l data-[state=open]:animate-[sheet-in_var(--dur-short)_var(--ease-out)]'
      : 'top-1/2 left-1/2 w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-card)] border'
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/40" />
        <Dialog.Content
          className={`fixed z-50 flex max-h-dvh flex-col border-rule bg-paper text-ink shadow-xl ${position}`}
          aria-describedby={description ? undefined : undefined}
        >
          <div className="flex items-start gap-3 border-b border-rule px-5 py-4">
            <div className="flex-1">
              <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
              {description && <Dialog.Description className="mt-0.5 text-sm text-muted">{description}</Dialog.Description>}
            </div>
            <Dialog.Close
              aria-label="Cerrar"
              className="inline-flex size-9 cursor-pointer items-center justify-center rounded-[var(--radius-control)] text-muted hover:bg-paper-3 hover:text-ink"
            >
              <X aria-hidden className="size-5" />
            </Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
