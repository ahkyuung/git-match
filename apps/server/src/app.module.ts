import { Module } from '@nestjs/common'
import { ConditionalModule, ConfigModule } from '@nestjs/config'
import { EventEmitterModule } from '@nestjs/event-emitter'
import { ScheduleModule } from '@nestjs/schedule'

import { AuthModule } from './auth/auth.module'
import { BlocksModule } from './blocks/blocks.module'
import { CardsModule } from './cards/cards.module'
import { ChatModule } from './chat/chat.module'
import { CommonModule } from './common/common.module'
import { validateEnv } from './config/env'
import { DatabaseModule } from './database/database.module'
import { GithubModule } from './github/github.module'
import { InterestsModule } from './interests/interests.module'
import { MatchesModule } from './matches/matches.module'
import { DevLoginModule } from './ops/devLogin.module'
import { OpsModule } from './ops/ops.module'
import { isDevLoginEnabled } from './ops/ops.util'
import { ReactionsModule } from './reactions/reactions.module'
import { ReportsModule } from './reports/reports.module'
import { UsersModule } from './users/users.module'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    EventEmitterModule.forRoot(),
    CommonModule,
    DatabaseModule,
    // 전역 가드는 등록 순서대로 실행되므로 인증 가드보다 먼저 요청 제한이 오도록 AuthModule 앞에 둠
    OpsModule,
    AuthModule,
    GithubModule,
    UsersModule,
    InterestsModule,
    CardsModule,
    ReactionsModule,
    MatchesModule,
    BlocksModule,
    ReportsModule,
    ChatModule,
    // 조건이 거짓이면 컨트롤러 자체가 등록되지 않아 라우트가 존재하지 않음
    ConditionalModule.registerWhen(DevLoginModule, isDevLoginEnabled, { debug: false }),
    // 테스트에서는 크론이 돌지 않게 함
    ConditionalModule.registerWhen(ScheduleModule.forRoot(), env => env.NODE_ENV !== 'test', { debug: false }),
  ],
})
export class AppModule {}
