import type { INestApplication } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'

import { ChatIoAdapter } from './chat/chatIo.adapter'
import { ApiExceptionFilter } from './common/apiException.filter'
import { API_PREFIX } from './common/app.constant'
import { createValidationPipe } from './common/validation.pipe'
import type { Env } from './config/env'
import { setupSwagger } from './ops/swagger'

export const setupApp = (app: INestApplication): void => {
  const config = app.get<ConfigService<Env, true>>(ConfigService)

  app.setGlobalPrefix(API_PREFIX)
  app.use(helmet())
  app.use(cookieParser())
  app.enableCors({ origin: config.get('WEB_ORIGIN', { infer: true }), credentials: true })
  app.useWebSocketAdapter(new ChatIoAdapter(app))
  app.useGlobalPipes(createValidationPipe())
  app.useGlobalFilters(new ApiExceptionFilter())
  setupSwagger(app, config.get('NODE_ENV', { infer: true }))
}
