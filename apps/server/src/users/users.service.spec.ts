import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { DataSource, type EntityManager, In, IsNull, Not } from 'typeorm'

import { NOW, PROFILE_INPUT, USER_ID } from '../../test/constants/users.constant'
import { Clock } from '../common/clock'
import type { IProfileInput } from '../common/contract.interface'
import { GithubRepo } from '../database/entities/githubRepo.entity'
import { Profile } from '../database/entities/profile.entity'
import { User } from '../database/entities/user.entity'
import { UserLanguage } from '../database/entities/userLanguage.entity'
import { InterestsService } from '../interests/interests.service'
import { MatchesService } from '../matches/matches.service'
import { UsersService } from './users.service'

const createUser = (overrides: Partial<User> = {}): Partial<User> => ({
  id: USER_ID,
  githubLogin: 'octocat',
  avatarUrl: 'https://avatars.example.test/u/7',
  status: 'onboarding',
  lastSyncedAt: null,
  ...overrides,
})

const createRepo = (id: number, overrides: Partial<GithubRepo> = {}): Partial<GithubRepo> => ({
  id,
  userId: USER_ID,
  name: `repo${id}`,
  description: null,
  url: `https://github.com/octocat/repo${id}`,
  primaryLanguage: 'TypeScript',
  stars: id,
  isPinned: false,
  pinnedOrder: null,
  ...overrides,
})

