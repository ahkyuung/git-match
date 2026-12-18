import type { ConfigService } from '@nestjs/config'

import { TEST_ENV } from '../../test/testEnv.constant'
import type { Env } from '../config/env'
import { GITHUB_OAUTH_AUTHORIZE_URL, GITHUB_OAUTH_SCOPE, GITHUB_OAUTH_TOKEN_URL, GITHUB_OAUTH_USER_URL } from './auth.constant'
import { GithubOauthClient } from './githubOauth.client'

const createConfig = () => {
  const env: Partial<Env> = {
    GITHUB_CLIENT_ID: TEST_ENV.GITHUB_CLIENT_ID,
    GITHUB_CLIENT_SECRET: TEST_ENV.GITHUB_CLIENT_SECRET,
    GITHUB_CALLBACK_URL: TEST_ENV.GITHUB_CALLBACK_URL,
  }
  return { get: (key: keyof Env) => env[key] } as unknown as ConfigService<Env, true>
}

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('GithubOauthClient', () => {
  const client = new GithubOauthClient(createConfig())
  let fetchSpy: jest.SpiedFunction<typeof fetch>

  beforeEach(() => {
    fetchSpy = jest.spyOn(globalThis, 'fetch')
  })

  afterEach(() => {
    fetchSpy.mockRestore()
  })

  describe('buildAuthorizeUrl', () => {
    it('state를 주면 client id·callback·read:user scope·state가 담긴 GitHub 인가 주소를 만든다', () => {
      const url = new URL(client.buildAuthorizeUrl('state-123'))

      expect(`${url.origin}${url.pathname}`).toBe(GITHUB_OAUTH_AUTHORIZE_URL)
      expect(Object.fromEntries(url.searchParams)).toEqual({
        client_id: TEST_ENV.GITHUB_CLIENT_ID,
        redirect_uri: TEST_ENV.GITHUB_CALLBACK_URL,
        scope: GITHUB_OAUTH_SCOPE,
        state: 'state-123',
      })
    })
  })

  describe('exchangeCode', () => {
    it('코드를 주면 client 정보와 함께 POST로 보내고 access token을 돌려준다', async () => {
      fetchSpy.mockResolvedValue(jsonResponse({ access_token: 'gho_abc', token_type: 'bearer', scope: 'read:user' }))

      const token = await client.exchangeCode('code-1')

      expect(token).toBe('gho_abc')
      expect(fetchSpy).toHaveBeenCalledTimes(1)
      const [url, init] = fetchSpy.mock.calls[0]!
      expect(url).toBe(GITHUB_OAUTH_TOKEN_URL)
      expect(init?.method).toBe('POST')
      expect(init?.headers).toMatchObject({ Accept: 'application/json' })
      // 문자열로 보내면 fetch가 text/plain으로 표시해 GitHub가 폼 값을 읽지 못함
      expect(init?.body).toBeInstanceOf(URLSearchParams)
      expect(Object.fromEntries(new URLSearchParams(String(init?.body)))).toEqual({
        client_id: TEST_ENV.GITHUB_CLIENT_ID,
        client_secret: TEST_ENV.GITHUB_CLIENT_SECRET,
        code: 'code-1',
        redirect_uri: TEST_ENV.GITHUB_CALLBACK_URL,
      })
    })

    it('GitHub가 200과 함께 error 본문을 주면 UNAUTHORIZED를 던진다', async () => {
      fetchSpy.mockResolvedValue(jsonResponse({ error: 'bad_verification_code', error_description: 'The code passed is incorrect or expired.' }))

      await expect(client.exchangeCode('used-code')).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
    })

    it.each([
      ['5xx 응답이면', () => Promise.resolve(jsonResponse({ message: 'down' }, 503))],
      ['네트워크 오류이면', () => Promise.reject(new TypeError('fetch failed'))],
      ['본문이 JSON이 아니면', () => Promise.resolve(new Response('<html>', { status: 200 }))],
      ['본문에 access_token이 없으면', () => Promise.resolve(jsonResponse({ token_type: 'bearer' }))],
      ['access_token이 문자열이 아니면', () => Promise.resolve(jsonResponse({ access_token: 123 }))],
      ['본문이 null이면', () => Promise.resolve(jsonResponse(null))],
    ])('%s GITHUB_UNAVAILABLE을 던진다', async (_label, respond) => {
      fetchSpy.mockImplementation(respond)

      await expect(client.exchangeCode('code-1')).rejects.toMatchObject({ code: 'GITHUB_UNAVAILABLE' })
    })

    it('실패해도 오류 문구에 코드와 client secret이 담기지 않는다', async () => {
      fetchSpy.mockRejectedValue(new TypeError('fetch failed'))

      const error: Error = await client.exchangeCode('secret-code').catch(caught => caught)

      expect(error.message).not.toContain('secret-code')
      expect(error.message).not.toContain(TEST_ENV.GITHUB_CLIENT_SECRET)
    })
  })

  describe('fetchUser', () => {
    it('토큰을 주면 Bearer로 조회하고 id를 문자열로 바꿔 돌려준다', async () => {
      fetchSpy.mockResolvedValue(
        jsonResponse({ id: 583231, login: 'octocat', avatar_url: 'https://avatars.githubusercontent.com/u/583231', name: 'The Octocat' })
      )

      const user = await client.fetchUser('gho_abc')

      expect(user).toEqual({ id: '583231', login: 'octocat', avatarUrl: 'https://avatars.githubusercontent.com/u/583231' })
      const [url, init] = fetchSpy.mock.calls[0]!
      expect(url).toBe(GITHUB_OAUTH_USER_URL)
      expect(init?.method ?? 'GET').toBe('GET')
      expect(init?.headers).toMatchObject({ Authorization: 'Bearer gho_abc' })
    })

    it('GitHub가 401을 주면 UNAUTHORIZED를 던진다', async () => {
      fetchSpy.mockResolvedValue(jsonResponse({ message: 'Bad credentials' }, 401))

      await expect(client.fetchUser('revoked')).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
    })

    it.each([
      ['5xx 응답이면', () => Promise.resolve(jsonResponse({ message: 'down' }, 502))],
      ['요청 한도 초과(403)이면', () => Promise.resolve(jsonResponse({ message: 'API rate limit exceeded' }, 403))],
      ['네트워크 오류이면', () => Promise.reject(new TypeError('fetch failed'))],
      ['id가 숫자가 아니면', () => Promise.resolve(jsonResponse({ id: '583231', login: 'octocat', avatar_url: 'https://a.test/1' }))],
      ['login이 없으면', () => Promise.resolve(jsonResponse({ id: 583231, avatar_url: 'https://a.test/1' }))],
      ['avatar_url이 없으면', () => Promise.resolve(jsonResponse({ id: 583231, login: 'octocat' }))],
      ['본문이 배열이면', () => Promise.resolve(jsonResponse([]))],
    ])('%s GITHUB_UNAVAILABLE을 던진다', async (_label, respond) => {
      fetchSpy.mockImplementation(respond)

      await expect(client.fetchUser('gho_abc')).rejects.toMatchObject({ code: 'GITHUB_UNAVAILABLE' })
    })
  })
})
