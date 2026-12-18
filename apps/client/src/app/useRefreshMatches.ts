import { useQueryClient } from '@tanstack/react-query'

import { matchKeys } from '@/features/matches/api/matchKeys'

export const useRefreshMatches = () => {
  const queryClient = useQueryClient()

  return () => queryClient.invalidateQueries({ queryKey: matchKeys.list() })
}
