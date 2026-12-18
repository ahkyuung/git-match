import type { TErrorCode } from '@/lib/api/api.constant'

import type { IReactionResponse } from './api/cardsApi'

// 이미 반응했거나 더는 볼 수 없는 상대라서 다시 보내도 결과가 같음
export const UNREACTABLE_CODES: readonly TErrorCode[] = ['CONFLICT', 'NOT_FOUND']

export const NO_MATCH: IReactionResponse = { isMatched: false, matchId: null }
