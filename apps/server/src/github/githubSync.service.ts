import { Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { DataSource, type EntityManager, Repository } from 'typeorm'

import { ApiException } from '../common/api.exception'
import { Clock } from '../common/clock'
import { TokenCipher } from '../common/tokenCipher'
import { GithubRepo } from '../database/entities/githubRepo.entity'
import { User } from '../database/entities/user.entity'
import { UserLanguage } from '../database/entities/userLanguage.entity'
import {
  GITHUB_UNAVAILABLE_MESSAGE,
  LANGUAGE_NAME_MAX,
  LOGIN_REQUIRED_MESSAGE,
  MANUAL_SYNC_INTERVAL_MS,
  MANUAL_SYNC_LIMITED_MESSAGE,
  PERCENTAGE_FRACTION_DIGITS,
  REAUTH_REQUIRED_MESSAGE,
  REPO_DESCRIPTION_MAX,
  REPO_NAME_MAX,
} from './github.constant'
import { GithubUnauthorizedError, GithubUnavailableError } from './github.error'
import type { IGithubRepoData, ILanguageShare } from './github.interface'
import { GithubApiClient } from './githubApi.client'
import { aggregateLanguages } from './language.util'

// MySQL은 글자 수로 길이를 세므로 UTF-16 칸이 아니라 코드 포인트로 잘라야 이모지가 반쪽으로 남지 않음
const truncate = (text: string, maxLength: number): string => (text.length <= maxLength ? text : Array.from(text).slice(0, maxLength).join(''))

const fitToColumns = (repo: IGithubRepoData): IGithubRepoData => ({
  ...repo,
  name: truncate(repo.name, REPO_NAME_MAX),
  description: repo.description === null ? null : truncate(repo.description, REPO_DESCRIPTION_MAX),
  primaryLanguage: repo.primaryLanguage === null ? null : truncate(repo.primaryLanguage, LANGUAGE_NAME_MAX),
  languages: repo.languages.map(language => ({ ...language, name: truncate(language.name, LANGUAGE_NAME_MAX) })),
})

const toRepoRow = (userId: number, repo: IGithubRepoData, existingId?: number) => ({
  ...(existingId === undefined ? {} : { id: existingId }),
  userId,
  githubRepoId: repo.githubRepoId,
  name: repo.name,
  description: repo.description,
  url: repo.url,
  primaryLanguage: repo.primaryLanguage,
  stars: repo.stars,
  pushedAt: repo.pushedAt,
})

const toLanguageRow = (userId: number, language: ILanguageShare) => ({
  userId,
  name: language.name,
  bytes: String(language.bytes),
  percentage: language.percentage.toFixed(PERCENTAGE_FRACTION_DIGITS),
})

@Injectable()
export class GithubSyncService {
  private readonly logger = new Logger(GithubSyncService.name)
  private readonly manualSyncUserIds = new Set<number>()

  constructor(
    @InjectRepository(User) private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly githubApiClient: GithubApiClient,
    private readonly tokenCipher: TokenCipher,
    private readonly clock: Clock
  ) {}

  async syncUser(userId: number): Promise<Date> {
    const accessToken = await this.readAccessToken(userId)
    const repos = (await this.fetchRepos(userId, accessToken)).map(fitToColumns)
    const languages = aggregateLanguages(repos)
    const syncedAt = this.clock.now()

    await this.dataSource.transaction(manager => this.replaceUserData(manager, userId, repos, languages, syncedAt))

    return syncedAt
  }

  async syncManually(userId: number): Promise<Date> {
    // 마지막 동기화 시각은 끝나야 바뀌므로, 진행 중에 겹쳐 들어온 요청은 따로 막아야 GitHub를 두 번 부르지 않음
    if (this.manualSyncUserIds.has(userId)) throw new ApiException('RATE_LIMITED', MANUAL_SYNC_LIMITED_MESSAGE)

    this.manualSyncUserIds.add(userId)
    try {
      const user = await this.userRepository.findOne({ where: { id: userId }, select: { id: true, lastSyncedAt: true } })
      if (!user) throw new ApiException('UNAUTHORIZED', LOGIN_REQUIRED_MESSAGE)

      const elapsedMs = user.lastSyncedAt ? this.clock.now().getTime() - user.lastSyncedAt.getTime() : MANUAL_SYNC_INTERVAL_MS
      if (elapsedMs < MANUAL_SYNC_INTERVAL_MS) throw new ApiException('RATE_LIMITED', MANUAL_SYNC_LIMITED_MESSAGE)

      return await this.syncUser(userId)
    } finally {
      this.manualSyncUserIds.delete(userId)
    }
  }

  private async readAccessToken(userId: number): Promise<string> {
    const user = await this.userRepository.findOne({ where: { id: userId }, select: { id: true, githubTokenEncrypted: true } })
    if (!user) throw new ApiException('UNAUTHORIZED', LOGIN_REQUIRED_MESSAGE)
    if (!user.githubTokenEncrypted) throw new ApiException('GITHUB_REAUTH_REQUIRED', REAUTH_REQUIRED_MESSAGE)

    try {
      return this.tokenCipher.decrypt(user.githubTokenEncrypted)
    } catch {
      // 암호화 키 설정이 잘못된 경우일 수 있어 토큰을 지우지 않음. 다시 로그인하면 새 토큰으로 덮어써짐
      this.logger.error(`GitHub 토큰 복호화 실패 (사용자 ${userId})`)
      throw new ApiException('GITHUB_REAUTH_REQUIRED', REAUTH_REQUIRED_MESSAGE)
    }
  }

  private async fetchRepos(userId: number, accessToken: string): Promise<IGithubRepoData[]> {
    try {
      return await this.githubApiClient.fetchOwnedPublicRepos(accessToken)
    } catch (error) {
      if (error instanceof GithubUnauthorizedError) {
        await this.userRepository.update({ id: userId }, { githubTokenEncrypted: null })
        throw new ApiException('GITHUB_REAUTH_REQUIRED', REAUTH_REQUIRED_MESSAGE)
      }
      if (error instanceof GithubUnavailableError) {
        this.logger.warn(`GitHub 조회 실패 (사용자 ${userId}): ${error.message}`)
        throw new ApiException('GITHUB_UNAVAILABLE', GITHUB_UNAVAILABLE_MESSAGE)
      }
      throw error
    }
  }

  private async replaceUserData(
    manager: EntityManager,
    userId: number,
    repos: IGithubRepoData[],
    languages: ILanguageShare[],
    syncedAt: Date
  ): Promise<void> {
    // 같은 사용자의 동기화가 겹치면 레포·언어 행이 유니크 제약에 걸리므로 사용자 행을 잠가 차례로 처리함
    const user = await manager.findOne(User, { where: { id: userId }, select: { id: true }, lock: { mode: 'pessimistic_write' } })
    if (!user) throw new ApiException('UNAUTHORIZED', LOGIN_REQUIRED_MESSAGE)

    const existingRepos = await manager.find(GithubRepo, { where: { userId }, select: { id: true, githubRepoId: true } })
    const existingIdByGithubRepoId = new Map(existingRepos.map(repo => [repo.githubRepoId, repo.id]))
    const fetchedGithubRepoIds = new Set(repos.map(repo => repo.githubRepoId))
    const staleIds = existingRepos.filter(repo => !fetchedGithubRepoIds.has(repo.githubRepoId)).map(repo => repo.id)

    if (staleIds.length > 0) await manager.delete(GithubRepo, staleIds)
    if (repos.length > 0) {
      const rows = repos.map(repo => toRepoRow(userId, repo, existingIdByGithubRepoId.get(repo.githubRepoId)))
      await manager.save(GithubRepo, rows, { reload: false })
    }

    // user_id 조건으로 지우면 범위 잠금이 걸려 다른 사용자의 동기화와 교착되므로 id로 지움
    const existingLanguages = await manager.find(UserLanguage, { where: { userId }, select: { id: true } })
    if (existingLanguages.length > 0) {
      await manager.delete(
        UserLanguage,
        existingLanguages.map(language => language.id)
      )
    }
    if (languages.length > 0) {
      await manager.insert(
        UserLanguage,
        languages.map(language => toLanguageRow(userId, language))
      )
    }

    await manager.update(User, { id: userId }, { lastSyncedAt: syncedAt })
  }
}
