import { Injectable, Logger } from '@nestjs/common'
import { DataSource, type EntityManager } from 'typeorm'

import { BlocksService } from '../blocks/blocks.service'
import { lockUsersInOrder } from '../blocks/userLock.util'
import { ApiException } from '../common/api.exception'
import type { TReportReason } from '../common/domain.constant'
import { INVALID_INPUT_MESSAGE } from '../common/error.constant'
import { Report } from '../database/entities/report.entity'
import { REPORT_TARGET_NOT_FOUND_MESSAGE } from './reports.constant'
import { findReportIssues } from './reports.util'

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name)

  constructor(
    private readonly dataSource: DataSource,
    private readonly blocksService: BlocksService
  ) {}

  async report(reporterId: number, targetId: number, reason: TReportReason, detail: string): Promise<void> {
    const issues = findReportIssues(reason, detail)
    if (issues.length > 0) throw new ApiException('INVALID_INPUT', INVALID_INPUT_MESSAGE, issues)
    if (reporterId === targetId) throw new ApiException('INVALID_INPUT', '자기 자신은 신고할 수 없습니다')

    // 잠금보다 앞선 조회가 생겨도 먼저 끝난 같은 신고 요청의 행을 보도록 스냅샷을 문장마다 새로 잡음
    await this.dataSource.transaction('READ COMMITTED', manager => this.saveReport(manager, reporterId, targetId, reason, detail))

    try {
      await this.blocksService.block(reporterId, targetId)
    } catch (error) {
      // 신고는 이미 커밋돼 남아 있음. 차단만 빠진 상태라 운영자가 찾을 수 있게 기록하고, 요청한 사람도 알도록 오류를 그대로 올림
      this.logger.error(
        `신고는 저장됐지만 자동 차단에 실패함 reporterId=${reporterId} targetId=${targetId}`,
        error instanceof Error ? error.stack : String(error)
      )
      throw error
    }
  }

  private async saveReport(manager: EntityManager, reporterId: number, targetId: number, reason: TReportReason, detail: string): Promise<void> {
    const users = await lockUsersInOrder(manager, [reporterId, targetId])
    if (!users.has(reporterId)) throw new ApiException('UNAUTHORIZED', '로그인이 필요합니다')
    if (users.get(targetId)?.status !== 'active') throw new ApiException('NOT_FOUND', REPORT_TARGET_NOT_FOUND_MESSAGE)

    const hasReported = await manager.existsBy(Report, { reporterId, targetId })
    if (hasReported) throw new ApiException('CONFLICT', '이미 신고한 상대입니다')

    await manager.insert(Report, { reporterId, targetId, reason, detail })
  }
}
