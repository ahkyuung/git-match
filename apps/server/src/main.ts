import { ConfigService } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'

import { AppModule } from './app.module'
import type { Env } from './config/env'
import { setupApp } from './setupApp'

const bootstrap = async (): Promise<void> => {
  const app = await NestFactory.create(AppModule)
  setupApp(app)
  await app.listen(app.get<ConfigService<Env, true>>(ConfigService).get('PORT', { infer: true }))
}

void bootstrap()
