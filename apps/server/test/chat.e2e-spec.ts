import type { INestApplication } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { Test } from '@nestjs/testing'
import { type Socket as ClientSocket, io } from 'socket.io-client'
import request, { type Response } from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { AppModule } from '../src/app.module'
import { ACCESS_TOKEN_COOKIE } from '../src/auth/auth.constant'
import {
  CHAT_NAMESPACE,
  MESSAGE_LIST_LIMIT_DEFAULT,
  MESSAGE_LIST_LIMIT_MAX,
  SOCKET_MATCH_CLOSED_EVENT,
  SOCKET_MATCH_NEW_EVENT,
  SOCKET_MESSAGE_NEW_EVENT,
  SOCKET_MESSAGE_READ_EVENT,
  SOCKET_MESSAGE_SEND_EVENT,
} from '../src/chat/chat.constant'
import type { IMessageReadNotice, TSendMessageAck } from '../src/chat/chat.interface'
import { ChatIoAdapter } from '../src/chat/chatIo.adapter'
import type { IMatchSummaryResponse, IMessageResponse } from '../src/common/contract.interface'
import { MESSAGE_MAX } from '../src/common/domain.constant'
import { Match } from '../src/database/entities/match.entity'
import { Message } from '../src/database/entities/message.entity'
import type { User } from '../src/database/entities/user.entity'
import { MatchesService } from '../src/matches/matches.service'
import { setupApp } from '../src/setupApp'
import {
  CONCURRENT_MESSAGE_COUNT,
  LONG_CONTENT_LENGTH,
  MISSING_ID_OFFSET,
  NEWER_MATCH_CREATED_AT,
  OLDER_MATCH_CREATED_AT,
  OTHER_ORIGIN,
  OVERSIZED_CONTENT_LENGTH,
  PAGE_MESSAGE_COUNT,
  SHORT_TOKEN_TTL_SECONDS,
  SOCKET_EVENT_WAIT_MS,
  TOKEN_EXPIRY_POLL_MS,
} from './constants/chat.constant'
import { createTestApp } from './createTestApp'
import { authCookie, createActiveUser, createUser } from './factories'
import { resetDatabase } from './resetDatabase'
import { TEST_ENV } from './testEnv.constant'

interface IReceivedEvent {
  event: string
  payload: unknown
}

interface IChatClient {
  socket: ClientSocket
  received: IReceivedEvent[]
  waitFor: (event: string, count?: number) => Promise<unknown[]>
}

interface IMatchedUsers {
  userA: User
  userB: User
  outsider: User
  match: Match
}

