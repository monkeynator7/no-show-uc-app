import { CheckCircle2, X } from 'lucide-react'
import { useEffect, useSyncExternalStore } from 'react'

interface Notice {
  id: number
  text: string
}

let notices: Notice[] = []
let nextId = 1
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** Confirms a completed action in words, visibly and to screen readers. */
export function announce(text: string): void {
  notices = [...notices.slice(-2), { id: nextId++, text }]
  emit()
}

function dismiss(id: number): void {
  notices = notices.filter((n) => n.id !== id)
  emit()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function Announcer() {
  const list = useSyncExternalStore(subscribe, () => notices)
  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed bottom-4 left-4 z-[60] flex w-[min(26rem,calc(100vw-2rem))] flex-col gap-2">
      {list.map((n) => (
        <NoticeItem key={n.id} notice={n} />
      ))}
    </div>
  )
}

function NoticeItem({ notice }: { notice: Notice }) {
  useEffect(() => {
    const t = window.setTimeout(() => dismiss(notice.id), 6000)
    return () => window.clearTimeout(t)
  }, [notice.id])
  return (
    <div className="pointer-events-auto flex items-start gap-3 rounded-[var(--radius-card)] border border-rule bg-ink px-4 py-3 text-paper shadow-lg">
      <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0" />
      <p className="flex-1 text-sm">{notice.text}</p>
      <button
        type="button"
        onClick={() => dismiss(notice.id)}
        aria-label="Cerrar aviso"
        className="-m-1 inline-flex size-7 cursor-pointer items-center justify-center rounded hover:bg-paper/15"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  )
}
