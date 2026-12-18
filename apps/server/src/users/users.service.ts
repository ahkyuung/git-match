import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { DataSource, type EntityManager, In, IsNull, Not, Repository } from 'typeorm'

import { calculateAge } from '../common/age.util'
import { ApiException } from '../common/api.exception'
import { Clock } from '../common/clock'
import type { IMeResponse, IProfileInput, IRepoResponse } from '../common/contract.interface'
import { MAX_AGE, MIN_AGE, PINNED_REPO_MAX } from '../common/domain.constant'
import { type IErrorIssue, INVALID_INPUT_MESSAGE } from '../common/error.constant'
import { GithubRepo } from '../database/entities/githubRepo.entity'
import { Profile } from '../database/entities/profile.entity'
import { User } from '../database/entities/user.entity'
import { UserLanguage } from '../database/entities/userLanguage.entity'
import { InterestsService } from '../interests/interests.service'
import { MatchesService } from '../matches/matches.service'
import { toMeResponse, toRepoResponse } from './users.util'

const createUnauthorizedError = (): ApiException => new ApiException('UNAUTHORIZED', '로그인이 필요합니다')

const createPinnedError = (message: string): ApiException => new ApiException('INVALID_INPUT', INVALID_INPUT_MESSAGE, [{ path: 'repoIds', message }])

const toProfileFields = (input: IProfileInput): IProfileInput => ({
  displayName: input.displayName,
  gender: input.gender,
  preferredGenders: input.preferredGenders,
  birthYear: input.birthYear,
  region: input.region,
  bio: input.bio,
  ageMin: input.ageMin,
  ageMax: input.ageMax,
  isSameRegionOnly: input.isSameRegionOnly,
})

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly userRepository: Repository<User>,
    @InjectRepository(Profile) private readonly profileRepository: Repository<Profile>,
    @InjectRepository(UserLanguage) private readonly userLanguageRepository: Repository<UserLanguage>,
    @InjectRepository(GithubRepo) private readonly githubRepoRepository: Repository<GithubRepo>,
    private readonly interestsService: InterestsService,
    private readonly matchesService: MatchesService,
    private readonly clock: Clock,
    private readonly dataSource: DataSource
  ) {}

  async getMe(userId: number): Promise<IMeResponse> {
    const [user, isGithubLinked, profile, languages, pinnedRepos, interests] = await Promise.all([
      this.userRepository.findOne({ where: { id: userId } }),
      this.userRepository.existsBy({ id: userId, githubTokenEncrypted: Not(IsNull()) }),
      this.profileRepository.findOne({ where: { userId } }),
      this.userLanguageRepository.find({ where: { userId }, order: { percentage: 'DESC', bytes: 'DESC', name: 'ASC' } }),
      this.findPinnedRepos(userId),
      this.interestsService.findNamesForUser(userId),
    ])
    if (!user) throw createUnauthorizedError()

    return toMeResponse({ user, isGithubLinked, profile, languages, pinnedRepos, interests })
  }

  async saveProfile(userId: number, input: IProfileInput): Promise<IMeResponse> {
    this.assertProfileRules(input)
    const fields = toProfileFields(input)

    await this.runExclusively(userId, async manager => {
      const existing = await manager.findOne(Profile, { where: { userId }, select: { userId: true } })
      if (existing) await manager.update(Profile, { userId }, fields)
      else await manager.insert(Profile, { userId, ...fields })
      await manager.update(User, { id: userId }, { status: 'active' })
    })

    return this.getMe(userId)
  }

  async getRepos(userId: number): Promise<IRepoResponse[]> {
    const repos = await this.githubRepoRepository.find({
      where: { userId },
      order: { isPinned: 'DESC', pinnedOrder: 'ASC', stars: 'DESC', id: 'ASC' },
    })
    return repos.map(toRepoResponse)
  }

  async setPinnedRepos(userId: number, repoIds: number[]): Promise<IRepoResponse[]> {
    if (repoIds.length > PINNED_REPO_MAX) throw createPinnedError(`프로젝트는 ${PINNED_REPO_MAX}개까지 고를 수 있습니다`)
    if (new Set(repoIds).size !== repoIds.length) throw createPinnedError('같은 프로젝트를 두 번 고를 수 없습니다')

    await this.runExclusively(userId, async manager => {
      if (repoIds.length > 0) {
        const ownRepos = await manager.find(GithubRepo, { where: { userId, id: In(repoIds) }, select: { id: true } })
        if (ownRepos.length !== repoIds.length) throw createPinnedError('내 공개 레포에서만 고를 수 있습니다')
      }

      await manager.update(GithubRepo, { userId, isPinned: true }, { isPinned: false, pinnedOrder: null })
      for (const [pinnedOrder, id] of repoIds.entries()) {
        await manager.update(GithubRepo, { id, userId }, { isPinned: true, pinnedOrder })
      }
    })

    const pinnedRepos = await this.findPinnedRepos(userId)
    return pinnedRepos.map(toRepoResponse)
  }

  async deleteAccount(userId: number): Promise<void> {
    // 행을 먼저 지우면 FK 연쇄 삭제로 매칭이 사라져 상대에게 닫힘 알림이 가지 않음
    await this.matchesService.closeAllForUser(userId)
    await this.userRepository.delete({ id: userId })
  }

  private findPinnedRepos(userId: number): Promise<GithubRepo[]> {
    return this.githubRepoRepository.find({ where: { userId, isPinned: true }, order: { pinnedOrder: 'ASC' } })
  }

  // 사용자 행을 잠가 같은 사용자의 쓰기 요청이 겹쳐도 하나씩 처리되게 하고, 그 사이 계정이 지워졌는지도 함께 확인함
  // READ COMMITTED: 기본 격리 수준에서는 범위 조건의 UPDATE가 행 사이의 틈(gap)까지 잠가 다른 사용자의 쓰기와 얽힐 수 있음
  private runExclusively(userId: number, work: (manager: EntityManager) => Promise<void>): Promise<void> {
    return this.dataSource.transaction('READ COMMITTED', async manager => {
      const user = await manager.findOne(User, { where: { id: userId }, select: { id: true }, lock: { mode: 'pessimistic_write' } })
      if (!user) throw createUnauthorizedError()

      await work(manager)
    })
  }

  private assertProfileRules(input: IProfileInput): void {
    const issues: IErrorIssue[] = []
    const age = calculateAge(input.birthYear, this.clock.now())
    if (age < MIN_AGE) issues.push({ path: 'birthYear', message: `만 ${MIN_AGE}세 이상만 가입할 수 있습니다` })
    // 나이 범위의 최댓값을 넘는 사람은 누구의 범위에도 들지 못하고, 터무니없는 연도가 DB까지 가는 것도 막음
    if (age > MAX_AGE) issues.push({ path: 'birthYear', message: '출생연도를 확인해 주세요' })
    if (input.ageMin > input.ageMax) issues.push({ path: 'ageMax', message: '최대 나이는 최소 나이보다 작을 수 없습니다' })

    if (issues.length > 0) throw new ApiException('INVALID_INPUT', INVALID_INPUT_MESSAGE, issues)
  }
}