describe('UsersService', () => {
  const userRepository = { findOne: jest.fn(), existsBy: jest.fn(), delete: jest.fn() }
  const profileRepository = { findOne: jest.fn() }
  const userLanguageRepository = { find: jest.fn() }
  const githubRepoRepository = { find: jest.fn() }
  const interestsService = { findNamesForUser: jest.fn() }
  const matchesService = { closeAllForUser: jest.fn() }
  const clock = { now: jest.fn() }
  const manager = { findOne: jest.fn(), find: jest.fn(), insert: jest.fn(), update: jest.fn() }
  const dataSource = { transaction: jest.fn() }
  let service: UsersService

  beforeEach(async () => {
    jest.resetAllMocks()
    clock.now.mockReturnValue(NOW)
    userRepository.findOne.mockResolvedValue(createUser())
    userRepository.existsBy.mockResolvedValue(true)
    profileRepository.findOne.mockResolvedValue(null)
    userLanguageRepository.find.mockResolvedValue([])
    githubRepoRepository.find.mockResolvedValue([])
    interestsService.findNamesForUser.mockResolvedValue([])
    manager.findOne.mockImplementation((entity: unknown) => Promise.resolve(entity === User ? { id: USER_ID } : null))
    manager.find.mockResolvedValue([])
    dataSource.transaction.mockImplementation((_isolationLevel: string, run: (entityManager: EntityManager) => Promise<void>) =>
      run(manager as unknown as EntityManager)
    )
    const moduleRef = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: userRepository },
        { provide: getRepositoryToken(Profile), useValue: profileRepository },
        { provide: getRepositoryToken(UserLanguage), useValue: userLanguageRepository },
        { provide: getRepositoryToken(GithubRepo), useValue: githubRepoRepository },
        { provide: InterestsService, useValue: interestsService },
        { provide: MatchesService, useValue: matchesService },
        { provide: Clock, useValue: clock },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile()
    service = moduleRef.get(UsersService)
  })

  describe('getMe', () => {
    it('사용자와 프로필·언어·pinned·관심사를 모아 돌려준다', async () => {
      userRepository.findOne.mockResolvedValue(createUser({ status: 'active', lastSyncedAt: NOW }))
      profileRepository.findOne.mockResolvedValue({ userId: USER_ID, ...PROFILE_INPUT })
      userLanguageRepository.find.mockResolvedValue([{ name: 'TypeScript', percentage: '80.00' }])
      githubRepoRepository.find.mockResolvedValue([createRepo(3, { isPinned: true, pinnedOrder: 0 })])
      interestsService.findNamesForUser.mockResolvedValue(['rust'])

      const me = await service.getMe(USER_ID)

      expect(me).toEqual({
        id: USER_ID,
        githubLogin: 'octocat',
        avatarUrl: 'https://avatars.example.test/u/7',
        status: 'active',
        lastSyncedAt: NOW.toISOString(),
        isGithubLinked: true,
        profile: PROFILE_INPUT,
        languages: [{ name: 'TypeScript', percentage: 80 }],
        pinnedRepos: [expect.objectContaining({ id: 3, isPinned: true })],
        interests: ['rust'],
      })
    })

    it('언어는 비율이 높은 순, pinned는 고른 순서로 읽는다', async () => {
      await service.getMe(USER_ID)

      expect(userLanguageRepository.find).toHaveBeenCalledWith({
        where: { userId: USER_ID },
        order: { percentage: 'DESC', bytes: 'DESC', name: 'ASC' },
      })
      expect(githubRepoRepository.find).toHaveBeenCalledWith({ where: { userId: USER_ID, isPinned: true }, order: { pinnedOrder: 'ASC' } })
    })

    it.each([true, false])('저장된 GitHub 토큰이 있는지가 %s이면 isGithubLinked도 같다', async hasToken => {
      userRepository.existsBy.mockResolvedValue(hasToken)

      const me = await service.getMe(USER_ID)

      expect(me.isGithubLinked).toBe(hasToken)
      expect(userRepository.existsBy).toHaveBeenCalledWith({ id: USER_ID, githubTokenEncrypted: Not(IsNull()) })
    })

    it('계정이 지워진 사용자이면 UNAUTHORIZED를 던진다', async () => {
      userRepository.findOne.mockResolvedValue(null)

      await expect(service.getMe(USER_ID)).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
    })
  })

  describe('saveProfile', () => {
    it.each([
      // 연 나이: 올해 − 출생연도
      ['만 19세가 되는 해에 태어났으면', 2007, NOW],
      ['99세이면', 1927, NOW],
      ['새해 첫 순간에 19세가 되면', 2007, new Date('2026-01-01T00:00:00.000Z')],
    ])('%s 저장한다', async (_label, birthYear, now) => {
      clock.now.mockReturnValue(now)

      await service.saveProfile(USER_ID, { ...PROFILE_INPUT, birthYear })

      expect(manager.insert).toHaveBeenCalledWith(Profile, expect.objectContaining({ birthYear }))
    })

    it.each([
      ['18세이면', 2008, NOW],
      ['해가 바뀌기 직전이라 아직 18세이면', 2007, new Date('2025-12-31T23:59:59.999Z')],
      ['출생연도가 올해보다 뒤이면', 2030, NOW],
      ['100세이면', 1926, NOW],
      ['출생연도가 음수이면', -1, NOW],
    ])('%s birthYear issue와 함께 INVALID_INPUT을 던지고 저장하지 않는다', async (_label, birthYear, now) => {
      clock.now.mockReturnValue(now)

      await expect(service.saveProfile(USER_ID, { ...PROFILE_INPUT, birthYear })).rejects.toMatchObject({
        code: 'INVALID_INPUT',
        issues: [{ path: 'birthYear' }],
      })

      expect(dataSource.transaction).not.toHaveBeenCalled()
    })

    it('최소 나이가 최대 나이보다 크면 ageMax issue와 함께 INVALID_INPUT을 던진다', async () => {
      await expect(service.saveProfile(USER_ID, { ...PROFILE_INPUT, ageMin: 31, ageMax: 30 })).rejects.toMatchObject({
        code: 'INVALID_INPUT',
        issues: [{ path: 'ageMax' }],
      })

      expect(dataSource.transaction).not.toHaveBeenCalled()
    })

    it('최소 나이와 최대 나이가 같으면 저장한다', async () => {
      await service.saveProfile(USER_ID, { ...PROFILE_INPUT, ageMin: 30, ageMax: 30 })

      expect(manager.insert).toHaveBeenCalledTimes(1)
    })

    it('출생연도와 나이 범위가 모두 틀리면 두 issue를 함께 준다', async () => {
      await expect(service.saveProfile(USER_ID, { ...PROFILE_INPUT, birthYear: 2008, ageMin: 31, ageMax: 30 })).rejects.toMatchObject({
        issues: [{ path: 'birthYear' }, { path: 'ageMax' }],
      })
    })

    it('프로필이 없으면 만들고 사용자를 active로 바꾼다', async () => {
      await service.saveProfile(USER_ID, PROFILE_INPUT)

      expect(manager.findOne).toHaveBeenCalledWith(User, expect.objectContaining({ where: { id: USER_ID }, lock: { mode: 'pessimistic_write' } }))
      expect(manager.insert).toHaveBeenCalledWith(Profile, { userId: USER_ID, ...PROFILE_INPUT })
      expect(manager.update).toHaveBeenCalledWith(User, { id: USER_ID }, { status: 'active' })
    })

    it('프로필이 있으면 새로 만들지 않고 고친다', async () => {
      manager.findOne.mockResolvedValue({ userId: USER_ID })

      await service.saveProfile(USER_ID, PROFILE_INPUT)

      expect(manager.insert).not.toHaveBeenCalled()
      expect(manager.update).toHaveBeenCalledWith(Profile, { userId: USER_ID }, PROFILE_INPUT)
      expect(manager.update).toHaveBeenCalledWith(User, { id: USER_ID }, { status: 'active' })
    })

    it('입력에 계약 밖의 값이 섞여 있어도 프로필 필드만 저장한다', async () => {
      const input = { ...PROFILE_INPUT, userId: 999, status: 'active' } as IProfileInput

      await service.saveProfile(USER_ID, input)

      expect(manager.insert).toHaveBeenCalledWith(Profile, { userId: USER_ID, ...PROFILE_INPUT })
    })

    it('계정이 지워진 사용자이면 UNAUTHORIZED를 던지고 저장하지 않는다', async () => {
      manager.findOne.mockResolvedValue(null)

      await expect(service.saveProfile(USER_ID, PROFILE_INPUT)).rejects.toMatchObject({ code: 'UNAUTHORIZED' })

      expect(manager.insert).not.toHaveBeenCalled()
      expect(manager.update).not.toHaveBeenCalled()
    })

    it('저장한 뒤의 내 정보를 돌려준다', async () => {
      userRepository.findOne.mockResolvedValue(createUser({ status: 'active' }))
      profileRepository.findOne.mockResolvedValue({ userId: USER_ID, ...PROFILE_INPUT })

      const me = await service.saveProfile(USER_ID, PROFILE_INPUT)

      expect(me).toMatchObject({ id: USER_ID, status: 'active', profile: PROFILE_INPUT })
      expect(dataSource.transaction.mock.invocationCallOrder[0]).toBeLessThan(userRepository.findOne.mock.invocationCallOrder[0] ?? 0)
    })
  })

  describe('getRepos', () => {
    it('pinned를 고른 순서로 먼저, 나머지는 별이 많은 순으로 읽어 응답 모양으로 돌려준다', async () => {
      githubRepoRepository.find.mockResolvedValue([createRepo(2, { isPinned: true, pinnedOrder: 0 }), createRepo(9)])

      const repos = await service.getRepos(USER_ID)

      expect(githubRepoRepository.find).toHaveBeenCalledWith({
        where: { userId: USER_ID },
        order: { isPinned: 'DESC', pinnedOrder: 'ASC', stars: 'DESC', id: 'ASC' },
      })
      expect(repos).toEqual([
        { id: 2, name: 'repo2', description: null, url: 'https://github.com/octocat/repo2', primaryLanguage: 'TypeScript', stars: 2, isPinned: true },
        {
          id: 9,
          name: 'repo9',
          description: null,
          url: 'https://github.com/octocat/repo9',
          primaryLanguage: 'TypeScript',
          stars: 9,
          isPinned: false,
        },
      ])
    })
  })

  describe('setPinnedRepos', () => {
    it('7개를 고르면 repoIds issue와 함께 INVALID_INPUT을 던지고 아무것도 바꾸지 않는다', async () => {
      await expect(service.setPinnedRepos(USER_ID, [1, 2, 3, 4, 5, 6, 7])).rejects.toMatchObject({
        code: 'INVALID_INPUT',
        issues: [{ path: 'repoIds' }],
      })

      expect(dataSource.transaction).not.toHaveBeenCalled()
    })

    it('같은 레포를 두 번 고르면 INVALID_INPUT을 던지고 아무것도 바꾸지 않는다', async () => {
      await expect(service.setPinnedRepos(USER_ID, [1, 2, 1])).rejects.toMatchObject({ code: 'INVALID_INPUT', issues: [{ path: 'repoIds' }] })

      expect(dataSource.transaction).not.toHaveBeenCalled()
    })

    it('본인 레포가 아닌 id가 섞여 있으면 INVALID_INPUT을 던지고 아무것도 바꾸지 않는다', async () => {
      manager.find.mockResolvedValue([{ id: 1 }])

      await expect(service.setPinnedRepos(USER_ID, [1, 50])).rejects.toMatchObject({ code: 'INVALID_INPUT', issues: [{ path: 'repoIds' }] })

      expect(manager.find).toHaveBeenCalledWith(GithubRepo, expect.objectContaining({ where: { userId: USER_ID, id: In([1, 50]) } }))
      expect(manager.update).not.toHaveBeenCalled()
    })

    it('모두 본인 레포이면 기존 pinned를 풀고 배열 순서대로 pinnedOrder를 매긴다', async () => {
      manager.find.mockResolvedValue([{ id: 4 }, { id: 9 }])

      await service.setPinnedRepos(USER_ID, [9, 4])

      expect(manager.update.mock.calls).toEqual([
        [GithubRepo, { userId: USER_ID, isPinned: true }, { isPinned: false, pinnedOrder: null }],
        [GithubRepo, { id: 9, userId: USER_ID }, { isPinned: true, pinnedOrder: 0 }],
        [GithubRepo, { id: 4, userId: USER_ID }, { isPinned: true, pinnedOrder: 1 }],
      ])
    })

    it('6개까지는 고를 수 있다', async () => {
      const repoIds = [1, 2, 3, 4, 5, 6]
      manager.find.mockResolvedValue(repoIds.map(id => ({ id })))

      await service.setPinnedRepos(USER_ID, repoIds)

      expect(manager.update).toHaveBeenCalledTimes(7)
    })

    it('빈 배열이면 본인 pinned만 모두 푼다', async () => {
      await service.setPinnedRepos(USER_ID, [])

      expect(manager.find).not.toHaveBeenCalled()
      expect(manager.update.mock.calls).toEqual([[GithubRepo, { userId: USER_ID, isPinned: true }, { isPinned: false, pinnedOrder: null }]])
    })

    it('계정이 지워진 사용자이면 UNAUTHORIZED를 던지고 아무것도 바꾸지 않는다', async () => {
      manager.findOne.mockResolvedValue(null)

      await expect(service.setPinnedRepos(USER_ID, [1])).rejects.toMatchObject({ code: 'UNAUTHORIZED' })

      expect(manager.update).not.toHaveBeenCalled()
    })

    it('바꾼 뒤의 pinned 레포를 순서대로 돌려준다', async () => {
      manager.find.mockResolvedValue([{ id: 4 }, { id: 9 }])
      githubRepoRepository.find.mockResolvedValue([
        createRepo(9, { isPinned: true, pinnedOrder: 0 }),
        createRepo(4, { isPinned: true, pinnedOrder: 1 }),
      ])

      const repos = await service.setPinnedRepos(USER_ID, [9, 4])

      expect(repos.map(repo => repo.id)).toEqual([9, 4])
      expect(githubRepoRepository.find).toHaveBeenCalledWith({ where: { userId: USER_ID, isPinned: true }, order: { pinnedOrder: 'ASC' } })
    })
  })

  describe('deleteAccount', () => {
    it('매칭을 먼저 닫고 그다음 사용자를 지운다', async () => {
      await service.deleteAccount(USER_ID)

      expect(matchesService.closeAllForUser).toHaveBeenCalledWith(USER_ID)
      expect(userRepository.delete).toHaveBeenCalledWith({ id: USER_ID })
      expect(matchesService.closeAllForUser.mock.invocationCallOrder[0]).toBeLessThan(userRepository.delete.mock.invocationCallOrder[0] ?? 0)
    })

    it('매칭 닫기가 실패하면 사용자를 지우지 않는다', async () => {
      matchesService.closeAllForUser.mockRejectedValue(new Error('닫기 실패'))

      await expect(service.deleteAccount(USER_ID)).rejects.toThrow('닫기 실패')

      expect(userRepository.delete).not.toHaveBeenCalled()
    })
  })
})
