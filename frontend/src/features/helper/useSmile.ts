import { useCallback, useEffect, useRef, useState } from 'react'

const SMILE_MS = 900

/** A short smile each time Pangui helps. */
export function useSmile() {
  const [smiling, setSmiling] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const smile = useCallback(() => {
    clearTimeout(timer.current)
    setSmiling(true)
    timer.current = setTimeout(() => setSmiling(false), SMILE_MS)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  return { smiling, smile }
}
