import { useMutation, useQueryClient } from '@tanstack/react-query'

import { deleteAccount } from './accountApi'

export const useDeleteAccount = () => {
  const queryClient = useQueryClient()

  return useMutation({ mutationFn: deleteAccount, onSuccess: () => queryClient.clear() })
}
