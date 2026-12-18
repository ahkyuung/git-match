import type { INestApplication } from '@nestjs/common'
import { Test, type TestingModuleBuilder } from '@nestjs/testing'
import type { App } from 'supertest/types'

import { AppModule } from '../src/app.module'
import { setupApp } from '../src/setupApp'

type TCustomize = (builder: TestingModuleBuilder) => TestingModuleBuilder

export const createTestApp = async (customize: TCustomize = builder => builder): Promise<INestApplication<App>> => {
  const moduleRef = await customize(Test.createTestingModule({ imports: [AppModule] })).compile()
  const app = moduleRef.createNestApplication<INestApplication<App>>()
  setupApp(app)
  await app.init()
  return app
}
