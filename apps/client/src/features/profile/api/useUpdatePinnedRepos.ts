import { useMutation, useQueryClient } from '@tanstack/react-query'

import { meKeys } from '@/lib/api/meKeys'

import { putPinnedRepos } from './accountApi'
import { profileKeys } from './profileKeys'

export const useUpdatePinnedRepos = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: putPinnedRepos,
    onSuccess: () =>
      Promise.all([queryClient.invalidateQueries({ queryKey: meKeys.all }), queryClient.invalidateQueries({ queryKey: profileKeys.repos })]),
  })
}
