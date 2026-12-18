import { Test } from '@nestjs/testing'

import { ApiException } from '../common/api.exception'
import { GithubController } from './github.controller'
import { GithubSyncService } from './githubSync.service'

describe('GithubController', () => {
  const githubSyncService = { syncManually: jest.fn(), syncUser: jest.fn() }
  let controller: GithubController

  beforeEach(async () => {
    jest.resetAllMocks()
    const moduleRef = await Test.createTestingModule({
      controllers: [GithubController],
      providers: [{ provide: GithubSyncService, useValue: githubSyncService }],
    }).compile()
    controller = moduleRef.get(GithubController)
  })

  it('로그인한 사용자의 수동 동기화를 요청하고 시각을 ISO 문자열로 돌려준다', async () => {
    githubSyncService.syncManually.mockResolvedValue(new Date('2026-10-04T03:00:00.000Z'))

    const response = await controller.sync({ id: 7 })

    expect(githubSyncService.syncManually).toHaveBeenCalledWith(7)
    expect(response).toEqual({ lastSyncedAt: '2026-10-04T03:00:00.000Z' })
  })

  it('제한 없는 syncUser가 아니라 10분 제한이 걸린 경로만 쓴다', async () => {
    githubSyncService.syncManually.mockRejectedValue(new ApiException('RATE_LIMITED', '잠시 후 다시 시도해 주세요'))

    await expect(controller.sync({ id: 7 })).rejects.toMatchObject({ code: 'RATE_LIMITED' })
    expect(githubSyncService.syncUser).not.toHaveBeenCalled()
  })
})
