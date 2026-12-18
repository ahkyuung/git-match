import { useMutation, useQueryClient } from '@tanstack/react-query'

import { blockKeys } from './blockKeys'
import { postBlock } from './blocksApi'

export const useCreateBlock = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: postBlock,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: blockKeys.list() }),
  })
}
