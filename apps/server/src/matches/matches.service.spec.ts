import { EventEmitter2 } from '@nestjs/event-emitter'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import type { EntityManager } from 'typeorm'

import { NOW } from '../../test/constants/matches.constant'
import { CardsService } from '../cards/cards.service'
import { Clock } from '../common/clock'
import type { ICardResponse } from '../common/contract.interface'
import { MATCH_CLOSED_EVENT, MATCH_CREATED_EVENT } from '../common/event.constant'
import { GithubRepo } from '../database/entities/githubRepo.entity'
import { Match } from '../database/entities/match.entity'
import { Message } from '../database/entities/message.entity'
import { Profile } from '../database/entities/profile.entity'
import { MatchesService } from './matches.service'

const createMatch = (overrides: Partial<Match> = {}): Match =>
  ({
    id: 5,
    userAId: 3,
    userBId: 7,
    status: 'active',
    lastMessageAt: null,
    createdAt: new Date('2026-09-17T00:00:00.000Z'),
    closedAt: null,
    ...overrides,
  }) as Match

const createPartnerProfile = (userId: number): Profile =>
  ({
    userId,
    displayName: `사용자${userId}`,
    user: { id: userId, githubLogin: `login${userId}`, avatarUrl: `https://avatars.example.test/u/${userId}` },
  }) as Profile

const createMessage = (overrides: Partial<Message>): Message =>
  ({ id: 1, matchId: 5, senderId: 7, content: '안녕하세요', readAt: null, createdAt: new Date('2026-09-26T00:00:00.000Z'), ...overrides }) as Message

const createCard = (userId: number): ICardResponse => ({
  userId,
  displayName: `사용자${userId}`,
  avatarUrl: `https://avatars.example.test/u/${userId}`,
  age: 31,
  region: 'seoul',
  bio: '',
  languages: [],
  pinnedRepos: [],
  interests: [],
  commonLanguages: [],
  commonInterests: [],
})

