import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types'

import { AppModule } from '../src/app.module'
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from '../src/auth/auth.constant'
import { DevLoginModule } from '../src/ops/devLogin.module'
import { RATE_LIMITED_MESSAGE, SWAGGER_AUTH_NAME, SWAGGER_PATH, THROTTLE_AUTH_LIMIT, THROTTLE_GLOBAL_LIMIT } from '../src/ops/ops.constant'
import { setupApp } from '../src/setupApp'
import { ENV_ENABLED, MISSING_USER_ID, THROTTLED_AUTH_PATH, THROTTLED_PUBLIC_PATH } from './constants/ops.constant'
import { createTestApp } from './createTestApp'
import { createActiveUser } from './factories'
import { resetDatabase } from './resetDatabase'

const createAppWithDevLogin = async (): Promise<INestApplication<App>> => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule, DevLoginModule] }).compile()
  const app = moduleRef.createNestApplication<INestApplication<App>>()
  setupApp(app)
  await app.init()
  return app
}

const readCookies = (response: request.Response): string[] => response.get('Set-Cookie') ?? []

describe('운영 도구 (e2e)', () => {
  describe('Swagger', () => {
    let app: INestApplication<App>

    beforeAll(async () => {
      app = await createTestApp()
    })

    afterAll(async () => {
      await app.close()
    })

    it('테스트 환경에서는 /api/docs가 열리고 쿠키 인증이 문서에 있다', async () => {
      await request(app.getHttpServer()).get(`/${SWAGGER_PATH}`).expect(200)

      const json = await request(app.getHttpServer()).get(`/${SWAGGER_PATH}-json`).expect(200)
      expect(json.body.components.securitySchemes[SWAGGER_AUTH_NAME]).toMatchObject({ type: 'apiKey', in: 'cookie', name: ACCESS_TOKEN_COOKIE })
    })
  })

  describe('개발용 로그인', () => {
    describe('꺼져 있을 때', () => {
      let app: INestApplication<App>

      beforeAll(async () => {
        app = await createTestApp()
      })

      afterAll(async () => {
        await app.close()
      })

      it('라우트가 없어 404를 돌려준다', async () => {
        const response = await request(app.getHttpServer()).post('/api/dev/login-as/1').expect(404)

        expect(readCookies(response)).toEqual([])
      })
    })

    describe('켜져 있을 때', () => {
      let app: INestApplication<App>

      beforeAll(async () => {
        app = await createAppWithDevLogin()
      })

      beforeEach(async () => {
        await resetDatabase(app)
      })

      afterAll(async () => {
        await app.close()
      })

      it('진짜 로그인과 같은 쿠키를 심어 /users/me가 통과한다', async () => {
        const user = await createActiveUser(app)

        const login = await request(app.getHttpServer()).post(`/api/dev/login-as/${user.id}`).expect(204)
        const cookies = readCookies(login)
        expect(cookies.some(cookie => cookie.startsWith(`${ACCESS_TOKEN_COOKIE}=`))).toBe(true)
        expect(cookies.some(cookie => cookie.startsWith(`${REFRESH_TOKEN_COOKIE}=`))).toBe(true)

        const me = await request(app.getHttpServer()).get('/api/users/me').set('Cookie', cookies).expect(200)
        expect(me.body.id).toBe(user.id)
      })

      it('받은 refresh 쿠키로 토큰을 갱신할 수 있다', async () => {
        const user = await createActiveUser(app)
        const login = await request(app.getHttpServer()).post(`/api/dev/login-as/${user.id}`).expect(204)

        await request(app.getHttpServer()).post('/api/auth/refresh').set('Cookie', readCookies(login)).expect(204)
      })

      it('없는 사용자이면 NOT_FOUND 본문을 돌려준다', async () => {
        const response = await request(app.getHttpServer()).post(`/api/dev/login-as/${MISSING_USER_ID}`).expect(404)

        expect(response.body).toMatchObject({ statusCode: 404, code: 'NOT_FOUND' })
        expect(readCookies(response)).toEqual([])
      })

      it('숫자가 아닌 id이면 400이다', async () => {
        await request(app.getHttpServer()).post('/api/dev/login-as/abc').expect(400)
      })
    })
  })

  describe('요청 제한', () => {
    let previous: string | undefined
    let app: INestApplication<App>
    let createThrottledApp: typeof createTestApp

    // ConfigModule이 모듈을 불러올 때 환경변수를 검증하므로, 켠 상태의 값으로 모듈을 다시 불러와야 함
    beforeAll(() => {
      previous = process.env.THROTTLE_ENABLED
      process.env.THROTTLE_ENABLED = ENV_ENABLED
      jest.resetModules()
      // 방금 비운 모듈 캐시에서 새로 불러와야 해서 정적 import를 쓸 수 없음
      createThrottledApp = (require('./createTestApp') as typeof import('./createTestApp')).createTestApp
    })

    afterAll(() => {
      process.env.THROTTLE_ENABLED = previous
    })

    beforeEach(async () => {
      app = await createThrottledApp()
    })

    afterEach(async () => {
      await app.close()
    })

    it('전역 한도까지는 통과하고 다음 요청은 RATE_LIMITED 본문의 429이다', async () => {
      for (let count = 0; count < THROTTLE_GLOBAL_LIMIT; count += 1) {
        await request(app.getHttpServer()).get(THROTTLED_PUBLIC_PATH).expect(401)
      }

      const response = await request(app.getHttpServer()).get(THROTTLED_PUBLIC_PATH).expect(429)

      expect(response.body).toEqual({ statusCode: 429, code: 'RATE_LIMITED', message: RATE_LIMITED_MESSAGE })
    })

    it('/api/auth 아래는 라우트가 달라도 합쳐서 분당 10번까지만 통과한다', async () => {
      for (let count = 0; count < THROTTLE_AUTH_LIMIT; count += 1) {
        await request(app.getHttpServer()).post(THROTTLED_AUTH_PATH).expect(401)
      }

      const response = await request(app.getHttpServer()).post('/api/auth/logout').expect(429)

      expect(response.body).toEqual({ statusCode: 429, code: 'RATE_LIMITED', message: RATE_LIMITED_MESSAGE })
    })

    it('인증 경로가 아닌 요청은 인증 한도에 걸리지 않는다', async () => {
      for (let count = 0; count < THROTTLE_AUTH_LIMIT + 1; count += 1) {
        await request(app.getHttpServer()).get(THROTTLED_PUBLIC_PATH).expect(401)
      }
    })
  })
})
