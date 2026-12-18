import { Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, UseGuards } from '@nestjs/common'

import { ActiveUserGuard } from '../auth/activeUser.guard'
import type { IAuthUser } from '../auth/auth.interface'
import { CurrentUser } from '../auth/currentUser.decorator'
import type { IMatchDetailResponse, IMatchSummaryResponse } from '../common/contract.interface'
import { MatchesService } from './matches.service'

@Controller('matches')
@UseGuards(ActiveUserGuard)
export class MatchesController {
  constructor(private readonly matchesService: MatchesService) {}

  @Get()
  list(@CurrentUser() user: IAuthUser): Promise<IMatchSummaryResponse[]> {
    return this.matchesService.listForUser(user.id)
  }

  @Get(':id')
  getDetail(@CurrentUser() user: IAuthUser, @Param('id', ParseIntPipe) matchId: number): Promise<IMatchDetailResponse> {
    return this.matchesService.getDetail(matchId, user.id)
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  close(@CurrentUser() user: IAuthUser, @Param('id', ParseIntPipe) matchId: number): Promise<void> {
    return this.matchesService.closeMatch(matchId, user.id)
  }
}
