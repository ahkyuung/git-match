import { useQuery } from '@tanstack/react-query'

import { getMatch } from './matchApi'
import { matchKeys } from './matchKeys'

export const useReadMatch = (matchId: number) => useQuery({ queryKey: matchKeys.detail(matchId), queryFn: () => getMatch(matchId) })
