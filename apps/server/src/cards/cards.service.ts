import { Inject, Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, Repository } from 'typeorm'

import { calculateAge } from '../common/age.util'
import { Clock } from '../common/clock'
import type { ICardResponse } from '../common/contract.interface'
import { Block } from '../database/entities/block.entity'
import { CardReaction } from '../database/entities/cardReaction.entity'
import { GithubRepo } from '../database/entities/githubRepo.entity'
import { Profile } from '../database/entities/profile.entity'
import { UserInterest } from '../database/entities/userInterest.entity'
import { UserLanguage } from '../database/entities/userLanguage.entity'
import { isMutuallyEligible } from './cardFilter.util'
import { rankCandidates, scoreCandidate } from './cardScore.util'
import { CARD_FEED_CANDIDATE_MAX_TOKEN } from './cards.constant'
import { toCardResponse } from './cards.util'

const groupByUserId = <T extends { userId: number }>(rows: T[]): Map<number, T[]> => {
  const groups = new Map<number, T[]>()
  for (const row of rows) {
    const group = groups.get(row.userId)
    if (group) group.push(row)
    else groups.set(row.userId, [row])
  }
  return groups
}

@Injectable()
export class CardsService {
  constructor(
    @InjectRepository(Profile) private readonly profileRepository: Repository<Profile>,
    @InjectRepository(UserLanguage) private readonly languageRepository: Repository<UserLanguage>,
    @InjectRepository(UserInterest) private readonly userInterestRepository: Repository<UserInterest>,
    @InjectRepository(GithubRepo) private readonly repoRepository: Repository<GithubRepo>,
    private readonly clock: Clock,
    @Inject(CARD_FEED_CANDIDATE_MAX_TOKEN) private readonly candidateMax: number
  ) {}

  async getFeed(viewerId: number, limit: number): Promise<ICardResponse[]> {
    const viewerProfile = await this.profileRepository.findOne({ where: { userId: viewerId } })
    // 원하는 성별이 없으면 맞는 상대도 없고, 빈 IN 목록은 잘못된 SQL이 되므로 조회하지 않음
    if (!viewerProfile || viewerProfile.preferredGenders.length === 0) return []

    const now = this.clock.now()
    const candidates = await this.findCandidates(viewerProfile, now)
    const eligibleCandidates = candidates.filter(candidate => isMutuallyEligible(viewerProfile, candidate, now))
    if (eligibleCandidates.length === 0) return []

    const userIds = [viewerId, ...eligibleCandidates.map(candidate => candidate.userId)]
    const [languageNames, interestNames] = await Promise.all([this.findLanguageNames(userIds), this.findInterestNames(userIds)])
    const viewerInput = {
      languages: languageNames.get(viewerId) ?? [],
      interests: interestNames.get(viewerId) ?? [],
      region: viewerProfile.region,
    }
    const rankedCandidates = rankCandidates(
      eligibleCandidates.map(candidate => {
        const candidateInput = {
          languages: languageNames.get(candidate.userId) ?? [],
          interests: interestNames.get(candidate.userId) ?? [],
          region: candidate.region,
        }
        return { userId: candidate.userId, score: scoreCandidate(viewerInput, candidateInput).score, joinedAt: candidate.user.createdAt }
      })
    )

    return this.buildCards(
      viewerId,
      rankedCandidates.slice(0, limit).map(candidate => candidate.userId)
    )
  }

