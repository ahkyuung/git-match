import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { DataSource, type EntityManager } from 'typeorm'

import { USER_ID } from '../../test/constants/interests.constant'
import { Interest } from '../database/entities/interest.entity'
import { User } from '../database/entities/user.entity'
import { UserInterest } from '../database/entities/userInterest.entity'
import { InterestsService } from './interests.service'

const createQueryBuilder = () => {
  const builder = {
    insert: jest.fn(),
    into: jest.fn(),
    values: jest.fn(),
    orIgnore: jest.fn(),
    updateEntity: jest.fn(),
    execute: jest.fn().mockResolvedValue(undefined),
    innerJoin: jest.fn(),
    select: jest.fn(),
    addSelect: jest.fn(),
    where: jest.fn(),
    groupBy: jest.fn(),
    orderBy: jest.fn(),
    addOrderBy: jest.fn(),
    limit: jest.fn(),
    getRawMany: jest.fn().mockResolvedValue([]),
  }
  for (const method of [builder.insert, builder.into, builder.values, builder.orIgnore, builder.updateEntity]) method.mockReturnValue(builder)
  for (const method of [builder.innerJoin, builder.select, builder.addSelect, builder.where, builder.groupBy]) method.mockReturnValue(builder)
  for (const method of [builder.orderBy, builder.addOrderBy, builder.limit]) method.mockReturnValue(builder)
  return builder
}

