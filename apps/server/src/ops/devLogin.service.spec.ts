import { ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'

import { AccessTokenService } from '../auth/accessToken.service'
import { RefreshTokenService } from '../auth/refreshToken.service'
import { User } from '../database/entities/user.entity'
import { DevLoginService } from './devLogin.service'

describe('DevLoginService', () => {
  const userRepository = { findOne: jest.fn() }
  const accessTokenService = { sign: jest.fn() }
  const refreshTokenService = { issue: jest.fn() }

  const compile = (nodeEnv: string) =>
    Test.createTestingModule({
      providers: [
        DevLoginService,
        { provide: getRepositoryToken(User), useValue: userRepository },
        { provide: AccessTokenService, useValue: accessTokenService },
        { provide: RefreshTokenService, useValue: refreshTokenService },
        { provide: ConfigService, useValue: { get: () => nodeEnv } },
      ],
    }).compile()

  beforeEach(() => {
    jest.resetAllMocks()
  })

  it('있는 사용자에게 액세스·리프레시 토큰을 발급한다', async () => {
    userRepository.findOne.mockResolvedValue({ id: 7 })
    accessTokenService.sign.mockResolvedValue('access')
    refreshTokenService.issue.mockResolvedValue('refresh')
    const service = (await compile('development')).get(DevLoginService)

    await expect(service.loginAs(7)).resolves.toEqual({ accessToken: 'access', refreshToken: 'refresh' })
    expect(accessTokenService.sign).toHaveBeenCalledWith(7)
    expect(refreshTokenService.issue).toHaveBeenCalledWith(7)
  })

  it('없는 사용자이면 NOT_FOUND를 던지고 토큰을 만들지 않는다', async () => {
    userRepository.findOne.mockResolvedValue(null)
    const service = (await compile('development')).get(DevLoginService)

    await expect(service.loginAs(7)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect(refreshTokenService.issue).not.toHaveBeenCalled()
  })

  it('운영 환경에서는 서비스를 만들 수 없다', async () => {
    await expect(compile('production')).rejects.toThrow('운영')
  })
})
