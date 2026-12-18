import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { ApiException } from '../common/api.exception'
import { User } from '../database/entities/user.entity'
import { GithubSyncService } from '../github/githubSync.service'
import { RESYNC_CRON, RESYNC_TIME_ZONE } from './ops.constant'

export interface IResyncResult {
  succeeded: number
  failed: number
}

// 오류 문구에 토큰이나 비밀이 섞일 수 있어 로그에는 종류만 남김
const describeFailure = (error: unknown): string => {
  if (error instanceof ApiException) return error.code
  return error instanceof Error ? error.name : typeof error
}

@Injectable()
export class ResyncService {
  private readonly logger = new Logger(ResyncService.name)
  private isRunning = false

  constructor(
    @InjectRepository(User) private readonly userRepository: Repository<User>,
    private readonly githubSyncService: GithubSyncService
  ) {}

  @Cron(RESYNC_CRON, { timeZone: RESYNC_TIME_ZONE })
  async handleCron(): Promise<void> {
    try {
      await this.resyncActiveUsers()
    } catch (error) {
      this.logger.error(`재동기화를 시작하지 못함: ${describeFailure(error)}`)
    }
  }

  async resyncActiveUsers(): Promise<IResyncResult | null> {
    if (this.isRunning) {
      this.logger.warn('이전 재동기화가 아직 끝나지 않아 건너뜀')
      return null
    }

    this.isRunning = true
    try {
      const users = await this.userRepository.find({ where: { status: 'active' }, select: { id: true }, order: { id: 'ASC' } })
      const result: IResyncResult = { succeeded: 0, failed: 0 }
      for (const user of users) {
        if (await this.trySync(user.id)) result.succeeded += 1
        else result.failed += 1
      }
      this.logger.log(`재동기화 끝: 성공 ${result.succeeded}, 실패 ${result.failed}`)
      return result
    } finally {
      this.isRunning = false
    }
  }

  private async trySync(userId: number): Promise<boolean> {
    try {
      await this.githubSyncService.syncUser(userId)
      return true
    } catch (error) {
      this.logger.warn(`재동기화 실패 (userId=${userId}): ${describeFailure(error)}`)
      return false
    }
  }
}
