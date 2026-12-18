import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { DataSource, type EntityManager, In } from 'typeorm'

import { BLOCKED_ID, BLOCKER_ID } from '../../test/constants/blocks.constant'
import type { TUserStatus } from '../common/domain.constant'
import { Block } from '../database/entities/block.entity'
import { Profile } from '../database/entities/profile.entity'
import { User } from '../database/entities/user.entity'
import { MatchesService } from '../matches/matches.service'
import { BlocksService } from './blocks.service'

interface IFakeRows {
  users: { id: number; status: TUserStatus }[]
  blocks: { blockerId: number; blockedId: number }[]
}

describe('BlocksService', () => {
  let rows: IFakeRows
  let steps: string[]
  const manager = { findOne: jest.fn(), existsBy: jest.fn(), insert: jest.fn() }
  const dataSource = { transaction: jest.fn() }
  const blockRepository = { find: jest.fn(), delete: jest.fn() }
  const profileRepository = { find: jest.fn() }
  const matchesService = { closeBetween: jest.fn() }
  let service: BlocksService

  beforeEach(async () => {
    jest.resetAllMocks()
    steps = []
    rows = {
      users: [
        { id: BLOCKER_ID, status: 'active' },
        { id: BLOCKED_ID, status: 'active' },
      ],
      blocks: [],
    }
    manager.findOne.mockImplementation(async (_entity: unknown, options: { where: { id: number } }) => {
      steps.push(`lock:${options.where.id}`)
      return rows.users.find(user => user.id === options.where.id) ?? null
    })
    manager.existsBy.mockImplementation(async (_entity: unknown, where: IFakeRows['blocks'][number]) => {
      steps.push('read')
      return rows.blocks.some(block => block.blockerId === where.blockerId && block.blockedId === where.blockedId)
    })
    manager.insert.mockImplementation(async (_entity: unknown, values: IFakeRows['blocks'][number]) => {
      steps.push('insert')
      rows.blocks.push(values)
    })
    dataSource.transaction.mockImplementation(async (_isolationLevel: string, run: (entityManager: EntityManager) => Promise<unknown>) => {
      const result = await run(manager as unknown as EntityManager)
      steps.push('commit')
      return result
    })
    matchesService.closeBetween.mockImplementation(async () => {
      steps.push('close')
    })

    const moduleRef = await Test.createTestingModule({
      providers: [
        BlocksService,
        { provide: DataSource, useValue: dataSource },
        { provide: getRepositoryToken(Block), useValue: blockRepository },
        { provide: getRepositoryToken(Profile), useValue: profileRepository },
        { provide: MatchesService, useValue: matchesService },
      ],
    }).compile()
    service = moduleRef.get(BlocksService)
  })

  describe('block의 거부', () => {
    it('자기 자신을 차단하면 INVALID_INPUT을 던지고 트랜잭션을 열지 않는다', async () => {
      await expect(service.block(BLOCKER_ID, BLOCKER_ID)).rejects.toMatchObject({ code: 'INVALID_INPUT' })

      expect(dataSource.transaction).not.toHaveBeenCalled()
      expect(matchesService.closeBetween).not.toHaveBeenCalled()
    })

    it.each<[string, IFakeRows['users']]>([
      ['없는 사용자', [{ id: BLOCKER_ID, status: 'active' }]],
      [
        '온보딩 중인 사용자',
        [
          { id: BLOCKER_ID, status: 'active' },
          { id: BLOCKED_ID, status: 'onboarding' },
        ],
      ],
    ])('대상이 %s이면 NOT_FOUND를 던지고 차단을 남기지 않는다', async (_label, users) => {
      rows.users = users

      await expect(service.block(BLOCKER_ID, BLOCKED_ID)).rejects.toMatchObject({ code: 'NOT_FOUND' })

      expect(manager.insert).not.toHaveBeenCalled()
      expect(matchesService.closeBetween).not.toHaveBeenCalled()
    })

    it('요청한 사용자의 계정이 그사이 지워졌으면 UNAUTHORIZED를 던지고 차단을 남기지 않는다', async () => {
      rows.users = [{ id: BLOCKED_ID, status: 'active' }]

      await expect(service.block(BLOCKER_ID, BLOCKED_ID)).rejects.toMatchObject({ code: 'UNAUTHORIZED' })

      expect(manager.insert).not.toHaveBeenCalled()
    })
  })

  describe('block의 저장', () => {
    it('처음 차단하면 차단 한 행을 저장한다', async () => {
      await service.block(BLOCKER_ID, BLOCKED_ID)

      expect(manager.insert).toHaveBeenCalledTimes(1)
      expect(manager.insert).toHaveBeenCalledWith(Block, { blockerId: BLOCKER_ID, blockedId: BLOCKED_ID })
    })

    it('이미 차단한 상대이면 행을 더 만들지 않고 그대로 성공한다', async () => {
      rows.blocks = [{ blockerId: BLOCKER_ID, blockedId: BLOCKED_ID }]

      await expect(service.block(BLOCKER_ID, BLOCKED_ID)).resolves.toBeUndefined()

      expect(manager.insert).not.toHaveBeenCalled()
    })

    it('상대가 나를 차단한 것만 있으면 내 차단을 따로 저장한다', async () => {
      rows.blocks = [{ blockerId: BLOCKED_ID, blockedId: BLOCKER_ID }]

      await service.block(BLOCKER_ID, BLOCKED_ID)

      expect(manager.insert).toHaveBeenCalledWith(Block, { blockerId: BLOCKER_ID, blockedId: BLOCKED_ID })
    })
  })

  describe('block의 잠금과 매칭 닫기 순서', () => {
    it.each([
      [BLOCKER_ID, BLOCKED_ID],
      [BLOCKED_ID, BLOCKER_ID],
    ])('%i가 %i를 차단하면 두 사용자 행을 id 오름차순으로 쓰기 잠금한 뒤에 조회하고 저장한다', async (blockerId, blockedId) => {
      await service.block(blockerId, blockedId)

      expect(steps.slice(0, 4)).toEqual(['lock:3', 'lock:7', 'read', 'insert'])
      expect(manager.findOne).toHaveBeenCalledTimes(2)
      for (const userId of [3, 7]) {
        expect(manager.findOne).toHaveBeenCalledWith(User, expect.objectContaining({ where: { id: userId }, lock: { mode: 'pessimistic_write' } }))
      }
    })

    it('잠금과 저장을 READ COMMITTED 트랜잭션 하나로 묶는다', async () => {
      await service.block(BLOCKER_ID, BLOCKED_ID)

      expect(dataSource.transaction).toHaveBeenCalledTimes(1)
      expect(dataSource.transaction).toHaveBeenCalledWith('READ COMMITTED', expect.any(Function))
    })

    it('커밋이 끝난 뒤에 두 사람의 매칭을 한 번 닫는다', async () => {
      await service.block(BLOCKER_ID, BLOCKED_ID)

      expect(steps.slice(-2)).toEqual(['commit', 'close'])
      expect(matchesService.closeBetween).toHaveBeenCalledTimes(1)
      expect(matchesService.closeBetween).toHaveBeenCalledWith(BLOCKER_ID, BLOCKED_ID)
    })

    it('이미 차단한 상대여도 매칭 닫기를 다시 시도한다', async () => {
      rows.blocks = [{ blockerId: BLOCKER_ID, blockedId: BLOCKED_ID }]

      await service.block(BLOCKER_ID, BLOCKED_ID)

      expect(matchesService.closeBetween).toHaveBeenCalledWith(BLOCKER_ID, BLOCKED_ID)
    })

    it('커밋이 실패하면 매칭을 닫지 않는다', async () => {
      dataSource.transaction.mockImplementation(async (_isolationLevel: string, run: (entityManager: EntityManager) => Promise<unknown>) => {
        await run(manager as unknown as EntityManager)
        throw new Error('commit failed')
      })

      await expect(service.block(BLOCKER_ID, BLOCKED_ID)).rejects.toThrow('commit failed')

      expect(matchesService.closeBetween).not.toHaveBeenCalled()
    })
  })

  describe('unblock', () => {
    it('내가 건 차단만 지운다', async () => {
      await service.unblock(BLOCKER_ID, BLOCKED_ID)

      expect(blockRepository.delete).toHaveBeenCalledTimes(1)
      expect(blockRepository.delete).toHaveBeenCalledWith({ blockerId: BLOCKER_ID, blockedId: BLOCKED_ID })
    })

    it('차단한 적 없는 상대여도 오류 없이 끝난다', async () => {
      blockRepository.delete.mockResolvedValue({ affected: 0 })

      await expect(service.unblock(BLOCKER_ID, BLOCKED_ID)).resolves.toBeUndefined()
    })
  })

  describe('list', () => {
    it('내가 건 차단을 최근 순으로 읽어 상대의 표시 이름을 붙인다', async () => {
      blockRepository.find.mockResolvedValue([
        { id: 2, blockerId: BLOCKER_ID, blockedId: 9, createdAt: new Date('2026-10-04T09:00:00.000Z') },
        { id: 1, blockerId: BLOCKER_ID, blockedId: BLOCKED_ID, createdAt: new Date('2026-10-03T09:00:00.000Z') },
      ])
      profileRepository.find.mockResolvedValue([
        { userId: BLOCKED_ID, displayName: '지수' },
        { userId: 9, displayName: '민준' },
      ])

      const response = await service.list(BLOCKER_ID)

      expect(response).toEqual([
        { userId: 9, displayName: '민준', createdAt: '2026-10-04T09:00:00.000Z' },
        { userId: BLOCKED_ID, displayName: '지수', createdAt: '2026-10-03T09:00:00.000Z' },
      ])
      expect(blockRepository.find).toHaveBeenCalledWith({ where: { blockerId: BLOCKER_ID }, order: { createdAt: 'DESC', id: 'DESC' } })
      expect(profileRepository.find).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: In([9, BLOCKED_ID]) } }))
    })

    it('차단한 사람이 없으면 프로필을 읽지 않고 빈 목록을 준다', async () => {
      blockRepository.find.mockResolvedValue([])

      await expect(service.list(BLOCKER_ID)).resolves.toEqual([])

      expect(profileRepository.find).not.toHaveBeenCalled()
    })
  })
})
