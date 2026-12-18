import { useQuery } from '@tanstack/react-query'

import { getMatches } from './matchApi'
import { matchKeys } from './matchKeys'

export const useReadMatches = () => useQuery({ queryKey: matchKeys.list(), queryFn: getMatches })
