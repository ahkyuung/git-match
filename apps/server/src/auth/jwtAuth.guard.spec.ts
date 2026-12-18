import type { ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'

import { ApiException } from '../common/api.exception'
import type { AccessTokenService } from './accessToken.service'
import { ACCESS_TOKEN_COOKIE } from './auth.constant'
import { JwtAuthGuard } from './jwtAuth.guard'

const createContext = (request: object, type = 'http'): ExecutionContext =>
  ({
    getType: () => type,
    getHandler: () => createContext,
    getClass: () => JwtAuthGuard,
    switchToHttp: () => ({ getRequest: () => request }),
  }) as unknown as ExecutionContext

describe('JwtAuthGuard', () => {
  const verify = jest.fn()
  const reflector = new Reflector()
  const guard = new JwtAuthGuard(reflector, { verify } as unknown as AccessTokenService)

  beforeEach(() => {
    verify.mockReset()
    jest.restoreAllMocks()
  })

  it('@Public 핸들러이면 토큰 없이 통과시킨다', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true)

    await expect(guard.canActivate(createContext({ cookies: {} }))).resolves.toBe(true)
    expect(verify).not.toHaveBeenCalled()
  })

  it('쿠키의 토큰이 유효하면 request.user에 사용자를 싣고 통과시킨다', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false)
    verify.mockResolvedValue({ id: 7 })
    const request = { cookies: { [ACCESS_TOKEN_COOKIE]: 'token' } }

    await expect(guard.canActivate(createContext(request))).resolves.toBe(true)

    expect(verify).toHaveBeenCalledWith('token')
    expect(request).toHaveProperty('user', { id: 7 })
  })

  it('토큰이 없거나 유효하지 않으면 UNAUTHORIZED를 던진다', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false)
    verify.mockResolvedValue(null)

    const result = guard.canActivate(createContext({ cookies: {} }))

    await expect(result).rejects.toBeInstanceOf(ApiException)
    await expect(result).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
  })

  it('HTTP가 아닌 컨텍스트이면 쿠키를 보지 않고 통과시킨다', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false)
    const client = { handshake: {} }

    await expect(guard.canActivate(createContext(client, 'ws'))).resolves.toBe(true)

    expect(verify).not.toHaveBeenCalled()
    expect(client).not.toHaveProperty('user')
  })

  it('쿠키 파서가 없어 cookies가 없어도 UNAUTHORIZED를 던진다', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false)
    verify.mockResolvedValue(null)

    await expect(guard.canActivate(createContext({}))).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
  })
})