  async buildCards(viewerId: number, userIds: number[]): Promise<ICardResponse[]> {
    if (userIds.length === 0) return []

    const cardUserIds = [...new Set(userIds)]
    const traitUserIds = [...new Set([viewerId, ...userIds])]
    const [profiles, languages, interestNames, pinnedRepos] = await Promise.all([
      this.profileRepository.find({ where: { userId: In(cardUserIds) }, relations: { user: true } }),
      this.languageRepository.find({ where: { userId: In(traitUserIds) } }),
      this.findInterestNames(traitUserIds),
      this.repoRepository.find({ where: { userId: In(cardUserIds), isPinned: true } }),
    ])
    const profileByUserId = new Map(profiles.map(profile => [profile.userId, profile]))
    const languagesByUserId = groupByUserId(languages)
    const pinnedReposByUserId = groupByUserId(pinnedRepos)
    const viewerLanguages = (languagesByUserId.get(viewerId) ?? []).map(language => language.name)
    const viewerInterests = interestNames.get(viewerId) ?? []
    const now = this.clock.now()

    return userIds.flatMap(userId => {
      const profile = profileByUserId.get(userId)
      if (!profile) return []

      return [
        toCardResponse({
          profile,
          avatarUrl: profile.user.avatarUrl,
          languages: languagesByUserId.get(userId) ?? [],
          pinnedRepos: pinnedReposByUserId.get(userId) ?? [],
          interests: interestNames.get(userId) ?? [],
          viewerLanguages,
          viewerInterests,
          now,
        }),
      ]
    })
  }

  // 조건이 안 맞는 최근 가입자가 상한을 채우지 않게 서로의 조건을 상한보다 먼저 SQL에서 거름
  private findCandidates(viewer: Profile, now: Date): Promise<Profile[]> {
    const year = now.getUTCFullYear()
    const query = this.profileRepository.createQueryBuilder('profile').innerJoinAndSelect('profile.user', 'user')
    const reactedByViewer = query
      .subQuery()
      .select('1')
      .from(CardReaction, 'reaction')
      .where('reaction.actorId = :viewerId')
      .andWhere('reaction.targetId = profile.userId')
    const blockedByViewer = query
      .subQuery()
      .select('1')
      .from(Block, 'blockByViewer')
      .where('blockByViewer.blockerId = :viewerId')
      .andWhere('blockByViewer.blockedId = profile.userId')
    const blockedByCandidate = query
      .subQuery()
      .select('1')
      .from(Block, 'blockByCandidate')
      .where('blockByCandidate.blockerId = profile.userId')
      .andWhere('blockByCandidate.blockedId = :viewerId')

    return query
      .where('user.status = :status')
      .andWhere('profile.userId != :viewerId')
      .andWhere('profile.gender IN (:...viewerPreferredGenders)')
      .andWhere('FIND_IN_SET(:viewerGender, profile.preferredGenders) > 0')
      .andWhere('profile.birthYear BETWEEN :birthYearMin AND :birthYearMax')
      .andWhere(':viewerAge BETWEEN profile.ageMin AND profile.ageMax')
      .andWhere('(profile.region = :viewerRegion OR (:isViewerSameRegionOnly = FALSE AND profile.isSameRegionOnly = FALSE))')
      .andWhere(`NOT EXISTS ${reactedByViewer.getQuery()}`)
      .andWhere(`NOT EXISTS ${blockedByViewer.getQuery()}`)
      .andWhere(`NOT EXISTS ${blockedByCandidate.getQuery()}`)
      .orderBy('user.createdAt', 'DESC')
      .addOrderBy('user.id', 'DESC')
      .limit(this.candidateMax)
      .setParameters({
        viewerId: viewer.userId,
        status: 'active',
        viewerPreferredGenders: viewer.preferredGenders,
        viewerGender: viewer.gender,
        // unsigned 컬럼에서 빼면 범위 오류가 날 수 있어 출생연도 범위를 미리 계산해 넘김
        birthYearMin: year - viewer.ageMax,
        birthYearMax: year - viewer.ageMin,
        viewerAge: calculateAge(viewer.birthYear, now),
        viewerRegion: viewer.region,
        isViewerSameRegionOnly: viewer.isSameRegionOnly,
      })
      .getMany()
  }

  private async findLanguageNames(userIds: number[]): Promise<Map<number, string[]>> {
    const languages = await this.languageRepository.find({ where: { userId: In(userIds) }, select: { userId: true, name: true } })

    return new Map([...groupByUserId(languages)].map(([userId, rows]) => [userId, rows.map(row => row.name)]))
  }

  private async findInterestNames(userIds: number[]): Promise<Map<number, string[]>> {
    const userInterests = await this.userInterestRepository.find({ where: { userId: In(userIds) }, relations: { interest: true } })

    return new Map([...groupByUserId(userInterests)].map(([userId, rows]) => [userId, rows.map(row => row.interest.name)]))
  }
}
