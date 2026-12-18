import { Test } from '@nestjs/testing'

import { BLOCKED_ID, BLOCKER_ID } from '../../test/constants/blocks.constant'
import { ActiveUserGuard } from '../auth/activeUser.guard'
import type { IBlockResponse } from '../common/contract.interface'
import { BlocksController } from './blocks.controller'
import { BlocksService } from './blocks.service'

describe('BlocksController', () => {
  const blocksService = { list: jest.fn(), block: jest.fn(), unblock: jest.fn() }
  let controller: BlocksController

  beforeEach(async () => {
    jest.resetAllMocks()
    const moduleRef = await Test.createTestingModule({
      controllers: [BlocksController],
      providers: [{ provide: BlocksService, useValue: blocksService }],
    })
      .overrideGuard(ActiveUserGuard)
      .useValue({ canActivate: () => true })
      .compile()
    controller = moduleRef.get(BlocksController)
  })

  it('로그인한 사용자의 차단 목록을 그대로 돌려준다', async () => {
    const blocks: IBlockResponse[] = [{ userId: BLOCKED_ID, displayName: '지수', createdAt: '2026-10-04T09:00:00.000Z' }]
    blocksService.list.mockResolvedValue(blocks)

    const response = await controller.list({ id: BLOCKER_ID })

    expect(response).toBe(blocks)
    expect(blocksService.list).toHaveBeenCalledWith(BLOCKER_ID)
  })

  it('본문의 userId를 로그인한 사용자의 이름으로 차단한다', async () => {
    await controller.block({ id: BLOCKER_ID }, { userId: BLOCKED_ID })

    expect(blocksService.block).toHaveBeenCalledWith(BLOCKER_ID, BLOCKED_ID)
  })

  it('경로의 userId에 건 로그인한 사용자의 차단을 푼다', async () => {
    await controller.unblock({ id: BLOCKER_ID }, BLOCKED_ID)

    expect(blocksService.unblock).toHaveBeenCalledWith(BLOCKER_ID, BLOCKED_ID)
  })

  it('온보딩을 마친 사용자만 쓰도록 ActiveUserGuard가 붙어 있다', () => {
    const guards: unknown[] = Reflect.getMetadata('__guards__', BlocksController)

    expect(guards).toContain(ActiveUserGuard)
  })
})
