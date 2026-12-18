import { Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { OnEvent } from '@nestjs/event-emitter'
import { InjectRepository } from '@nestjs/typeorm'
import { ConnectedSocket, MessageBody, type OnGatewayConnection, type OnGatewayInit, SubscribeMessage, WebSocketGateway } from '@nestjs/websockets'
import { Repository } from 'typeorm'

import { AccessTokenService } from '../auth/accessToken.service'
import { ACCESS_TOKEN_COOKIE } from '../auth/auth.constant'
import { ApiException } from '../common/api.exception'
import { type IMatchEvent, MATCH_CLOSED_EVENT, MATCH_CREATED_EVENT } from '../common/event.constant'
import { createValidationPipe } from '../common/validation.pipe'
import type { Env } from '../config/env'
import { User } from '../database/entities/user.entity'
import {
  CHAT_NAMESPACE,
  MESSAGE_SENT_EVENT,
  MESSAGES_READ_EVENT,
  SOCKET_MATCH_CLOSED_EVENT,
  SOCKET_MATCH_NEW_EVENT,
  SOCKET_MESSAGE_NEW_EVENT,
  SOCKET_MESSAGE_READ_EVENT,
  SOCKET_MESSAGE_SEND_EVENT,
  SOCKET_ORIGIN_FORBIDDEN_MESSAGE,
  SOCKET_UNAUTHORIZED_MESSAGE,
} from './chat.constant'
import type { IMessageSentEvent, IMessagesReadEvent, ISendMessageFailure, TChatServer, TChatSocket, TSendMessageAck } from './chat.interface'
import { ChatService } from './chat.service'
import { readCookie, toSendMessageFailure, toUserRoom } from './chat.util'
import { SendMessageEventDto } from './sendMessage.dto'

@WebSocketGateway({ namespace: CHAT_NAMESPACE })
export class ChatGateway implements OnGatewayInit<TChatServer>, OnGatewayConnection<TChatSocket> {
  private readonly logger = new Logger(ChatGateway.name)
  private readonly validationPipe = createValidationPipe()
  // HTTP 서버 없이 뜬 앱(시드 같은 스크립트)에서는 소켓 서버가 만들어지지 않음
  private server?: TChatServer

  constructor(
    private readonly chatService: ChatService,
    private readonly accessTokenService: AccessTokenService,
    @InjectRepository(User) private readonly userRepository: Repository<User>,
    private readonly config: ConfigService<Env, true>
  ) {}

  afterInit(server: TChatServer): void {
    this.server = server
    // 연결을 거부하면서 클라이언트의 connect_error에 사유를 전하려면 연결 이벤트보다 앞선 미들웨어에서 막아야 함
    server.use((socket, next) => {
      void this.admit(socket).then(next)
    })
  }

  async handleConnection(client: TChatSocket): Promise<void> {
    await client.join(toUserRoom(client.data.userId))
  }

  @SubscribeMessage(SOCKET_MESSAGE_SEND_EVENT)
  async handleMessageSend(@ConnectedSocket() client: TChatSocket, @MessageBody() payload: unknown): Promise<TSendMessageAck> {
    // 여기서 던지면 ack 없이 exception 이벤트만 나가므로 검증까지 포함해 모든 실패를 ack로 돌려줌
    try {
      const dto: SendMessageEventDto = await this.validationPipe.transform(payload, { type: 'body', metatype: SendMessageEventDto })
      const message = await this.chatService.sendMessage(dto.matchId, client.data.userId, dto.content)
      return { ok: true, message }
    } catch (error) {
      return this.toFailure(error)
    }
  }

  @OnEvent(MESSAGE_SENT_EVENT)
  handleMessageSent(event: IMessageSentEvent): void {
    this.server?.to(event.userIds.map(toUserRoom)).emit(SOCKET_MESSAGE_NEW_EVENT, event.message)
  }

  @OnEvent(MESSAGES_READ_EVENT)
  handleMessagesRead(event: IMessagesReadEvent): void {
    this.server?.to(toUserRoom(event.senderId)).emit(SOCKET_MESSAGE_READ_EVENT, { matchId: event.matchId, readAt: event.readAt })
  }

  @OnEvent(MATCH_CREATED_EVENT)
  handleMatchCreated(event: IMatchEvent): void {
    this.server?.to(event.userIds.map(toUserRoom)).emit(SOCKET_MATCH_NEW_EVENT, { matchId: event.matchId })
  }

  @OnEvent(MATCH_CLOSED_EVENT)
  handleMatchClosed(event: IMatchEvent): void {
    this.server?.to(event.userIds.map(toUserRoom)).emit(SOCKET_MATCH_CLOSED_EVENT, { matchId: event.matchId })
  }

  private async admit(socket: TChatSocket): Promise<Error | undefined> {
    try {
      // 브라우저는 웹소켓 연결에 CORS를 적용하지 않고 쿠키를 실어 보내므로 다른 출처의 페이지가 연 연결을 여기서 막음
      const origin = socket.handshake.headers.origin
      if (origin !== undefined && origin !== this.config.get('WEB_ORIGIN', { infer: true })) {
        throw new ApiException('FORBIDDEN', SOCKET_ORIGIN_FORBIDDEN_MESSAGE)
      }

      const authUser = await this.accessTokenService.verify(readCookie(socket.handshake.headers.cookie, ACCESS_TOKEN_COOKIE))
      if (!authUser) throw new ApiException('UNAUTHORIZED', SOCKET_UNAUTHORIZED_MESSAGE)

      const user = await this.userRepository.findOne({ where: { id: authUser.id }, select: { id: true, status: true } })
      if (user?.status !== 'active') throw new ApiException('UNAUTHORIZED', SOCKET_UNAUTHORIZED_MESSAGE)

      socket.data.userId = user.id
      return undefined
    } catch (error) {
      return new Error(this.toFailure(error).code)
    }
  }

  private toFailure(exception: unknown): ISendMessageFailure {
    const failure = toSendMessageFailure(exception)
    if (failure.code === 'INTERNAL') this.logger.error(exception instanceof Error ? (exception.stack ?? exception.message) : String(exception))

    return failure
  }
}
