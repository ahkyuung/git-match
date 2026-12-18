import { toErrorResponse } from '../common/apiException.filter'
import { MS_PER_SECOND } from '../common/time.constant'
import { USER_ROOM_PREFIX } from './chat.constant'
import type { ISendMessageFailure } from './chat.interface'

export const toUserRoom = (userId: number): string => `${USER_ROOM_PREFIX}${userId}`

const decodeCookieValue = (value: string): string => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export const readCookie = (header: string | undefined, name: string): string | undefined => {
  for (const pair of (header ?? '').split(';')) {
    const separatorIndex = pair.indexOf('=')
    if (separatorIndex === -1 || pair.slice(0, separatorIndex).trim() !== name) continue

    return decodeCookieValue(
      pair
        .slice(separatorIndex + 1)
        .trim()
        .replace(/^"(.*)"$/, '$1')
    )
  }

  return undefined
}

export const truncateToSeconds = (date: Date): Date => new Date(Math.floor(date.getTime() / MS_PER_SECOND) * MS_PER_SECOND)

export const toSendMessageFailure = (exception: unknown): ISendMessageFailure => {
  const { code, message } = toErrorResponse(exception)
  return { ok: false, code, message }
}
