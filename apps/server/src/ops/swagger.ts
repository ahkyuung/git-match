import type { INestApplication } from '@nestjs/common'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'

import { ACCESS_TOKEN_COOKIE } from '../auth/auth.constant'
import type { TNodeEnv } from '../config/env.constant'
import { SWAGGER_AUTH_NAME, SWAGGER_PATH, SWAGGER_TITLE, SWAGGER_VERSION } from './ops.constant'

export const setupSwagger = (app: INestApplication, nodeEnv: TNodeEnv): void => {
  if (nodeEnv === 'production') return

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle(SWAGGER_TITLE)
      .setVersion(SWAGGER_VERSION)
      .addCookieAuth(ACCESS_TOKEN_COOKIE, undefined, SWAGGER_AUTH_NAME)
      .addSecurityRequirements(SWAGGER_AUTH_NAME)
      .build()
  )
  SwaggerModule.setup(SWAGGER_PATH, app, document)
}
