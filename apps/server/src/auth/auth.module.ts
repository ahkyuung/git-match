import { Global, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { APP_GUARD } from '@nestjs/core'
import { JwtModule } from '@nestjs/jwt'
import { TypeOrmModule } from '@nestjs/typeorm'

import type { Env } from '../config/env'
import { RefreshToken } from '../database/entities/refreshToken.entity'
import { User } from '../database/entities/user.entity'
import { GithubModule } from '../github/github.module'
import { AccessTokenService } from './accessToken.service'
import { ActiveUserGuard } from './activeUser.guard'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { GithubOauthClient } from './githubOauth.client'
import { JwtAuthGuard } from './jwtAuth.guard'
import { RefreshTokenService } from './refreshToken.service'

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([User, RefreshToken]),
    GithubModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({ secret: config.get('JWT_ACCESS_SECRET', { infer: true }) }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AccessTokenService,
    ActiveUserGuard,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    GithubOauthClient,
    RefreshTokenService,
    AuthService,
  ],
  exports: [AccessTokenService, ActiveUserGuard, RefreshTokenService, TypeOrmModule],
})
export class AuthModule {}
