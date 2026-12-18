import { useMutation, useQueryClient } from '@tanstack/react-query'

import { blockKeys } from './blockKeys'
import { postReport } from './blocksApi'

export const useCreateReport = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: postReport,
    // 신고하면 서버가 상대를 함께 차단하므로 차단 목록이 달라짐
    onSuccess: () => queryClient.invalidateQueries({ queryKey: blockKeys.list() }),
  })
}
