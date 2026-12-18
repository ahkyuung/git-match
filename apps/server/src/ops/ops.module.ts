import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { APP_GUARD } from '@nestjs/core'
import { ThrottlerModule } from '@nestjs/throttler'
import { TypeOrmModule } from '@nestjs/typeorm'

import type { Env } from '../config/env'
import { User } from '../database/entities/user.entity'
import { GithubModule } from '../github/github.module'
import { AppThrottlerGuard } from './appThrottler.guard'
import { THROTTLE_AUTH_LIMIT, THROTTLE_GLOBAL_LIMIT, THROTTLE_TTL_MS, THROTTLER_AUTH, THROTTLER_GLOBAL } from './ops.constant'
import { isAuthPath } from './ops.util'
import { ResyncService } from './resync.service'

@Module({
  imports: [
    TypeOrmModule.forFeature([User]),
    GithubModule,
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const isDisabled = !config.get('THROTTLE_ENABLED', { infer: true })
        return {
          throttlers: [
            { name: THROTTLER_GLOBAL, limit: THROTTLE_GLOBAL_LIMIT, ttl: THROTTLE_TTL_MS, skipIf: () => isDisabled },
            {
              name: THROTTLER_AUTH,
              limit: THROTTLE_AUTH_LIMIT,
              ttl: THROTTLE_TTL_MS,
              skipIf: context => isDisabled || !isAuthPath(context.switchToHttp().getRequest<{ originalUrl: string }>().originalUrl),
            },
          ],
        }
      },
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: AppThrottlerGuard }, ResyncService],
})
export class OpsModule {}
