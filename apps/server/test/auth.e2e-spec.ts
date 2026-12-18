import { createHash } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { AccessTokenService } from '../src/auth/accessToken.service'
import { ACCESS_TOKEN_COOKIE, OAUTH_STATE_COOKIE, REFRESH_TOKEN_COOKIE } from '../src/auth/auth.constant'
import { GithubOauthClient } from '../src/auth/githubOauth.client'
import { RefreshTokenService } from '../src/auth/refreshToken.service'
import { ApiException } from '../src/common/api.exception'
import { Clock } from '../src/common/clock'
import { MS_PER_SECOND } from '../src/common/time.constant'
import { TokenCipher } from '../src/common/tokenCipher'
import { RefreshToken } from '../src/database/entities/refreshToken.entity'
import { User } from '../src/database/entities/user.entity'
import { GithubSyncService } from '../src/github/githubSync.service'
import { DAY_MS, GITHUB_TOKEN, NOW, STATE, STATE_COOKIE } from './constants/auth.constant'
import { createTestApp } from './createTestApp'
import { authCookie, createActiveUser, createUser } from './factories'
import { resetDatabase } from './resetDatabase'
import { TEST_ENV } from './testEnv.constant'

const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex')

const readSetCookieValue = (response: request.Response, name: string): string | undefined =>
  (response.get('Set-Cookie') ?? [])
    .find(cookie => cookie.startsWith(`${name}=`))
    ?.split(';')[0]
    ?.slice(name.length + 1)

