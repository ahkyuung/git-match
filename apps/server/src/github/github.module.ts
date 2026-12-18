import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { User } from '../database/entities/user.entity'
import { GithubController } from './github.controller'
import { GithubApiClient } from './githubApi.client'
import { GithubSyncService } from './githubSync.service'

@Module({
  imports: [TypeOrmModule.forFeature([User])],
  controllers: [GithubController],
  providers: [GithubApiClient, GithubSyncService],
  exports: [GithubSyncService],
})
export class GithubModule {}
