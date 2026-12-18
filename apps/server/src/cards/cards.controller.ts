import { Controller, Get, Query, UseGuards } from '@nestjs/common'

import { ActiveUserGuard } from '../auth/activeUser.guard'
import type { IAuthUser } from '../auth/auth.interface'
import { CurrentUser } from '../auth/currentUser.decorator'
import type { ICardResponse } from '../common/contract.interface'
import { CardFeedQueryDto } from './cardFeedQuery.dto'
import { CardsService } from './cards.service'

@Controller('cards')
@UseGuards(ActiveUserGuard)
export class CardsController {
  constructor(private readonly cardsService: CardsService) {}

  @Get()
  getFeed(@CurrentUser() user: IAuthUser, @Query() query: CardFeedQueryDto): Promise<ICardResponse[]> {
    return this.cardsService.getFeed(user.id, query.limit)
  }
}
