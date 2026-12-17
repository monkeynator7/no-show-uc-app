import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react'
import { getStaffId, setStaffId, type Schemas } from '../api/client'
import { useStaff } from '../api/hooks'

type Staff = Schemas['StaffOut']

interface SessionValue {
  staff: Staff | null
  isLoading: boolean
  signIn: (staff: Staff) => void
  signOut: () => void
}

const SessionContext = createContext<SessionValue | null>(null)

/** Out of scope: real login. The user picks who she is from the staff list. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const staffList = useStaff()
  const [staffId, setId] = useState<string | null>(getStaffId)

  const signIn = useCallback((staff: Staff) => {
    setStaffId(staff.id)
    setId(String(staff.id))
  }, [])
  const signOut = useCallback(() => {
    setStaffId(null)
    setId(null)
  }, [])

  const value = useMemo<SessionValue>(
    () => ({
      staff: staffList.data?.find((s) => String(s.id) === staffId) ?? null,
      isLoading: staffList.isLoading,
      signIn,
      signOut,
    }),
    [staffList.data, staffList.isLoading, staffId, signIn, signOut],
  )
  return <SessionContext value={value}>{children}</SessionContext>
}

export function useSession(): SessionValue {
  const value = use(SessionContext)
  if (!value) throw new Error('useSession must be used inside SessionProvider')
  return value
}