describe('인증 (e2e)', () => {
  const oauthClient = {
    buildAuthorizeUrl: (state: string) => `https://github.test/authorize?state=${state}`,
    exchangeCode: jest.fn(),
    fetchUser: jest.fn(),
  }
  const syncService = { syncUser: jest.fn() }
  let now = NOW
  const clock = { now: () => now }
  let app: INestApplication<App>

  const refreshCookie = (rawToken: string): string => `${REFRESH_TOKEN_COOKIE}=${rawToken}`
  const postRefresh = (rawToken: string) => request(app.getHttpServer()).post('/api/auth/refresh').set('Cookie', refreshCookie(rawToken))
  const getCallback = (query: string) => request(app.getHttpServer()).get(`/api/auth/github/callback?${query}`).set('Cookie', STATE_COOKIE)
  const advance = (ms: number): void => {
    now = new Date(now.getTime() + ms)
  }

  beforeAll(async () => {
    app = await createTestApp(builder =>
      builder
        .overrideProvider(GithubOauthClient)
        .useValue(oauthClient)
        .overrideProvider(GithubSyncService)
        .useValue(syncService)
        .overrideProvider(Clock)
        .useValue(clock)
    )
  })

  beforeEach(async () => {
    await resetDatabase(app)
    now = NOW
    oauthClient.exchangeCode.mockReset().mockResolvedValue(GITHUB_TOKEN)
    oauthClient.fetchUser.mockReset().mockResolvedValue({ id: '583231', login: 'octocat', avatarUrl: 'https://avatars.example.test/u/583231' })
    syncService.syncUser.mockReset().mockResolvedValue(NOW)
  })

  afterAll(async () => {
    await app.close()
  })

  describe('GET /api/auth/github', () => {
    it('로그인 없이 부르면 state 쿠키를 심고 같은 state가 담긴 GitHub 주소로 302를 준다', async () => {
      const response = await request(app.getHttpServer()).get('/api/auth/github')

      const state = readSetCookieValue(response, OAUTH_STATE_COOKIE)
      expect(response.status).toBe(302)
      expect(state).toMatch(/^[0-9a-f]{64}$/)
      expect(response.headers.location).toBe(`https://github.test/authorize?state=${state}`)
    })
  })

  describe('GET /api/auth/github/callback', () => {
    it('처음 온 GitHub 사용자이면 onboarding 사용자를 만들고 쿠키 두 개와 함께 웹으로 302를 준다', async () => {
      const response = await getCallback(`code=code-1&state=${STATE}`)

      const users = await app.get(DataSource).getRepository(User).find()
      const accessToken = readSetCookieValue(response, ACCESS_TOKEN_COOKIE)
      expect(response.status).toBe(302)
      expect(response.headers.location).toBe(TEST_ENV.WEB_ORIGIN)
      expect(users).toHaveLength(1)
      expect(users[0]).toMatchObject({ githubId: '583231', githubLogin: 'octocat', status: 'onboarding' })
      await expect(app.get(AccessTokenService).verify(accessToken)).resolves.toEqual({ id: users[0]!.id })
      expect(readSetCookieValue(response, REFRESH_TOKEN_COOKIE)).toBeTruthy()
      expect(oauthClient.exchangeCode).toHaveBeenCalledWith('code-1')
      expect(syncService.syncUser).toHaveBeenCalledWith(users[0]!.id)
    })

    it('GitHub 토큰은 암호문으로, refresh 토큰은 sha256 해시로만 저장한다', async () => {
      const response = await getCallback(`code=code-1&state=${STATE}`)

      const dataSource = app.get(DataSource)
      const user = await dataSource
        .getRepository(User)
        .findOneOrFail({ where: { githubId: '583231' }, select: { id: true, githubTokenEncrypted: true } })
      const tokens = await dataSource.getRepository(RefreshToken).find()
      const rawRefreshToken = readSetCookieValue(response, REFRESH_TOKEN_COOKIE)!
      expect(user.githubTokenEncrypted).not.toContain(GITHUB_TOKEN)
      expect(app.get(TokenCipher).decrypt(user.githubTokenEncrypted!)).toBe(GITHUB_TOKEN)
      expect(tokens).toHaveLength(1)
      expect(tokens[0]).toMatchObject({ userId: user.id, tokenHash: sha256(rawRefreshToken), revokedAt: null })
      expect(tokens[0]!.expiresAt.getTime()).toBe(NOW.getTime() + 14 * DAY_MS)
    })

    it('이미 가입한 사용자이면 같은 행의 로그인 이름·아바타·토큰만 고치고 status는 그대로 둔다', async () => {
      const existing = await createActiveUser(
        app,
        {},
        { githubId: '583231', githubLogin: 'old-login', avatarUrl: 'https://avatars.example.test/old' }
      )

      const response = await getCallback(`code=code-1&state=${STATE}`)

      const users = await app.get(DataSource).getRepository(User).find()
      expect(response.headers.location).toBe(TEST_ENV.WEB_ORIGIN)
      expect(users).toHaveLength(1)
      expect(users[0]).toMatchObject({
        id: existing.id,
        githubLogin: 'octocat',
        avatarUrl: 'https://avatars.example.test/u/583231',
        status: 'active',
      })
      await expect(app.get(AccessTokenService).verify(readSetCookieValue(response, ACCESS_TOKEN_COOKIE))).resolves.toEqual({ id: existing.id })
    })

    it('state가 쿠키와 다르면 사용자를 만들지 않고 oauth_state 오류로 돌려보낸다', async () => {
      const response = await getCallback('code=code-1&state=forged-state')

      expect(response.status).toBe(302)
      expect(response.headers.location).toBe(`${TEST_ENV.WEB_ORIGIN}/login?error=oauth_state`)
      expect(readSetCookieValue(response, ACCESS_TOKEN_COOKIE)).toBeUndefined()
      expect(oauthClient.exchangeCode).not.toHaveBeenCalled()
      await expect(app.get(DataSource).getRepository(User).count()).resolves.toBe(0)
    })

    it('state 쿠키 없이 오면 oauth_state 오류로 돌려보낸다', async () => {
      const response = await request(app.getHttpServer()).get(`/api/auth/github/callback?code=code-1&state=${STATE}`)

      expect(response.headers.location).toBe(`${TEST_ENV.WEB_ORIGIN}/login?error=oauth_state`)
      expect(oauthClient.exchangeCode).not.toHaveBeenCalled()
    })

    it('사용자가 GitHub에서 거부했으면 oauth_denied 오류로 돌려보낸다', async () => {
      const response = await getCallback(`error=access_denied&error_description=denied&state=${STATE}`)

      expect(response.status).toBe(302)
      expect(response.headers.location).toBe(`${TEST_ENV.WEB_ORIGIN}/login?error=oauth_denied`)
      expect(oauthClient.exchangeCode).not.toHaveBeenCalled()
    })

    it('코드 교환이 실패하면 사용자도 쿠키도 만들지 않고 oauth_failed 오류로 돌려보낸다', async () => {
      oauthClient.exchangeCode.mockRejectedValue(new ApiException('UNAUTHORIZED', 'GitHub 인증에 실패했습니다'))

      const response = await getCallback(`code=used-code&state=${STATE}`)

      expect(response.status).toBe(302)
      expect(response.headers.location).toBe(`${TEST_ENV.WEB_ORIGIN}/login?error=oauth_failed`)
      expect(readSetCookieValue(response, REFRESH_TOKEN_COOKIE)).toBeUndefined()
      await expect(app.get(DataSource).getRepository(User).count()).resolves.toBe(0)
    })

    it('GitHub 동기화가 실패해도 로그인은 성공한다', async () => {
      syncService.syncUser.mockRejectedValue(new ApiException('GITHUB_UNAVAILABLE', 'GitHub 장애'))

      const response = await getCallback(`code=code-1&state=${STATE}`)

      expect(response.status).toBe(302)
      expect(response.headers.location).toBe(TEST_ENV.WEB_ORIGIN)
      expect(readSetCookieValue(response, ACCESS_TOKEN_COOKIE)).toBeTruthy()
      expect(readSetCookieValue(response, REFRESH_TOKEN_COOKIE)).toBeTruthy()
    })

    it('콜백으로 받은 refresh 쿠키로 바로 갱신할 수 있다', async () => {
      const login = await getCallback(`code=code-1&state=${STATE}`)

      const response = await postRefresh(readSetCookieValue(login, REFRESH_TOKEN_COOKIE)!)

      expect(response.status).toBe(204)
    })
  })

  describe('POST /api/auth/refresh', () => {
    it('유효한 refresh 쿠키이면 두 쿠키를 새 값으로 바꾸고, 옛 refresh는 401이 된다', async () => {
      const user = await createUser(app)
      const oldToken = await app.get(RefreshTokenService).issue(user.id)

      const refreshed = await postRefresh(oldToken)
      const reused = await postRefresh(oldToken)

      const newToken = readSetCookieValue(refreshed, REFRESH_TOKEN_COOKIE)
      expect(refreshed.status).toBe(204)
      expect(newToken).toBeTruthy()
      expect(newToken).not.toBe(oldToken)
      await expect(app.get(AccessTokenService).verify(readSetCookieValue(refreshed, ACCESS_TOKEN_COOKIE))).resolves.toEqual({ id: user.id })
      expect(reused.status).toBe(401)
      expect(reused.body).toEqual({ statusCode: 401, code: 'UNAUTHORIZED', message: '로그인이 필요합니다' })
    })

    it('폐기된 지 10초 안에 옛 refresh가 다시 오면 401만 주고 새 refresh는 계속 쓸 수 있다', async () => {
      const user = await createUser(app)
      const oldToken = await app.get(RefreshTokenService).issue(user.id)
      const newToken = readSetCookieValue(await postRefresh(oldToken), REFRESH_TOKEN_COOKIE)!

      advance(5 * MS_PER_SECOND)
      const reused = await postRefresh(oldToken)
      const next = await postRefresh(newToken)

      expect(reused.status).toBe(401)
      expect(next.status).toBe(204)
    })

    it('폐기된 지 10초가 넘은 옛 refresh가 다시 오면 그 사용자의 refresh를 모두 폐기한다', async () => {
      const user = await createUser(app)
      const other = await createUser(app)
      const oldToken = await app.get(RefreshTokenService).issue(user.id)
      const secondDeviceToken = await app.get(RefreshTokenService).issue(user.id)
      const otherToken = await app.get(RefreshTokenService).issue(other.id)
      const newToken = readSetCookieValue(await postRefresh(oldToken), REFRESH_TOKEN_COOKIE)!

      advance(11 * MS_PER_SECOND)
      const reused = await postRefresh(oldToken)
      const rotated = await postRefresh(newToken)
      const secondDevice = await postRefresh(secondDeviceToken)
      const untouched = await postRefresh(otherToken)

      expect(reused.status).toBe(401)
      expect(rotated.status).toBe(401)
      expect(secondDevice.status).toBe(401)
      expect(untouched.status).toBe(204)
    })

    it('같은 refresh로 동시에 두 번 갱신하면 하나만 성공하고, 성공한 쪽의 새 refresh는 계속 쓸 수 있다', async () => {
      const user = await createUser(app)
      const token = await app.get(RefreshTokenService).issue(user.id)

      const responses = await Promise.all([postRefresh(token), postRefresh(token)])

      const winner = responses.find(response => response.status === 204)
      expect(responses.map(response => response.status).sort()).toEqual([204, 401])
      await expect(app.get(DataSource).getRepository(RefreshToken).countBy({ userId: user.id })).resolves.toBe(2)
      expect((await postRefresh(readSetCookieValue(winner!, REFRESH_TOKEN_COOKIE)!)).status).toBe(204)
    })

    it.each([
      [-MS_PER_SECOND, 204],
      [0, 401],
      [MS_PER_SECOND, 401],
    ])('만료 시각에서 %ims 지난 refresh이면 %i를 준다', async (offsetMs, status) => {
      const user = await createUser(app)
      const token = await app.get(RefreshTokenService).issue(user.id)

      advance(14 * DAY_MS + offsetMs)
      const response = await postRefresh(token)

      expect(response.status).toBe(status)
    })

    it.each([
      ['refresh 쿠키가 없으면', undefined],
      ['모르는 refresh 값이면', `${REFRESH_TOKEN_COOKIE}=not-issued`],
      ['access 쿠키만 있으면', 'access-only'],
    ])('%s 401을 준다', async (_label, cookie) => {
      const user = await createUser(app)
      const pending = request(app.getHttpServer()).post('/api/auth/refresh')

      const response = await (cookie === undefined
        ? pending
        : pending.set('Cookie', cookie === 'access-only' ? await authCookie(app, user.id) : cookie))

      expect(response.status).toBe(401)
      expect(response.body).toMatchObject({ code: 'UNAUTHORIZED' })
    })

    it('access 쿠키는 A, refresh 쿠키는 B의 것이면 두 쿠키 모두 B의 것으로 바꾸고 A의 refresh는 건드리지 않는다', async () => {
      const userA = await createUser(app)
      const userB = await createUser(app)
      const tokenA = await app.get(RefreshTokenService).issue(userA.id)
      const tokenB = await app.get(RefreshTokenService).issue(userB.id)

      const mixed = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Cookie', [await authCookie(app, userA.id), refreshCookie(tokenB)])

      expect(mixed.status).toBe(204)
      await expect(app.get(AccessTokenService).verify(readSetCookieValue(mixed, ACCESS_TOKEN_COOKIE))).resolves.toEqual({ id: userB.id })
      const rotatedB = await app
        .get(DataSource)
        .getRepository(RefreshToken)
        .findOneByOrFail({ tokenHash: sha256(readSetCookieValue(mixed, REFRESH_TOKEN_COOKIE)!) })
      expect(rotatedB.userId).toBe(userB.id)
      expect((await postRefresh(tokenA)).status).toBe(204)
    })

    it('계정이 지워진 사용자의 refresh이면 401을 준다', async () => {
      const user = await createUser(app)
      const token = await app.get(RefreshTokenService).issue(user.id)
      await app.get(DataSource).getRepository(User).delete({ id: user.id })

      const response = await postRefresh(token)

      expect(response.status).toBe(401)
    })
  })

  describe('POST /api/auth/logout', () => {
    it('로그아웃하면 두 쿠키를 지우고, 그 refresh로는 더 갱신할 수 없다', async () => {
      const user = await createUser(app)
      const token = await app.get(RefreshTokenService).issue(user.id)

      const loggedOut = await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Cookie', [await authCookie(app, user.id), refreshCookie(token)])
      const refreshed = await postRefresh(token)

      expect(loggedOut.status).toBe(204)
      expect(readSetCookieValue(loggedOut, ACCESS_TOKEN_COOKIE)).toBe('')
      expect(readSetCookieValue(loggedOut, REFRESH_TOKEN_COOKIE)).toBe('')
      expect(refreshed.status).toBe(401)
    })

    it('로그아웃해도 같은 사용자의 다른 기기 refresh는 계속 쓸 수 있다', async () => {
      const user = await createUser(app)
      const token = await app.get(RefreshTokenService).issue(user.id)
      const otherDeviceToken = await app.get(RefreshTokenService).issue(user.id)

      await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Cookie', [await authCookie(app, user.id), refreshCookie(token)])
      const refreshed = await postRefresh(otherDeviceToken)

      expect(refreshed.status).toBe(204)
    })

    it('access 쿠키는 A, refresh 쿠키는 B의 것으로 로그아웃하면 실린 refresh만 폐기하고 A의 refresh는 건드리지 않는다', async () => {
      const userA = await createUser(app)
      const userB = await createUser(app)
      const tokenA = await app.get(RefreshTokenService).issue(userA.id)
      const tokenB = await app.get(RefreshTokenService).issue(userB.id)

      const loggedOut = await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Cookie', [await authCookie(app, userA.id), refreshCookie(tokenB)])

      expect(loggedOut.status).toBe(204)
      expect((await postRefresh(tokenB)).status).toBe(401)
      expect((await postRefresh(tokenA)).status).toBe(204)
    })

    it('쿠키 없이 보호된 경로를 부르면 정해진 오류 모양의 401을 준다', async () => {
      const response = await request(app.getHttpServer()).post('/api/auth/logout')

      expect(response.status).toBe(401)
      expect(response.body).toEqual({ statusCode: 401, code: 'UNAUTHORIZED', message: '로그인이 필요합니다' })
    })

    it('refresh 쿠키만으로는 로그아웃할 수 없고 그 refresh도 폐기되지 않는다', async () => {
      const user = await createUser(app)
      const token = await app.get(RefreshTokenService).issue(user.id)

      const response = await request(app.getHttpServer()).post('/api/auth/logout').set('Cookie', refreshCookie(token))

      expect(response.status).toBe(401)
      expect((await postRefresh(token)).status).toBe(204)
    })
  })
})
