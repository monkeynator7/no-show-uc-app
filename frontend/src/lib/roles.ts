import type { Schemas } from '../api/client'

type Role = Schemas['StaffRole']

/** The roles as the challenge names them, shown wherever the person is identified. */
export const ROLE_LABEL: Record<Role, string> = {
  secretary: 'Secretaria de admisión',
  manager: 'Jefa del centro',
}

/** The slot panel answers the manager's question (story 5); secretaries work from the agenda. */
export const canSeePanel = (role: Role) => role === 'manager'
