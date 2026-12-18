import { useQuery } from '@tanstack/react-query'

import { getMe } from './meApi'
import { meKeys } from './meKeys'

export const useReadMe = () => useQuery({ queryKey: meKeys.detail(), queryFn: getMe })
