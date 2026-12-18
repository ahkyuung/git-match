import { Test } from '@nestjs/testing'

import { REPORT_TARGET_ID, REPORTER_ID } from '../../test/constants/reports.constant'
import { ActiveUserGuard } from '../auth/activeUser.guard'
import { ReportsController } from './reports.controller'
import { ReportsService } from './reports.service'

describe('ReportsController', () => {
  const reportsService = { report: jest.fn() }
  let controller: ReportsController

  beforeEach(async () => {
    jest.resetAllMocks()
    const moduleRef = await Test.createTestingModule({
      controllers: [ReportsController],
      providers: [{ provide: ReportsService, useValue: reportsService }],
    })
      .overrideGuard(ActiveUserGuard)
      .useValue({ canActivate: () => true })
      .compile()
    controller = moduleRef.get(ReportsController)
  })

  it('본문의 상대·사유·상세를 로그인한 사용자의 이름으로 신고한다', async () => {
    await controller.report({ id: REPORTER_ID }, { userId: REPORT_TARGET_ID, reason: 'harassment', detail: '욕설을 보냈어요' })

    expect(reportsService.report).toHaveBeenCalledWith(REPORTER_ID, REPORT_TARGET_ID, 'harassment', '욕설을 보냈어요')
  })

  it.each([[undefined], [null]])('상세가 %s이면 빈 문자열로 신고한다', async detail => {
    await controller.report({ id: REPORTER_ID }, { userId: REPORT_TARGET_ID, reason: 'spam', detail: detail as undefined })

    expect(reportsService.report).toHaveBeenCalledWith(REPORTER_ID, REPORT_TARGET_ID, 'spam', '')
  })

  it('온보딩을 마친 사용자만 쓰도록 ActiveUserGuard가 붙어 있다', () => {
    const guards: unknown[] = Reflect.getMetadata('__guards__', ReportsController)

    expect(guards).toContain(ActiveUserGuard)
  })
})
