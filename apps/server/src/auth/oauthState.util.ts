import { randomBytes, timingSafeEqual } from 'node:crypto'

import { OAUTH_STATE_BYTES } from './auth.constant'

export const createOauthState = (): string => randomBytes(OAUTH_STATE_BYTES).toString('hex')

export const isSameOauthState = (expected: unknown, actual: unknown): boolean => {
  if (typeof expected !== 'string' || typeof actual !== 'string' || expected === '') return false

  const expectedBytes = Buffer.from(expected)
  const actualBytes = Buffer.from(actual)
  // timingSafeEqual은 길이가 다르면 던지므로 먼저 걸러야 함
  return expectedBytes.length === actualBytes.length && timingSafeEqual(expectedBytes, actualBytes)
}
