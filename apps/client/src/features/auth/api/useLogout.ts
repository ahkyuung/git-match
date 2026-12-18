import { useMutation, useQueryClient } from '@tanstack/react-query'

import { postLogout } from './authApi'

export const useLogout = () => {
  const queryClient = useQueryClient()

  return useMutation({ mutationFn: postLogout, onSuccess: () => queryClient.clear() })
}
