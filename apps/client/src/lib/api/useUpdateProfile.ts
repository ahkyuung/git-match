import { useMutation, useQueryClient } from '@tanstack/react-query'

import { meKeys } from './meKeys'
import { putProfile } from './profileApi'

export const useUpdateProfile = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: putProfile,
    onSuccess: me => queryClient.setQueryData(meKeys.detail(), me),
  })
}
