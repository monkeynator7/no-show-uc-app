const CONTROL = 'a[href], button, input, select, textarea, summary, [role="button"], [role="tab"], [tabindex]:not([tabindex="-1"])'

/** Whether `el` sits on top of a control the user might need, sampled on a 3x3 grid. */
export function coversControl(el: HTMLElement): boolean {
  const box = el.getBoundingClientRect()
  if (box.width === 0) return false
  for (const fx of [0.2, 0.5, 0.8]) {
    for (const fy of [0.2, 0.5, 0.8]) {
      const below = document.elementsFromPoint(box.left + box.width * fx, box.top + box.height * fy)
      if (below.some((node) => !el.contains(node) && node.closest(CONTROL) && !el.contains(node.closest(CONTROL)))) return true
    }
  }
  return false
}
