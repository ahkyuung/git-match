import type { CookieOptions, Response } from 'express'

import { MS_PER_SECOND } from '../common/time.constant'
import { ACCESS_TOKEN_COOKIE, ACCESS_TOKEN_TTL_SECONDS, REFRESH_COOKIE_PATH, REFRESH_TOKEN_COOKIE, REFRESH_TOKEN_TTL_SECONDS } from './auth.constant'

export interface IAuthTokens {
  accessToken: string
  refreshToken: string
}

const baseOptions = (isSecure: boolean): CookieOptions => ({ httpOnly: true, sameSite: 'lax', secure: isSecure })

export const setAuthCookies = (response: Response, tokens: IAuthTokens, isSecure: boolean): void => {
  response.cookie(ACCESS_TOKEN_COOKIE, tokens.accessToken, { ...baseOptions(isSecure), path: '/', maxAge: ACCESS_TOKEN_TTL_SECONDS * MS_PER_SECOND })
  response.cookie(REFRESH_TOKEN_COOKIE, tokens.refreshToken, {
    ...baseOptions(isSecure),
    path: REFRESH_COOKIE_PATH,
    maxAge: REFRESH_TOKEN_TTL_SECONDS * MS_PER_SECOND,
  })
}

export const clearAuthCookies = (response: Response, isSecure: boolean): void => {
  response.clearCookie(ACCESS_TOKEN_COOKIE, { ...baseOptions(isSecure), path: '/' })
  response.clearCookie(REFRESH_TOKEN_COOKIE, { ...baseOptions(isSecure), path: REFRESH_COOKIE_PATH })
}
