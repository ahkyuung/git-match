import { Injectable } from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
import { InjectRepository } from '@nestjs/typeorm'
import { DataSource, IsNull, LessThan, Repository } from 'typeorm'

import { ApiException } from '../common/api.exception'
import { Clock } from '../common/clock'
import type { IMessageResponse } from '../common/contract.interface'
import { MESSAGE_MAX } from '../common/domain.constant'
import { INVALID_INPUT_MESSAGE } from '../common/error.constant'
import { Match } from '../database/entities/match.entity'
import { Message } from '../database/entities/message.entity'
import { countCharacters } from '../interests/interest.util'
import { MATCH_NOT_FOUND_MESSAGE } from '../matches/matches.constant'
import { MatchesService } from '../matches/matches.service'
import { getPartnerId, toMessageResponse } from '../matches/matches.util'
import { MESSAGE_CONTENT_LENGTH_MESSAGE, MESSAGE_SENT_EVENT, MESSAGES_READ_EVENT } from './chat.constant'
import type { IMessageSentEvent, IMessagesReadEvent } from './chat.interface'
import { truncateToSeconds } from './chat.util'

@Injectable()
export class ChatService {
  constructor(
    @InjectRepository(Message) private readonly messageRepository: Repository<Message>,
    private readonly dataSource: DataSource,
    private readonly matchesService: MatchesService,
    private readonly eventEmitter: EventEmitter2,
    private readonly clock: Clock
  ) {}

  async listMessages(matchId: number, userId: number, beforeId: number | undefined, limit: number): Promise<IMessageResponse[]> {
    const match = await this.matchesService.getActiveMatchForUser(matchId, userId)
    const messages = await this.messageRepository.find({
      where: { matchId: match.id, ...(beforeId === undefined ? {} : { id: LessThan(beforeId) }) },
      order: { id: 'DESC' },
      take: limit,
    })

    return messages.map(toMessageResponse)
  }

  async sendMessage(matchId: number, senderId: number, content: string): Promise<IMessageResponse> {
    const match = await this.matchesService.getActiveMatchForUser(matchId, senderId)
    const trimmedContent = content.trim()
    if (trimmedContent === '' || countCharacters(trimmedContent) > MESSAGE_MAX) {
      throw new ApiException('INVALID_INPUT', INVALID_INPUT_MESSAGE, [{ path: 'content', message: MESSAGE_CONTENT_LENGTH_MESSAGE }])
    }

    const message = await this.dataSource.transaction(async manager => {
      // 참여자 확인과 저장 사이에 해제·차단된 매칭에 메시지가 남지 않게 매칭 행을 잠그고 다시 확인함
      const activeMatch = await manager.findOne(Match, { where: { id: match.id, status: 'active' }, lock: { mode: 'pessimistic_write' } })
      if (!activeMatch) throw new ApiException('NOT_FOUND', MATCH_NOT_FOUND_MESSAGE)

      const now = this.clock.now()
      await manager.update(Match, { id: match.id }, { lastMessageAt: now })
      return manager.save(manager.create(Message, { matchId: match.id, senderId, content: trimmedContent, readAt: null, createdAt: now }))
    })

    const response = toMessageResponse(message)
    const event: IMessageSentEvent = { message: response, userIds: [match.userAId, match.userBId] }
    this.eventEmitter.emit(MESSAGE_SENT_EVENT, event)
    return response
  }

  async markRead(matchId: number, userId: number): Promise<void> {
    const match = await this.matchesService.getActiveMatchForUser(matchId, userId)
    const senderId = getPartnerId(match, userId)
    // read_at은 초 단위 컬럼이라 밀리초를 남기면 DB가 반올림해 알림의 readAt과 조회한 readAt이 어긋남
    const readAt = truncateToSeconds(this.clock.now())
    const result = await this.messageRepository.update({ matchId: match.id, senderId, readAt: IsNull() }, { readAt })
    if (!result.affected) return

    const event: IMessagesReadEvent = { matchId: match.id, readAt: readAt.toISOString(), senderId }
    this.eventEmitter.emit(MESSAGES_READ_EVENT, event)
  }
}
