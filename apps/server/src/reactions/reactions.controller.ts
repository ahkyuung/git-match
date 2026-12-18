import { Body, Controller, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common'

import { ActiveUserGuard } from '../auth/activeUser.guard'
import type { IAuthUser } from '../auth/auth.interface'
import { CurrentUser } from '../auth/currentUser.decorator'
import type { IReactionResponse } from '../common/contract.interface'
import { ReactionDto } from './reaction.dto'
import { ReactionsService } from './reactions.service'

@Controller('cards')
@UseGuards(ActiveUserGuard)
export class ReactionsController {
  constructor(private readonly reactionsService: ReactionsService) {}

  @Post(':userId/reactions')
  react(@CurrentUser() user: IAuthUser, @Param('userId', ParseIntPipe) targetId: number, @Body() dto: ReactionDto): Promise<IReactionResponse> {
    return this.reactionsService.react(user.id, targetId, dto.type)
  }
}
