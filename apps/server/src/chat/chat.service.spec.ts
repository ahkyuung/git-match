import { EventEmitter2 } from '@nestjs/event-emitter'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { DataSource, type EntityManager, IsNull, LessThan } from 'typeorm'

import {
  MATCH,
  MATCH_ID,
  MESSAGE,
  MESSAGE_ID,
  MESSAGE_RESPONSE,
  NOW,
  NOW_IN_SECONDS,
  OUTSIDER_ID,
  PARTNER_ID,
  USER_ID,
} from '../../test/constants/chat.constant'
import { ApiException } from '../common/api.exception'
import { Clock } from '../common/clock'
import { MESSAGE_MAX } from '../common/domain.constant'
import { Match } from '../database/entities/match.entity'
import { Message } from '../database/entities/message.entity'
import { MatchesService } from '../matches/matches.service'
import { MESSAGE_SENT_EVENT, MESSAGES_READ_EVENT } from './chat.constant'
import { ChatService } from './chat.service'

describe('ChatService', () => {
  const messageRepository = { find: jest.fn(), update: jest.fn() }
  const manager = { findOne: jest.fn(), update: jest.fn(), create: jest.fn(), save: jest.fn() }
  const dataSource = { transaction: jest.fn() }
  const matchesService = { getActiveMatchForUser: jest.fn() }
  const eventEmitter = { emit: jest.fn() }
  const clock = { now: jest.fn() }
  let steps: string[]
  let service: ChatService

  beforeEach(async () => {
    jest.resetAllMocks()
    steps = []
    clock.now.mockReturnValue(NOW)
    matchesService.getActiveMatchForUser.mockResolvedValue(MATCH)
    messageRepository.find.mockResolvedValue([])
    messageRepository.update.mockResolvedValue({ affected: 1 })
    manager.findOne.mockImplementation(async () => {
      steps.push('lock')
      return MATCH
    })
    manager.update.mockImplementation(async () => {
      steps.push('touch')
    })
    manager.create.mockImplementation((_entity: unknown, values: Partial<Message>) => values)
    manager.save.mockImplementation(async (values: Partial<Message>) => {
      steps.push('save')
      return { ...values, id: MESSAGE_ID }
    })
    dataSource.transaction.mockImplementation(async (run: (entityManager: EntityManager) => Promise<unknown>) => {
      const result = await run(manager as unknown as EntityManager)
      steps.push('commit')
      return result
    })
    eventEmitter.emit.mockImplementation(() => {
      steps.push('emit')
    })

    const moduleRef = await Test.createTestingModule({
      providers: [
        ChatService,
        { provide: getRepositoryToken(Message), useValue: messageRepository },
        { provide: DataSource, useValue: dataSource },
        { provide: MatchesService, useValue: matchesService },
        { provide: EventEmitter2, useValue: eventEmitter },
        { provide: Clock, useValue: clock },
      ],
    }).compile()
    service = moduleRef.get(ChatService)
  })

  describe('listMessages', () => {
    it('beforeId가 없으면 그 매칭의 메시지를 id 내림차순으로 limit개 조회해 응답 모양으로 준다', async () => {
      messageRepository.find.mockResolvedValue([MESSAGE])

      const messages = await service.listMessages(MATCH_ID, USER_ID, undefined, 30)

      expect(messages).toEqual([MESSAGE_RESPONSE])
      expect(matchesService.getActiveMatchForUser).toHaveBeenCalledWith(MATCH_ID, USER_ID)
      expect(messageRepository.find).toHaveBeenCalledWith({ where: { matchId: MATCH_ID }, order: { id: 'DESC' }, take: 30 })
    })

    it('beforeId가 있으면 그보다 작은 id의 메시지만 조회한다', async () => {
      await service.listMessages(MATCH_ID, USER_ID, 40, 10)

      expect(messageRepository.find).toHaveBeenCalledWith({ where: { matchId: MATCH_ID, id: LessThan(40) }, order: { id: 'DESC' }, take: 10 })
    })

    it('참여자가 아니거나 닫힌 매칭이면 NOT_FOUND를 던지고 메시지를 조회하지 않는다', async () => {
      matchesService.getActiveMatchForUser.mockRejectedValue(new ApiException('NOT_FOUND', '매칭을 찾을 수 없습니다'))

      await expect(service.listMessages(MATCH_ID, OUTSIDER_ID, undefined, 30)).rejects.toMatchObject({ code: 'NOT_FOUND' })

      expect(messageRepository.find).not.toHaveBeenCalled()
    })
  })

  describe('sendMessage', () => {
    it('매칭을 잠그고 마지막 메시지 시각과 메시지를 한 트랜잭션에 저장한 뒤 응답 모양으로 돌려준다', async () => {
      const message = await service.sendMessage(MATCH_ID, USER_ID, '안녕하세요')

      expect(message).toEqual(MESSAGE_RESPONSE)
      expect(matchesService.getActiveMatchForUser).toHaveBeenCalledWith(MATCH_ID, USER_ID)
      expect(manager.findOne).toHaveBeenCalledWith(Match, { where: { id: MATCH_ID, status: 'active' }, lock: { mode: 'pessimistic_write' } })
      expect(manager.update).toHaveBeenCalledWith(Match, { id: MATCH_ID }, { lastMessageAt: NOW })
      expect(manager.create).toHaveBeenCalledWith(Message, {
        matchId: MATCH_ID,
        senderId: USER_ID,
        content: '안녕하세요',
        readAt: null,
        createdAt: NOW,
      })
      expect(steps).toEqual(['lock', 'touch', 'save', 'commit', 'emit'])
    })

    it('커밋한 뒤에 두 참여자의 id와 함께 메시지 전송 이벤트를 한 번 낸다', async () => {
      await service.sendMessage(MATCH_ID, PARTNER_ID, '안녕하세요')

      expect(eventEmitter.emit).toHaveBeenCalledTimes(1)
      expect(eventEmitter.emit).toHaveBeenCalledWith(MESSAGE_SENT_EVENT, {
        message: { ...MESSAGE_RESPONSE, senderId: PARTNER_ID },
        userIds: [USER_ID, PARTNER_ID],
      })
    })

    it.each([
      ['한 글자', '가', '가'],
      ['최대 길이', '가'.repeat(MESSAGE_MAX), '가'.repeat(MESSAGE_MAX)],
      ['최대 길이의 이모지', '😀'.repeat(MESSAGE_MAX), '😀'.repeat(MESSAGE_MAX)],
      ['앞뒤 공백을 빼면 최대 길이', `  \n${'가'.repeat(MESSAGE_MAX)}\t `, '가'.repeat(MESSAGE_MAX)],
      ['가운데 공백과 줄바꿈', ' 안녕\n 하세요 ', '안녕\n 하세요'],
    ])('내용이 %s이면 앞뒤 공백을 뺀 내용으로 저장한다', async (_label, content, expected) => {
      const message = await service.sendMessage(MATCH_ID, USER_ID, content)

      expect(message.content).toBe(expected)
      expect(manager.create).toHaveBeenCalledWith(Message, expect.objectContaining({ content: expected }))
    })

    it.each([
      ['빈 문자열', ''],
      ['공백뿐', ' \n\t '],
      ['최대 길이 + 1', '가'.repeat(MESSAGE_MAX + 1)],
      ['최대 길이 + 1의 이모지', '😀'.repeat(MESSAGE_MAX + 1)],
    ])('내용이 %s이면 INVALID_INPUT과 content 필드 오류를 던지고 저장하지 않는다', async (_label, content) => {
      await expect(service.sendMessage(MATCH_ID, USER_ID, content)).rejects.toMatchObject({
        code: 'INVALID_INPUT',
        issues: [expect.objectContaining({ path: 'content' })],
      })

      expect(dataSource.transaction).not.toHaveBeenCalled()
      expect(eventEmitter.emit).not.toHaveBeenCalled()
    })

    it('참여자가 아니거나 닫힌 매칭이면 내용이 잘못됐어도 NOT_FOUND를 던지고 저장하지 않는다', async () => {
      matchesService.getActiveMatchForUser.mockRejectedValue(new ApiException('NOT_FOUND', '매칭을 찾을 수 없습니다'))

      await expect(service.sendMessage(MATCH_ID, OUTSIDER_ID, '')).rejects.toMatchObject({ code: 'NOT_FOUND' })

      expect(dataSource.transaction).not.toHaveBeenCalled()
      expect(eventEmitter.emit).not.toHaveBeenCalled()
    })

    it('참여자 확인 뒤 잠그는 사이에 매칭이 닫혔으면 NOT_FOUND를 던지고 메시지도 이벤트도 남기지 않는다', async () => {
      manager.findOne.mockResolvedValue(null)

      await expect(service.sendMessage(MATCH_ID, USER_ID, '안녕하세요')).rejects.toMatchObject({ code: 'NOT_FOUND' })

      expect(manager.update).not.toHaveBeenCalled()
      expect(manager.save).not.toHaveBeenCalled()
      expect(eventEmitter.emit).not.toHaveBeenCalled()
    })

    it('저장이 실패하면 오류를 그대로 던지고 이벤트를 내지 않는다', async () => {
      const failure = new Error('ER_LOCK_DEADLOCK')
      manager.save.mockRejectedValue(failure)

      await expect(service.sendMessage(MATCH_ID, USER_ID, '안녕하세요')).rejects.toBe(failure)

      expect(eventEmitter.emit).not.toHaveBeenCalled()
    })
  })

  describe('markRead', () => {
    it.each([
      [USER_ID, PARTNER_ID],
      [PARTNER_ID, USER_ID],
    ])('참여자 %i가 읽으면 상대 %i가 보낸 안 읽은 메시지만 초 단위로 자른 지금 시각으로 읽음 처리한다', async (readerId, senderId) => {
      await service.markRead(MATCH_ID, readerId)

      expect(matchesService.getActiveMatchForUser).toHaveBeenCalledWith(MATCH_ID, readerId)
      expect(messageRepository.update).toHaveBeenCalledWith({ matchId: MATCH_ID, senderId, readAt: IsNull() }, { readAt: NOW_IN_SECONDS })
    })

    it('읽음 처리된 메시지가 있으면 보낸 사람과 저장한 시각을 담아 읽음 이벤트를 한 번 낸다', async () => {
      messageRepository.update.mockResolvedValue({ affected: 3 })

      await service.markRead(MATCH_ID, USER_ID)

      expect(eventEmitter.emit).toHaveBeenCalledTimes(1)
      expect(eventEmitter.emit).toHaveBeenCalledWith(MESSAGES_READ_EVENT, {
        matchId: MATCH_ID,
        readAt: NOW_IN_SECONDS.toISOString(),
        senderId: PARTNER_ID,
      })
    })

    it('새로 읽은 메시지가 없으면 이벤트를 내지 않는다', async () => {
      messageRepository.update.mockResolvedValue({ affected: 0 })

      await service.markRead(MATCH_ID, USER_ID)

      expect(eventEmitter.emit).not.toHaveBeenCalled()
    })

    it('참여자가 아니거나 닫힌 매칭이면 NOT_FOUND를 던지고 아무것도 바꾸지 않는다', async () => {
      matchesService.getActiveMatchForUser.mockRejectedValue(new ApiException('NOT_FOUND', '매칭을 찾을 수 없습니다'))

      await expect(service.markRead(MATCH_ID, OUTSIDER_ID)).rejects.toMatchObject({ code: 'NOT_FOUND' })

      expect(messageRepository.update).not.toHaveBeenCalled()
      expect(eventEmitter.emit).not.toHaveBeenCalled()
    })
  })
})
