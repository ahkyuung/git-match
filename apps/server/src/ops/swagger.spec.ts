import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'

import { SWAGGER_PATH } from './ops.constant'
import { setupSwagger } from './swagger'

describe('setupSwagger', () => {
  const createApp = async (nodeEnv: 'development' | 'test' | 'production'): Promise<INestApplication> => {
    const moduleRef = await Test.createTestingModule({}).compile()
    const app = moduleRef.createNestApplication()
    setupSwagger(app, nodeEnv)
    await app.init()
    return app
  }

  it('개발 환경에서는 문서 페이지를 연다', async () => {
    const app = await createApp('development')

    await request(app.getHttpServer()).get(`/${SWAGGER_PATH}`).expect(200)
    await app.close()
  })

  it('운영 환경에서는 문서 페이지와 JSON을 열지 않는다', async () => {
    const app = await createApp('production')

    await request(app.getHttpServer()).get(`/${SWAGGER_PATH}`).expect(404)
    await request(app.getHttpServer()).get(`/${SWAGGER_PATH}-json`).expect(404)
    await app.close()
  })
})
