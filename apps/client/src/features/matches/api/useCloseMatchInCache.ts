import { useQueryClient } from '@tanstack/react-query'

import { matchKeys } from './matchKeys'

export const useCloseMatchInCache = () => {
  const queryClient = useQueryClient()

  return (matchId: number) => {
    // 닫힌 매칭의 상세가 캐시에 남으면 같은 주소를 다시 열 때 예전 화면이 잠깐 보임
    queryClient.removeQueries({ queryKey: matchKeys.detail(matchId) })
    return queryClient.invalidateQueries({ queryKey: matchKeys.list() })
  }
}