describe('InterestsService', () => {
  const interestRepository = { find: jest.fn(), createQueryBuilder: jest.fn() }
  const userInterestRepository = { find: jest.fn() }
  const manager = { findOne: jest.fn(), delete: jest.fn(), insert: jest.fn() }
  const dataSource = { transaction: jest.fn() }
  let queryBuilder: ReturnType<typeof createQueryBuilder>
  let service: InterestsService

  beforeEach(async () => {
    jest.resetAllMocks()
    queryBuilder = createQueryBuilder()
    interestRepository.createQueryBuilder.mockReturnValue(queryBuilder)
    interestRepository.find.mockResolvedValue([])
    userInterestRepository.find.mockResolvedValue([])
    manager.findOne.mockResolvedValue({ id: USER_ID })
    dataSource.transaction.mockImplementation((_isolationLevel: string, run: (entityManager: EntityManager) => Promise<void>) =>
      run(manager as unknown as EntityManager)
    )
    const moduleRef = await Test.createTestingModule({
      providers: [
        InterestsService,
        { provide: getRepositoryToken(Interest), useValue: interestRepository },
        { provide: getRepositoryToken(UserInterest), useValue: userInterestRepository },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile()
    service = moduleRef.get(InterestsService)
  })

  describe('replaceForUser', () => {
    it.each([
      ['빈 문자열이 섞여 있으면', ['rust', '']],
      ['공백만 있는 값이 섞여 있으면', ['rust', '   ']],
      ['정규화한 이름이 31자이면', ['a'.repeat(31)]],
      ['이모지 31개이면', ['🎸'.repeat(31)]],
      ['서로 다른 이름이 11개이면', Array.from({ length: 11 }, (_unused, index) => `tag${index}`)],
    ])('%s INVALID_INPUT을 던지고 아무것도 저장하지 않는다', async (_label, names) => {
      await expect(service.replaceForUser(USER_ID, names)).rejects.toMatchObject({ code: 'INVALID_INPUT', issues: [{ path: 'names' }] })

      expect(queryBuilder.execute).not.toHaveBeenCalled()
      expect(dataSource.transaction).not.toHaveBeenCalled()
    })

    it.each([
      ['앞뒤 공백을 빼면 30자이면', [` ${'a'.repeat(30)} `]],
      ['이모지 30개이면', ['🎸'.repeat(30)]],
      ['대소문자만 다른 중복을 합쳐 10개이면', [...Array.from({ length: 10 }, (_unused, index) => `tag${index}`), 'TAG0']],
    ])('%s 받아들인다', async (_label, names) => {
      await expect(service.replaceForUser(USER_ID, names)).resolves.toEqual([])

      expect(dataSource.transaction).toHaveBeenCalledTimes(1)
    })

    it('사전에 없는 이름만 정규화한 값으로 만든다', async () => {
      interestRepository.find.mockResolvedValueOnce([{ id: 1, name: 'rust' }]).mockResolvedValueOnce([
        { id: 1, name: 'rust' },
        { id: 2, name: '등산' },
      ])

      await service.replaceForUser(USER_ID, [' Rust ', '등산'])

      expect(queryBuilder.values).toHaveBeenCalledTimes(1)
      expect(queryBuilder.values).toHaveBeenCalledWith({ name: '등산' })
      expect(queryBuilder.orIgnore).toHaveBeenCalledTimes(1)
    })

    it('모두 사전에 있으면 새로 만들지 않는다', async () => {
      interestRepository.find.mockResolvedValue([{ id: 1, name: 'rust' }])

      await service.replaceForUser(USER_ID, ['rust'])

      expect(queryBuilder.execute).not.toHaveBeenCalled()
      expect(interestRepository.find).toHaveBeenCalledTimes(1)
    })

    it('사용자의 기존 연결을 지운 뒤 새 관심사로 바꾼다', async () => {
      interestRepository.find.mockResolvedValue([
        { id: 1, name: 'rust' },
        { id: 2, name: '등산' },
      ])

      await service.replaceForUser(USER_ID, ['rust', '등산'])

      expect(manager.findOne).toHaveBeenCalledWith(User, expect.objectContaining({ where: { id: USER_ID }, lock: { mode: 'pessimistic_write' } }))
      expect(manager.delete).toHaveBeenCalledWith(UserInterest, { userId: USER_ID })
      expect(manager.insert).toHaveBeenCalledWith(UserInterest, [
        { userId: USER_ID, interestId: 1 },
        { userId: USER_ID, interestId: 2 },
      ])
      expect(manager.delete.mock.invocationCallOrder[0]).toBeLessThan(manager.insert.mock.invocationCallOrder[0] ?? 0)
    })

    it('DB가 같은 이름으로 보는 두 입력이면 연결을 한 번만 만든다', async () => {
      interestRepository.find.mockResolvedValue([{ id: 1, name: 'cafe' }])

      await service.replaceForUser(USER_ID, ['cafe', 'café'])

      expect(manager.insert).toHaveBeenCalledWith(UserInterest, [{ userId: USER_ID, interestId: 1 }])
    })

    it('빈 배열이면 연결만 지운다', async () => {
      await service.replaceForUser(USER_ID, [])

      expect(interestRepository.find).not.toHaveBeenCalled()
      expect(manager.delete).toHaveBeenCalledWith(UserInterest, { userId: USER_ID })
      expect(manager.insert).not.toHaveBeenCalled()
    })

    it('계정이 지워진 사용자이면 UNAUTHORIZED를 던지고 연결을 건드리지 않는다', async () => {
      interestRepository.find.mockResolvedValue([{ id: 1, name: 'rust' }])
      manager.findOne.mockResolvedValue(null)

      await expect(service.replaceForUser(USER_ID, ['rust'])).rejects.toMatchObject({ code: 'UNAUTHORIZED' })

      expect(manager.delete).not.toHaveBeenCalled()
      expect(manager.insert).not.toHaveBeenCalled()
    })

    it('저장된 관심사 이름을 돌려준다', async () => {
      interestRepository.find.mockResolvedValue([{ id: 1, name: 'rust' }])
      userInterestRepository.find.mockResolvedValue([{ interest: { name: 'rust' } }])

      await expect(service.replaceForUser(USER_ID, ['Rust'])).resolves.toEqual(['rust'])
    })
  })

  describe('findNamesForUser', () => {
    it('사용자의 관심사를 이름순으로 읽어 이름만 돌려준다', async () => {
      userInterestRepository.find.mockResolvedValue([{ interest: { name: 'go' } }, { interest: { name: 'rust' } }])

      await expect(service.findNamesForUser(USER_ID)).resolves.toEqual(['go', 'rust'])

      expect(userInterestRepository.find).toHaveBeenCalledWith({
        where: { userId: USER_ID },
        relations: { interest: true },
        order: { interest: { name: 'ASC' } },
      })
    })
  })

  describe('suggest', () => {
    it('query가 있으면 정규화한 앞 글자로 찾아 이름을 돌려준다', async () => {
      queryBuilder.getRawMany.mockResolvedValue([{ name: 'rust' }, { name: 'ruby' }])

      await expect(service.suggest('  Ru ')).resolves.toEqual(['rust', 'ruby'])

      expect(queryBuilder.where).toHaveBeenCalledWith(expect.stringContaining('LIKE'), { pattern: 'ru%' })
    })

    it.each(['', '   '])('query가 "%s"이면 조건 없이 인기순으로 찾는다', async query => {
      await service.suggest(query)

      expect(queryBuilder.where).not.toHaveBeenCalled()
      expect(queryBuilder.getRawMany).toHaveBeenCalledTimes(1)
    })

    it('LIKE 특수문자가 있으면 글자 그대로 찾도록 이스케이프한다', async () => {
      await service.suggest('50%_')

      expect(queryBuilder.where).toHaveBeenCalledWith(expect.stringContaining("ESCAPE '!'"), { pattern: '50!%!_%' })
    })

    it('사용자 수가 많은 순으로 10개까지만 찾는다', async () => {
      await service.suggest('r')

      expect(queryBuilder.orderBy).toHaveBeenCalledWith('userCount', 'DESC')
      expect(queryBuilder.limit).toHaveBeenCalledWith(10)
    })

    it('관심사 이름보다 긴 query이면 찾지 않고 빈 목록을 돌려준다', async () => {
      await expect(service.suggest('a'.repeat(31))).resolves.toEqual([])

      expect(interestRepository.createQueryBuilder).not.toHaveBeenCalled()
    })
  })
})
