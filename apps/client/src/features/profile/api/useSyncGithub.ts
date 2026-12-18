import { useMutation, useQueryClient } from '@tanstack/react-query'

import { meKeys } from '@/lib/api/meKeys'

import { postGithubSync } from './accountApi'
import { profileKeys } from './profileKeys'

export const useSyncGithub = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: postGithubSync,
    onSuccess: () =>
      Promise.all([queryClient.invalidateQueries({ queryKey: meKeys.all }), queryClient.invalidateQueries({ queryKey: profileKeys.repos })]),
  })
}
