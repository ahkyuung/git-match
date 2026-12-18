import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query, UseGuards } from '@nestjs/common'

import { ActiveUserGuard } from '../auth/activeUser.guard'
import type { IAuthUser } from '../auth/auth.interface'
import { CurrentUser } from '../auth/currentUser.decorator'
import type { IMessageResponse } from '../common/contract.interface'
import { ChatService } from './chat.service'
import { MessageListQueryDto } from './messageListQuery.dto'
import { SendMessageDto } from './sendMessage.dto'

@Controller('matches/:id')
@UseGuards(ActiveUserGuard)
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get('messages')
  list(@CurrentUser() user: IAuthUser, @Param('id', ParseIntPipe) matchId: number, @Query() query: MessageListQueryDto): Promise<IMessageResponse[]> {
    return this.chatService.listMessages(matchId, user.id, query.beforeId, query.limit)
  }

  @Post('messages')
  send(@CurrentUser() user: IAuthUser, @Param('id', ParseIntPipe) matchId: number, @Body() dto: SendMessageDto): Promise<IMessageResponse> {
    return this.chatService.sendMessage(matchId, user.id, dto.content)
  }

  @Post('read')
  @HttpCode(HttpStatus.NO_CONTENT)
  markRead(@CurrentUser() user: IAuthUser, @Param('id', ParseIntPipe) matchId: number): Promise<void> {
    return this.chatService.markRead(matchId, user.id)
  }
}