describe('채팅 (e2e)', () => {
  let app: INestApplication<App>
  let dataSource: DataSource
  let baseUrl: string
  let sockets: ClientSocket[]

  const open = (url: string, headers: Record<string, string>): IChatClient => {
    const socket = io(`${url}${CHAT_NAMESPACE}`, { forceNew: true, reconnection: false, extraHeaders: headers })
    sockets.push(socket)
    const received: IReceivedEvent[] = []
    const watchers = new Set<() => void>()
    socket.onAny((event: string, payload: unknown) => {
      received.push({ event, payload })
      for (const watcher of [...watchers]) watcher()
    })

    const waitFor = (event: string, count = 1): Promise<unknown[]> =>
      new Promise((resolve, reject) => {
        const check = (): void => {
          const payloads = received.filter(item => item.event === event).map(item => item.payload)
          if (payloads.length < count) return

          clearTimeout(timer)
          watchers.delete(check)
          resolve(payloads)
        }
        const timer = setTimeout(() => {
          watchers.delete(check)
          reject(new Error(`${event} 이벤트를 ${count}개 받지 못함`))
        }, SOCKET_EVENT_WAIT_MS)
        watchers.add(check)
        check()
      })

    return { socket, received, waitFor }
  }

  const withTimeout = <T>(label: string, run: (resolve: (value: T) => void, reject: (reason: Error) => void) => void): Promise<T> =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${label}을 기다리다 시간이 지남`)), SOCKET_EVENT_WAIT_MS)
      run(
        value => {
          clearTimeout(timer)
          resolve(value)
        },
        reason => {
          clearTimeout(timer)
          reject(reason)
        }
      )
    })

  const waitForConnect = (client: IChatClient): Promise<void> =>
    withTimeout('연결', (resolve, reject) => {
      client.socket.once('connect', () => resolve())
      client.socket.once('connect_error', error => reject(new Error(`연결이 거부됨: ${error.message}`)))
    })

  // 거부는 연결을 열자마자 올 수 있으므로 다른 일을 기다리기 전에 불러 둬야 함
  const waitForRefusal = (client: IChatClient): Promise<Error> =>
    withTimeout('연결 거부', (resolve, reject) => {
      client.socket.once('connect_error', error => resolve(error))
      client.socket.once('connect', () => reject(new Error('연결이 거부되지 않음')))
    })

  const connectWith = async (headers: Record<string, string>, url = baseUrl): Promise<IChatClient> => {
    const client = open(url, headers)
    await waitForConnect(client)
    return client
  }

  const connectAs = async (user: User, url = baseUrl): Promise<IChatClient> => connectWith({ cookie: await authCookie(app, user.id) }, url)

  const send = (client: IChatClient, payload: unknown): Promise<TSendMessageAck> =>
    client.socket.timeout(SOCKET_EVENT_WAIT_MS).emitWithAck(SOCKET_MESSAGE_SEND_EVENT, payload)

  const sendOk = async (client: IChatClient, matchId: number, content: string): Promise<IMessageResponse> => {
    const ack = await send(client, { matchId, content })
    if (!ack.ok) throw new Error(`전송 실패: ${ack.code}`)

    return ack.message
  }

  // 한 연결의 패킷은 순서대로 오므로 이 ack를 받았으면 그 전에 서버가 보낸 이벤트는 모두 도착한 것임. 시간을 정해 기다리지 않고 "오지 않았다"를 확인하려는 것
  const flush = async (...clients: IChatClient[]): Promise<void> => {
    await Promise.all(clients.map(client => send(client, null)))
  }

  const eventsOf = (client: IChatClient, event: string): unknown[] => client.received.filter(item => item.event === event).map(item => item.payload)

  const getAs = async (user: User, path: string): Promise<Response> =>
    request(app.getHttpServer())
      .get(path)
      .set('Cookie', await authCookie(app, user.id))

  const postAs = async (user: User, path: string, body?: object): Promise<Response> =>
    request(app.getHttpServer())
      .post(path)
      .set('Cookie', await authCookie(app, user.id))
      .send(body)

  const deleteAs = async (user: User, path: string): Promise<Response> =>
    request(app.getHttpServer())
      .delete(path)
      .set('Cookie', await authCookie(app, user.id))

  const saveMatch = (first: User, second: User, overrides: Partial<Match> = {}): Promise<Match> => {
    const [userAId, userBId] = first.id < second.id ? [first.id, second.id] : [second.id, first.id]
    return dataSource.getRepository(Match).save({ userAId, userBId, status: 'active', lastMessageAt: null, closedAt: null, ...overrides })
  }

  const createMatchedUsers = async (): Promise<IMatchedUsers> => {
    const userA = await createActiveUser(app)
    const userB = await createActiveUser(app)
    const outsider = await createActiveUser(app)
    return { userA, userB, outsider, match: await saveMatch(userA, userB) }
  }

  const findMessages = (): Promise<Message[]> => dataSource.getRepository(Message).find({ order: { id: 'ASC' } })

  beforeAll(async () => {
    app = await createTestApp()
    await app.listen(0, '127.0.0.1')
    baseUrl = await app.getUrl()
    dataSource = app.get(DataSource)
  })

  beforeEach(async () => {
    await resetDatabase(app)
    sockets = []
  })

  afterEach(() => {
    jest.restoreAllMocks()
    for (const socket of sockets) socket.disconnect()
  })

  afterAll(async () => {
    await app.close()
  })

  describe('메시지 주고받기', () => {
    it('A가 소켓으로 보내면 ack로 저장된 메시지를 받고 두 사람 모두 message:new를 받으며 REST 목록에 보인다', async () => {
      const { userA, userB, match } = await createMatchedUsers()
      const clientA = await connectAs(userA)
      const clientB = await connectAs(userB)

      const ack = await send(clientA, { matchId: match.id, content: '  안녕하세요  ' })

      const expected = {
        id: expect.any(Number),
        matchId: match.id,
        senderId: userA.id,
        content: '안녕하세요',
        createdAt: expect.any(String),
        readAt: null,
      }
      expect(ack).toEqual({ ok: true, message: expected })
      const message = ack.ok ? ack.message : undefined
      await expect(clientB.waitFor(SOCKET_MESSAGE_NEW_EVENT)).resolves.toEqual([message])
      await expect(clientA.waitFor(SOCKET_MESSAGE_NEW_EVENT)).resolves.toEqual([message])
      const list = await getAs(userB, `/api/matches/${match.id}/messages`)
      expect(list.status).toBe(200)
      expect(list.body).toEqual([message])
      const stored = await dataSource.getRepository(Match).findOneByOrFail({ id: match.id })
      expect(stored.lastMessageAt).toBeInstanceOf(Date)
    })

    it('REST로 보내도 201과 메시지를 주고 두 사람의 소켓에 message:new가 간다', async () => {
      const { userA, userB, match } = await createMatchedUsers()
      const clientA = await connectAs(userA)
      const clientB = await connectAs(userB)

      const response = await postAs(userB, `/api/matches/${match.id}/messages`, { content: '반가워요' })

      expect(response.status).toBe(201)
      expect(response.body).toEqual({
        id: expect.any(Number),
        matchId: match.id,
        senderId: userB.id,
        content: '반가워요',
        createdAt: expect.any(String),
        readAt: null,
      })
      await expect(clientA.waitFor(SOCKET_MESSAGE_NEW_EVENT)).resolves.toEqual([response.body])
      await expect(clientB.waitFor(SOCKET_MESSAGE_NEW_EVENT)).resolves.toEqual([response.body])
    })

    it('같은 사용자가 두 군데에서 연결해 있으면 두 소켓 모두 message:new를 받는다', async () => {
      const { userA, userB, match } = await createMatchedUsers()
      const firstTab = await connectAs(userB)
      const secondTab = await connectAs(userB)
      const clientA = await connectAs(userA)

      const message = await sendOk(clientA, match.id, '안녕하세요')

      await expect(firstTab.waitFor(SOCKET_MESSAGE_NEW_EVENT)).resolves.toEqual([message])
      await expect(secondTab.waitFor(SOCKET_MESSAGE_NEW_EVENT)).resolves.toEqual([message])
    })

    it('메시지를 보내면 그 매칭이 GET /api/matches의 맨 위로 올라오고 마지막 메시지로 보인다', async () => {
      const userA = await createActiveUser(app)
      const userB = await createActiveUser(app)
      const outsider = await createActiveUser(app)
      const match = await saveMatch(userA, userB, { createdAt: OLDER_MATCH_CREATED_AT })
      const newerMatch = await saveMatch(userA, outsider, { createdAt: NEWER_MATCH_CREATED_AT })
      const before = await getAs(userA, '/api/matches')

      const sent = await postAs(userB, `/api/matches/${match.id}/messages`, { content: '먼저 연락드려요' })

      const after = await getAs(userA, '/api/matches')
      expect((before.body as IMatchSummaryResponse[]).map(summary => summary.id)).toEqual([newerMatch.id, match.id])
      expect((after.body as IMatchSummaryResponse[]).map(summary => summary.id)).toEqual([match.id, newerMatch.id])
      expect(after.body[0]).toMatchObject({ lastMessage: sent.body, unreadCount: 1 })
      expect(after.body[1]).toMatchObject({ lastMessage: null, unreadCount: 0 })
    })
  })

  describe('읽음 처리', () => {
    it('B가 읽으면 204이고 A만 message:read를 받으며 GET /api/matches의 unreadCount가 0이 되고 lastMessage에 읽은 시각이 붙는다', async () => {
      const { userA, userB, outsider, match } = await createMatchedUsers()
      const clientA = await connectAs(userA)
      const clientB = await connectAs(userB)
      const clientC = await connectAs(outsider)
      const fromB = await sendOk(clientB, match.id, '제가 먼저 보냈어요')
      const first = await sendOk(clientA, match.id, '첫 번째')
      const second = await sendOk(clientA, match.id, '두 번째')
      const before = await getAs(userB, '/api/matches')

      const response = await postAs(userB, `/api/matches/${match.id}/read`)

      expect(before.body).toEqual([expect.objectContaining({ id: match.id, unreadCount: 2, lastMessage: second })])
      expect(response.status).toBe(204)
      const [notice] = (await clientA.waitFor(SOCKET_MESSAGE_READ_EVENT)) as IMessageReadNotice[]
      expect(notice).toEqual({ matchId: match.id, readAt: expect.any(String) })
      const readAt = notice!.readAt
      const after = await getAs(userB, '/api/matches')
      expect(after.body).toEqual([expect.objectContaining({ id: match.id, unreadCount: 0, lastMessage: { ...second, readAt } })])
      const list = await getAs(userA, `/api/matches/${match.id}/messages`)
      expect(list.body).toEqual([{ ...second, readAt }, { ...first, readAt }, fromB])
      const mine = await getAs(userA, '/api/matches')
      expect(mine.body).toEqual([expect.objectContaining({ id: match.id, unreadCount: 1 })])
      await flush(clientA, clientB, clientC)
      expect(eventsOf(clientA, SOCKET_MESSAGE_READ_EVENT)).toHaveLength(1)
      expect(eventsOf(clientB, SOCKET_MESSAGE_READ_EVENT)).toEqual([])
      expect(clientC.received).toEqual([])
    })

    it('이미 읽은 뒤에 다시 읽어도 204이고 읽은 시각이 바뀌지 않으며 message:read가 다시 가지 않는다', async () => {
      const { userA, userB, match } = await createMatchedUsers()
      const clientA = await connectAs(userA)
      await sendOk(clientA, match.id, '안녕하세요')
      await postAs(userB, `/api/matches/${match.id}/read`)
      const [firstRead] = await findMessages()

      const response = await postAs(userB, `/api/matches/${match.id}/read`)

      expect(response.status).toBe(204)
      const [secondRead] = await findMessages()
      expect(firstRead!.readAt).toBeInstanceOf(Date)
      expect(secondRead!.readAt).toEqual(firstRead!.readAt)
      await flush(clientA)
      expect(eventsOf(clientA, SOCKET_MESSAGE_READ_EVENT)).toHaveLength(1)
    })

    it('동시에 두 번 읽어도 둘 다 204이고 message:read는 한 번만 간다', async () => {
      const { userA, userB, match } = await createMatchedUsers()
      const clientA = await connectAs(userA)
      await sendOk(clientA, match.id, '안녕하세요')

      const responses = await Promise.all([postAs(userB, `/api/matches/${match.id}/read`), postAs(userB, `/api/matches/${match.id}/read`)])

      expect(responses.map(response => response.status)).toEqual([204, 204])
      await clientA.waitFor(SOCKET_MESSAGE_READ_EVENT)
      await flush(clientA)
      expect(eventsOf(clientA, SOCKET_MESSAGE_READ_EVENT)).toHaveLength(1)
    })

    it('읽을 메시지가 없으면 204이고 아무 알림도 가지 않는다', async () => {
      const { userA, userB, match } = await createMatchedUsers()
      const clientA = await connectAs(userA)
      const clientB = await connectAs(userB)
      await sendOk(clientB, match.id, '제가 보낸 메시지')

      const response = await postAs(userB, `/api/matches/${match.id}/read`)

      expect(response.status).toBe(204)
      await flush(clientA, clientB)
      expect(eventsOf(clientA, SOCKET_MESSAGE_READ_EVENT)).toEqual([])
      expect(eventsOf(clientB, SOCKET_MESSAGE_READ_EVENT)).toEqual([])
      const [message] = await findMessages()
      expect(message!.readAt).toBeNull()
    })
  })

  describe('참여자가 아닌 사용자', () => {
    it('C는 모든 REST 경로와 소켓 전송에서 NOT_FOUND를 받고 아무 이벤트도 받지 않으며 남의 대화를 바꾸지 못한다', async () => {
      const { userA, userB, outsider, match } = await createMatchedUsers()
      const clientA = await connectAs(userA)
      const clientB = await connectAs(userB)
      const clientC = await connectAs(outsider)
      const message = await sendOk(clientA, match.id, '둘만의 대화')

      const list = await getAs(outsider, `/api/matches/${match.id}/messages`)
      const sent = await postAs(outsider, `/api/matches/${match.id}/messages`, { content: '끼어들기' })
      const read = await postAs(outsider, `/api/matches/${match.id}/read`)
      const ack = await send(clientC, { matchId: match.id, content: '끼어들기' })

      expect([list, sent, read].map(response => [response.status, response.body.code])).toEqual([
        [404, 'NOT_FOUND'],
        [404, 'NOT_FOUND'],
        [404, 'NOT_FOUND'],
      ])
      expect(ack).toEqual({ ok: false, code: 'NOT_FOUND', message: expect.any(String) })
      await postAs(userB, `/api/matches/${match.id}/read`)
      await clientA.waitFor(SOCKET_MESSAGE_READ_EVENT)
      await flush(clientA, clientB, clientC)
      expect(clientC.received).toEqual([])
      expect(eventsOf(clientA, SOCKET_MESSAGE_NEW_EVENT)).toEqual([message])
      expect(eventsOf(clientB, SOCKET_MESSAGE_NEW_EVENT)).toEqual([message])
      const messages = await findMessages()
      expect(messages.map(stored => [stored.senderId, stored.content])).toEqual([[userA.id, '둘만의 대화']])
    })

    it('C의 읽음 요청은 404이고 A가 보낸 메시지는 안 읽은 채로 남는다', async () => {
      const { userA, outsider, match } = await createMatchedUsers()
      const clientA = await connectAs(userA)
      await sendOk(clientA, match.id, '안녕하세요')

      const response = await postAs(outsider, `/api/matches/${match.id}/read`)

      expect(response.status).toBe(404)
      const [message] = await findMessages()
      expect(message!.readAt).toBeNull()
      await flush(clientA)
      expect(eventsOf(clientA, SOCKET_MESSAGE_READ_EVENT)).toEqual([])
    })

    it('없는 매칭 id이면 REST와 소켓 모두 NOT_FOUND다', async () => {
      const { userA, match } = await createMatchedUsers()
      const clientA = await connectAs(userA)
      const missingId = match.id + MISSING_ID_OFFSET

      const list = await getAs(userA, `/api/matches/${missingId}/messages`)
      const ack = await send(clientA, { matchId: missingId, content: '안녕하세요' })
      const hugeIdAck = await send(clientA, { matchId: Number.MAX_VALUE, content: '안녕하세요' })

      expect(list.status).toBe(404)
      expect(ack).toMatchObject({ ok: false, code: 'NOT_FOUND' })
      expect(hugeIdAck).toMatchObject({ ok: false, code: 'NOT_FOUND' })
    })
  })

  describe('소켓 연결 인증', () => {
    const refuse = async (headers: Record<string, string>): Promise<Error> => waitForRefusal(open(baseUrl, headers))

    it('쿠키 없이 연결하면 UNAUTHORIZED로 거부된다', async () => {
      const error = await refuse({})

      expect(error.message).toBe('UNAUTHORIZED')
    })

    it('엉터리 쿠키로 연결하면 UNAUTHORIZED로 거부된다', async () => {
      const error = await refuse({ cookie: `${ACCESS_TOKEN_COOKIE}=garbage` })

      expect(error.message).toBe('UNAUTHORIZED')
    })

    it('다른 비밀키로 서명한 토큰이나 이미 만료된 토큰이면 UNAUTHORIZED로 거부된다', async () => {
      const user = await createActiveUser(app)
      const forged = await new JwtService().signAsync({ sub: user.id }, { secret: TEST_ENV.JWT_ACCESS_SECRET.replace('e2e', 'bad') })
      const expired = await app.get(JwtService).signAsync({ sub: user.id }, { expiresIn: -SHORT_TOKEN_TTL_SECONDS })

      const errors = await Promise.all([
        refuse({ cookie: `${ACCESS_TOKEN_COOKIE}=${forged}` }),
        refuse({ cookie: `${ACCESS_TOKEN_COOKIE}=${expired}` }),
      ])

      expect(errors.map(error => error.message)).toEqual(['UNAUTHORIZED', 'UNAUTHORIZED'])
    })

    it('온보딩 중인 사용자가 연결하면 UNAUTHORIZED로 거부된다', async () => {
      const onboardingUser = await createUser(app)

      const error = await refuse({ cookie: await authCookie(app, onboardingUser.id) })

      expect(error.message).toBe('UNAUTHORIZED')
    })

    it('토큰은 유효하지만 계정이 없으면 UNAUTHORIZED로 거부된다', async () => {
      const user = await createActiveUser(app)

      const error = await refuse({ cookie: await authCookie(app, user.id + MISSING_ID_OFFSET) })

      expect(error.message).toBe('UNAUTHORIZED')
    })

    it('다른 출처의 페이지가 쿠키를 실어 연결하면 FORBIDDEN으로 거부되고 WEB_ORIGIN이면 연결된다', async () => {
      const user = await createActiveUser(app)
      const cookie = await authCookie(app, user.id)

      const error = await refuse({ cookie, origin: OTHER_ORIGIN })
      const client = await connectWith({ cookie, origin: TEST_ENV.WEB_ORIGIN })

      expect(error.message).toBe('FORBIDDEN')
      expect(client.socket.connected).toBe(true)
    })

    it('거부된 연결은 메시지를 보낼 수 없고 아무 이벤트도 받지 못한다', async () => {
      const { userA, userB, match } = await createMatchedUsers()
      const refused = open(baseUrl, { cookie: `${ACCESS_TOKEN_COOKIE}=garbage` })
      await waitForRefusal(refused)
      const clientA = await connectAs(userA)

      refused.socket.emit(SOCKET_MESSAGE_SEND_EVENT, { matchId: match.id, content: '몰래 보내기' })
      await postAs(userB, `/api/matches/${match.id}/messages`, { content: '안녕하세요' })

      await clientA.waitFor(SOCKET_MESSAGE_NEW_EVENT)
      await flush(clientA)
      expect(refused.received).toEqual([])
      const messages = await findMessages()
      expect(messages.map(message => message.content)).toEqual(['안녕하세요'])
    })

    it('연결된 뒤 토큰이 만료돼도 소켓은 끊기지 않고 계속 보내고 받을 수 있다', async () => {
      const { userA, userB, match } = await createMatchedUsers()
      const token = await app.get(JwtService).signAsync({ sub: userA.id }, { expiresIn: SHORT_TOKEN_TTL_SECONDS })
      const headers = { cookie: `${ACCESS_TOKEN_COOKIE}=${token}` }
      const clientA = await connectWith(headers)

      // 같은 토큰으로 새 연결이 거부될 때까지 기다려 토큰이 실제로 만료됐음을 확인함
      for (;;) {
        const probe = open(baseUrl, headers)
        const isRefused = await waitForRefusal(probe).then(
          () => true,
          () => false
        )
        probe.socket.disconnect()
        if (isRefused) break

        await new Promise(resolve => setTimeout(resolve, TOKEN_EXPIRY_POLL_MS))
      }

      expect(clientA.socket.connected).toBe(true)
      await expect(send(clientA, { matchId: match.id, content: '아직 연결돼 있어요' })).resolves.toMatchObject({ ok: true })
      const fromB = await postAs(userB, `/api/matches/${match.id}/messages`, { content: '잘 받았어요' })
      await expect(clientA.waitFor(SOCKET_MESSAGE_NEW_EVENT, 2)).resolves.toContainEqual(fromB.body)
    })
  })

  describe('매칭 생성과 해제', () => {
    it('서로 좋아요로 매칭되면 두 사람의 소켓만 match:new를 받고, 해제하면 두 사람만 match:closed를 받는다', async () => {
      const userA = await createActiveUser(app)
      const userB = await createActiveUser(app)
      const outsider = await createActiveUser(app)
      const clientA = await connectAs(userA)
      const clientB = await connectAs(userB)
      const clientC = await connectAs(outsider)
      await postAs(userA, `/api/cards/${userB.id}/reactions`, { type: 'like' })
      await postAs(outsider, `/api/cards/${userA.id}/reactions`, { type: 'like' })

      const reaction = await postAs(userB, `/api/cards/${userA.id}/reactions`, { type: 'like' })

      const matchId: number = reaction.body.matchId
      expect(reaction.body).toEqual({ isMatched: true, matchId: expect.any(Number) })
      await expect(clientA.waitFor(SOCKET_MATCH_NEW_EVENT)).resolves.toEqual([{ matchId }])
      await expect(clientB.waitFor(SOCKET_MATCH_NEW_EVENT)).resolves.toEqual([{ matchId }])

      const closed = await deleteAs(userA, `/api/matches/${matchId}`)

      expect(closed.status).toBe(204)
      await expect(clientA.waitFor(SOCKET_MATCH_CLOSED_EVENT)).resolves.toEqual([{ matchId }])
      await expect(clientB.waitFor(SOCKET_MATCH_CLOSED_EVENT)).resolves.toEqual([{ matchId }])
      await flush(clientA, clientB, clientC)
      expect(clientA.received).toHaveLength(2)
      expect(clientB.received).toHaveLength(2)
      expect(clientC.received).toEqual([])
    })

    it('매칭이 해제된 뒤에는 소켓과 REST의 전송·목록·읽음이 모두 NOT_FOUND이고 메시지가 늘지 않는다', async () => {
      const { userA, userB, match } = await createMatchedUsers()
      const clientA = await connectAs(userA)
      const clientB = await connectAs(userB)
      await sendOk(clientA, match.id, '해제 전 메시지')
      await deleteAs(userB, `/api/matches/${match.id}`)
      await clientA.waitFor(SOCKET_MATCH_CLOSED_EVENT)

      const acks = await Promise.all([
        send(clientA, { matchId: match.id, content: '해제 후' }),
        send(clientB, { matchId: match.id, content: '해제 후' }),
      ])
      const sent = await postAs(userA, `/api/matches/${match.id}/messages`, { content: '해제 후' })
      const list = await getAs(userA, `/api/matches/${match.id}/messages`)
      const read = await postAs(userB, `/api/matches/${match.id}/read`)

      expect(acks).toEqual([
        { ok: false, code: 'NOT_FOUND', message: expect.any(String) },
        { ok: false, code: 'NOT_FOUND', message: expect.any(String) },
      ])
      expect([sent, list, read].map(response => [response.status, response.body.code])).toEqual([
        [404, 'NOT_FOUND'],
        [404, 'NOT_FOUND'],
        [404, 'NOT_FOUND'],
      ])
      const messages = await findMessages()
      expect(messages.map(message => [message.content, message.readAt])).toEqual([['해제 전 메시지', null]])
      await flush(clientA, clientB)
      expect(eventsOf(clientA, SOCKET_MESSAGE_NEW_EVENT)).toHaveLength(1)
      expect(eventsOf(clientA, SOCKET_MESSAGE_READ_EVENT)).toEqual([])
    })
  })

  describe('GET /api/matches/:id/messages', () => {
    const saveMessages = (match: Match, sender: User, count: number): Promise<Message[]> =>
      dataSource
        .getRepository(Message)
        .save(
          Array.from({ length: count }, (_value, index) => ({ matchId: match.id, senderId: sender.id, content: `메시지 ${index + 1}`, readAt: null }))
        )

    it('최신 메시지부터 주고 beforeId로 그 앞의 묶음을 이어서 받으며 다른 매칭의 메시지는 섞이지 않는다', async () => {
      const { userA, userB, outsider, match } = await createMatchedUsers()
      const otherMatch = await saveMatch(userA, outsider)
      const [first, second, third] = await saveMessages(match, userA, 3)
      await saveMessages(otherMatch, outsider, 2)
      const [fourth, fifth] = await saveMessages(match, userB, 2)
      const ids = [first, second, third, fourth, fifth].map(message => message!.id)

      const firstPage = await getAs(userA, `/api/matches/${match.id}/messages?limit=2`)
      const secondPage = await getAs(userA, `/api/matches/${match.id}/messages?limit=2&beforeId=${ids[3]}`)
      const lastPage = await getAs(userA, `/api/matches/${match.id}/messages?limit=2&beforeId=${ids[1]}`)
      const emptyPage = await getAs(userA, `/api/matches/${match.id}/messages?beforeId=${ids[0]}`)

      expect([firstPage, secondPage, lastPage, emptyPage].map(response => response.status)).toEqual([200, 200, 200, 200])
      expect((firstPage.body as IMessageResponse[]).map(message => message.id)).toEqual([ids[4], ids[3]])
      expect((secondPage.body as IMessageResponse[]).map(message => message.id)).toEqual([ids[2], ids[1]])
      expect((lastPage.body as IMessageResponse[]).map(message => message.id)).toEqual([ids[0]])
      expect(emptyPage.body).toEqual([])
      expect(firstPage.body[0]).toEqual({
        id: ids[4],
        matchId: match.id,
        senderId: userB.id,
        content: '메시지 2',
        createdAt: fifth!.createdAt.toISOString(),
        readAt: null,
      })
    })

    it('limit이 없으면 기본 개수만, 최대값이면 그만큼 준다', async () => {
      const { userA, match } = await createMatchedUsers()
      await saveMessages(match, userA, MESSAGE_LIST_LIMIT_MAX + 1)

      const byDefault = await getAs(userA, `/api/matches/${match.id}/messages`)
      const byMax = await getAs(userA, `/api/matches/${match.id}/messages?limit=${MESSAGE_LIST_LIMIT_MAX}`)

      expect(byDefault.body).toHaveLength(MESSAGE_LIST_LIMIT_DEFAULT)
      expect(byMax.body).toHaveLength(MESSAGE_LIST_LIMIT_MAX)
    })

    it('기본 개수보다 많은 대화도 beforeId로 끝까지 빠짐없이 한 번씩 받는다', async () => {
      const { userA, match } = await createMatchedUsers()
      const saved = await saveMessages(match, userA, PAGE_MESSAGE_COUNT)

      const firstPage = await getAs(userA, `/api/matches/${match.id}/messages`)
      const oldestId = (firstPage.body as IMessageResponse[]).at(-1)!.id
      const secondPage = await getAs(userA, `/api/matches/${match.id}/messages?beforeId=${oldestId}`)

      const receivedIds = [...firstPage.body, ...secondPage.body].map((message: IMessageResponse) => message.id)
      expect(receivedIds).toEqual(saved.map(message => message.id).reverse())
    })

    it.each([['limit=0'], [`limit=${MESSAGE_LIST_LIMIT_MAX + 1}`], ['limit=abc'], ['beforeId=0'], ['beforeId=-1'], ['beforeId=abc'], ['offset=1']])(
      '쿼리가 %s이면 400 INVALID_INPUT이다',
      async query => {
        const { userA, match } = await createMatchedUsers()

        const response = await getAs(userA, `/api/matches/${match.id}/messages?${query}`)

        expect(response.status).toBe(400)
        expect(response.body.code).toBe('INVALID_INPUT')
      }
    )
  })

  describe('메시지 내용 검증', () => {
    it.each([
      ['한 글자', '가'],
      ['최대 길이', '가'.repeat(MESSAGE_MAX)],
      ['최대 길이의 이모지', '😀'.repeat(MESSAGE_MAX)],
      ['앞뒤 공백을 빼면 최대 길이', ` ${'가'.repeat(MESSAGE_MAX)} \n`],
    ])('내용이 %s이면 REST와 소켓 모두 저장하고 앞뒤 공백을 뺀 내용을 돌려준다', async (_label, content) => {
      const { userA, match } = await createMatchedUsers()
      const clientA = await connectAs(userA)

      const response = await postAs(userA, `/api/matches/${match.id}/messages`, { content })
      const ack = await send(clientA, { matchId: match.id, content })

      expect(response.status).toBe(201)
      expect(response.body.content).toBe(content.trim())
      expect(ack).toMatchObject({ ok: true, message: { content: content.trim() } })
      const messages = await findMessages()
      expect(messages.map(message => message.content)).toEqual([content.trim(), content.trim()])
    })

    it.each([
      ['빈 문자열', ''],
      ['공백뿐', ' \n\t '],
      ['최대 길이 + 1', '가'.repeat(MESSAGE_MAX + 1)],
      ['최대 길이 + 1의 이모지', '😀'.repeat(MESSAGE_MAX + 1)],
      ['아주 긴 내용', '가'.repeat(LONG_CONTENT_LENGTH)],
    ])('내용이 %s이면 REST는 400, 소켓은 ack로 INVALID_INPUT을 주고 저장하지 않으며 연결은 유지된다', async (_label, content) => {
      const { userA, userB, match } = await createMatchedUsers()
      const clientA = await connectAs(userA)
      const clientB = await connectAs(userB)

      const response = await postAs(userA, `/api/matches/${match.id}/messages`, { content })
      const ack = await send(clientA, { matchId: match.id, content })

      expect(response.status).toBe(400)
      expect(response.body).toMatchObject({ code: 'INVALID_INPUT', issues: [expect.objectContaining({ path: 'content' })] })
      expect(ack).toEqual({ ok: false, code: 'INVALID_INPUT', message: expect.any(String) })
      await expect(findMessages()).resolves.toEqual([])
      await flush(clientA, clientB)
      expect(clientA.socket.connected).toBe(true)
      expect(clientB.received).toEqual([])
    })

    it.each([[{}], [{ content: 123 }], [{ content: null }], [{ content: ['안녕'] }], [{ content: '안녕', senderId: 1 }]])(
      'REST 본문이 %j이면 400 INVALID_INPUT이고 저장하지 않는다',
      async body => {
        const { userA, match } = await createMatchedUsers()

        const response = await postAs(userA, `/api/matches/${match.id}/messages`, body)

        expect(response.status).toBe(400)
        expect(response.body.code).toBe('INVALID_INPUT')
        await expect(findMessages()).resolves.toEqual([])
      }
    )

    it('소켓 payload의 모양이 틀리면 모두 ack로 INVALID_INPUT을 주고 exception 이벤트 없이 연결이 유지되며 그 뒤의 정상 전송은 된다', async () => {
      const { userA, userB, match } = await createMatchedUsers()
      const clientA = await connectAs(userA)
      const invalidPayloads = [
        undefined,
        null,
        '안녕하세요',
        42,
        [],
        {},
        { matchId: match.id },
        { content: '안녕하세요' },
        { matchId: String(match.id), content: '안녕하세요' },
        { matchId: 1.5, content: '안녕하세요' },
        { matchId: match.id, content: 7 },
        { matchId: match.id, content: { text: '안녕하세요' } },
        { matchId: match.id, content: '안녕하세요', senderId: userB.id },
        Buffer.from('안녕하세요'),
      ]

      const acks = await Promise.all(invalidPayloads.map(payload => send(clientA, payload)))
      clientA.socket.emit(SOCKET_MESSAGE_SEND_EVENT, { matchId: match.id }, '둘째 인자')
      clientA.socket.emit(SOCKET_MESSAGE_SEND_EVENT)
      const valid = await send(clientA, { matchId: match.id, content: '정상 메시지' })

      expect(acks).toEqual(invalidPayloads.map(() => ({ ok: false, code: 'INVALID_INPUT', message: expect.any(String) })))
      expect(valid).toMatchObject({ ok: true, message: { senderId: userA.id, content: '정상 메시지' } })
      expect(clientA.socket.connected).toBe(true)
      await flush(clientA)
      expect(clientA.received.map(item => item.event)).toEqual([SOCKET_MESSAGE_NEW_EVENT])
      const messages = await findMessages()
      expect(messages.map(message => message.content)).toEqual(['정상 메시지'])
    })

    it('소켓 서버의 한도를 넘는 메시지를 보내면 그 연결만 끊기고 저장되지 않으며 서버는 다른 연결을 계속 받는다', async () => {
      const { userA, userB, match } = await createMatchedUsers()
      const clientA = await connectAs(userA)
      const clientB = await connectAs(userB)
      const disconnected = new Promise<string>(resolve => {
        clientA.socket.once('disconnect', resolve)
      })

      clientA.socket.emit(SOCKET_MESSAGE_SEND_EVENT, { matchId: match.id, content: '가'.repeat(OVERSIZED_CONTENT_LENGTH) })

      await disconnected
      const reconnected = await connectAs(userA)
      await expect(sendOk(reconnected, match.id, '다시 연결했어요')).resolves.toMatchObject({ content: '다시 연결했어요' })
      await expect(clientB.waitFor(SOCKET_MESSAGE_NEW_EVENT)).resolves.toHaveLength(1)
      const messages = await findMessages()
      expect(messages.map(message => message.content)).toEqual(['다시 연결했어요'])
    })

    it('ack 없이 보낸 메시지도 저장되어 두 사람에게 전달된다', async () => {
      const { userA, userB, match } = await createMatchedUsers()
      const clientA = await connectAs(userA)
      const clientB = await connectAs(userB)

      clientA.socket.emit(SOCKET_MESSAGE_SEND_EVENT, { matchId: match.id, content: '응답은 필요 없어요' })

      const [message] = await clientB.waitFor(SOCKET_MESSAGE_NEW_EVENT)
      expect(message).toMatchObject({ matchId: match.id, senderId: userA.id, content: '응답은 필요 없어요' })
      await expect(clientA.waitFor(SOCKET_MESSAGE_NEW_EVENT)).resolves.toEqual([message])
    })
  })

  describe('REST 접근 제한', () => {
    it('온보딩 중인 사용자는 세 경로 모두 403 ONBOARDING_REQUIRED다', async () => {
      const { match } = await createMatchedUsers()
      const onboardingUser = await createUser(app)

      const responses = await Promise.all([
        getAs(onboardingUser, `/api/matches/${match.id}/messages`),
        postAs(onboardingUser, `/api/matches/${match.id}/messages`, { content: '안녕하세요' }),
        postAs(onboardingUser, `/api/matches/${match.id}/read`),
      ])

      expect(responses.map(response => [response.status, response.body.code])).toEqual([
        [403, 'ONBOARDING_REQUIRED'],
        [403, 'ONBOARDING_REQUIRED'],
        [403, 'ONBOARDING_REQUIRED'],
      ])
    })

    it('로그인하지 않았으면 세 경로 모두 401이다', async () => {
      const { match } = await createMatchedUsers()

      const responses = await Promise.all([
        request(app.getHttpServer()).get(`/api/matches/${match.id}/messages`),
        request(app.getHttpServer()).post(`/api/matches/${match.id}/messages`).send({ content: '안녕하세요' }),
        request(app.getHttpServer()).post(`/api/matches/${match.id}/read`),
      ])

      expect(responses.map(response => response.status)).toEqual([401, 401, 401])
      await expect(findMessages()).resolves.toEqual([])
    })

    it('매칭 id가 숫자가 아니면 400이다', async () => {
      const { userA } = await createMatchedUsers()

      const responses = await Promise.all([
        getAs(userA, '/api/matches/abc/messages'),
        postAs(userA, '/api/matches/abc/messages', { content: '안녕하세요' }),
        postAs(userA, '/api/matches/abc/read'),
      ])

      expect(responses.map(response => [response.status, response.body.code])).toEqual([
        [400, 'INVALID_INPUT'],
        [400, 'INVALID_INPUT'],
        [400, 'INVALID_INPUT'],
      ])
    })
  })

  describe('동시 요청', () => {
    it('참여자 확인을 통과한 직후에 상대가 해제하면 전송은 NOT_FOUND이고 메시지도 알림도 남지 않는다', async () => {
      const { userA, userB, match } = await createMatchedUsers()
      const clientA = await connectAs(userA)
      const clientB = await connectAs(userB)
      const matchesService = app.get(MatchesService)
      const findActiveMatch = matchesService.getActiveMatchForUser.bind(matchesService)
      jest.spyOn(matchesService, 'getActiveMatchForUser').mockImplementationOnce(async (matchId, userId) => {
        const activeMatch = await findActiveMatch(matchId, userId)
        await matchesService.closeMatch(matchId, userB.id)
        return activeMatch
      })

      const ack = await send(clientA, { matchId: match.id, content: '해제와 겹친 메시지' })

      expect(ack).toEqual({ ok: false, code: 'NOT_FOUND', message: expect.any(String) })
      await expect(findMessages()).resolves.toEqual([])
      const stored = await dataSource.getRepository(Match).findOneByOrFail({ id: match.id })
      expect(stored).toMatchObject({ status: 'closed', lastMessageAt: null })
      await flush(clientA, clientB)
      expect(eventsOf(clientA, SOCKET_MESSAGE_NEW_EVENT)).toEqual([])
      expect(eventsOf(clientB, SOCKET_MESSAGE_NEW_EVENT)).toEqual([])
    })

    it('두 사람이 소켓과 REST로 동시에 여러 메시지를 보내도 모두 저장되고 두 소켓이 전부 한 번씩 받는다', async () => {
      const { userA, userB, match } = await createMatchedUsers()
      const clientA = await connectAs(userA)
      const clientB = await connectAs(userB)
      const numbers = Array.from({ length: CONCURRENT_MESSAGE_COUNT }, (_value, index) => index + 1)

      const [acks, responses] = await Promise.all([
        Promise.all(numbers.map(number => send(clientA, { matchId: match.id, content: `A-${number}` }))),
        Promise.all(numbers.map(number => postAs(userB, `/api/matches/${match.id}/messages`, { content: `B-${number}` }))),
      ])

      expect(acks.map(ack => ack.ok)).toEqual(numbers.map(() => true))
      expect(responses.map(response => response.status)).toEqual(numbers.map(() => 201))
      const messages = await findMessages()
      expect(messages).toHaveLength(CONCURRENT_MESSAGE_COUNT * 2)
      expect(messages.map(message => message.content).sort()).toEqual(numbers.flatMap(number => [`A-${number}`, `B-${number}`]).sort())
      const storedIds = messages.map(message => message.id)
      const receivedByA = (await clientA.waitFor(SOCKET_MESSAGE_NEW_EVENT, CONCURRENT_MESSAGE_COUNT * 2)) as IMessageResponse[]
      const receivedByB = (await clientB.waitFor(SOCKET_MESSAGE_NEW_EVENT, CONCURRENT_MESSAGE_COUNT * 2)) as IMessageResponse[]
      await flush(clientA, clientB)
      expect(receivedByA.map(message => message.id).sort((first, second) => first - second)).toEqual(storedIds)
      expect(receivedByB.map(message => message.id).sort((first, second) => first - second)).toEqual(storedIds)
      expect(eventsOf(clientA, SOCKET_MESSAGE_NEW_EVENT)).toHaveLength(CONCURRENT_MESSAGE_COUNT * 2)
      const list = await getAs(userA, `/api/matches/${match.id}/messages?limit=${MESSAGE_LIST_LIMIT_MAX}`)
      expect((list.body as IMessageResponse[]).map(message => message.id)).toEqual(storedIds.toReversed())
    })

    it('전송과 해제가 겹치면 전송은 201이나 404 중 하나이고 성공한 만큼만 저장되며 해제 뒤에 저장된 메시지는 없다', async () => {
      const { userA, userB, match } = await createMatchedUsers()
      const numbers = Array.from({ length: CONCURRENT_MESSAGE_COUNT }, (_value, index) => index + 1)

      const [closed, ...responses] = await Promise.all([
        deleteAs(userB, `/api/matches/${match.id}`),
        ...numbers.map(number => postAs(userA, `/api/matches/${match.id}/messages`, { content: `메시지 ${number}` })),
      ])

      expect(closed.status).toBe(204)
      const statuses = responses.map(response => response.status)
      expect(statuses.filter(status => status !== 201 && status !== 404)).toEqual([])
      const messages = await findMessages()
      expect(messages).toHaveLength(statuses.filter(status => status === 201).length)
      const late = await postAs(userA, `/api/matches/${match.id}/messages`, { content: '해제 후' })
      expect(late.status).toBe(404)
      await expect(findMessages()).resolves.toHaveLength(messages.length)
    })
  })

  describe('소켓 서버의 CORS (ChatIoAdapter)', () => {
    let corsApp: INestApplication<App>
    let corsUrl: string

    const handshake = (origin: string): Promise<Response> =>
      request(corsApp.getHttpServer()).get('/socket.io/').query({ EIO: 4, transport: 'polling' }).set('Origin', origin)

    beforeAll(async () => {
      const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
      corsApp = moduleRef.createNestApplication<INestApplication<App>>()
      corsApp.useWebSocketAdapter(new ChatIoAdapter(corsApp))
      setupApp(corsApp)
      await corsApp.init()
      await corsApp.listen(0, '127.0.0.1')
      corsUrl = await corsApp.getUrl()
    })

    afterAll(async () => {
      await corsApp.close()
    })

    it('폴링 핸드셰이크 응답은 WEB_ORIGIN에만 쿠키와 함께 읽기를 허용한다', async () => {
      const response = await handshake(TEST_ENV.WEB_ORIGIN)

      expect(response.status).toBe(200)
      expect(response.headers['access-control-allow-origin']).toBe(TEST_ENV.WEB_ORIGIN)
      expect(response.headers['access-control-allow-credentials']).toBe('true')
    })

    it('다른 출처가 요청해도 허용 출처는 그 출처나 *가 되지 않는다', async () => {
      const response = await handshake(OTHER_ORIGIN)

      expect(response.headers['access-control-allow-origin']).toBe(TEST_ENV.WEB_ORIGIN)
    })

    it('이 어댑터를 쓴 앱에서도 쿠키 인증과 메시지 전달이 그대로 된다', async () => {
      const { userA, userB, match } = await createMatchedUsers()
      const clientA = await connectAs(userA, corsUrl)
      const clientB = await connectAs(userB, corsUrl)
      const refusal = waitForRefusal(open(corsUrl, {}))

      const message = await sendOk(clientA, match.id, '안녕하세요')

      await expect(clientB.waitFor(SOCKET_MESSAGE_NEW_EVENT)).resolves.toEqual([message])
      await expect(refusal).resolves.toMatchObject({ message: 'UNAUTHORIZED' })
    })
  })
})
