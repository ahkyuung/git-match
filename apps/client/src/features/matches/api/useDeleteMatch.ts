import { useMutation } from '@tanstack/react-query'

import { deleteMatch } from './matchApi'
import { useCloseMatchInCache } from './useCloseMatchInCache'

export const useDeleteMatch = () => {
  const closeMatchInCache = useCloseMatchInCache()

  return useMutation({
    mutationFn: deleteMatch,
    onSuccess: (_response, matchId) => closeMatchInCache(matchId),
  })
}
