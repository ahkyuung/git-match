import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common'

import { ActiveUserGuard } from '../auth/activeUser.guard'
import type { IAuthUser } from '../auth/auth.interface'
import { CurrentUser } from '../auth/currentUser.decorator'
import type { IBlockResponse } from '../common/contract.interface'
import { BlockDto } from './block.dto'
import { BlocksService } from './blocks.service'

@Controller('blocks')
@UseGuards(ActiveUserGuard)
export class BlocksController {
  constructor(private readonly blocksService: BlocksService) {}

  @Get()
  list(@CurrentUser() user: IAuthUser): Promise<IBlockResponse[]> {
    return this.blocksService.list(user.id)
  }

  @Post()
  block(@CurrentUser() user: IAuthUser, @Body() dto: BlockDto): Promise<void> {
    return this.blocksService.block(user.id, dto.userId)
  }

  @Delete(':userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  unblock(@CurrentUser() user: IAuthUser, @Param('userId', ParseIntPipe) blockedId: number): Promise<void> {
    return this.blocksService.unblock(user.id, blockedId)
  }
}
