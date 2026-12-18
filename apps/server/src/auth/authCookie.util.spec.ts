import type { Response } from 'express'

import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from './auth.constant'
import { clearAuthCookies, setAuthCookies } from './authCookie.util'

const createResponse = () => {
  const cookie = jest.fn()
  const clearCookie = jest.fn()
  return { response: { cookie, clearCookie } as unknown as Response, cookie, clearCookie }
}

describe('setAuthCookies', () => {
  it('access는 전체 경로, refresh는 인증 경로로만 가는 httpOnly 쿠키로 심는다', () => {
    const { response, cookie } = createResponse()

    setAuthCookies(response, { accessToken: 'a', refreshToken: 'r' }, false)

    expect(cookie).toHaveBeenCalledWith(ACCESS_TOKEN_COOKIE, 'a', { httpOnly: true, sameSite: 'lax', secure: false, path: '/', maxAge: 900_000 })
    expect(cookie).toHaveBeenCalledWith(REFRESH_TOKEN_COOKIE, 'r', {
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      path: '/api/auth',
      maxAge: 1_209_600_000,
    })
  })

  it('운영이면 Secure를 붙인다', () => {
    const { response, cookie } = createResponse()

    setAuthCookies(response, { accessToken: 'a', refreshToken: 'r' }, true)

    expect(cookie).toHaveBeenCalledWith(ACCESS_TOKEN_COOKIE, 'a', expect.objectContaining({ secure: true }))
  })
})

describe('clearAuthCookies', () => {
  it('심을 때와 같은 경로로 두 쿠키를 지운다', () => {
    const { response, clearCookie } = createResponse()

    clearAuthCookies(response, false)

    expect(clearCookie).toHaveBeenCalledWith(ACCESS_TOKEN_COOKIE, expect.objectContaining({ path: '/' }))
    expect(clearCookie).toHaveBeenCalledWith(REFRESH_TOKEN_COOKIE, expect.objectContaining({ path: '/api/auth' }))
  })
})
