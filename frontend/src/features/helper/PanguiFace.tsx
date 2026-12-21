/** Pangui's face; the smiling one fades in over it. Hover smiles via the parent's `group`. */
export function PanguiFace({ smiling = false, className = '' }: { smiling?: boolean; className?: string }) {
  return (
    <span aria-hidden className={`relative inline-block shrink-0 ${className}`}>
      <img src="/brand/pangui/pangui.webp" alt="" width={256} height={256} className="size-full" />
      <img
        src="/brand/pangui/pangui-sonrie.webp"
        alt=""
        width={256}
        height={256}
        data-smiling={smiling || undefined}
        className="absolute inset-0 size-full opacity-0 group-hover:opacity-100 data-smiling:opacity-100 motion-safe:transition-opacity motion-safe:duration-[var(--dur-short)]"
      />
    </span>
  )
}
