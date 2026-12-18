import { useMutation, useQueryClient } from '@tanstack/react-query'

import { meKeys } from '@/lib/api/meKeys'

import { putInterests } from './accountApi'

export const useUpdateInterests = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: putInterests,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: meKeys.all }),
  })
}