describe('MatchesService', () => {
  const matchRepository = { findOne: jest.fn(), find: jest.fn(), update: jest.fn() }
  const statsQueryBuilder = {
    select: jest.fn(),
    addSelect: jest.fn(),
    where: jest.fn(),
    setParameter: jest.fn(),
    groupBy: jest.fn(),
    getRawMany: jest.fn(),
  }
  const messageRepository = { createQueryBuilder: jest.fn(), find: jest.fn() }
  const profileRepository = { find: jest.fn(), findOne: jest.fn() }
  const githubRepoRepository = { find: jest.fn() }
  const cardsService = { buildCards: jest.fn() }
  const eventEmitter = { emit: jest.fn() }
  const clock = { now: jest.fn() }
  let service: MatchesService

  beforeEach(async () => {
    jest.resetAllMocks()
    clock.now.mockReturnValue(NOW)
    matchRepository.update.mockResolvedValue({ affected: 1 })
    statsQueryBuilder.select.mockReturnValue(statsQueryBuilder)
    statsQueryBuilder.addSelect.mockReturnValue(statsQueryBuilder)
    statsQueryBuilder.where.mockReturnValue(statsQueryBuilder)
    statsQueryBuilder.setParameter.mockReturnValue(statsQueryBuilder)
    statsQueryBuilder.groupBy.mockReturnValue(statsQueryBuilder)
    statsQueryBuilder.getRawMany.mockResolvedValue([])
    messageRepository.createQueryBuilder.mockReturnValue(statsQueryBuilder)
    messageRepository.find.mockResolvedValue([])

    const moduleRef = await Test.createTestingModule({
      providers: [
        MatchesService,
        { provide: getRepositoryToken(Match), useValue: matchRepository },
        { provide: getRepositoryToken(Message), useValue: messageRepository },
        { provide: getRepositoryToken(Profile), useValue: profileRepository },
        { provide: getRepositoryToken(GithubRepo), useValue: githubRepoRepository },
        { provide: CardsService, useValue: cardsService },
        { provide: EventEmitter2, useValue: eventEmitter },
        { provide: Clock, useValue: clock },
      ],
    }).compile()
    service = moduleRef.get(MatchesService)
  })

  describe('getActiveMatchForUser', () => {
    it.each([3, 7])('참여자 %i가 조회하면 매칭을 돌려준다', async userId => {
      const match = createMatch()
      matchRepository.findOne.mockResolvedValue(match)

      await expect(service.getActiveMatchForUser(5, userId)).resolves.toBe(match)
    })

    it('참여자가 아니면 NOT_FOUND를 던진다', async () => {
      matchRepository.findOne.mockResolvedValue(createMatch())

      await expect(service.getActiveMatchForUser(5, 99)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    })

    it('닫힌 매칭은 찾지 않으므로 NOT_FOUND를 던진다', async () => {
      matchRepository.findOne.mockResolvedValue(null)

      await expect(service.getActiveMatchForUser(5, 3)).rejects.toMatchObject({ code: 'NOT_FOUND' })
      expect(matchRepository.findOne).toHaveBeenCalledWith({ where: { id: 5, status: 'active' } })
    })
  })

  describe('closeMatch', () => {
    it('참여자가 해제하면 지금 시각으로 닫고 match.closed 이벤트를 한 번 낸다', async () => {
      matchRepository.findOne.mockResolvedValue(createMatch())

      await service.closeMatch(5, 7)

      expect(matchRepository.update).toHaveBeenCalledWith({ id: 5, status: 'active' }, { status: 'closed', closedAt: NOW })
      expect(eventEmitter.emit).toHaveBeenCalledTimes(1)
      expect(eventEmitter.emit).toHaveBeenCalledWith(MATCH_CLOSED_EVENT, { matchId: 5, userIds: [3, 7] })
    })

    it('참여자가 아니면 NOT_FOUND를 던지고 매칭을 바꾸지 않는다', async () => {
      matchRepository.findOne.mockResolvedValue(createMatch())

      await expect(service.closeMatch(5, 99)).rejects.toMatchObject({ code: 'NOT_FOUND' })
      expect(matchRepository.update).not.toHaveBeenCalled()
      expect(eventEmitter.emit).not.toHaveBeenCalled()
    })

    it('다른 요청이 먼저 닫았으면 이벤트를 다시 내지 않는다', async () => {
      matchRepository.findOne.mockResolvedValue(createMatch())
      matchRepository.update.mockResolvedValue({ affected: 0 })

      await service.closeMatch(5, 7)

      expect(eventEmitter.emit).not.toHaveBeenCalled()
    })
  })

  describe('closeBetween', () => {
    it.each([
      [3, 7],
      [7, 3],
    ])('%i와 %i 사이에 활성 매칭이 있으면 닫고 이벤트를 낸다', async (userIdA, userIdB) => {
      matchRepository.findOne.mockResolvedValue(createMatch())

      await service.closeBetween(userIdA, userIdB)

      expect(matchRepository.findOne).toHaveBeenCalledWith({ where: { userAId: 3, userBId: 7, status: 'active' } })
      expect(matchRepository.update).toHaveBeenCalledWith({ id: 5, status: 'active' }, { status: 'closed', closedAt: NOW })
      expect(eventEmitter.emit).toHaveBeenCalledWith(MATCH_CLOSED_EVENT, { matchId: 5, userIds: [3, 7] })
    })

    it('활성 매칭이 없으면 아무 일도 하지 않는다', async () => {
      matchRepository.findOne.mockResolvedValue(null)

      await expect(service.closeBetween(3, 7)).resolves.toBeUndefined()

      expect(matchRepository.update).not.toHaveBeenCalled()
      expect(eventEmitter.emit).not.toHaveBeenCalled()
    })
  })

  describe('closeAllForUser', () => {
    it('활성 매칭이 둘이면 둘 다 닫고 매칭마다 이벤트를 하나씩 낸다', async () => {
      matchRepository.find.mockResolvedValue([createMatch({ id: 5, userAId: 3, userBId: 7 }), createMatch({ id: 6, userAId: 1, userBId: 3 })])

      await service.closeAllForUser(3)

      expect(matchRepository.find).toHaveBeenCalledWith({
        where: [
          { userAId: 3, status: 'active' },
          { userBId: 3, status: 'active' },
        ],
      })
      expect(matchRepository.update).toHaveBeenCalledWith({ id: 5, status: 'active' }, { status: 'closed', closedAt: NOW })
      expect(matchRepository.update).toHaveBeenCalledWith({ id: 6, status: 'active' }, { status: 'closed', closedAt: NOW })
      expect(eventEmitter.emit.mock.calls).toEqual([
        [MATCH_CLOSED_EVENT, { matchId: 5, userIds: [3, 7] }],
        [MATCH_CLOSED_EVENT, { matchId: 6, userIds: [1, 3] }],
      ])
    })

    it('활성 매칭이 없으면 이벤트를 내지 않는다', async () => {
      matchRepository.find.mockResolvedValue([])

      await service.closeAllForUser(3)

      expect(matchRepository.update).not.toHaveBeenCalled()
      expect(eventEmitter.emit).not.toHaveBeenCalled()
    })
  })

  describe('createInTransaction', () => {
    it.each([
      [3, 7],
      [7, 3],
    ])('%i와 %i로 만들면 작은 id가 userAId인 활성 매칭을 넘겨받은 트랜잭션으로 저장한다', async (userIdA, userIdB) => {
      const saved = createMatch()
      const manager = { create: jest.fn((_entity: unknown, values: Partial<Match>) => values), save: jest.fn().mockResolvedValue(saved) }

      const match = await service.createInTransaction(manager as unknown as EntityManager, userIdA, userIdB)

      expect(manager.create).toHaveBeenCalledWith(Match, { userAId: 3, userBId: 7, status: 'active', lastMessageAt: null, closedAt: null })
      expect(manager.save).toHaveBeenCalledWith({ userAId: 3, userBId: 7, status: 'active', lastMessageAt: null, closedAt: null })
      expect(match).toBe(saved)
      expect(matchRepository.update).not.toHaveBeenCalled()
      expect(eventEmitter.emit).not.toHaveBeenCalled()
    })
  })

  describe('announceCreated', () => {
    it('매칭을 넘기면 match.created 이벤트를 한 번 낸다', () => {
      service.announceCreated(createMatch())

      expect(eventEmitter.emit).toHaveBeenCalledTimes(1)
      expect(eventEmitter.emit).toHaveBeenCalledWith(MATCH_CREATED_EVENT, { matchId: 5, userIds: [3, 7] })
    })
  })

  describe('listForUser', () => {
    it('활성 매칭이 없으면 빈 목록을 주고 메시지를 조회하지 않는다', async () => {
      matchRepository.find.mockResolvedValue([])

      await expect(service.listForUser(3)).resolves.toEqual([])

      expect(messageRepository.createQueryBuilder).not.toHaveBeenCalled()
      expect(messageRepository.find).not.toHaveBeenCalled()
    })

    it('마지막 메시지 시각이 없으면 만든 시각을 써서 최근 활동 순으로 정렬한다', async () => {
      matchRepository.find.mockResolvedValue([
        createMatch({ id: 1, userAId: 3, userBId: 7, createdAt: new Date('2026-09-17T00:00:00.000Z'), lastMessageAt: null }),
        createMatch({
          id: 2,
          userAId: 3,
          userBId: 8,
          createdAt: new Date('2026-08-18T00:00:00.000Z'),
          lastMessageAt: new Date('2026-09-26T00:00:00.000Z'),
        }),
        createMatch({ id: 3, userAId: 2, userBId: 3, createdAt: new Date('2026-09-21T00:00:00.000Z'), lastMessageAt: null }),
      ])
      profileRepository.find.mockResolvedValue([createPartnerProfile(7), createPartnerProfile(8), createPartnerProfile(2)])

      const summaries = await service.listForUser(3)

      expect(summaries.map(summary => summary.id)).toEqual([2, 3, 1])
    })

    it('상대의 표시 이름과 GitHub 로그인 이름, 마지막 메시지, 안 읽은 수를 매칭마다 붙인다', async () => {
      matchRepository.find.mockResolvedValue([
        createMatch({ id: 1, userAId: 3, userBId: 7, lastMessageAt: new Date('2026-09-26T00:00:00.000Z') }),
        createMatch({ id: 2, userAId: 2, userBId: 3, createdAt: new Date('2026-09-18T00:00:00.000Z') }),
      ])
      profileRepository.find.mockResolvedValue([createPartnerProfile(2), createPartnerProfile(7)])
      // 합계와 최댓값은 드라이버가 문자열로 돌려줄 수 있음
      statsQueryBuilder.getRawMany.mockResolvedValue([{ matchId: 1, lastMessageId: '40', unreadCount: '2' }])
      messageRepository.find.mockResolvedValue([createMessage({ id: 40, matchId: 1, senderId: 7, content: '주말에 뭐 해요?' })])

      const summaries = await service.listForUser(3)

      expect(summaries).toEqual([
        {
          id: 1,
          partner: { userId: 7, displayName: '사용자7', avatarUrl: 'https://avatars.example.test/u/7', githubLogin: 'login7' },
          lastMessage: { id: 40, matchId: 1, senderId: 7, content: '주말에 뭐 해요?', createdAt: '2026-09-26T00:00:00.000Z', readAt: null },
          unreadCount: 2,
          createdAt: '2026-09-17T00:00:00.000Z',
        },
        {
          id: 2,
          partner: { userId: 2, displayName: '사용자2', avatarUrl: 'https://avatars.example.test/u/2', githubLogin: 'login2' },
          lastMessage: null,
          unreadCount: 0,
          createdAt: '2026-09-18T00:00:00.000Z',
        },
      ])
    })

    it('매칭이 여러 개여도 메시지 집계와 마지막 메시지 조회는 한 번씩만 한다', async () => {
      matchRepository.find.mockResolvedValue([
        createMatch({ id: 1, userBId: 7 }),
        createMatch({ id: 2, userBId: 8 }),
        createMatch({ id: 4, userBId: 9 }),
      ])
      profileRepository.find.mockResolvedValue([createPartnerProfile(7), createPartnerProfile(8), createPartnerProfile(9)])
      statsQueryBuilder.getRawMany.mockResolvedValue([
        { matchId: 1, lastMessageId: 40, unreadCount: '0' },
        { matchId: 4, lastMessageId: 41, unreadCount: '1' },
      ])
      messageRepository.find.mockResolvedValue([createMessage({ id: 40, matchId: 1 }), createMessage({ id: 41, matchId: 4 })])

      await service.listForUser(3)

      expect(statsQueryBuilder.where).toHaveBeenCalledWith('message.matchId IN (:...matchIds)', { matchIds: [1, 2, 4] })
      expect(statsQueryBuilder.setParameter).toHaveBeenCalledWith('userId', 3)
      expect(statsQueryBuilder.getRawMany).toHaveBeenCalledTimes(1)
      expect(messageRepository.find).toHaveBeenCalledTimes(1)
      expect(profileRepository.find).toHaveBeenCalledTimes(1)
    })
  })

  describe('getDetail', () => {
    it('참여자가 조회하면 상대 카드와 GitHub 로그인 이름, URL이 든 고른 레포를 준다', async () => {
      matchRepository.findOne.mockResolvedValue(createMatch())
      profileRepository.findOne.mockResolvedValue(createPartnerProfile(7))
      cardsService.buildCards.mockResolvedValue([createCard(7)])
      githubRepoRepository.find.mockResolvedValue([
        {
          id: 21,
          name: 'git-match',
          description: null,
          url: 'https://github.com/login7/git-match',
          primaryLanguage: 'TypeScript',
          stars: 12,
          isPinned: true,
        },
      ])

      const detail = await service.getDetail(5, 3)

      expect(cardsService.buildCards).toHaveBeenCalledWith(3, [7])
      expect(githubRepoRepository.find).toHaveBeenCalledWith({ where: { userId: 7, isPinned: true }, order: { pinnedOrder: 'ASC' } })
      expect(detail).toEqual({
        id: 5,
        partner: { userId: 7, displayName: '사용자7', avatarUrl: 'https://avatars.example.test/u/7', githubLogin: 'login7' },
        card: createCard(7),
        pinnedRepos: [
          {
            id: 21,
            name: 'git-match',
            description: null,
            url: 'https://github.com/login7/git-match',
            primaryLanguage: 'TypeScript',
            stars: 12,
            isPinned: true,
          },
        ],
        createdAt: '2026-09-17T00:00:00.000Z',
      })
    })

    it('참여자가 아니면 NOT_FOUND를 던지고 상대 카드를 만들지 않는다', async () => {
      matchRepository.findOne.mockResolvedValue(createMatch())

      await expect(service.getDetail(5, 99)).rejects.toMatchObject({ code: 'NOT_FOUND' })
      expect(cardsService.buildCards).not.toHaveBeenCalled()
      expect(githubRepoRepository.find).not.toHaveBeenCalled()
    })

    it('상대 카드를 만들 수 없으면 NOT_FOUND를 던진다', async () => {
      matchRepository.findOne.mockResolvedValue(createMatch())
      profileRepository.findOne.mockResolvedValue(createPartnerProfile(7))
      cardsService.buildCards.mockResolvedValue([])
      githubRepoRepository.find.mockResolvedValue([])

      await expect(service.getDetail(5, 3)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    })
  })
})
