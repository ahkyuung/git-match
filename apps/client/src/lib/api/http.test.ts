import { HttpResponse, http } from 'msw'
import { describe, expect, it, vi } from 'vitest'

import { UNAUTHORIZED_BODY } from '@/test/api.constant'
import { server } from '@/test/server'

import { ApiError, refreshSession, request } from './http'

const respondUnauthorized = () => HttpResponse.json(UNAUTHORIZED_BODY, { status: 401 })

describe('request', () => {
  it('200이면 JSON 본문을 돌려준다', async () => {
    server.use(http.get('/api/interests', () => HttpResponse.json(['react', 'nestjs'])))

    const interests = await request<string[]>('/interests')

    expect(interests).toEqual(['react', 'nestjs'])
  })

  it('body를 주면 JSON으로 보낸다', async () => {
    let received: unknown = null
    server.use(
      http.post('/api/blocks', async ({ request: intercepted }) => {
        received = { body: await intercepted.json(), contentType: intercepted.headers.get('content-type') }
        return new HttpResponse(null, { status: 201 })
      })
    )

    await request('/blocks', { method: 'POST', body: { userId: 7 } })

    expect(received).toEqual({ body: { userId: 7 }, contentType: 'application/json' })
  })

  it('쿠키가 함께 가도록 credentials를 include로 보낸다', async () => {
    // MSW가 소켓 단계에서 요청을 다시 조립해 핸들러에서는 credentials가 항상 same-origin으로 보임
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    server.use(http.get('/api/interests', () => HttpResponse.json([])))

    await request('/interests')

    expect(fetchSpy).toHaveBeenCalledWith('/api/interests', expect.objectContaining({ credentials: 'include' }))
    fetchSpy.mockRestore()
  })

  it('204면 undefined를 돌려준다', async () => {
    server.use(http.post('/api/matches/1/read', () => new HttpResponse(null, { status: 204 })))

    const result = await request<void>('/matches/1/read', { method: 'POST' })

    expect(result).toBeUndefined()
  })

  it('본문이 없는 201이면 undefined를 돌려준다', async () => {
    server.use(http.post('/api/reports', () => new HttpResponse(null, { status: 201 })))

    const result = await request<void>('/reports', { method: 'POST', body: { userId: 7, reason: 'spam' } })

    expect(result).toBeUndefined()
  })

  it('400이면 서버의 code·message·issues를 담은 ApiError를 던진다', async () => {
    const issues = [{ path: 'birthYear', message: '만 19세 이상만 가입할 수 있습니다' }]
    server.use(
      http.put('/api/users/me/profile', () =>
        HttpResponse.json({ statusCode: 400, code: 'INVALID_INPUT', message: '입력값을 확인해 주세요', issues }, { status: 400 })
      )
    )

    const error = await request('/users/me/profile', { method: 'PUT', body: {} }).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ statusCode: 400, code: 'INVALID_INPUT', message: '입력값을 확인해 주세요', issues })
  })

  it('오류 본문이 계약 모양이 아니면 INTERNAL ApiError를 던진다', async () => {
    server.use(http.get('/api/cards', () => new HttpResponse('Bad Gateway', { status: 502 })))

    const error = await request('/cards').catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ statusCode: 502, code: 'INTERNAL' })
  })

  it('401이면 갱신한 뒤 다시 요청한 결과를 돌려준다', async () => {
    let isRefreshed = false
    server.use(
      http.get('/api/matches', () => (isRefreshed ? HttpResponse.json([{ id: 1 }]) : respondUnauthorized())),
      http.post('/api/auth/refresh', () => {
        isRefreshed = true
        return new HttpResponse(null, { status: 204 })
      })
    )

    const matches = await request('/matches')

    expect(matches).toEqual([{ id: 1 }])
  })

  it('401이 동시에 두 번 나면 갱신은 한 번만 요청한다', async () => {
    let isRefreshed = false
    let refreshCount = 0
    server.use(
      http.get('/api/matches', () => (isRefreshed ? HttpResponse.json(['matches']) : respondUnauthorized())),
      http.get('/api/cards', () => (isRefreshed ? HttpResponse.json(['cards']) : respondUnauthorized())),
      http.post('/api/auth/refresh', () => {
        refreshCount += 1
        isRefreshed = true
        return new HttpResponse(null, { status: 204 })
      })
    )

    const results = await Promise.all([request('/matches'), request('/cards')])

    expect(results).toEqual([['matches'], ['cards']])
    expect(refreshCount).toBe(1)
  })

  it('다시 요청해도 401이면 UNAUTHORIZED ApiError를 던진다', async () => {
    let requestCount = 0
    server.use(
      http.get('/api/users/me', () => {
        requestCount += 1
        return respondUnauthorized()
      }),
      http.post('/api/auth/refresh', respondUnauthorized)
    )

    const error = await request('/users/me').catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ statusCode: 401, code: 'UNAUTHORIZED' })
    expect(requestCount).toBe(2)
  })

  it('/auth/refresh 자체가 401이면 갱신을 다시 부르지 않는다', async () => {
    let refreshCount = 0
    server.use(
      http.post('/api/auth/refresh', () => {
        refreshCount += 1
        return respondUnauthorized()
      })
    )

    const error = await request('/auth/refresh', { method: 'POST' }).catch((caught: unknown) => caught)

    expect(error).toMatchObject({ statusCode: 401, code: 'UNAUTHORIZED' })
    expect(refreshCount).toBe(1)
  })
})

describe('refreshSession', () => {
  it('동시에 두 번 불러도 갱신은 한 번만 요청한다', async () => {
    let refreshCount = 0
    server.use(
      http.post('/api/auth/refresh', () => {
        refreshCount += 1
        return new HttpResponse(null, { status: 204 })
      })
    )

    await Promise.all([refreshSession(), refreshSession()])

    expect(refreshCount).toBe(1)
  })

  it('갱신이 401이어도 던지지 않는다', async () => {
    server.use(http.post('/api/auth/refresh', respondUnauthorized))

    await expect(refreshSession()).resolves.toBeUndefined()
  })
})
