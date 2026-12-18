import { useMutation } from '@tanstack/react-query'

import { postMessage } from './messageApi'
import { useAddMessageToCache } from './useAddMessageToCache'

export const useCreateMessage = () => {
  const addMessageToCache = useAddMessageToCache()

  return useMutation({ mutationFn: postMessage, onSuccess: message => addMessageToCache(message) })
}
