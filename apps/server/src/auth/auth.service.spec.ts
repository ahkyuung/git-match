import { Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'

import { GITHUB_TOKEN, GITHUB_USER, NOW } from '../../test/constants/auth.constant'
import { TEST_ENV } from '../../test/testEnv.constant'
import { ApiException } from '../common/api.exception'
import { TokenCipher } from '../common/tokenCipher'
import { User } from '../database/entities/user.entity'
import { GithubSyncService } from '../github/githubSync.service'
import { AccessTokenService } from './accessToken.service'
import { LOGIN_SYNC_WAIT_MS } from './auth.constant'
import { AuthService } from './auth.service'
import { GithubOauthClient } from './githubOauth.client'
import { RefreshTokenService } from './refreshToken.service'

describe('AuthService', () => {
  const userRepository = { upsert: jest.fn(), findOne: jest.fn() }
  const oauthClient = { exchangeCode: jest.fn(), fetchUser: jest.fn() }
  const syncService = { syncUser: jest.fn() }
  const accessTokenService = { sign: jest.fn() }
  const refreshTokenService = { issue: jest.fn(), rotate: jest.fn(), revoke: jest.fn() }
  let service: AuthService
  let tokenCipher: TokenCipher

  beforeEach(async () => {
    jest.resetAllMocks()
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    oauthClient.exchangeCode.mockResolvedValue(GITHUB_TOKEN)
    oauthClient.fetchUser.mockResolvedValue(GITHUB_USER)
    userRepository.findOne.mockResolvedValue({ id: 7 })
    syncService.syncUser.mockResolvedValue(NOW)
    accessTokenService.sign.mockImplementation(async (userId: number) => `access-${userId}`)
    refreshTokenService.issue.mockImplementation(async (userId: number) => `refresh-${userId}`)

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        TokenCipher,
        { provide: ConfigService, useValue: { get: () => TEST_ENV.TOKEN_ENCRYPTION_KEY } },
        { provide: getRepositoryToken(User), useValue: userRepository },
        { provide: GithubOauthClient, useValue: oauthClient },
        { provide: GithubSyncService, useValue: syncService },
        { provide: AccessTokenService, useValue: accessTokenService },
        { provide: RefreshTokenService, useValue: refreshTokenService },
      ],
    }).compile()
    service = moduleRef.get(AuthService)
    tokenCipher = moduleRef.get(TokenCipher)
  })

  afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
  })

  describe('loginWithGithub', () => {
    it('코드를 주면 GitHub 사용자를 githubId 기준으로 upsert하고 그 사용자의 토큰 두 개를 돌려준다', async () => {
      const result = await service.loginWithGithub('code-1')

      expect(oauthClient.exchangeCode).toHaveBeenCalledWith('code-1')
      expect(oauthClient.fetchUser).toHaveBeenCalledWith(GITHUB_TOKEN)
      expect(userRepository.upsert).toHaveBeenCalledWith(
        { githubId: '583231', githubLogin: 'octocat', avatarUrl: GITHUB_USER.avatarUrl, githubTokenEncrypted: expect.any(String) },
        ['githubId']
      )
      expect(userRepository.findOne).toHaveBeenCalledWith({ where: { githubId: '583231' }, select: { id: true } })
      expect(result).toEqual({ userId: 7, accessToken: 'access-7', refreshToken: 'refresh-7' })
    })

    it('GitHub 토큰은 원문이 아니라 복호화하면 원문이 되는 암호문으로 저장한다', async () => {
      await service.loginWithGithub('code-1')

      const [saved] = userRepository.upsert.mock.calls[0]!
      expect(saved.githubTokenEncrypted).not.toContain(GITHUB_TOKEN)
      expect(tokenCipher.decrypt(saved.githubTokenEncrypted)).toBe(GITHUB_TOKEN)
    })

    it('이미 가입한 사용자가 다시 로그인해도 status를 덮어쓰지 않는다', async () => {
      await service.loginWithGithub('code-1')

      const [saved] = userRepository.upsert.mock.calls[0]!
      expect(saved).not.toHaveProperty('status')
      expect(saved).not.toHaveProperty('lastSyncedAt')
    })

    it('사용자를 저장한 뒤에 그 사용자 id로 동기화를 부른다', async () => {
      await service.loginWithGithub('code-1')

      expect(syncService.syncUser).toHaveBeenCalledWith(7)
      expect(userRepository.upsert.mock.invocationCallOrder[0]!).toBeLessThan(syncService.syncUser.mock.invocationCallOrder[0]!)
    })

    it.each([
      ['GITHUB_UNAVAILABLE로 거절되면', () => Promise.reject(new ApiException('GITHUB_UNAVAILABLE', 'GitHub 장애'))],
      ['GITHUB_REAUTH_REQUIRED로 거절되면', () => Promise.reject(new ApiException('GITHUB_REAUTH_REQUIRED', '재인증 필요'))],
      [
        '프로미스를 만들기도 전에 던지면',
        () => {
          throw new Error('아직 구현되지 않음')
        },
      ],
    ])('동기화가 %s 삼키고 로그인은 성공한다', async (_label, sync) => {
      syncService.syncUser.mockImplementation(sync)

      const result = await service.loginWithGithub('code-1')

      expect(result).toEqual({ userId: 7, accessToken: 'access-7', refreshToken: 'refresh-7' })
      expect(Logger.prototype.warn).toHaveBeenCalledTimes(1)
    })

    it('동기화가 8초 안에 끝나지 않으면 8초에서 기다리기를 멈추고 로그인은 성공한다', async () => {
      jest.useFakeTimers()
      syncService.syncUser.mockReturnValue(new Promise(() => undefined))
      const onSettled = jest.fn()

      const login = service.loginWithGithub('code-1')
      login.then(onSettled, onSettled)
      await jest.advanceTimersByTimeAsync(LOGIN_SYNC_WAIT_MS - 1)
      const settledBeforeLimit = onSettled.mock.calls.length
      await jest.advanceTimersByTimeAsync(1)

      expect(settledBeforeLimit).toBe(0)
      await expect(login).resolves.toEqual({ userId: 7, accessToken: 'access-7', refreshToken: 'refresh-7' })
    })

    it('기다리기를 멈춘 뒤에 동기화가 실패해도 처리되지 않은 거절을 남기지 않는다', async () => {
      jest.useFakeTimers()
      let failSync: (error: Error) => void = () => undefined
      syncService.syncUser.mockReturnValue(
        new Promise((_resolve, reject) => {
          failSync = reject
        })
      )
      const onUnhandledRejection = jest.fn()
      process.on('unhandledRejection', onUnhandledRejection)

      const login = service.loginWithGithub('code-1')
      await jest.advanceTimersByTimeAsync(LOGIN_SYNC_WAIT_MS)
      await login
      failSync(new ApiException('GITHUB_UNAVAILABLE', 'GitHub 장애'))
      jest.useRealTimers()
      await new Promise(resolve => setImmediate(resolve))
      process.off('unhandledRejection', onUnhandledRejection)

      expect(onUnhandledRejection).not.toHaveBeenCalled()
    })

    it('동기화가 제때 끝나면 기다리던 타이머를 남기지 않는다', async () => {
      jest.useFakeTimers()

      await service.loginWithGithub('code-1')

      expect(jest.getTimerCount()).toBe(0)
    })

    it('로그에 GitHub 토큰과 코드를 남기지 않는다', async () => {
      syncService.syncUser.mockRejectedValue(new ApiException('GITHUB_UNAVAILABLE', 'GitHub 장애'))

      await service.loginWithGithub('code-1')

      const logged = JSON.stringify(jest.mocked(Logger.prototype.warn).mock.calls)
      expect(logged).not.toContain(GITHUB_TOKEN)
      expect(logged).not.toContain('code-1')
    })

    it('코드 교환이 실패하면 사용자도 토큰도 만들지 않고 그 오류를 던진다', async () => {
      oauthClient.exchangeCode.mockRejectedValue(new ApiException('UNAUTHORIZED', 'GitHub 인증에 실패했습니다'))

      await expect(service.loginWithGithub('bad-code')).rejects.toMatchObject({ code: 'UNAUTHORIZED' })

      expect(userRepository.upsert).not.toHaveBeenCalled()
      expect(refreshTokenService.issue).not.toHaveBeenCalled()
    })

    it('GitHub 사용자 조회가 실패하면 사용자도 토큰도 만들지 않고 그 오류를 던진다', async () => {
      oauthClient.fetchUser.mockRejectedValue(new ApiException('GITHUB_UNAVAILABLE', 'GitHub 장애'))

      await expect(service.loginWithGithub('code-1')).rejects.toMatchObject({ code: 'GITHUB_UNAVAILABLE' })

      expect(userRepository.upsert).not.toHaveBeenCalled()
      expect(refreshTokenService.issue).not.toHaveBeenCalled()
    })
  })

  describe('refresh', () => {
    it('유효한 refresh 토큰이면 회전된 토큰과 그 토큰 주인의 access 토큰을 돌려준다', async () => {
      refreshTokenService.rotate.mockResolvedValue({ userId: 9, refreshToken: 'rotated' })

      const tokens = await service.refresh('old-raw')

      expect(refreshTokenService.rotate).toHaveBeenCalledWith('old-raw')
      expect(tokens).toEqual({ accessToken: 'access-9', refreshToken: 'rotated' })
    })

    it.each([[undefined], ['']])('토큰이 %p이면 조회 없이 UNAUTHORIZED를 던진다', async rawToken => {
      await expect(service.refresh(rawToken)).rejects.toMatchObject({ code: 'UNAUTHORIZED' })

      expect(refreshTokenService.rotate).not.toHaveBeenCalled()
    })

    it('회전이 거부되면 access 토큰을 만들지 않고 그 오류를 던진다', async () => {
      refreshTokenService.rotate.mockRejectedValue(new ApiException('UNAUTHORIZED', '로그인이 필요합니다'))

      await expect(service.refresh('revoked')).rejects.toMatchObject({ code: 'UNAUTHORIZED' })

      expect(accessTokenService.sign).not.toHaveBeenCalled()
    })
  })

  describe('logout', () => {
    it('refresh 토큰이 있으면 그 토큰을 폐기한다', async () => {
      await service.logout('old-raw')

      expect(refreshTokenService.revoke).toHaveBeenCalledWith('old-raw')
    })

    it('refresh 토큰이 없으면 아무것도 하지 않고 끝난다', async () => {
      await expect(service.logout(undefined)).resolves.toBeUndefined()

      expect(refreshTokenService.revoke).not.toHaveBeenCalled()
    })
  })
})
