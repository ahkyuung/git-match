import { Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'

import { ACCESS_TOKEN, MATCH_ID, MESSAGE_RESPONSE, OTHER_ORIGIN, PARTNER_ID, USER_ID } from '../../test/constants/chat.constant'
import { TEST_ENV } from '../../test/testEnv.constant'
import { AccessTokenService } from '../auth/accessToken.service'
import { ACCESS_TOKEN_COOKIE } from '../auth/auth.constant'
import { ApiException } from '../common/api.exception'
import { MESSAGE_MAX } from '../common/domain.constant'
import { INTERNAL_ERROR_MESSAGE } from '../common/error.constant'
import { User } from '../database/entities/user.entity'
import { SOCKET_MATCH_CLOSED_EVENT, SOCKET_MATCH_NEW_EVENT, SOCKET_MESSAGE_NEW_EVENT, SOCKET_MESSAGE_READ_EVENT } from './chat.constant'
import { ChatGateway } from './chat.gateway'
import type { TChatServer, TChatSocket } from './chat.interface'
import { ChatService } from './chat.service'

type TMiddleware = Parameters<TChatServer['use']>[0]

const createServer = () => {
  const emit = jest.fn()
  const to = jest.fn(() => ({ emit }))
  const use = jest.fn()
  return { server: { use, to } as unknown as TChatServer, use, to, emit }
}

const createSocket = (headers: Record<string, string> = {}, userId?: number) => {
  const join = jest.fn()
  return { socket: { handshake: { headers }, data: userId === undefined ? {} : { userId }, join } as unknown as TChatSocket, join }
}

describe('ChatGateway', () => {
  const chatService = { sendMessage: jest.fn() }
  const accessTokenService = { verify: jest.fn() }
  const userRepository = { findOne: jest.fn() }
  const config = { get: jest.fn() }
  let gateway: ChatGateway

  const runHandshake = async (socket: TChatSocket): Promise<Error | undefined> => {
    const { server, use } = createServer()
    gateway.afterInit(server)
    const middleware: TMiddleware = use.mock.calls[0]![0]
    return new Promise(resolve => {
      middleware(socket, resolve)
    })
  }

  beforeEach(async () => {
    jest.resetAllMocks()
    jest.restoreAllMocks()
    config.get.mockReturnValue(TEST_ENV.WEB_ORIGIN)
    accessTokenService.verify.mockResolvedValue({ id: USER_ID })
    userRepository.findOne.mockResolvedValue({ id: USER_ID, status: 'active' })
    chatService.sendMessage.mockResolvedValue(MESSAGE_RESPONSE)

    const moduleRef = await Test.createTestingModule({
      providers: [
        ChatGateway,
        { provide: ChatService, useValue: chatService },
        { provide: AccessTokenService, useValue: accessTokenService },
        { provide: getRepositoryToken(User), useValue: userRepository },
        { provide: ConfigService, useValue: config },
      ],
    }).compile()
    gateway = moduleRef.get(ChatGateway)
  })

  describe('연결 인증', () => {
    it('쿠키의 access 토큰이 유효하고 active 사용자이면 연결을 받고 소켓에 사용자 id를 남긴다', async () => {
      const { socket } = createSocket({ cookie: `other=1; ${ACCESS_TOKEN_COOKIE}=${ACCESS_TOKEN}` })

      const error = await runHandshake(socket)

      expect(error).toBeUndefined()
      expect(accessTokenService.verify).toHaveBeenCalledWith(ACCESS_TOKEN)
      expect(userRepository.findOne).toHaveBeenCalledWith({ where: { id: USER_ID }, select: { id: true, status: true } })
      expect(socket.data.userId).toBe(USER_ID)
    })

    it('쿠키가 없으면 UNAUTHORIZED로 거부한다', async () => {
      accessTokenService.verify.mockResolvedValue(null)
      const { socket } = createSocket()

      const error = await runHandshake(socket)

      expect(error).toMatchObject({ message: 'UNAUTHORIZED' })
      expect(accessTokenService.verify).toHaveBeenCalledWith(undefined)
      expect(userRepository.findOne).not.toHaveBeenCalled()
      expect(socket.data.userId).toBeUndefined()
    })

    it('토큰이 만료됐거나 위조됐으면 UNAUTHORIZED로 거부한다', async () => {
      accessTokenService.verify.mockResolvedValue(null)
      const { socket } = createSocket({ cookie: `${ACCESS_TOKEN_COOKIE}=${ACCESS_TOKEN}` })

      const error = await runHandshake(socket)

      expect(error).toMatchObject({ message: 'UNAUTHORIZED' })
      expect(socket.data.userId).toBeUndefined()
    })

    it.each([
      ['지워진 계정', null],
      ['온보딩 중인 사용자', { id: USER_ID, status: 'onboarding' }],
    ])('토큰은 유효하지만 %s이면 UNAUTHORIZED로 거부한다', async (_label, user) => {
      userRepository.findOne.mockResolvedValue(user)
      const { socket } = createSocket({ cookie: `${ACCESS_TOKEN_COOKIE}=${ACCESS_TOKEN}` })

      const error = await runHandshake(socket)

      expect(error).toMatchObject({ message: 'UNAUTHORIZED' })
      expect(socket.data.userId).toBeUndefined()
    })

    it('Origin 헤더가 WEB_ORIGIN과 다르면 토큰을 보지 않고 FORBIDDEN으로 거부한다', async () => {
      const { socket } = createSocket({ origin: OTHER_ORIGIN, cookie: `${ACCESS_TOKEN_COOKIE}=${ACCESS_TOKEN}` })

      const error = await runHandshake(socket)

      expect(error).toMatchObject({ message: 'FORBIDDEN' })
      expect(config.get).toHaveBeenCalledWith('WEB_ORIGIN', { infer: true })
      expect(accessTokenService.verify).not.toHaveBeenCalled()
      expect(socket.data.userId).toBeUndefined()
    })

    it('Origin 헤더가 WEB_ORIGIN과 같으면 연결을 받는다', async () => {
      const { socket } = createSocket({ origin: TEST_ENV.WEB_ORIGIN, cookie: `${ACCESS_TOKEN_COOKIE}=${ACCESS_TOKEN}` })

      const error = await runHandshake(socket)

      expect(error).toBeUndefined()
      expect(socket.data.userId).toBe(USER_ID)
    })

    it('사용자 조회가 실패하면 던지지 않고 INTERNAL로 거부하며 오류를 로그에 남긴다', async () => {
      const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined)
      userRepository.findOne.mockRejectedValue(new Error('ECONNREFUSED'))
      const { socket } = createSocket({ cookie: `${ACCESS_TOKEN_COOKIE}=${ACCESS_TOKEN}` })

      const error = await runHandshake(socket)

      expect(error).toMatchObject({ message: 'INTERNAL' })
      expect(logError).toHaveBeenCalledTimes(1)
      expect(socket.data.userId).toBeUndefined()
    })
  })

  describe('handleConnection', () => {
    it('연결되면 그 사용자의 방에 들어간다', async () => {
      const { socket, join } = createSocket({}, USER_ID)

      await gateway.handleConnection(socket)

      expect(join).toHaveBeenCalledTimes(1)
      expect(join).toHaveBeenCalledWith(`user:${USER_ID}`)
    })
  })

  describe('message:send', () => {
    it('소켓의 사용자를 보낸 사람으로 서비스에 넘기고 ok: true와 저장된 메시지를 ack로 돌려준다', async () => {
      const { socket } = createSocket({}, USER_ID)

      const ack = await gateway.handleMessageSend(socket, { matchId: MATCH_ID, content: '안녕하세요' })

      expect(ack).toEqual({ ok: true, message: MESSAGE_RESPONSE })
      expect(chatService.sendMessage).toHaveBeenCalledWith(MATCH_ID, USER_ID, '안녕하세요')
    })

    it('길이 검사는 서비스의 몫이라 아주 긴 내용도 그대로 서비스에 넘긴다', async () => {
      const { socket } = createSocket({}, USER_ID)
      const content = '가'.repeat(MESSAGE_MAX * 100)

      await gateway.handleMessageSend(socket, { matchId: MATCH_ID, content })

      expect(chatService.sendMessage).toHaveBeenCalledWith(MATCH_ID, USER_ID, content)
    })

    it.each([
      [undefined],
      [null],
      ['안녕하세요'],
      [42],
      [[]],
      [[{ matchId: MATCH_ID, content: '안녕하세요' }, '둘째 인자']],
      [{}],
      [{ matchId: MATCH_ID }],
      [{ content: '안녕하세요' }],
      [{ matchId: String(MATCH_ID), content: '안녕하세요' }],
      [{ matchId: 1.5, content: '안녕하세요' }],
      [{ matchId: 0, content: '안녕하세요' }],
      [{ matchId: MATCH_ID, content: 7 }],
      [{ matchId: MATCH_ID, content: { text: '안녕하세요' } }],
      [{ matchId: MATCH_ID, content: '안녕하세요', senderId: PARTNER_ID }],
    ])('payload가 %j이면 서비스를 부르지 않고 ok: false와 INVALID_INPUT을 ack로 돌려준다', async payload => {
      const { socket } = createSocket({}, USER_ID)

      const ack = await gateway.handleMessageSend(socket, payload)

      expect(ack).toEqual({ ok: false, code: 'INVALID_INPUT', message: expect.any(String) })
      expect(chatService.sendMessage).not.toHaveBeenCalled()
    })

    it('서비스가 ApiException을 던지면 그 code와 message를 ack로 돌려준다', async () => {
      chatService.sendMessage.mockRejectedValue(new ApiException('NOT_FOUND', '매칭을 찾을 수 없습니다'))
      const { socket } = createSocket({}, USER_ID)

      const ack = await gateway.handleMessageSend(socket, { matchId: MATCH_ID, content: '안녕하세요' })

      expect(ack).toEqual({ ok: false, code: 'NOT_FOUND', message: '매칭을 찾을 수 없습니다' })
    })

    it('서비스가 모르는 오류를 던지면 던지지 않고 INTERNAL과 일반 문구를 ack로 돌려주며 오류를 로그에 남긴다', async () => {
      const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined)
      chatService.sendMessage.mockRejectedValue(new Error('ER_LOCK_DEADLOCK: secret'))
      const { socket } = createSocket({}, USER_ID)

      const ack = await gateway.handleMessageSend(socket, { matchId: MATCH_ID, content: '안녕하세요' })

      expect(ack).toEqual({ ok: false, code: 'INTERNAL', message: INTERNAL_ERROR_MESSAGE })
      expect(logError).toHaveBeenCalledTimes(1)
    })
  })

  describe('내부 이벤트 전달', () => {
    it('메시지 전송 이벤트를 받으면 두 참여자의 방에만 message:new를 보낸다', () => {
      const { server, to, emit } = createServer()
      gateway.afterInit(server)

      gateway.handleMessageSent({ message: MESSAGE_RESPONSE, userIds: [USER_ID, PARTNER_ID] })

      expect(to).toHaveBeenCalledTimes(1)
      expect(to).toHaveBeenCalledWith([`user:${USER_ID}`, `user:${PARTNER_ID}`])
      expect(emit).toHaveBeenCalledTimes(1)
      expect(emit).toHaveBeenCalledWith(SOCKET_MESSAGE_NEW_EVENT, MESSAGE_RESPONSE)
    })

    it('읽음 이벤트를 받으면 보낸 사람의 방에만 message:read를 보낸다', () => {
      const { server, to, emit } = createServer()
      gateway.afterInit(server)
      const readAt = '2026-10-04T09:00:00.000Z'

      gateway.handleMessagesRead({ matchId: MATCH_ID, readAt, senderId: PARTNER_ID })

      expect(to).toHaveBeenCalledTimes(1)
      expect(to).toHaveBeenCalledWith(`user:${PARTNER_ID}`)
      expect(emit).toHaveBeenCalledTimes(1)
      expect(emit).toHaveBeenCalledWith(SOCKET_MESSAGE_READ_EVENT, { matchId: MATCH_ID, readAt })
    })

    it('매칭 생성 이벤트를 받으면 두 참여자의 방에만 match:new를 보낸다', () => {
      const { server, to, emit } = createServer()
      gateway.afterInit(server)

      gateway.handleMatchCreated({ matchId: MATCH_ID, userIds: [USER_ID, PARTNER_ID] })

      expect(to).toHaveBeenCalledTimes(1)
      expect(to).toHaveBeenCalledWith([`user:${USER_ID}`, `user:${PARTNER_ID}`])
      expect(emit).toHaveBeenCalledWith(SOCKET_MATCH_NEW_EVENT, { matchId: MATCH_ID })
    })

    it('매칭 닫힘 이벤트를 받으면 두 참여자의 방에만 match:closed를 보낸다', () => {
      const { server, to, emit } = createServer()
      gateway.afterInit(server)

      gateway.handleMatchClosed({ matchId: MATCH_ID, userIds: [USER_ID, PARTNER_ID] })

      expect(to).toHaveBeenCalledTimes(1)
      expect(to).toHaveBeenCalledWith([`user:${USER_ID}`, `user:${PARTNER_ID}`])
      expect(emit).toHaveBeenCalledWith(SOCKET_MATCH_CLOSED_EVENT, { matchId: MATCH_ID })
    })

    it('소켓 서버 없이 뜬 앱에서 이벤트를 받아도 오류를 내지 않는다', () => {
      expect(() => gateway.handleMatchCreated({ matchId: MATCH_ID, userIds: [USER_ID, PARTNER_ID] })).not.toThrow()
      expect(() => gateway.handleMessageSent({ message: MESSAGE_RESPONSE, userIds: [USER_ID, PARTNER_ID] })).not.toThrow()
    })
  })
})
