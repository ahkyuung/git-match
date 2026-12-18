import { useMutation, useQueryClient } from '@tanstack/react-query'

import type { IBlockResponse } from '@/lib/api/contract.interface'

import { blockKeys } from './blockKeys'
import { deleteBlock } from './blocksApi'

export const useDeleteBlock = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: deleteBlock,
    onSuccess: (_response, userId) => {
      queryClient.setQueryData<IBlockResponse[]>(blockKeys.list(), blocks => blocks?.filter(block => block.userId !== userId))
    },
  })
}
