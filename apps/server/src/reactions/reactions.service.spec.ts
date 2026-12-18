import { Test } from '@nestjs/testing'
import { DataSource, type EntityManager } from 'typeorm'

import { ACTOR_ID, MATCH, TARGET_ID } from '../../test/constants/reactions.constant'
import type { TReactionType, TUserStatus } from '../common/domain.constant'
import { Block } from '../database/entities/block.entity'
import { CardReaction } from '../database/entities/cardReaction.entity'
import { User } from '../database/entities/user.entity'
import { MatchesService } from '../matches/matches.service'
import { ReactionsService } from './reactions.service'

interface IFakeRows {
  users: { id: number; status: TUserStatus }[]
  blocks: { blockerId: number; blockedId: number }[]
  reactions: { actorId: number; targetId: number; type: TReactionType }[]
}

type TRow = Record<string, unknown>

const isMatching = (row: TRow, where: TRow | TRow[]): boolean =>
  [where].flat().some(condition => Object.entries(condition).every(([key, value]) => row[key] === value))

describe('ReactionsService', () => {
  let rows: IFakeRows
  let steps: string[]
  const manager = { findOne: jest.fn(), existsBy: jest.fn(), insert: jest.fn() }
  const dataSource = { transaction: jest.fn() }
  const matchesService = { createInTransaction: jest.fn(), announceCreated: jest.fn() }
  let service: ReactionsService

  beforeEach(async () => {
    jest.resetAllMocks()
    steps = []
    rows = {
      users: [
        { id: ACTOR_ID, status: 'active' },
        { id: TARGET_ID, status: 'active' },
      ],
      blocks: [],
      reactions: [],
    }
    manager.findOne.mockImplementation(async (_entity: unknown, options: { where: { id: number } }) => {
      steps.push(`lock:${options.where.id}`)
      return rows.users.find(user => user.id === options.where.id) ?? null
    })
    manager.existsBy.mockImplementation(async (entity: unknown, where: TRow | TRow[]) => {
      steps.push('read')
      const candidates: TRow[] = entity === Block ? rows.blocks : rows.reactions
      return candidates.some(row => isMatching(row, where))
    })
    manager.insert.mockImplementation(async (_entity: unknown, values: IFakeRows['reactions'][number]) => {
      rows.reactions.push(values)
    })
    dataSource.transaction.mockImplementation(async (_isolationLevel: string, run: (entityManager: EntityManager) => Promise<unknown>) => {
      const result = await run(manager as unknown as EntityManager)
      steps.push('commit')
      return result
    })
    matchesService.createInTransaction.mockResolvedValue(MATCH)
    matchesService.announceCreated.mockImplementation(() => {
      steps.push('announce')
    })

    const moduleRef = await Test.createTestingModule({
      providers: [ReactionsService, { provide: DataSource, useValue: dataSource }, { provide: MatchesService, useValue: matchesService }],
    }).compile()
    service = moduleRef.get(ReactionsService)
  })

  describe('거부', () => {
    it('자기 자신에게 반응하면 INVALID_INPUT을 던지고 트랜잭션을 열지 않는다', async () => {
      await expect(service.react(ACTOR_ID, ACTOR_ID, 'like')).rejects.toMatchObject({ code: 'INVALID_INPUT' })

      expect(dataSource.transaction).not.toHaveBeenCalled()
    })

    it('대상이 없는 사용자이면 NOT_FOUND를 던지고 반응을 남기지 않는다', async () => {
      rows.users = [{ id: ACTOR_ID, status: 'active' }]

      await expect(service.react(ACTOR_ID, TARGET_ID, 'like')).rejects.toMatchObject({ code: 'NOT_FOUND' })

      expect(manager.insert).not.toHaveBeenCalled()
    })

    it('대상이 온보딩 중이면 NOT_FOUND를 던지고 반응을 남기지 않는다', async () => {
      rows.users = [
        { id: ACTOR_ID, status: 'active' },
        { id: TARGET_ID, status: 'onboarding' },
      ]

      await expect(service.react(ACTOR_ID, TARGET_ID, 'like')).rejects.toMatchObject({ code: 'NOT_FOUND' })

      expect(manager.insert).not.toHaveBeenCalled()
    })

    it('요청한 사용자의 계정이 그사이 지워졌으면 UNAUTHORIZED를 던지고 반응을 남기지 않는다', async () => {
      rows.users = [{ id: TARGET_ID, status: 'active' }]

      await expect(service.react(ACTOR_ID, TARGET_ID, 'like')).rejects.toMatchObject({ code: 'UNAUTHORIZED' })

      expect(manager.insert).not.toHaveBeenCalled()
    })

    it.each([
      ['내가 상대를', ACTOR_ID, TARGET_ID],
      ['상대가 나를', TARGET_ID, ACTOR_ID],
    ])('%s 차단했으면 NOT_FOUND를 던지고 반응을 남기지 않는다', async (_label, blockerId, blockedId) => {
      rows.blocks = [{ blockerId, blockedId }]

      await expect(service.react(ACTOR_ID, TARGET_ID, 'like')).rejects.toMatchObject({ code: 'NOT_FOUND' })

      expect(manager.insert).not.toHaveBeenCalled()
    })

    it.each<[TReactionType, TReactionType]>([
      ['like', 'like'],
      ['like', 'pass'],
      ['pass', 'like'],
    ])('이미 %s 한 상대에게 %s 하면 CONFLICT를 던지고 처음 반응을 그대로 둔다', async (firstType, secondType) => {
      rows.reactions = [{ actorId: ACTOR_ID, targetId: TARGET_ID, type: firstType }]

      await expect(service.react(ACTOR_ID, TARGET_ID, secondType)).rejects.toMatchObject({ code: 'CONFLICT' })

      expect(manager.insert).not.toHaveBeenCalled()
      expect(matchesService.createInTransaction).not.toHaveBeenCalled()
    })

    it('거부되면 매칭 알림을 내지 않는다', async () => {
      rows.reactions = [{ actorId: ACTOR_ID, targetId: TARGET_ID, type: 'like' }]

      await expect(service.react(ACTOR_ID, TARGET_ID, 'like')).rejects.toMatchObject({ code: 'CONFLICT' })

      expect(matchesService.announceCreated).not.toHaveBeenCalled()
    })
  })

  describe('반응 저장과 매칭', () => {
    it.each<[TReactionType]>([['like'], ['pass']])('%s 하면 반응 한 행을 저장한다', async type => {
      await service.react(ACTOR_ID, TARGET_ID, type)

      expect(manager.insert).toHaveBeenCalledTimes(1)
      expect(manager.insert).toHaveBeenCalledWith(CardReaction, { actorId: ACTOR_ID, targetId: TARGET_ID, type })
    })

    it.each<[TReactionType, TReactionType | null, boolean]>([
      ['like', 'like', true],
      ['like', 'pass', false],
      ['like', null, false],
      ['pass', 'like', false],
      ['pass', 'pass', false],
      ['pass', null, false],
    ])('내가 %s 하고 상대의 반응이 %s이면 매칭 여부는 %s다', async (type, partnerType, isMatched) => {
      rows.reactions = partnerType ? [{ actorId: TARGET_ID, targetId: ACTOR_ID, type: partnerType }] : []

      const response = await service.react(ACTOR_ID, TARGET_ID, type)

      expect(response).toEqual({ isMatched, matchId: isMatched ? MATCH.id : null })
      expect(matchesService.createInTransaction).toHaveBeenCalledTimes(isMatched ? 1 : 0)
      expect(matchesService.announceCreated).toHaveBeenCalledTimes(isMatched ? 1 : 0)
    })

    it('서로 좋아요이면 같은 트랜잭션으로 매칭을 만든다', async () => {
      rows.reactions = [{ actorId: TARGET_ID, targetId: ACTOR_ID, type: 'like' }]

      await service.react(ACTOR_ID, TARGET_ID, 'like')

      expect(matchesService.createInTransaction).toHaveBeenCalledWith(manager, ACTOR_ID, TARGET_ID)
    })

    it('다른 사람이 나를 좋아요 한 것만으로는 매칭되지 않는다', async () => {
      rows.users.push({ id: 9, status: 'active' })
      rows.reactions = [{ actorId: 9, targetId: ACTOR_ID, type: 'like' }]

      const response = await service.react(ACTOR_ID, TARGET_ID, 'like')

      expect(response).toEqual({ isMatched: false, matchId: null })
    })
  })

  describe('잠금과 알림 순서', () => {
    it.each([
      [ACTOR_ID, TARGET_ID],
      [TARGET_ID, ACTOR_ID],
    ])('%i가 %i에게 반응하면 두 사용자 행을 id 오름차순으로 쓰기 잠금하고 그 뒤에 조회한다', async (actorId, targetId) => {
      await service.react(actorId, targetId, 'like')

      expect(steps.slice(0, 3)).toEqual(['lock:3', 'lock:7', 'read'])
      expect(manager.findOne).toHaveBeenCalledTimes(2)
      for (const userId of [3, 7]) {
        expect(manager.findOne).toHaveBeenCalledWith(User, expect.objectContaining({ where: { id: userId }, lock: { mode: 'pessimistic_write' } }))
      }
    })

    it('반응 저장과 매칭 생성을 READ COMMITTED 트랜잭션 하나로 묶는다', async () => {
      rows.reactions = [{ actorId: TARGET_ID, targetId: ACTOR_ID, type: 'like' }]

      await service.react(ACTOR_ID, TARGET_ID, 'like')

      expect(dataSource.transaction).toHaveBeenCalledTimes(1)
      expect(dataSource.transaction).toHaveBeenCalledWith('READ COMMITTED', expect.any(Function))
    })

    it('매칭되면 커밋이 끝난 뒤에 한 번만 알린다', async () => {
      rows.reactions = [{ actorId: TARGET_ID, targetId: ACTOR_ID, type: 'like' }]

      await service.react(ACTOR_ID, TARGET_ID, 'like')

      expect(steps.filter(step => step === 'commit' || step === 'announce')).toEqual(['commit', 'announce'])
      expect(matchesService.announceCreated).toHaveBeenCalledWith(MATCH)
    })

    it('커밋이 실패하면 매칭을 알리지 않는다', async () => {
      rows.reactions = [{ actorId: TARGET_ID, targetId: ACTOR_ID, type: 'like' }]
      dataSource.transaction.mockImplementation(async (_isolationLevel: string, run: (entityManager: EntityManager) => Promise<unknown>) => {
        await run(manager as unknown as EntityManager)
        throw new Error('commit failed')
      })

      await expect(service.react(ACTOR_ID, TARGET_ID, 'like')).rejects.toThrow('commit failed')

      expect(matchesService.announceCreated).not.toHaveBeenCalled()
    })
  })
})
