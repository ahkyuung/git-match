import { Logger } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { DataSource, type EntityManager } from 'typeorm'

import { REPORT_TARGET_ID, REPORTER_ID } from '../../test/constants/reports.constant'
import { BlocksService } from '../blocks/blocks.service'
import { ApiException } from '../common/api.exception'
import { REPORT_DETAIL_MAX, type TReportReason, type TUserStatus } from '../common/domain.constant'
import { Report } from '../database/entities/report.entity'
import { User } from '../database/entities/user.entity'
import { ReportsService } from './reports.service'

interface IFakeRows {
  users: { id: number; status: TUserStatus }[]
  reports: { reporterId: number; targetId: number }[]
}

describe('ReportsService', () => {
  let rows: IFakeRows
  let steps: string[]
  let logError: jest.SpyInstance
  const manager = { findOne: jest.fn(), existsBy: jest.fn(), insert: jest.fn() }
  const dataSource = { transaction: jest.fn() }
  const blocksService = { block: jest.fn() }
  let service: ReportsService

  beforeEach(async () => {
    jest.resetAllMocks()
    logError = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined)
    steps = []
    rows = {
      users: [
        { id: REPORTER_ID, status: 'active' },
        { id: REPORT_TARGET_ID, status: 'active' },
      ],
      reports: [],
    }
    manager.findOne.mockImplementation(async (_entity: unknown, options: { where: { id: number } }) => {
      steps.push(`lock:${options.where.id}`)
      return rows.users.find(user => user.id === options.where.id) ?? null
    })
    manager.existsBy.mockImplementation(async (_entity: unknown, where: IFakeRows['reports'][number]) => {
      steps.push('read')
      return rows.reports.some(report => report.reporterId === where.reporterId && report.targetId === where.targetId)
    })
    manager.insert.mockImplementation(async (_entity: unknown, values: IFakeRows['reports'][number]) => {
      steps.push('insert')
      rows.reports.push(values)
    })
    dataSource.transaction.mockImplementation(async (_isolationLevel: string, run: (entityManager: EntityManager) => Promise<unknown>) => {
      const result = await run(manager as unknown as EntityManager)
      steps.push('commit')
      return result
    })
    blocksService.block.mockImplementation(async () => {
      steps.push('block')
    })

    const moduleRef = await Test.createTestingModule({
      providers: [ReportsService, { provide: DataSource, useValue: dataSource }, { provide: BlocksService, useValue: blocksService }],
    }).compile()
    service = moduleRef.get(ReportsService)
  })

  afterEach(() => {
    logError.mockRestore()
  })

  describe('입력 검증', () => {
    it('사유가 정해진 목록에 없으면 reason 필드 오류와 함께 INVALID_INPUT을 던지고 아무것도 하지 않는다', async () => {
      await expect(service.report(REPORTER_ID, REPORT_TARGET_ID, 'boring' as TReportReason, '')).rejects.toMatchObject({
        code: 'INVALID_INPUT',
        issues: [expect.objectContaining({ path: 'reason' })],
      })

      expect(dataSource.transaction).not.toHaveBeenCalled()
      expect(blocksService.block).not.toHaveBeenCalled()
    })

    it.each([
      ['빈 문자열', ''],
      ['최대 길이', '가'.repeat(REPORT_DETAIL_MAX)],
      ['최대 길이만큼의 이모지', '🙂'.repeat(REPORT_DETAIL_MAX)],
    ])('상세가 %s이면 받아서 그대로 저장한다', async (_label, detail) => {
      await service.report(REPORTER_ID, REPORT_TARGET_ID, 'spam', detail)

      expect(manager.insert).toHaveBeenCalledWith(Report, expect.objectContaining({ detail }))
    })

    it('상세가 최대 길이보다 한 글자 길면 detail 필드 오류와 함께 INVALID_INPUT을 던지고 아무것도 하지 않는다', async () => {
      await expect(service.report(REPORTER_ID, REPORT_TARGET_ID, 'spam', '가'.repeat(REPORT_DETAIL_MAX + 1))).rejects.toMatchObject({
        code: 'INVALID_INPUT',
        issues: [expect.objectContaining({ path: 'detail' })],
      })

      expect(dataSource.transaction).not.toHaveBeenCalled()
      expect(blocksService.block).not.toHaveBeenCalled()
    })

    it('자기 자신을 신고하면 INVALID_INPUT을 던지고 트랜잭션을 열지 않는다', async () => {
      await expect(service.report(REPORTER_ID, REPORTER_ID, 'spam', '')).rejects.toMatchObject({ code: 'INVALID_INPUT' })

      expect(dataSource.transaction).not.toHaveBeenCalled()
      expect(blocksService.block).not.toHaveBeenCalled()
    })
  })

  describe('거부', () => {
    it.each<[string, IFakeRows['users']]>([
      ['없는 사용자', [{ id: REPORTER_ID, status: 'active' }]],
      [
        '온보딩 중인 사용자',
        [
          { id: REPORTER_ID, status: 'active' },
          { id: REPORT_TARGET_ID, status: 'onboarding' },
        ],
      ],
    ])('대상이 %s이면 NOT_FOUND를 던지고 신고도 차단도 남기지 않는다', async (_label, users) => {
      rows.users = users

      await expect(service.report(REPORTER_ID, REPORT_TARGET_ID, 'spam', '')).rejects.toMatchObject({ code: 'NOT_FOUND' })

      expect(manager.insert).not.toHaveBeenCalled()
      expect(blocksService.block).not.toHaveBeenCalled()
    })

    it('요청한 사용자의 계정이 그사이 지워졌으면 UNAUTHORIZED를 던지고 신고를 남기지 않는다', async () => {
      rows.users = [{ id: REPORT_TARGET_ID, status: 'active' }]

      await expect(service.report(REPORTER_ID, REPORT_TARGET_ID, 'spam', '')).rejects.toMatchObject({ code: 'UNAUTHORIZED' })

      expect(manager.insert).not.toHaveBeenCalled()
    })

    it('이미 신고한 상대이면 CONFLICT를 던지고 신고를 더 만들지 않으며 차단도 다시 걸지 않는다', async () => {
      rows.reports = [{ reporterId: REPORTER_ID, targetId: REPORT_TARGET_ID }]

      await expect(service.report(REPORTER_ID, REPORT_TARGET_ID, 'fake', '')).rejects.toMatchObject({ code: 'CONFLICT' })

      expect(manager.insert).not.toHaveBeenCalled()
      expect(blocksService.block).not.toHaveBeenCalled()
    })

    it('상대가 나를 신고한 것만 있으면 내 신고를 따로 저장한다', async () => {
      rows.reports = [{ reporterId: REPORT_TARGET_ID, targetId: REPORTER_ID }]

      await service.report(REPORTER_ID, REPORT_TARGET_ID, 'spam', '')

      expect(manager.insert).toHaveBeenCalledTimes(1)
    })
  })

  describe('저장과 자동 차단', () => {
    it('신고 한 행을 사유·상세와 함께 저장한다', async () => {
      await service.report(REPORTER_ID, REPORT_TARGET_ID, 'harassment', '욕설을 보냈어요')

      expect(manager.insert).toHaveBeenCalledTimes(1)
      expect(manager.insert).toHaveBeenCalledWith(Report, {
        reporterId: REPORTER_ID,
        targetId: REPORT_TARGET_ID,
        reason: 'harassment',
        detail: '욕설을 보냈어요',
      })
    })

    it.each([
      [REPORTER_ID, REPORT_TARGET_ID],
      [REPORT_TARGET_ID, REPORTER_ID],
    ])('%i가 %i를 신고하면 두 사용자 행을 id 오름차순으로 쓰기 잠금한 뒤에 조회하고 저장한다', async (reporterId, targetId) => {
      await service.report(reporterId, targetId, 'spam', '')

      expect(steps.slice(0, 4)).toEqual(['lock:3', 'lock:7', 'read', 'insert'])
      for (const userId of [3, 7]) {
        expect(manager.findOne).toHaveBeenCalledWith(User, expect.objectContaining({ where: { id: userId }, lock: { mode: 'pessimistic_write' } }))
      }
    })

    it('잠금과 저장을 READ COMMITTED 트랜잭션 하나로 묶는다', async () => {
      await service.report(REPORTER_ID, REPORT_TARGET_ID, 'spam', '')

      expect(dataSource.transaction).toHaveBeenCalledTimes(1)
      expect(dataSource.transaction).toHaveBeenCalledWith('READ COMMITTED', expect.any(Function))
    })

    it('신고가 커밋된 뒤에 신고한 사람의 이름으로 상대를 한 번 차단한다', async () => {
      await service.report(REPORTER_ID, REPORT_TARGET_ID, 'spam', '')

      expect(steps.slice(-2)).toEqual(['commit', 'block'])
      expect(blocksService.block).toHaveBeenCalledTimes(1)
      expect(blocksService.block).toHaveBeenCalledWith(REPORTER_ID, REPORT_TARGET_ID)
    })

    it('신고 커밋이 실패하면 차단하지 않는다', async () => {
      dataSource.transaction.mockImplementation(async (_isolationLevel: string, run: (entityManager: EntityManager) => Promise<unknown>) => {
        await run(manager as unknown as EntityManager)
        throw new Error('commit failed')
      })

      await expect(service.report(REPORTER_ID, REPORT_TARGET_ID, 'spam', '')).rejects.toThrow('commit failed')

      expect(blocksService.block).not.toHaveBeenCalled()
    })
  })

  describe('자동 차단이 실패했을 때', () => {
    it('이미 커밋된 신고는 그대로 두고, 누가 누구를 신고했는지 로그에 남긴 뒤 같은 오류를 던진다', async () => {
      const failure = new Error('block failed')
      blocksService.block.mockRejectedValue(failure)

      await expect(service.report(REPORTER_ID, REPORT_TARGET_ID, 'spam', '')).rejects.toBe(failure)

      expect(steps).toEqual(['lock:3', 'lock:7', 'read', 'insert', 'commit'])
      expect(rows.reports).toEqual([expect.objectContaining({ reporterId: REPORTER_ID, targetId: REPORT_TARGET_ID })])
      expect(logError).toHaveBeenCalledTimes(1)
      expect(logError.mock.calls[0]?.[0]).toContain(`reporterId=${REPORTER_ID}`)
      expect(logError.mock.calls[0]?.[0]).toContain(`targetId=${REPORT_TARGET_ID}`)
    })

    it('차단이 업무 오류로 거부돼도 그 오류를 그대로 던진다', async () => {
      const rejection = new ApiException('NOT_FOUND', '상대를 찾을 수 없습니다')
      blocksService.block.mockRejectedValue(rejection)

      await expect(service.report(REPORTER_ID, REPORT_TARGET_ID, 'spam', '')).rejects.toBe(rejection)
    })
  })
})
