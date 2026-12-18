import type { INestApplication } from '@nestjs/common'
import { Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { APP_GUARD } from '@nestjs/core'
import { JwtModule } from '@nestjs/jwt'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types'

import { STATE, STATE_COOKIE } from '../../test/constants/auth.constant'
import { TEST_ENV } from '../../test/testEnv.constant'
import { ApiException } from '../common/api.exception'
import type { Env } from '../config/env'
import { setupApp } from '../setupApp'
import { AccessTokenService } from './accessToken.service'
import { ACCESS_TOKEN_COOKIE, OAUTH_STATE_COOKIE, REFRESH_TOKEN_COOKIE } from './auth.constant'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { GithubOauthClient } from './githubOauth.client'
import { JwtAuthGuard } from './jwtAuth.guard'

const findSetCookie = (response: request.Response, name: string): string | undefined =>
  (response.get('Set-Cookie') ?? []).find(cookie => cookie.startsWith(`${name}=`))

describe('AuthController', () => {
  const authService = { loginWithGithub: jest.fn(), refresh: jest.fn(), logout: jest.fn() }
  const oauthClient = { buildAuthorizeUrl: jest.fn() }
  let app: INestApplication<App>

  const createApp = async (nodeEnv: Env['NODE_ENV']): Promise<INestApplication<App>> => {
    const env: Partial<Env> = { NODE_ENV: nodeEnv, WEB_ORIGIN: TEST_ENV.WEB_ORIGIN }
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: TEST_ENV.JWT_ACCESS_SECRET })],
      controllers: [AuthController],
      providers: [
        AccessTokenService,
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: ConfigService, useValue: { get: (key: keyof Env) => env[key] } },
        { provide: AuthService, useValue: authService },
        { provide: GithubOauthClient, useValue: oauthClient },
      ],
    }).compile()
    const created = moduleRef.createNestApplication<INestApplication<App>>()
    setupApp(created)
    await created.init()
    return created
  }

  const accessCookie = async (userId: number): Promise<string> => `${ACCESS_TOKEN_COOKIE}=${await app.get(AccessTokenService).sign(userId)}`

  beforeEach(async () => {
    jest.resetAllMocks()
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined)
    oauthClient.buildAuthorizeUrl.mockImplementation((state: string) => `https://github.test/authorize?state=${state}`)
    authService.loginWithGithub.mockResolvedValue({ userId: 7, accessToken: 'access-7', refreshToken: 'refresh-7' })
    authService.refresh.mockResolvedValue({ accessToken: 'access-new', refreshToken: 'refresh-new' })
    app = await createApp('test')
  })

  afterEach(async () => {
    await app.close()
    jest.restoreAllMocks()
  })

  describe('GET /api/auth/github', () => {
    it('로그인 없이 부르면 state를 httpOnly 쿠키에 심고 같은 state가 담긴 GitHub 주소로 302를 준다', async () => {
      const response = await request(app.getHttpServer()).get('/api/auth/github')

      const stateCookie = findSetCookie(response, OAUTH_STATE_COOKIE)
      const state = stateCookie?.match(/^gm_oauth_state=([0-9a-f]{64});/)?.[1]
      expect(response.status).toBe(302)
      expect(state).toBeDefined()
      expect(response.headers.location).toBe(`https://github.test/authorize?state=${state}`)
      expect(stateCookie).toContain('HttpOnly')
      expect(stateCookie).toContain('SameSite=Lax')
      expect(stateCookie).toContain('Max-Age=600')
      expect(stateCookie).toContain('Path=/api/auth/github')
      expect(stateCookie).not.toContain('Secure')
    })

    it('부를 때마다 다른 state를 만든다', async () => {
      await request(app.getHttpServer()).get('/api/auth/github')
      await request(app.getHttpServer()).get('/api/auth/github')

      const [[first], [second]] = oauthClient.buildAuthorizeUrl.mock.calls
      expect(first).not.toBe(second)
    })
  })

  describe('GET /api/auth/github/callback', () => {
    it('state가 쿠키와 같고 코드가 있으면 로그인시키고 쿠키 두 개와 함께 웹으로 302를 준다', async () => {
      const response = await request(app.getHttpServer()).get(`/api/auth/github/callback?code=code-1&state=${STATE}`).set('Cookie', STATE_COOKIE)

      expect(authService.loginWithGithub).toHaveBeenCalledWith('code-1')
      expect(response.status).toBe(302)
      expect(response.headers.location).toBe(TEST_ENV.WEB_ORIGIN)
      expect(findSetCookie(response, ACCESS_TOKEN_COOKIE)).toMatch(/^gm_access=access-7; Max-Age=900; Path=\/; .*HttpOnly; SameSite=Lax$/)
      expect(findSetCookie(response, REFRESH_TOKEN_COOKIE)).toMatch(
        /^gm_refresh=refresh-7; Max-Age=1209600; Path=\/api\/auth; .*HttpOnly; SameSite=Lax$/
      )
    })

    it('성공하든 실패하든 state 쿠키는 한 번 쓰고 지운다', async () => {
      const succeeded = await request(app.getHttpServer()).get(`/api/auth/github/callback?code=code-1&state=${STATE}`).set('Cookie', STATE_COOKIE)
      const failed = await request(app.getHttpServer()).get('/api/auth/github/callback?code=code-1&state=wrong').set('Cookie', STATE_COOKIE)

      expect(findSetCookie(succeeded, OAUTH_STATE_COOKIE)).toMatch(/^gm_oauth_state=; Path=\/api\/auth\/github; Expires=Thu, 01 Jan 1970/)
      expect(findSetCookie(failed, OAUTH_STATE_COOKIE)).toMatch(/^gm_oauth_state=; Path=\/api\/auth\/github; Expires=Thu, 01 Jan 1970/)
    })

    it.each([
      ['state가 쿠키와 다르면', `code=code-1&state=${'b'.repeat(64)}`, STATE_COOKIE],
      ['state 쿠키가 없으면', `code=code-1&state=${STATE}`, undefined],
      ['쿼리에 state가 없으면', 'code=code-1', STATE_COOKIE],
      ['state가 두 번 오면', `code=code-1&state=${STATE}&state=${STATE}`, STATE_COOKIE],
      ['state가 틀린 채로 거부 응답이 오면', 'error=access_denied&state=forged', STATE_COOKIE],
    ])('%s 로그인시키지 않고 oauth_state 오류로 돌려보낸다', async (_label, query, cookie) => {
      const pending = request(app.getHttpServer()).get(`/api/auth/github/callback?${query}`)

      const response = await (cookie ? pending.set('Cookie', cookie) : pending)

      expect(response.status).toBe(302)
      expect(response.headers.location).toBe(`${TEST_ENV.WEB_ORIGIN}/login?error=oauth_state`)
      expect(authService.loginWithGithub).not.toHaveBeenCalled()
      expect(findSetCookie(response, ACCESS_TOKEN_COOKIE)).toBeUndefined()
      expect(findSetCookie(response, REFRESH_TOKEN_COOKIE)).toBeUndefined()
    })

    it('사용자가 GitHub에서 거부했으면 oauth_denied 오류로 돌려보낸다', async () => {
      const response = await request(app.getHttpServer())
        .get(`/api/auth/github/callback?error=access_denied&error_description=The+user+has+denied&state=${STATE}`)
        .set('Cookie', STATE_COOKIE)

      expect(response.status).toBe(302)
      expect(response.headers.location).toBe(`${TEST_ENV.WEB_ORIGIN}/login?error=oauth_denied`)
      expect(authService.loginWithGithub).not.toHaveBeenCalled()
    })

    it.each([
      ['GitHub가 다른 error를 주면', `error=redirect_uri_mismatch&state=${STATE}`],
      ['코드가 없으면', `state=${STATE}`],
      ['코드가 빈 값이면', `code=&state=${STATE}`],
      ['코드가 두 번 오면', `code=a&code=b&state=${STATE}`],
    ])('%s 로그인시키지 않고 oauth_failed 오류로 돌려보낸다', async (_label, query) => {
      const response = await request(app.getHttpServer()).get(`/api/auth/github/callback?${query}`).set('Cookie', STATE_COOKIE)

      expect(response.status).toBe(302)
      expect(response.headers.location).toBe(`${TEST_ENV.WEB_ORIGIN}/login?error=oauth_failed`)
      expect(authService.loginWithGithub).not.toHaveBeenCalled()
    })

    it.each([
      ['예상한 오류로', new ApiException('GITHUB_UNAVAILABLE', 'GitHub 장애')],
      ['모르는 오류로', new Error('connection lost')],
    ])('로그인 처리가 %s 실패하면 쿠키 없이 oauth_failed 오류로 돌려보낸다', async (_label, error) => {
      authService.loginWithGithub.mockRejectedValue(error)

      const response = await request(app.getHttpServer()).get(`/api/auth/github/callback?code=code-1&state=${STATE}`).set('Cookie', STATE_COOKIE)

      expect(response.status).toBe(302)
      expect(response.headers.location).toBe(`${TEST_ENV.WEB_ORIGIN}/login?error=oauth_failed`)
      expect(findSetCookie(response, ACCESS_TOKEN_COOKIE)).toBeUndefined()
      expect(findSetCookie(response, REFRESH_TOKEN_COOKIE)).toBeUndefined()
    })

    it('실패 로그에 코드와 state를 남기지 않는다', async () => {
      authService.loginWithGithub.mockRejectedValue(new ApiException('GITHUB_UNAVAILABLE', 'GitHub 장애'))

      await request(app.getHttpServer()).get(`/api/auth/github/callback?code=secret-code&state=${STATE}`).set('Cookie', STATE_COOKIE)

      const logged = JSON.stringify([jest.mocked(Logger.prototype.warn).mock.calls, jest.mocked(Logger.prototype.error).mock.calls])
      expect(logged).not.toContain('secret-code')
      expect(logged).not.toContain(STATE)
    })
  })

  describe('POST /api/auth/refresh', () => {
    it('access 쿠키 없이도 refresh 쿠키만으로 두 쿠키를 새 값으로 바꾸고 204를 준다', async () => {
      const response = await request(app.getHttpServer()).post('/api/auth/refresh').set('Cookie', `${REFRESH_TOKEN_COOKIE}=old-raw`)

      expect(authService.refresh).toHaveBeenCalledWith('old-raw')
      expect(response.status).toBe(204)
      expect(findSetCookie(response, ACCESS_TOKEN_COOKIE)).toContain('gm_access=access-new;')
      expect(findSetCookie(response, REFRESH_TOKEN_COOKIE)).toContain('gm_refresh=refresh-new;')
    })

    it('refresh 쿠키가 없으면 토큰 없이 서비스에 넘기고 서비스의 401을 그대로 준다', async () => {
      authService.refresh.mockRejectedValue(new ApiException('UNAUTHORIZED', '로그인이 필요합니다'))

      const response = await request(app.getHttpServer()).post('/api/auth/refresh')

      expect(authService.refresh).toHaveBeenCalledWith(undefined)
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ statusCode: 401, code: 'UNAUTHORIZED', message: '로그인이 필요합니다' })
    })

    it('갱신이 거부되면 다른 탭이 방금 받은 쿠키를 지우지 않도록 쿠키를 건드리지 않는다', async () => {
      authService.refresh.mockRejectedValue(new ApiException('UNAUTHORIZED', '로그인이 필요합니다'))

      const response = await request(app.getHttpServer()).post('/api/auth/refresh').set('Cookie', `${REFRESH_TOKEN_COOKIE}=revoked`)

      expect(response.status).toBe(401)
      expect(response.get('Set-Cookie')).toBeUndefined()
    })
  })

  describe('POST /api/auth/logout', () => {
    it('로그인한 사용자가 부르면 refresh 토큰을 폐기하고 두 쿠키를 지운 뒤 204를 준다', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Cookie', [await accessCookie(7), `${REFRESH_TOKEN_COOKIE}=old-raw`])

      expect(authService.logout).toHaveBeenCalledWith('old-raw')
      expect(response.status).toBe(204)
      expect(findSetCookie(response, ACCESS_TOKEN_COOKIE)).toMatch(/^gm_access=; Path=\/; Expires=Thu, 01 Jan 1970/)
      expect(findSetCookie(response, REFRESH_TOKEN_COOKIE)).toMatch(/^gm_refresh=; Path=\/api\/auth; Expires=Thu, 01 Jan 1970/)
    })

    it('refresh 쿠키가 없어도 쿠키를 지우고 204를 준다', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Cookie', await accessCookie(7))

      expect(authService.logout).toHaveBeenCalledWith(undefined)
      expect(response.status).toBe(204)
      expect(findSetCookie(response, ACCESS_TOKEN_COOKIE)).toBeDefined()
    })

    it('access 쿠키가 없으면 401을 주고 아무것도 폐기하지 않는다', async () => {
      const response = await request(app.getHttpServer()).post('/api/auth/logout').set('Cookie', `${REFRESH_TOKEN_COOKIE}=old-raw`)

      expect(response.status).toBe(401)
      expect(response.body).toMatchObject({ code: 'UNAUTHORIZED' })
      expect(authService.logout).not.toHaveBeenCalled()
    })
  })

  describe('운영 환경', () => {
    it('NODE_ENV가 production이면 state·access·refresh 쿠키에 Secure를 붙인다', async () => {
      const productionApp = await createApp('production')

      const started = await request(productionApp.getHttpServer()).get('/api/auth/github')
      const finished = await request(productionApp.getHttpServer())
        .get(`/api/auth/github/callback?code=code-1&state=${STATE}`)
        .set('Cookie', STATE_COOKIE)
      await productionApp.close()

      expect(findSetCookie(started, OAUTH_STATE_COOKIE)).toContain('Secure')
      expect(findSetCookie(finished, ACCESS_TOKEN_COOKIE)).toContain('Secure')
      expect(findSetCookie(finished, REFRESH_TOKEN_COOKIE)).toContain('Secure')
    })
  })
})
