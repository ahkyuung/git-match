import { Test } from '@nestjs/testing'

import { ActiveUserGuard } from '../auth/activeUser.guard'
import type { ICardResponse } from '../common/contract.interface'
import { CardsController } from './cards.controller'
import { CardsService } from './cards.service'

describe('CardsController', () => {
  const cardsService = { getFeed: jest.fn() }
  let controller: CardsController

  beforeEach(async () => {
    cardsService.getFeed.mockReset()
    const moduleRef = await Test.createTestingModule({
      controllers: [CardsController],
      providers: [{ provide: CardsService, useValue: cardsService }],
    })
      .overrideGuard(ActiveUserGuard)
      .useValue({ canActivate: () => true })
      .compile()
    controller = moduleRef.get(CardsController)
  })

  it('로그인한 사용자의 id와 limit으로 피드를 만들어 그대로 돌려준다', async () => {
    const cards = [{ userId: 2 }] as ICardResponse[]
    cardsService.getFeed.mockResolvedValue(cards)

    const response = await controller.getFeed({ id: 7 }, { limit: 5 })

    expect(response).toBe(cards)
    expect(cardsService.getFeed).toHaveBeenCalledWith(7, 5)
  })

  it('온보딩을 마친 사용자만 쓰도록 ActiveUserGuard가 붙어 있다', () => {
    const guards: unknown[] = Reflect.getMetadata('__guards__', CardsController)

    expect(guards).toContain(ActiveUserGuard)
  })
})
