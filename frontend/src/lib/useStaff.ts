import { useOutletContext } from 'react-router'
import type { Schemas } from '../api/client'

/** The signed-in staff member, provided by the app shell to every page. */
export const useCurrentStaff = () => useOutletContext<Schemas['StaffOut']>()
