import { useMutation } from '@tanstack/react-query'

import { ApiError } from '@/lib/api/http'

import { NO_MATCH, UNREACTABLE_CODES } from '../cards.constant'
import { type ICreateReactionVariables, type IReactionResponse, postReaction } from './cardsApi'
import { useRemoveCardFromCache } from './useRemoveCardFromCache'

const postReactionOrSkip = async (variables: ICreateReactionVariables): Promise<IReactionResponse> => {
  try {
    return await postReaction(variables)
  } catch (error) {
    if (error instanceof ApiError && UNREACTABLE_CODES.includes(error.code)) return NO_MATCH

    throw error
  }
}

export const useCreateReaction = () => {
  const removeCardFromCache = useRemoveCardFromCache()

  return useMutation({
    mutationFn: postReactionOrSkip,
    onSuccess: (_response, { userId }) => removeCardFromCache(userId),
  })
}
